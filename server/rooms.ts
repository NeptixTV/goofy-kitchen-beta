// Multiplayer lobbies and server-authoritative game rooms (Socket.IO).
import type { Server, Socket } from 'socket.io';
import { CRAZY_MODS, FUN_VARIANTS, LEVELS, RECIPES } from '../shared/content';
import { KitchenSim } from '../shared/sim';
import type { LevelDef, LobbyInfo, LobbyPlayer, LobbySettings, ModifierSet, SimSnapshot } from '../shared/types';
import type { UserDoc, Users } from './users';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TICK = 1 / 30;

interface RoomPlayer extends LobbyPlayer { socketId: string | null; goneAt: number; loaded: boolean }

class Lobby {
  players = new Map<string, RoomPlayer>();
  state: LobbyInfo['state'] = 'lobby';
  sim: KitchenSim | null = null;
  level: LevelDef | null = null;
  mods: Partial<ModifierSet> = {};
  loop: NodeJS.Timeout | null = null;
  loadTimer: NodeJS.Timeout | null = null;
  seed = 0;
  steps = 0;
  results: unknown = null;
  constructor(public code: string, public hostId: string, public settings: LobbySettings, private userById: (id: string) => UserDoc | undefined) {}
  info(): LobbyInfo {
    const host = this.userById(this.hostId);
    return {
      code: this.code, hostId: this.hostId, settings: this.settings, state: this.state,
      players: [...this.players.values()].map(({ socketId, goneAt, loaded, ...p }) => p).sort((a, b) => a.slot - b.slot),
      restaurant: host ? { name: host.restaurantName, theme: host.progress.theme, deco: [...host.progress.deco] } : undefined,
    };
  }
}

const r2 = (v: number) => Math.round(v * 100) / 100;

function compactSnapshot(s: SimSnapshot) {
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, x: r2(p.x), z: r2(p.z), ry: r2(p.ry), vx: r2(p.vx), vz: r2(p.vz) })),
    items: s.items.map((it) => (it.loc.k === 'air' || it.loc.k === 'floor'
      ? { ...it, loc: { ...it.loc, x: r2(it.loc.x), z: r2(it.loc.z), ...(it.loc.k === 'air' ? { y: r2(it.loc.y) } : {}) } }
      : it)),
    orders: s.orders.map((o) => ({ ...o, time: r2(o.time) })),
  };
}

export class Rooms {
  lobbies = new Map<string, Lobby>();
  userLobby = new Map<string, string>();
  online = new Map<string, Set<string>>(); // userId -> socket ids

  constructor(private io: Server, private users: Users) {
    setInterval(() => this.sweep(), 5000);
  }

  isOnline(id: string) { return (this.online.get(id)?.size ?? 0) > 0; }
  publicLobbies() {
    return [...this.lobbies.values()].filter((l) => l.settings.public && l.state === 'lobby' && l.players.size < l.settings.maxPlayers)
      .map((l) => ({ ...l.info(), host: l.players.get(l.hostId)?.name ?? '?' }));
  }
  lobbyOf(userId: string) { const c = this.userLobby.get(userId); return c ? this.lobbies.get(c) : undefined; }

  private newCode() {
    for (;;) {
      let c = '';
      for (let i = 0; i < 5; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      if (!this.lobbies.has(c)) return c;
    }
  }
  private push(l: Lobby) { this.io.to('lobby:' + l.code).emit('lobby:update', l.info()); }
  private sanitize(s: Partial<LobbySettings>, base: LobbySettings): LobbySettings {
    const out = { ...base };
    if (typeof s.name === 'string') out.name = s.name.trim().slice(0, 28) || base.name;
    if (typeof s.public === 'boolean') out.public = s.public;
    if (typeof s.maxPlayers === 'number') out.maxPlayers = Math.max(2, Math.min(4, Math.floor(s.maxPlayers)));
    if (s.mode === 'story' || s.mode === 'fun') out.mode = s.mode;
    if (typeof s.levelId === 'string' && LEVELS.some((l) => l.id === s.levelId)) out.levelId = s.levelId;
    if (typeof s.funVariant === 'string' && FUN_VARIANTS.some((f) => f.id === s.funVariant)) out.funVariant = s.funVariant;
    if (Array.isArray(s.mods)) out.mods = s.mods.filter((m) => CRAZY_MODS.some((c) => c.id === m)).slice(0, 6);
    return out;
  }

  // ------------------------------------------------------------ socket wiring
  attach(socket: Socket, user: UserDoc) {
    const uid = user.id;
    if (!this.online.has(uid)) this.online.set(uid, new Set());
    const wasOnline = this.isOnline(uid);
    this.online.get(uid)!.add(socket.id);
    socket.join('user:' + uid);
    if (!wasOnline) this.presence(user, true);

    // reconnect into an existing lobby / game
    const existing = this.lobbyOf(uid);
    if (existing) {
      const p = existing.players.get(uid);
      if (p) {
        p.socketId = socket.id; p.connected = true; p.goneAt = 0;
        socket.join('lobby:' + existing.code);
        existing.sim?.setConnected(uid, true);
        socket.emit('lobby:update', existing.info());
        if (existing.state === 'playing' || existing.state === 'loading') this.sendLoad(existing, socket, true);
        this.push(existing);
      }
    }

    const ack = (cb: unknown, data: unknown) => { if (typeof cb === 'function') cb(data); };
    const me = () => this.users.byId(uid)!;

    socket.on('lobby:list', (_: unknown, cb: unknown) => ack(cb, this.publicLobbies()));

    socket.on('lobby:create', (settings: Partial<LobbySettings>, cb: unknown) => {
      this.leave(uid);
      const u = me();
      const base: LobbySettings = { name: `${u.username}s Küche`, public: true, maxPlayers: 4, mode: 'story', levelId: 'c1l1', funVariant: 'chaos', mods: [] };
      const l = new Lobby(this.newCode(), uid, this.sanitize(settings ?? {}, base), (id) => this.users.byId(id));
      this.lobbies.set(l.code, l);
      this.addPlayer(l, u, socket);
      ack(cb, { ok: true, lobby: l.info() });
    });

    socket.on('lobby:join', (data: { code: string }, cb: unknown) => {
      const code = String(data?.code ?? '').toUpperCase().trim();
      const l = this.lobbies.get(code);
      if (!l) return ack(cb, { ok: false, error: 'lobby_not_found' });
      if (l.players.has(uid)) { this.addPlayer(l, me(), socket); return ack(cb, { ok: true, lobby: l.info() }); }
      if (l.state !== 'lobby') return ack(cb, { ok: false, error: 'lobby_in_game' });
      if (l.players.size >= l.settings.maxPlayers) return ack(cb, { ok: false, error: 'lobby_full' });
      const host = this.users.byId(l.hostId);
      if (host?.blocked.includes(uid)) return ack(cb, { ok: false, error: 'lobby_not_found' });
      this.leave(uid);
      this.addPlayer(l, me(), socket);
      ack(cb, { ok: true, lobby: l.info() });
    });

    socket.on('lobby:leave', (_: unknown, cb: unknown) => { this.leave(uid); ack(cb, { ok: true }); });

    socket.on('lobby:kick', (data: { userId: string }, cb: unknown) => {
      const l = this.lobbyOf(uid);
      if (!l || l.hostId !== uid || data?.userId === uid) return ack(cb, { ok: false, error: 'not_host' });
      const target = l.players.get(data.userId);
      if (!target) return ack(cb, { ok: false, error: 'no_player' });
      this.io.to('user:' + data.userId).emit('lobby:kicked', { code: l.code });
      this.leave(data.userId);
      ack(cb, { ok: true });
    });

    socket.on('lobby:settings', (s: Partial<LobbySettings>, cb: unknown) => {
      const l = this.lobbyOf(uid);
      if (!l || l.hostId !== uid || l.state !== 'lobby') return ack(cb, { ok: false, error: 'not_host' });
      l.settings = this.sanitize(s ?? {}, l.settings);
      if (l.players.size > l.settings.maxPlayers) l.settings.maxPlayers = l.players.size;
      this.push(l);
      ack(cb, { ok: true });
    });

    socket.on('lobby:ready', (data: { ready: boolean }) => {
      const l = this.lobbyOf(uid);
      const p = l?.players.get(uid);
      if (!l || !p || l.state !== 'lobby') return;
      p.ready = !!data?.ready;
      this.push(l);
    });

    socket.on('lobby:skin', () => {
      const l = this.lobbyOf(uid);
      const p = l?.players.get(uid);
      if (!l || !p) return;
      const u = me();
      p.skin = u.skin; p.name = u.username; p.level = u.level;
      this.push(l);
    });

    socket.on('lobby:chat', (data: { text: string }) => {
      const l = this.lobbyOf(uid);
      if (!l) return;
      const text = String(data?.text ?? '').slice(0, 120).trim();
      if (!text) return;
      for (const p of l.players.values()) {
        const other = this.users.byId(p.id);
        if (other?.blocked.includes(uid)) continue;
        this.io.to('user:' + p.id).emit('lobby:chat', { from: uid, name: me().username, text, at: Date.now() });
      }
    });

    socket.on('lobby:invite', (data: { userId: string }, cb: unknown) => {
      const l = this.lobbyOf(uid);
      const u = me();
      const target = this.users.byId(String(data?.userId));
      if (!l || !target) return ack(cb, { ok: false, error: 'no_lobby' });
      if (!u.friends.includes(target.id)) return ack(cb, { ok: false, error: 'not_friends' });
      if (!this.users.canInvite(u, target)) return ack(cb, { ok: false, error: 'invites_off' });
      if (!this.isOnline(target.id)) return ack(cb, { ok: false, error: 'offline' });
      this.io.to('user:' + target.id).emit('invite', { from: u.username, fromId: u.id, code: l.code, lobbyName: l.settings.name });
      ack(cb, { ok: true });
    });

    socket.on('lobby:start', (_: unknown, cb: unknown) => {
      const l = this.lobbyOf(uid);
      if (!l || l.hostId !== uid) return ack(cb, { ok: false, error: 'not_host' });
      if (l.state !== 'lobby') return ack(cb, { ok: false, error: 'bad_state' });
      const notReady = [...l.players.values()].filter((p) => p.id !== uid && !p.ready && p.connected);
      if (notReady.length) return ack(cb, { ok: false, error: 'not_ready' });
      this.startGame(l);
      ack(cb, { ok: true });
    });

    socket.on('lobby:back', () => {
      const l = this.lobbyOf(uid);
      if (!l || l.hostId !== uid || l.state !== 'results') return;
      l.state = 'lobby';
      for (const p of l.players.values()) p.ready = false;
      this.push(l);
    });

    socket.on('game:loaded', () => {
      const l = this.lobbyOf(uid);
      const p = l?.players.get(uid);
      if (!l || !p) return;
      p.loaded = true;
      if (l.state === 'playing') { socket.emit('game:go', { countdown: 0 }); return; }
      if ([...l.players.values()].every((x) => x.loaded || !x.connected)) this.go(l);
    });

    socket.on('game:pose', (d: { x: number; z: number; ry: number }) => {
      const l = this.lobbyOf(uid);
      if (!l?.sim || l.state !== 'playing') return;
      l.sim.setPose(uid, Number(d?.x), Number(d?.z), Number(d?.ry));
    });

    socket.on('game:act', (d: { a: string; kind?: string; amt?: number; target?: [number, number]; on?: boolean; pow?: number }) => {
      const l = this.lobbyOf(uid);
      const sim = l?.sim;
      if (!sim || l!.state !== 'playing' || !d) return;
      const target = Array.isArray(d.target) && d.target.length === 2 ? [Math.floor(Number(d.target[0])), Math.floor(Number(d.target[1]))] as [number, number] : undefined;
      const amt = Math.max(0, Math.min(3, Number(d.amt) || 1));
      switch (d.a) {
        case 'interact': sim.interact(uid, target); break;
        case 'action': sim.action(uid, amt, target); break;
        case 'work': if (['chop', 'stir', 'toss', 'wash'].includes(String(d.kind))) sim.work(uid, d.kind as any, amt, target); break;
        case 'throw': sim.throwItem(uid, Number(d.pow) || 1); break;
        case 'drop': sim.drop(uid); break;
        case 'dash': sim.dash(uid); break;
        case 'spray': sim.setSpray(uid, !!d.on); break;
        case 'emote': { const p = sim.player(uid); if (p && p.emote <= 0) p.emote = 1.2; break; }
      }
    });

    socket.on('game:quit', () => this.leave(uid));

    socket.on('disconnect', () => {
      const set = this.online.get(uid);
      set?.delete(socket.id);
      if (!this.isOnline(uid)) {
        this.presence(me(), false);
        const l = this.lobbyOf(uid);
        const p = l?.players.get(uid);
        if (l && p && p.socketId === socket.id) {
          p.connected = false; p.socketId = null; p.goneAt = Date.now();
          l.sim?.setConnected(uid, false);
          this.push(l);
        }
      }
    });
  }

  private presence(u: UserDoc, online: boolean) {
    for (const f of u.friends) this.io.to('user:' + f).emit('presence', { userId: u.id, online });
  }

  private addPlayer(l: Lobby, u: UserDoc, socket: Socket) {
    const existing = l.players.get(u.id);
    const used = new Set([...l.players.values()].map((p) => p.slot));
    let slot = existing?.slot ?? 0;
    if (!existing) while (used.has(slot)) slot++;
    l.players.set(u.id, { id: u.id, name: u.username, skin: u.skin, level: u.level, ready: existing?.ready ?? false, connected: true, slot, guest: u.guest, socketId: socket.id, goneAt: 0, loaded: existing?.loaded ?? false });
    this.userLobby.set(u.id, l.code);
    socket.join('lobby:' + l.code);
    this.push(l);
  }

  leave(uid: string) {
    const l = this.lobbyOf(uid);
    if (!l) return;
    const p = l.players.get(uid);
    l.players.delete(uid);
    this.userLobby.delete(uid);
    for (const sid of this.online.get(uid) ?? []) this.io.sockets.sockets.get(sid)?.leave('lobby:' + l.code);
    if (p && l.sim) l.sim.setConnected(uid, false);
    if (l.players.size === 0) { this.close(l); return; }
    if (l.hostId === uid) {
      const next = [...l.players.values()].sort((a, b) => (b.connected ? 1 : 0) - (a.connected ? 1 : 0) || a.slot - b.slot)[0];
      l.hostId = next.id;
      this.io.to('lobby:' + l.code).emit('lobby:host', { hostId: next.id });
    }
    if (l.state === 'loading' && [...l.players.values()].every((x) => x.loaded || !x.connected)) this.go(l);
    this.push(l);
  }

  private close(l: Lobby) {
    if (l.loop) clearInterval(l.loop);
    if (l.loadTimer) clearTimeout(l.loadTimer);
    this.lobbies.delete(l.code);
  }

  private sweep() {
    const now = Date.now();
    for (const l of this.lobbies.values()) {
      for (const p of [...l.players.values()]) {
        const grace = l.state === 'playing' ? 180000 : 60000;
        if (!p.connected && p.goneAt && now - p.goneAt > grace) this.leave(p.id);
      }
    }
  }

  // ------------------------------------------------------------ game flow
  private buildLevel(l: Lobby): LevelDef {
    if (l.settings.mode === 'story') return LEVELS.find((x) => x.id === l.settings.levelId) ?? LEVELS[0];
    const v = FUN_VARIANTS.find((f) => f.id === l.settings.funVariant) ?? FUN_VARIANTS[0];
    const all = Object.entries(RECIPES).filter(([, r]) => !r.boss && !r.mini).map(([id]) => id);
    return v.make(all, Math.random);
  }

  private startGame(l: Lobby) {
    l.level = this.buildLevel(l);
    l.mods = {};
    for (const m of l.settings.mods) Object.assign(l.mods, CRAZY_MODS.find((c) => c.id === m)?.mods);
    l.seed = Math.floor(Math.random() * 1e9);
    const players = [...l.players.values()].sort((a, b) => a.slot - b.slot);
    l.sim = new KitchenSim({ level: l.level, players: players.map((p) => ({ id: p.id, name: p.name, skin: p.skin })), mods: l.mods, seed: l.seed, clientMovement: true });
    l.sim.paused = true;
    l.state = 'loading';
    l.steps = 0;
    for (const p of l.players.values()) p.loaded = false;
    this.push(l);
    for (const p of l.players.values()) {
      const s = p.socketId ? this.io.sockets.sockets.get(p.socketId) : undefined;
      if (s) this.sendLoad(l, s, false);
    }
    l.loadTimer = setTimeout(() => this.go(l), 20000);
  }

  private sendLoad(l: Lobby, socket: Socket, resume: boolean) {
    if (!l.sim || !l.level) return;
    socket.emit('game:load', {
      level: l.level, mods: l.mods, seed: l.seed, resume,
      players: l.sim.players.map((p) => ({ id: p.id, name: p.name, skin: p.skin, slot: p.slot })),
      snapshot: compactSnapshot(l.sim.snapshot()),
    });
  }

  private go(l: Lobby) {
    if (!l.sim || l.state === 'playing' || l.state === 'results') return;
    if (l.loadTimer) { clearTimeout(l.loadTimer); l.loadTimer = null; }
    l.state = 'playing';
    this.push(l);
    this.io.to('lobby:' + l.code).emit('game:go', { countdown: 3 });
    setTimeout(() => {
      if (!l.sim || l.state !== 'playing') return;
      l.sim.paused = false;
      let last = Date.now();
      let acc = 0;
      l.loop = setInterval(() => {
        const now = Date.now();
        acc += Math.min(0.25, (now - last) / 1000);
        last = now;
        const sim = l.sim!;
        while (acc >= TICK) { sim.step(TICK); acc -= TICK; l.steps++; }
        const events = sim.drainEvents();
        this.io.to('lobby:' + l.code).volatile.emit('game:snap', compactSnapshot(sim.snapshot()));
        if (events.length) this.io.to('lobby:' + l.code).emit('game:events', events);
        if (sim.ended) this.finish(l);
      }, 1000 / 20);
    }, 3000);
  }

  private finish(l: Lobby) {
    if (l.loop) { clearInterval(l.loop); l.loop = null; }
    const sim = l.sim!;
    l.state = 'results';
    const snap = compactSnapshot(sim.snapshot());
    const n = sim.players.length;
    const isStory = l.settings.mode === 'story';
    for (const p of l.players.values()) {
      const u = this.users.byId(p.id);
      if (!u) continue;
      const rewards = this.users.applyResult(u, {
        levelId: isStory ? l.level!.id : l.level!.id, mode: isStory ? 'story' : 'fun', score: sim.score, players: n,
        duration: Math.max(30, sim.time), served: sim.stats.served, failed: sim.stats.failed, fires: sim.stats.fires,
        extinguished: sim.stats.extinguished, chops: Math.floor(sim.stats.chops / n), thrown: Math.floor(sim.stats.thrown / n),
        bumps: sim.stats.bumps, bestCombo: sim.stats.bestCombo, burnt: sim.stats.burnt, multiplayer: true,
      });
      this.io.to('user:' + p.id).emit('game:end', { snapshot: snap, rewards, me: this.users.me(u) });
    }
    l.sim = null;
    this.push(l);
  }
}
