// A running kitchen: drives the simulation (locally, or as a predicted mirror of the server),
// the 3D view, input, audio, and exposes a HUD state for React.
import * as THREE from 'three';
import { INGREDIENTS, upgradeMods } from '../../../shared/content';
import { COUNTER_H, DASH_TIME, KitchenSim, POINTER_REACH, canThrow, stepMovement, throwLaunch } from '../../../shared/sim';
import type { InputState, Item, LevelDef, ModifierSet, Order, SimEvent, SimSnapshot, SkinConfig, WorkKind } from '../../../shared/types';
import { audio } from '../audio';
import { t } from '../i18n';
import { Input, type InputSink, type MinigameKind } from '../input';
import { Minigame, type MinigameOut } from './minigame';
import { Tutorial, tutorialWanted, type TutView } from './tutorial';
import type { Settings } from '../settings';
import type { Engine } from '../three/engine';
import { GameView } from '../three/gameView';
import { themeFor } from '../three/materials';
import { emitAck, getSocket } from '../net/socket';
import type { Socket } from 'socket.io-client';

export interface HudState {
  timeLeft: number; score: number; orders: Order[]; combo: number; chaos: SimSnapshot['chaos']; queue: number;
  phase: 'loading' | 'countdown' | 'playing' | 'ended'; countdown: number; paused: boolean;
  hint: { key: string; text: string }[]; held: string | null; fires: number; served: number; connected: boolean;
  players: { id: string; name: string; slot: number; connected: boolean }[];
  /** active close-up minigame and the station's progress 0..1 */
  mg: { kind: MinigameKind; p: number; st: number; left: number; done: boolean } | null;
  rated: [number, number, number];
  tut: TutView | null;
}

export interface EndResult { snapshot: SimSnapshot; level: LevelDef; online: boolean; rewards?: any; players: number }

export interface SessionOpts {
  engine: Engine; overlay: HTMLElement; settings: Settings; level: LevelDef; meId: string;
  deco: (string | null)[]; theme: string;
  online?: { players: { id: string; name: string; skin: SkinConfig; slot: number }[]; mods: Partial<ModifierSet>; seed: number; snapshot: SimSnapshot; resume: boolean };
  local?: { name: string; skin: SkinConfig; mods: Partial<ModifierSet>; upgrades: Record<string, number> };
  onEnd: (r: EndResult) => void;
  onPause: () => void;
  tutorial?: boolean;
}

const FIXED = 1 / 60;

export class GameSession implements InputSink {
  sim: KitchenSim;
  view: GameView;
  input: Input;
  online: boolean;
  phase: HudState['phase'] = 'loading';
  countdown = 0;
  paused = false;
  private acc = 0;
  private hud: HudState;
  private hudListeners = new Set<(h: HudState) => void>();
  private hudT = 0;
  private offFrame: () => void;
  private socket: Socket | null = null;
  private poseT = 0;
  private hover: [number, number] | null = null;
  private lastSnapAt = 0;
  private endSent = false;
  private connected = true;
  private socketOff: (() => void)[] = [];
  private cdLast = -1;
  private mg: Minigame | null = null;
  private chargePow: number | null = null;
  private lastMove = { mx: 0, mz: 0 };
  /** guided first shift (local first level, or started from the story screen) */
  tut: Tutorial | null = null;

  constructor(private o: SessionOpts) {
    this.online = !!o.online;
    const theme = themeFor(o.level.theme === 'own' ? o.theme : o.level.theme);
    if (o.online) {
      this.sim = new KitchenSim({ level: o.level, players: o.online.players.sort((a, b) => a.slot - b.slot).map((p) => ({ id: p.id, name: p.name, skin: p.skin })), mods: o.online.mods, seed: o.online.seed, clientMovement: true });
      this.sim.applySnapshot(o.online.snapshot);
    } else {
      const mods = { ...upgradeMods(o.local!.upgrades), ...o.local!.mods };
      this.sim = new KitchenSim({ level: o.level, players: [{ id: o.meId, name: o.local!.name, skin: o.local!.skin }], mods, seed: Math.floor(Math.random() * 1e9) });
      this.sim.paused = true;
      if (o.tutorial || tutorialWanted(o.level.id)) this.tut = new Tutorial();
    }
    if (this.sim.mods.dark) (o.level as any).__dark = true;
    this.view = new GameView(this.sim.map, o.level, theme, o.overlay, { deco: o.deco, shadow: o.engine.shadowSize() });
    this.view.localId = o.meId;
    this.applySettings(o.settings);
    this.view.setSnapshot(this.snapshotForView());
    o.engine.setView(this.view);
    this.input = new Input(o.engine.canvas, this, o.settings);
    this.input.enabled = false;
    this.hud = this.makeHud();
    this.offFrame = o.engine.onFrame((dt) => this.frame(dt));
    if (this.online) this.wireSocket();
    audio.music(o.level.boss ? 'boss' : o.level.music === 'fun' ? 'fun' : o.level.music === 'stress' ? 'stress' : 'kitchen');
  }

  /** Local games: begin the countdown once the loading screen is gone. */
  begin() {
    if (this.online) { getSocket().emit('game:loaded'); return; }
    this.startCountdown(3);
  }
  private startCountdown(n: number) {
    this.phase = n > 0 ? 'countdown' : 'playing';
    this.countdown = n;
    if (n <= 0) { this.input.enabled = true; this.sim.paused = this.online ? this.sim.paused : false; }
    this.pushHud(true);
  }

  applySettings(s: Settings) {
    this.view.settings = { zoom: s.camZoom, tilt: s.camTilt, shake: s.camShake, follow: s.camFollow, quality: s.quality };
    this.view.particles.budget = s.particles;
    if (this.input) this.input.settings = s;
  }

  // ------------------------------------------------------------ online
  private wireSocket() {
    const s = (this.socket = getSocket());
    const on = (ev: string, fn: (...a: any[]) => void) => { s.on(ev, fn); this.socketOff.push(() => s.off(ev, fn)); };
    on('game:go', ({ countdown }: { countdown: number }) => this.startCountdown(countdown));
    on('game:snap', (snap: SimSnapshot) => {
      this.sim.applySnapshot(snap, this.o.meId);
      this.lastSnapAt = performance.now();
    });
    on('game:events', (events: SimEvent[]) => {
      const me = this.sim.player(this.o.meId);
      for (const e of events) {
        if (e.e === 'reject' && e.pid === this.o.meId && e.d?.pose && me) { me.x = e.d.pose[0]; me.z = e.d.pose[1]; me.vx = 0; me.vz = 0; }
        if (e.e === 'bump' && e.pid === this.o.meId && me && e.d) { me.vx = e.d.vx; me.vz = e.d.vz; me.stun = 0.35; me.dash = 0; }
      }
      this.handleEvents(events);
    });
    on('game:end', (d: { snapshot: SimSnapshot; rewards: any; me: any }) => {
      this.sim.applySnapshot(d.snapshot, this.o.meId);
      this.finish(d.rewards, d.me);
    });
    on('disconnect', () => { this.connected = false; this.pushHud(true); });
    on('connect', () => { this.connected = true; this.pushHud(true); });
  }

  // ------------------------------------------------------------ frame
  private frame(dt: number) {
    const mv = this.input.update(dt);
    if (this.phase === 'countdown') {
      if (!this.online || this.countdown > 0) this.countdown -= dt;
      const c = Math.ceil(this.countdown);
      if (c !== this.cdLast && c > 0) { audio.sfx('countdown'); this.cdLast = c; }
      if (this.countdown <= 0) { this.phase = 'playing'; this.input.enabled = true; if (!this.online) this.sim.paused = false; audio.sfx('go'); }
      this.pushHud(true);
    }
    const me = this.sim.player(this.o.meId);
    this.lastMove = mv;
    // minigame: walking away ends it
    if (this.mg && Math.hypot(mv.mx, mv.mz) > 0.3) this.endMinigame();
    if (this.mg && me) this.updateMinigame(dt, me);
    else { this.view.focus = null; this.view.tool = null; }
    const aim = me && this.phase === 'playing' && !this.paused ? this.aimFor(me) : undefined;
    const inp: InputState = { mx: mv.mx, mz: mv.mz, dash: false, aim };
    this.updateAimArc(me);
    if (!this.online) {
      if (this.phase === 'playing' && !this.paused) {
        this.acc += dt;
        while (this.acc >= FIXED) {
          this.sim.setInput(this.o.meId, inp);
          this.sim.step(FIXED);
          this.acc -= FIXED;
        }
        this.handleEvents(this.sim.drainEvents());
        if (this.tut && !this.tut.finished) {
          // learning takes its time: guests wait patiently and the clock stops until the last step
          for (const o of this.sim.orders) o.time = Math.max(o.time, o.total * 0.7);
          if (this.sim.timeLeft > 0) this.sim.timeLeft = Math.max(this.sim.timeLeft, (this.o.level.duration || 0) - 5);
          this.tut.update(this.sim, me, dt);
        }
        if (this.sim.ended) this.finish();
      }
    } else if (me && this.phase === 'playing') {
      // client-side prediction of our own chef
      stepMovement(me, this.paused ? { mx: 0, mz: 0, dash: false } : inp, dt, this.sim.mods, this.sim.friction(), this.sim.solidAt);
      me.dash = Math.max(0, me.dash - dt);
      me.stun = Math.max(0, me.stun - dt);
      this.poseT -= dt;
      if (this.poseT <= 0 && this.socket?.connected) {
        this.poseT = 0.05;
        this.socket.volatile.emit('game:pose', { x: Math.round(me.x * 1000) / 1000, z: Math.round(me.z * 1000) / 1000, ry: Math.round(me.ry * 1000) / 1000 });
      }
    }
    this.view.setSnapshot(this.snapshotForView());
    this.view.tutMarks = this.tut && !this.tut.finished && this.phase === 'playing' && !this.mg ? this.tut.view(this.sim, me)?.targets ?? [] : [];
    // target highlight
    if (me && this.phase === 'playing') {
      const hv = this.hover && this.sim.findTarget(me, this.hover);
      this.view.target = hv ?? this.sim.findTarget(me);
    } else this.view.target = null;
    this.updateAmbience();
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud(); }
  }

  // ------------------------------------------------------------ mouse aim & throw preview
  /** Facing angle: toward the station during a minigame, else toward the mouse (if used recently). */
  private aimFor(me: { x: number; z: number }): number | undefined {
    if (this.mg) return Math.atan2(this.mg.target[0] - me.x, this.mg.target[1] - me.z);
    const ap = this.input.aimPoint();
    const g = ap && this.view.groundPoint(ap.x, ap.y, 0.9);
    if (!g) { this.view.lookAhead.multiplyScalar(0.92); return undefined; }
    const dx = g.x - me.x, dz = g.z - me.z;
    const clamp = (v: number) => Math.max(-1.4, Math.min(1.4, v));
    this.view.lookAhead.lerp(new THREE.Vector3(clamp(dx * 0.12), 0, clamp(dz * 0.12)), 0.08);
    return Math.hypot(dx, dz) > 0.35 ? Math.atan2(dx, dz) : undefined;
  }

  /** Predicts where a charged throw lands and hands the arc to the view. */
  private updateAimArc(me: ReturnType<KitchenSim['player']>) {
    const held = me && me.held != null ? this.sim.items.get(me.held) : undefined;
    if (this.chargePow == null || !me || !canThrow(held) || this.phase !== 'playing') { this.view.aimArc = null; return; }
    const { speed, vy: vy0, y: y0 } = throwLaunch(this.chargePow);
    const sx = Math.sin(me.ry), sz = Math.cos(me.ry);
    let x = me.x + sx * 0.4, z = me.z + sz * 0.4, y = y0 * this.sim.mods.scale, vy = vy0;
    const vx = sx * speed + me.vx * 0.3, vz = sz * speed + me.vz * 0.3;
    const g = 15 * this.sim.mods.gravity, dt = 1 / 60;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 150; i++) {
      vy -= g * dt; x += vx * dt; y += vy * dt; z += vz * dt;
      const tl = this.sim.tile(Math.round(x), Math.round(z));
      if (!tl) break;
      if (tl.t !== 'floor' && tl.t !== 'void' && y <= COUNTER_H + 0.05) { y = COUNTER_H; pts.push(new THREE.Vector3(x, y, z)); break; }
      if (tl.t === 'floor' && y <= 0.08) { y = 0.02; pts.push(new THREE.Vector3(x, y, z)); break; }
      if (y < -1) break;
      pts.push(new THREE.Vector3(x, y, z));
    }
    this.view.aimArc = pts.length > 1 ? pts : null;
  }

  // ------------------------------------------------------------ minigames
  private minigameKindAt(me: NonNullable<ReturnType<KitchenSim['player']>>, target?: [number, number]): { kind: MinigameKind; tgt: [number, number] } | null {
    if (me.held != null || me.stun > 0) return null;
    const tgt = this.sim.findTarget(me, target);
    if (!tgt) return null;
    const tl = this.sim.tile(tgt[0], tgt[1])!;
    if (tl.fire) return null;
    const it = tl.item != null ? this.sim.items.get(tl.item) : undefined;
    if (!it) return null;
    if (tl.t === 'board' && it.k === 'ing' && it.ing!.s === 'raw' && INGREDIENTS[it.ing!.t]?.chop) return { kind: 'chop', tgt };
    if (tl.t === 'stove' && it.k === 'pot' && it.c!.length && !it.c!.some((c) => c.s === 'burnt')) return { kind: 'stir', tgt };
    if (tl.t === 'sink' && it.k === 'dirty') return { kind: 'wash', tgt };
    return null;
  }
  private updateMinigame(dt: number, me: NonNullable<ReturnType<KitchenSim['player']>>) {
    const mg = this.mg!;
    mg.update(dt);
    const [x, z] = mg.target;
    const tl = this.sim.tile(x, z);
    const it = tl?.item != null ? this.sim.items.get(tl.item) : undefined;
    const far = Math.hypot(me.x - x, me.z - z) > POINTER_REACH + 0.9;
    if (mg.kind === 'chop') {
      if (it?.k === 'ing' && it.ing!.s === 'chopped' && mg.doneT < 0) { mg.doneT = 0; this.pushHud(true); }
      else if (!it || it.k !== 'ing' || (it.ing!.s !== 'raw' && mg.doneT < 0)) { this.endMinigame(); return; }
      if (mg.doneT > 0.55) { this.endMinigame(); return; }
    } else if (mg.kind === 'wash') {
      if (!it || it.k !== 'dirty') { this.endMinigame(); return; }
      mg.setPlate(`${it.id}-${it.n ?? 1}`, it.id * 31 + (it.n ?? 1));
    } else if (!it || it.k !== 'pot' || !it.c!.length || it.c!.some((c) => c.s === 'burnt')) { this.endMinigame(); return; }
    if (far || me.held != null || tl?.fire || this.phase !== 'playing') { this.endMinigame(); return; }
    this.view.focus = { x, z };
    this.view.tool = {
      kind: mg.kind, x, z, knife: mg.knife, cuts: mg.cuts, pulse: mg.cutPulse, spoon: mg.spoon, speed: mg.spoonSpeed,
      sponge: mg.sponge, scrub: mg.scrub, spots: mg.spots, stack: it?.n ?? 1,
    };
  }
  minigame(): MinigameKind | null { return this.mg?.kind ?? null; }
  startMinigame(target?: [number, number]): boolean {
    const me = this.sim.player(this.o.meId);
    if (!me || !this.can()) return false;
    const m = this.minigameKindAt(me, target);
    if (!m) return false;
    this.mg = new Minigame(m.kind, m.tgt);
    me.ry = Math.atan2(m.tgt[0] - me.x, m.tgt[1] - me.z);
    this.hover = null;
    audio.sfx('open', 0.6);
    this.pushHud(true);
    return true;
  }
  minigameMove(dx: number, dy: number) {
    if (!this.mg || !this.can()) return;
    this.sendMinigame(this.mg.move(dx, dy, this.o.settings.sensitivity));
  }
  minigameTap() { if (this.mg && this.can()) this.sendMinigame(this.mg.tap()); }
  private sendMinigame(out: MinigameOut) {
    const mg = this.mg!;
    if (out.chops) this.work('chop', Math.min(3, out.chops), mg.target);
    if (out.stir) this.work('stir', Math.min(3, out.stir), mg.target);
    if (out.wash) this.work('wash', Math.min(3, out.wash), mg.target);
    if (out.chops || out.wash) this.vibrate(12);
  }
  endMinigame() {
    if (!this.mg) return;
    this.mg = null;
    this.view.focus = null; this.view.tool = null;
    this.pushHud(true);
  }
  setCharge(power: number | null) { this.chargePow = power; }

  private snapshotForView(): SimSnapshot {
    const s = this.sim.snapshot();
    const mods = this.sim.mods;
    if (mods.scale !== 1) for (const p of s.players) (p as any).scale = mods.scale;
    return s;
  }

  private updateAmbience() {
    let sizzle = 0, boil = 0;
    for (const it of this.sim.items.values()) {
      if (it.loc.k !== 'tile') continue;
      const tt = this.sim.tile(it.loc.x, it.loc.z)?.t;
      const has = it.c ? it.c.length > 0 : it.k === 'ing';
      if (!has) continue;
      if (tt === 'stove' && it.k === 'pan') sizzle += 0.6;
      if (tt === 'fryer') sizzle += 0.5;
      if (tt === 'stove' && it.k === 'pot') boil += 0.5;
    }
    let fire = 0;
    for (const tl of this.sim.tiles) if (tl.fire) fire += 0.4;
    const me = this.sim.player(this.o.meId);
    audio.loop('sizzle', Math.min(1, sizzle));
    audio.loop('boil', Math.min(1, boil));
    audio.loop('fire', Math.min(1, fire));
    audio.loop('spray', me?.spraying ? 1 : 0);
    const urgency = this.sim.orders.reduce((m, o) => Math.max(m, 1 - o.time / o.total), 0);
    audio.intensity = Math.min(1, urgency * 0.8 + (this.sim.timeLeft > 0 && this.sim.timeLeft < 30 ? 0.5 : 0) + fire * 0.3);
  }

  private handleEvents(events: SimEvent[]) {
    if (!events.length) return;
    this.view.onEvents(events);
    const meId = this.o.meId;
    for (const e of events) {
      const mine = !e.pid || e.pid === meId;
      switch (e.e) {
        case 'pickup': if (mine) audio.sfx('pickup'); break;
        case 'place': case 'catch': if (mine) audio.sfx('place'); break;
        case 'drop': audio.sfx('drop', mine ? 1 : 0.5); break;
        case 'chop': audio.sfx('chop', mine ? 1 : 0.4); break;
        case 'chopdone': audio.sfx('chopdone'); break;
        case 'stir': if (mine) audio.sfx('stir'); break;
        case 'toss': audio.sfx('toss', mine ? 1 : 0.4); break;
        case 'wash': if (mine) audio.sfx('wash'); break;
        case 'washdone': audio.sfx('washdone'); break;
        case 'serve': audio.sfx('serve'); setTimeout(() => audio.sfx('coin'), 180); this.vibrate(30); break;
        case 'wrong': audio.sfx('wrong'); this.vibrate(80); break;
        case 'expire': audio.sfx('expire'); break;
        case 'order': audio.sfx('order'); break;
        case 'ready': audio.sfx('ready', 0.8); break;
        case 'warn': audio.sfx(e.d?.time ? 'whistle' : 'warn'); break;
        case 'burn': audio.sfx('burn'); break;
        case 'fire': audio.sfx('fire'); this.vibrate(120); break;
        case 'extinguish': audio.sfx('extinguish'); break;
        case 'throw': audio.sfx('throw', mine ? 1 : 0.5); break;
        case 'land': audio.sfx('land', 0.6); break;
        case 'bump': audio.sfx('bump'); if (e.pid === meId) this.vibrate(60); break;
        case 'dash': audio.sfx('dash', mine ? 1 : 0.4); break;
        case 'trash': audio.sfx('trash'); break;
        case 'pour': audio.sfx('pour'); break;
        case 'chaos': audio.sfx('chaos'); break;
        case 'take': audio.sfx('take'); break;
        case 'reject': if (mine && !e.d?.pose) audio.sfx('reject'); break;
        case 'respawn': audio.sfx('respawn'); break;
        case 'course': audio.sfx('star'); break;
        case 'end': audio.sfx('whistle'); break;
      }
    }
  }

  private vibrate(ms: number) { if (this.o.settings.vibration && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ } }

  private finish(rewards?: any, me?: any) {
    if (this.endSent) return;
    this.endSent = true;
    this.phase = 'ended';
    this.input.enabled = false;
    this.input.cancelAll();
    this.endMinigame();
    audio.stopLoops();
    this.pushHud(true);
    setTimeout(() => this.o.onEnd({ snapshot: this.sim.snapshot(), level: this.o.level, online: this.online, rewards: rewards ? { rewards, me } : undefined, players: this.sim.players.length }), 1600);
  }

  // ------------------------------------------------------------ InputSink
  private act(a: string, extra: Record<string, unknown> = {}) { this.socket?.emit('game:act', { a, ...extra }); }
  private can() { return this.phase === 'playing' && !this.paused; }
  interact(target?: [number, number]) {
    if (!this.can()) return;
    // a click on a station out of reach uses the one in front instead (never drops the item by accident)
    const me = this.sim.player(this.o.meId);
    if (target && me && !this.sim.findTarget(me, target)) target = undefined;
    if (this.online) this.act('interact', { target }); else this.sim.interact(this.o.meId, target);
  }
  action(amount: number, target?: [number, number]) {
    if (!this.can()) return;
    if (this.online) this.act('action', { amt: amount, target }); else this.sim.action(this.o.meId, amount, target);
    this.localWorkAnim(target);
  }
  work(kind: WorkKind, amount: number, target: [number, number]) {
    if (!this.can()) return;
    if (this.online) this.act('work', { kind, amt: amount, target }); else this.sim.work(this.o.meId, kind, amount, target);
  }
  private localWorkAnim(_target?: [number, number]) { /* animation comes from sim player.work */ }
  throwItem(dir?: [number, number], power = 1) {
    if (!this.can()) return;
    const me = this.sim.player(this.o.meId);
    if (!me) return;
    if (dir) me.ry = Math.atan2(dir[0], dir[1]);
    else {
      // throw exactly where the mouse points, even if the chef is still turning
      const aim = this.aimFor(me);
      if (aim != null) me.ry = aim;
    }
    if (this.online) {
      this.socket?.emit('game:pose', { x: me.x, z: me.z, ry: me.ry });
      this.act('throw', { pow: Math.round(power * 100) / 100 });
    } else this.sim.throwItem(this.o.meId, power);
  }
  drop() {
    if (!this.can()) return;
    if (this.online) {
      const me = this.sim.player(this.o.meId);
      if (me) this.socket?.emit('game:pose', { x: me.x, z: me.z, ry: me.ry });
      this.act('drop');
    } else this.sim.drop(this.o.meId);
  }
  dash() {
    if (!this.can()) return;
    const me = this.sim.player(this.o.meId);
    if (!me || me.dashCd > 0 || me.stun > 0) return;
    // dash where you walk, not where the mouse points
    const { mx, mz } = this.lastMove;
    if (Math.hypot(mx, mz) > 0.2) {
      me.ry = Math.atan2(mx, mz);
      if (this.online) this.socket?.emit('game:pose', { x: me.x, z: me.z, ry: me.ry });
    }
    if (this.online) { me.dash = DASH_TIME; me.dashCd = 0.9; this.act('dash'); audio.sfx('dash'); } else this.sim.dash(this.o.meId);
  }
  spray(on: boolean) {
    if (this.online) this.act('spray', { on }); else this.sim.setSpray(this.o.meId, on && this.can());
  }
  emote() {
    const me = this.sim.player(this.o.meId);
    if (!me || !this.can()) return;
    if (me.emote > 0) return;
    me.emote = 1.2; audio.sfx('emote');
    if (this.online) this.act('emote');
  }
  pause() { this.o.onPause(); }
  heldKind(): string | null {
    const me = this.sim.player(this.o.meId);
    if (!me || me.held == null) return null;
    return this.sim.items.get(me.held)?.k ?? null;
  }
  stationAt(x: number, z: number): string | null {
    const tl = this.sim.tile(x, z);
    if (!tl || tl.t === 'floor' || tl.t === 'void') return null;
    const it = tl.item != null ? this.sim.items.get(tl.item) : undefined;
    if (tl.t === 'stove' && it?.k === 'pot') return 'pot';
    if (tl.t === 'stove' && it?.k === 'pan') return 'pan';
    return tl.t;
  }
  pickTile(cx: number, cy: number) { return this.view.pickTile(cx, cy); }
  chefScreen() {
    const me = this.sim.player(this.o.meId);
    if (!me) return null;
    const v = new THREE.Vector3(me.x, 0.9, me.z).project(this.view.camera);
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
  }
  worldDirFromScreen(dx: number, dy: number): [number, number] {
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }
  setHover(tg: [number, number] | null) { this.hover = tg; }
  gestureFx(kind: string, x: number, y: number) {
    const el = document.createElement('div');
    el.className = 'gesture-fx g-' + kind;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    this.o.overlay.appendChild(el);
    setTimeout(() => el.remove(), 500);
  }

  // ------------------------------------------------------------ HUD
  private hintFor(): { key: string; text: string }[] {
    const me = this.sim.player(this.o.meId);
    if (!me || this.phase !== 'playing' || this.mg) return [];
    const out: { key: string; text: string }[] = [];
    const held = me.held != null ? this.sim.items.get(me.held) : undefined;
    if (!held) {
      const fx = me.x + Math.sin(me.ry) * 0.6, fz = me.z + Math.cos(me.ry) * 0.6;
      for (const it of this.sim.items.values()) {
        if (it.loc.k === 'floor' && Math.hypot(it.loc.x - fx, it.loc.z - fz) < 0.65) { out.push({ key: 'interact', text: t('hintFloor') }); break; }
      }
    }
    const tg = this.view.target;
    const tl = tg ? this.sim.tile(tg[0], tg[1]) : undefined;
    const it: Item | undefined = tl?.item != null ? this.sim.items.get(tl.item) : undefined;
    if (held?.k === 'ext') out.push({ key: 'action', text: t('hintSpray') });
    if (tl && !out.length) {
      if (held) {
        if (tl.t === 'deliver' && held.k === 'plate') out.push({ key: 'interact', text: t('hintServe') });
        else if (tl.t === 'trash') out.push({ key: 'interact', text: t('hintTrash') });
        else if (it && (it.k === 'plate' || it.k === 'pot' || it.k === 'pan')) out.push({ key: 'interact', text: held.k === 'ing' ? t('hintCombine') : t('hintPour') });
        else if (!it) out.push({ key: 'interact', text: t('hintPlace') });
        else out.push({ key: 'interact', text: t('hintCombine') });
      } else {
        if (tl.t === 'register' && this.sim.orders.some((o) => !o.taken)) out.push({ key: 'interact', text: t('hintTake') });
        else if (it || tl.t === 'crate' || tl.t === 'plates') out.push({ key: 'interact', text: t('hintPick') });
        if (it && tl.t === 'board' && it.k === 'ing' && it.ing?.s === 'raw' && INGREDIENTS[it.ing.t]?.chop) out.push({ key: 'action', text: t('hintChop') });
        if (it?.k === 'pot' && it.c?.length) out.push({ key: 'action', text: t('hintStir') });
        if (it?.k === 'pan' && it.c?.length) out.push({ key: 'action', text: t('hintToss') });
        if (it?.k === 'dirty' && tl.t === 'sink') out.push({ key: 'action', text: t('hintWash') });
      }
    }
    if (canThrow(held)) out.push({ key: 'throw', text: t('hintThrowHold') });
    return out.slice(0, 3);
  }
  private makeHud(): HudState {
    const s = this.sim;
    const me = s.player(this.o.meId);
    return {
      timeLeft: s.timeLeft, score: s.score, orders: s.orders.map((o) => ({ ...o })), combo: s.stats.combo, chaos: s.chaos ? { ...s.chaos } : null, queue: s.orders.filter((o) => !o.taken).length,
      phase: this.phase, countdown: this.countdown, paused: this.paused, hint: this.hintFor(), held: me?.held != null ? s.items.get(me.held)?.k ?? null : null,
      fires: s.tiles.filter((x) => x.fire).length, served: s.stats.served, connected: this.connected && (!this.online || performance.now() - this.lastSnapAt < 2500 || this.phase !== 'playing'),
      players: s.players.map((p) => ({ id: p.id, name: p.name, slot: p.slot, connected: p.connected })),
      mg: this.mg ? { kind: this.mg.kind, p: this.mgProgress(), st: this.mgItem()?.st ?? 0, left: this.mgItem()?.n ?? 0, done: this.mg.doneT >= 0 } : null,
      rated: [...(s.stats.rated ?? [0, 0, 0])] as [number, number, number],
      tut: this.tut && this.phase === 'playing' ? this.tut.view(s, me) : null,
    };
  }
  tutorialNext() { this.tut?.next(); audio.sfx('click'); this.pushHud(true); }
  tutorialSkip() { this.tut?.skip(); this.view.tutMarks = []; this.pushHud(true); }

  private mgItem(): Item | undefined {
    if (!this.mg) return undefined;
    const tl = this.sim.tile(this.mg.target[0], this.mg.target[1]);
    return tl?.item != null ? this.sim.items.get(tl.item) : undefined;
  }
  private mgProgress(): number {
    if (!this.mg) return 0;
    if (this.mg.doneT >= 0) return 1;
    const it = this.mgItem();
    return it ? Math.min(1, it.p) : 0;
  }
  private pushHud(_force = false) { this.hud = this.makeHud(); this.hudListeners.forEach((l) => l(this.hud)); }
  onHud(fn: (h: HudState) => void) { this.hudListeners.add(fn); fn(this.hud); return () => { this.hudListeners.delete(fn); }; }
  getHud() { return this.hud; }

  setPaused(p: boolean) {
    this.paused = p;
    if (!this.online) this.sim.paused = p || this.phase !== 'playing';
    this.input.enabled = !p && this.phase === 'playing';
    if (p) { this.input.cancelAll(); this.endMinigame(); this.spray(false); audio.stopLoops(); }
    this.pushHud(true);
  }

  quit() {
    if (this.online) emitAck('lobby:leave').catch(() => {});
    this.dispose();
  }

  dispose() {
    this.offFrame();
    this.input.dispose();
    this.socketOff.forEach((f) => f());
    this.view.dispose();
    audio.stopLoops();
    delete (this.o.level as any).__dark;
  }

  reach() { return POINTER_REACH; }
}
