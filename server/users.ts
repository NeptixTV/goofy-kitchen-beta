// User accounts, sessions, progression and social graph.
import crypto from 'node:crypto';
import {
  ACHIEVEMENTS, BIO_MAX, CARD_COLORS, DEFAULT_CARD, DEFAULT_PRIVACY, DEFAULT_RECIPES, DEFAULT_SKIN, FUN_VARIANTS, LEVELS, PALETTE, SHOP, SHOP_BY_ID, SKIN_OPTIONS, STARTER_OWNED, TITLES, UPGRADES,
  addXp, normalizeSkin, rewardToOwned, starsFor, titleUnlocked,
} from '../shared/content';
import type { ChefRole, MeProfile, PlayStatus, PlayerCardInfo, Privacy, ProfileCard, Progress, PublicProfile, SkinConfig, Stats } from '../shared/types';
import type { Store } from './db';

export interface UserDoc {
  id: string; username: string; usernameLower: string;
  email?: string; emailLower?: string; passHash?: string; googleSub?: string;
  guest: boolean; createdAt: number; lastSeen: number;
  level: number; xp: number; coins: number; spoons: number;
  restaurantName: string; skin: SkinConfig; progress: Progress; stats: Stats; settings: Record<string, unknown>;
  friends: string[]; reqIn: string[]; reqOut: string[]; blocked: string[];
  card?: ProfileCard; privacy?: Privacy;
}

const ROLES: ChefRole[] = ['all', 'chop', 'cook', 'wash', 'serve'];
const STATUSES: PlayStatus[] = ['open', 'chill', 'pro', 'busy'];
const cardOf = (u: UserDoc): ProfileCard => ({ ...DEFAULT_CARD, ...(u.card ?? {}) });
const privacyOf = (u: UserDoc): Privacy => ({ ...DEFAULT_PRIVACY, ...(u.privacy ?? {}) });

interface SessionDoc { id: string; userId: string; created: number }

export interface GameResult {
  levelId: string; mode: 'story' | 'fun'; score: number; players: number; duration: number;
  served: number; failed: number; fires: number; extinguished: number; chops: number; thrown: number; bumps: number; bestCombo: number; burnt: number;
  multiplayer?: boolean;
}

export interface RewardSummary {
  coins: number; xp: number; spoons: number; stars: number; prevStars: number; newBest: boolean;
  unlocked: string[]; achievements: string[]; levelUps: number; level: number;
}

const USERNAME_RE = /^[A-Za-z0-9_äöüÄÖÜß\-]{3,16}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export const hashToken = (t: string) => crypto.createHash('sha256').update(t).digest('hex');

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
export function verifyPassword(pw: string, stored: string | undefined): boolean {
  if (!stored) return false;
  const [kind, saltHex, hashHex] = stored.split('$');
  if (kind !== 'scrypt') return false;
  const hash = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const ref = Buffer.from(hashHex, 'hex');
  return ref.length === hash.length && crypto.timingSafeEqual(ref, hash);
}

const emptyStats = (): Stats => ({ games: 0, mpGames: 0, served: 0, failed: 0, fires: 0, extinguished: 0, chops: 0, thrown: 0, bumps: 0, coinsEarned: 0, bestScore: 0, bosses: 0, stars: 0, playTime: 0 });

export class ApiError extends Error { constructor(public status: number, public code: string) { super(code); } }

export class Users {
  constructor(private store: Store) {}

  // ---------- lookup
  byId(id: string) { return this.store.get<UserDoc>('users', id); }
  byUsername(name: string) { const l = name.toLowerCase(); return this.store.all<UserDoc>('users').find((u) => u.usernameLower === l); }
  byEmail(email: string) { const l = email.toLowerCase(); return this.store.all<UserDoc>('users').find((u) => u.emailLower === l); }
  byGoogle(sub: string) { return this.store.all<UserDoc>('users').find((u) => u.googleSub === sub); }
  save(u: UserDoc) { this.store.put('users', u.id, u); }

  validUsername(name: string) { return USERNAME_RE.test(name); }
  validEmail(email: string) { return EMAIL_RE.test(email) && email.length < 120; }

  uniqueGuestName(base = 'Koch'): string {
    for (let i = 0; i < 50; i++) {
      const n = `${base}${Math.floor(1000 + Math.random() * 9000)}`;
      if (!this.byUsername(n)) return n;
    }
    return base + crypto.randomBytes(3).toString('hex');
  }

  create(opts: { username: string; guest: boolean; email?: string; passHash?: string; googleSub?: string }): UserDoc {
    const u: UserDoc = {
      id: crypto.randomUUID(), username: opts.username, usernameLower: opts.username.toLowerCase(),
      email: opts.email, emailLower: opts.email?.toLowerCase(), passHash: opts.passHash, googleSub: opts.googleSub,
      guest: opts.guest, createdAt: Date.now(), lastSeen: Date.now(),
      level: 1, xp: 0, coins: 150, spoons: 0,
      restaurantName: `${opts.username}s Küche`, skin: { ...DEFAULT_SKIN },
      progress: { levels: {}, owned: [...STARTER_OWNED], upgrades: {}, deco: [null, null, null, null, null, null], theme: 'theme_bistro', achievements: [], recipes: [...DEFAULT_RECIPES] },
      stats: emptyStats(), settings: {}, friends: [], reqIn: [], reqOut: [], blocked: [],
    };
    if (opts.googleSub) this.grantGoogle(u);
    this.save(u);
    return u;
  }
  grantGoogle(u: UserDoc) {
    for (const id of ['hat_star', 'outfit_galaxy']) if (!u.progress.owned.includes(id)) u.progress.owned.push(id);
  }

  // ---------- sessions
  newSession(u: UserDoc): string {
    const token = crypto.randomBytes(32).toString('hex');
    this.store.put<SessionDoc>('sessions', hashToken(token), { id: hashToken(token), userId: u.id, created: Date.now() });
    return token;
  }
  fromToken(token: string | undefined): UserDoc | undefined {
    if (!token || token.length > 200) return undefined;
    const s = this.store.get<SessionDoc>('sessions', hashToken(token));
    if (!s) return undefined;
    if (Date.now() - s.created > 1000 * 60 * 60 * 24 * 120) { this.store.del('sessions', s.id); return undefined; }
    const u = this.byId(s.userId);
    if (u) this.migrate(u);
    return u;
  }
  /** Bring older saves up to date (new free cosmetics, extended skin fields). */
  private migrate(u: UserDoc) {
    const missing = STARTER_OWNED.filter((id) => !u.progress.owned.includes(id));
    if (missing.length || u.skin.shape === undefined) {
      u.progress.owned.push(...missing);
      u.skin = normalizeSkin(u.skin);
      this.save(u);
    }
  }
  endSession(token: string) { this.store.del('sessions', hashToken(token)); }

  // ---------- views
  /** Public view; players who hide their online status always look offline to others. */
  pub(u: UserDoc, online = false): PublicProfile {
    return { id: u.id, username: u.username, level: u.level, skin: u.skin, restaurantName: u.restaurantName, online: online && privacyOf(u).showOnline, guest: u.guest, card: cardOf(u) };
  }
  me(u: UserDoc): MeProfile {
    return {
      ...this.pub(u, true), online: true, email: u.email, google: !!u.googleSub, xp: u.xp, coins: u.coins, spoons: u.spoons,
      progress: u.progress, stats: u.stats, settings: u.settings, createdAt: u.createdAt,
      card: cardOf(u), privacy: privacyOf(u),
    };
  }
  /** Full player card of `u` as seen by `viewer`. */
  playerCard(viewer: UserDoc, u: UserDoc, online: boolean): PlayerCardInfo {
    if (u.blocked.includes(viewer.id)) throw new ApiError(404, 'no_user');
    const self = viewer.id === u.id;
    const lv = Object.values(u.progress.levels);
    const st = u.stats;
    return {
      ...this.pub(u, online), createdAt: u.createdAt, achievements: [...u.progress.achievements],
      stars: lv.reduce((a, l) => a + l.stars, 0), levelsDone: lv.filter((l) => l.stars > 0).length,
      stats: self || privacyOf(u).showStats
        ? { games: st.games, mpGames: st.mpGames, served: st.served, failed: st.failed, bestScore: st.bestScore, extinguished: st.extinguished, playTime: st.playTime, stars: st.stars }
        : undefined,
      friend: viewer.friends.includes(u.id), pending: viewer.reqOut.includes(u.id), incoming: viewer.reqIn.includes(u.id), self,
    };
  }
  canInvite(from: UserDoc, to: UserDoc) {
    const p = privacyOf(to);
    return !to.blocked.includes(from.id) && (p.invites === 'all' || (p.invites === 'friends' && to.friends.includes(from.id)));
  }

  setCard(u: UserDoc, c: Partial<ProfileCard>) {
    const next = cardOf(u);
    if (c.bio !== undefined) {
      const bio = String(c.bio).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      if (bio.length > BIO_MAX) throw new ApiError(400, 'bio_too_long');
      if (/(https?:\/\/|www\.)/i.test(bio)) throw new ApiError(400, 'no_links');
      next.bio = bio;
    }
    if (c.title !== undefined) {
      const td = TITLES.find((x) => x.id === c.title);
      if (!td) throw new ApiError(400, 'bad_item');
      if (!titleUnlocked(td, u.level, u.progress.achievements)) throw new ApiError(403, 'not_owned');
      next.title = td.id;
    }
    if (c.role !== undefined) { if (!ROLES.includes(c.role)) throw new ApiError(400, 'bad_item'); next.role = c.role; }
    if (c.status !== undefined) { if (!STATUSES.includes(c.status)) throw new ApiError(400, 'bad_item'); next.status = c.status; }
    if (c.badge !== undefined) {
      if (c.badge !== '' && !u.progress.achievements.includes(c.badge)) throw new ApiError(403, 'not_owned');
      next.badge = c.badge;
    }
    if (c.color !== undefined) { if (!CARD_COLORS.includes(c.color)) throw new ApiError(400, 'bad_color'); next.color = c.color; }
    u.card = next;
  }
  setPrivacy(u: UserDoc, p: Partial<Privacy>) {
    const next = privacyOf(u);
    if (p.invites !== undefined) { if (!['all', 'friends', 'none'].includes(p.invites)) throw new ApiError(400, 'bad_item'); next.invites = p.invites; }
    for (const k of ['requests', 'showOnline', 'showStats'] as const) if (p[k] !== undefined) next[k] = !!p[k];
    u.privacy = next;
  }

  // ---------- profile changes
  rename(u: UserDoc, name: string) {
    name = name.trim();
    if (!this.validUsername(name)) throw new ApiError(400, 'bad_username');
    const other = this.byUsername(name);
    if (other && other.id !== u.id) throw new ApiError(409, 'username_taken');
    u.username = name; u.usernameLower = name.toLowerCase();
  }
  setRestaurant(u: UserDoc, name: string) {
    name = name.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 28) throw new ApiError(400, 'bad_restaurant_name');
    u.restaurantName = name;
  }
  setSkin(u: UserDoc, s: Partial<SkinConfig>) {
    const next = normalizeSkin(u.skin);
    const owned = new Set(u.progress.owned);
    for (const [key, cat] of [['hat', 'hat'], ['hair', 'hair'], ['face', 'face'], ['accessory', 'acc'], ['outfit', 'outfit'], ['neck', 'neck'], ['back', 'back']] as const) {
      const v = s[key];
      if (v === undefined) continue;
      if (!SHOP_BY_ID[v] || SHOP_BY_ID[v].cat !== cat) throw new ApiError(400, 'bad_item');
      if (!owned.has(v)) throw new ApiError(403, 'not_owned');
      next[key] = v;
    }
    for (const key of ['body', 'outfitColor', 'hairColor', 'eyeColor', 'hatColor', 'shoeColor'] as const) {
      const v = s[key];
      if (v === undefined) continue;
      if (!HEX_RE.test(v)) throw new ApiError(400, 'bad_color');
      next[key] = v;
    }
    for (const key of ['shape', 'mouth', 'brows', 'nose', 'pattern', 'hatHair'] as const) {
      const v = s[key];
      if (v === undefined) continue;
      if (!SKIN_OPTIONS[key].some((o) => o.id === v)) throw new ApiError(400, 'bad_option');
      next[key] = v;
    }
    if (s.size !== undefined) next.size = Math.max(0.85, Math.min(1.15, Number(s.size) || 1));
    if (s.gloves !== undefined) next.gloves = !!s.gloves;
    if (s.cheeks !== undefined) next.cheeks = !!s.cheeks;
    u.skin = next;
  }
  buy(u: UserDoc, id: string) {
    const item = SHOP_BY_ID[id];
    if (!item) throw new ApiError(404, 'no_item');
    if (u.progress.owned.includes(id)) throw new ApiError(409, 'owned');
    if (!item.coins && !item.spoons) throw new ApiError(403, 'not_for_sale');
    if (item.coins && u.coins < item.coins) throw new ApiError(402, 'not_enough_coins');
    if (item.spoons && u.spoons < item.spoons) throw new ApiError(402, 'not_enough_spoons');
    u.coins -= item.coins ?? 0;
    u.spoons -= item.spoons ?? 0;
    u.progress.owned.push(id);
    return this.checkAchievements(u);
  }
  upgrade(u: UserDoc, id: string) {
    const def = UPGRADES.find((x) => x.id === id);
    if (!def) throw new ApiError(404, 'no_upgrade');
    const lvl = u.progress.upgrades[id] ?? 0;
    if (lvl >= def.costs.length) throw new ApiError(409, 'max_level');
    const cost = def.costs[lvl];
    if (u.coins < cost) throw new ApiError(402, 'not_enough_coins');
    u.coins -= cost;
    u.progress.upgrades[id] = lvl + 1;
  }
  setDeco(u: UserDoc, slots: (string | null)[]) {
    if (!Array.isArray(slots) || slots.length !== 6) throw new ApiError(400, 'bad_slots');
    for (const s of slots) if (s !== null && (!u.progress.owned.includes(s) || SHOP_BY_ID[s]?.cat !== 'deco')) throw new ApiError(403, 'not_owned');
    u.progress.deco = slots;
  }
  setTheme(u: UserDoc, id: string) {
    if (SHOP_BY_ID[id]?.cat !== 'theme' || !u.progress.owned.includes(id)) throw new ApiError(403, 'not_owned');
    u.progress.theme = id;
  }

  // ---------- results
  applyResult(u: UserDoc, r: GameResult): RewardSummary {
    const level = LEVELS.find((l) => l.id === r.levelId);
    const fun = FUN_VARIANTS.find((f) => 'fun_' + f.id === r.levelId || f.id === r.levelId);
    if (!level && !fun) throw new ApiError(400, 'bad_level');
    const players = Math.max(1, Math.min(4, Math.floor(r.players || 1)));
    const dur = Math.max(10, Math.min(3600, r.duration || 180));
    // sanity caps against tampered single-player results
    const maxScore = dur * 14 * players;
    const score = Math.max(0, Math.min(Math.floor(r.score) || 0, maxScore));
    const clamp = (v: number, m: number) => Math.max(0, Math.min(Math.floor(v) || 0, m));
    const served = clamp(r.served, dur), failed = clamp(r.failed, dur), fires = clamp(r.fires, 200), ext = clamp(r.extinguished, 200);
    const chops = clamp(r.chops, dur * 12), thrown = clamp(r.thrown, dur * 4), bumps = clamp(r.bumps, dur * 4);

    const sum: RewardSummary = { coins: 0, xp: 0, spoons: 0, stars: 0, prevStars: 0, newBest: false, unlocked: [], achievements: [], levelUps: 0, level: u.level };
    if (level && r.mode === 'story') {
      const prev = u.progress.levels[level.id] ?? { stars: 0, best: 0 };
      const stars = starsFor(level, score, players);
      sum.stars = stars; sum.prevStars = prev.stars;
      sum.newBest = score > prev.best;
      u.progress.levels[level.id] = { stars: Math.max(prev.stars, stars), best: Math.max(prev.best, score) };
      sum.coins = Math.floor(score / 6);
      sum.xp = Math.floor(score / 3) + stars * 40 + 30;
      if (stars >= 1 && prev.stars === 0) {
        sum.coins += level.rewards?.coins ?? 0;
        sum.spoons += level.rewards?.spoons ?? 0;
        for (const un of level.rewards?.unlock ?? []) {
          if (un.startsWith('recipe_')) {
            const rid = un.slice(7);
            if (!u.progress.recipes.includes(rid)) { u.progress.recipes.push(rid); sum.unlocked.push(un); }
          } else {
            const own = rewardToOwned(un);
            if (own && !u.progress.owned.includes(own)) { u.progress.owned.push(own); sum.unlocked.push(own); }
          }
        }
        if (level.boss) u.stats.bosses++;
      }
      if (stars === 3 && prev.stars < 3) sum.spoons += 1;
    } else {
      sum.coins = Math.floor(score / 10);
      sum.xp = Math.floor(score / 5) + 20;
    }
    if (r.multiplayer) { sum.xp += 50; u.stats.mpGames++; }
    u.coins += sum.coins; u.spoons += sum.spoons;
    const lv = addXp(u.level, u.xp, sum.xp);
    u.level = lv.level; u.xp = lv.xp; sum.levelUps = lv.ups; sum.level = lv.level;
    if (lv.ups) { u.coins += 50 * lv.ups; sum.coins += 50 * lv.ups; }
    const st = u.stats;
    st.games++; st.served += served; st.failed += failed; st.fires += fires; st.extinguished += ext; st.chops += chops; st.thrown += thrown;
    st.bumps += bumps; st.coinsEarned += sum.coins; st.bestScore = Math.max(st.bestScore, score); st.playTime += dur;
    st.stars = Object.values(u.progress.levels).reduce((a, b) => a + b.stars, 0);
    sum.achievements = this.checkAchievements(u, { bestCombo: r.bestCombo, burnt: r.burnt });
    this.save(u);
    return sum;
  }

  checkAchievements(u: UserDoc, extra?: { bestCombo?: number; burnt?: number }): string[] {
    const st = u.stats;
    const have = new Set(u.progress.achievements);
    const bosses = LEVELS.filter((l) => l.boss);
    const ach = (u as any).achCounters ?? ((u as any).achCounters = { burnt: 0, combo: 0 });
    ach.burnt += extra?.burnt ?? 0;
    ach.combo = Math.max(ach.combo, extra?.bestCombo ?? 0);
    const cosmetics = u.progress.owned.filter((o) => ['hat', 'hair', 'face', 'acc', 'outfit', 'neck', 'back'].includes(SHOP_BY_ID[o]?.cat ?? '') && !SHOP_BY_ID[o]?.free).length;
    const cond: Record<string, boolean> = {
      first_serve: st.served >= 1, serve_100: st.served >= 100, firefighter: st.extinguished >= 10, pyro: ach.burnt >= 10,
      three_stars: Object.values(u.progress.levels).some((l) => l.stars >= 3),
      boss_1: bosses.some((b) => (u.progress.levels[b.id]?.stars ?? 0) > 0),
      boss_all: bosses.every((b) => (u.progress.levels[b.id]?.stars ?? 0) > 0),
      combo_8: ach.combo >= 8, thrower: st.thrown >= 25, chopper: st.chops >= 300, social: u.friends.length > 0,
      mp_first: st.mpGames > 0, rich: st.coinsEarned >= 5000, stylist: cosmetics >= 12,
    };
    const got: string[] = [];
    for (const a of ACHIEVEMENTS) {
      if (!have.has(a.id) && cond[a.id]) { u.progress.achievements.push(a.id); u.coins += a.reward; got.push(a.id); }
    }
    return got;
  }

  // ---------- social
  search(me: UserDoc, q: string): UserDoc[] {
    const l = q.trim().toLowerCase();
    if (l.length < 2) return [];
    return this.store.all<UserDoc>('users').filter((u) => u.id !== me.id && u.usernameLower.includes(l) && !u.blocked.includes(me.id)).slice(0, 20);
  }
  request(me: UserDoc, other: UserDoc) {
    if (me.id === other.id) throw new ApiError(400, 'self');
    if (me.friends.includes(other.id)) throw new ApiError(409, 'already_friends');
    if (other.blocked.includes(me.id) || me.blocked.includes(other.id)) throw new ApiError(403, 'blocked');
    if (me.reqIn.includes(other.id)) return this.respond(me, other, true);
    if (!privacyOf(other).requests) throw new ApiError(403, 'requests_off');
    if (!me.reqOut.includes(other.id)) me.reqOut.push(other.id);
    if (!other.reqIn.includes(me.id)) other.reqIn.push(me.id);
    this.save(me); this.save(other);
  }
  respond(me: UserDoc, other: UserDoc, accept: boolean) {
    me.reqIn = me.reqIn.filter((x) => x !== other.id);
    other.reqOut = other.reqOut.filter((x) => x !== me.id);
    if (accept) {
      if (!me.friends.includes(other.id)) me.friends.push(other.id);
      if (!other.friends.includes(me.id)) other.friends.push(me.id);
      this.checkAchievements(me); this.checkAchievements(other);
    }
    this.save(me); this.save(other);
  }
  unfriend(me: UserDoc, other: UserDoc) {
    me.friends = me.friends.filter((x) => x !== other.id);
    other.friends = other.friends.filter((x) => x !== me.id);
    me.reqOut = me.reqOut.filter((x) => x !== other.id);
    other.reqIn = other.reqIn.filter((x) => x !== me.id);
    this.save(me); this.save(other);
  }
  block(me: UserDoc, other: UserDoc) {
    this.unfriend(me, other);
    me.reqIn = me.reqIn.filter((x) => x !== other.id);
    other.reqOut = other.reqOut.filter((x) => x !== me.id);
    if (!me.blocked.includes(other.id)) me.blocked.push(other.id);
    this.save(me); this.save(other);
  }
  unblock(me: UserDoc, other: UserDoc) { me.blocked = me.blocked.filter((x) => x !== other.id); this.save(me); }
  report(me: UserDoc, other: UserDoc, reason: string) {
    const id = crypto.randomUUID();
    this.store.put('reports', id, { id, from: me.id, target: other.id, targetName: other.username, reason: String(reason).slice(0, 500), at: Date.now() });
  }

  /** Merge guest into a full account (keeps the guest's progress). */
  upgradeGuest(u: UserDoc, opts: { email?: string; passHash?: string; googleSub?: string; username?: string }) {
    if (!u.guest) throw new ApiError(409, 'not_guest');
    if (opts.username) this.rename(u, opts.username);
    if (opts.email) { u.email = opts.email; u.emailLower = opts.email.toLowerCase(); }
    if (opts.passHash) u.passHash = opts.passHash;
    if (opts.googleSub) { u.googleSub = opts.googleSub; this.grantGoogle(u); }
    u.guest = false;
    this.save(u);
  }
}

export const shopCount = SHOP.length;
export const paletteOk = (c: string) => PALETTE.includes(c) || HEX_RE.test(c);
