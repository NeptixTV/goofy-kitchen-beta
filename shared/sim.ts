// The authoritative kitchen simulation. Runs in the browser for single player and on the
// server for multiplayer rooms. Contains no rendering code.
import { CHAOS, COMPONENTS, DEFAULT_MODS, INGREDIENTS, RECIPES, ingKey, matchRecipe, recipePoints } from './content';
import { buildMap, type GameMap } from './layout';
import type {
  ChaosState, Ing, InputState, Item, ItemLoc, LevelDef, ModifierSet, Order, PlayerState, SimConfig, SimEvent,
  SimSnapshot, SimStats, Tile, WorkKind,
} from './types';

export const PLAYER_R = 0.32;
export const COUNTER_H = 0.92;
export const WALK_SPEED = 4.3;
export const DASH_SPEED = 11;
export const DASH_TIME = 0.2;
export const REACH = 0.72;
export const POINTER_REACH = 1.05;
export const MAX_FLOOR_ITEMS = 30;

export class Rng {
  private s: number;
  constructor(seed = Date.now()) { this.s = seed >>> 0; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(n: number) { return Math.floor(this.next() * n); }
  pick<T>(a: T[]): T { return a[this.int(a.length)]; }
}

export function effectiveFriction(mods: ModifierSet, chaos: ChaosState | null): number {
  return chaos?.id === 'slippery' ? Math.min(mods.friction, 0.14) : mods.friction;
}

/** Movement + tile collision shared by the simulation and client-side prediction. */
export function stepMovement(
  p: { x: number; z: number; vx: number; vz: number; ry: number; dash: number; stun: number },
  inp: InputState, dt: number, mods: ModifierSet, friction: number, solidAt: (x: number, z: number) => boolean,
) {
  let mx = inp.mx, mz = inp.mz;
  if (mods.reverse) { mx = -mx; mz = -mz; }
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const speed = WALK_SPEED * mods.moveMul;
  if (p.dash > 0) {
    p.vx = Math.sin(p.ry) * DASH_SPEED * mods.moveMul;
    p.vz = Math.cos(p.ry) * DASH_SPEED * mods.moveMul;
  } else if (p.stun > 0) {
    const k = Math.min(1, 4 * dt);
    p.vx -= p.vx * k; p.vz -= p.vz * k;
  } else {
    const accel = Math.min(1, 16 * friction * dt);
    p.vx += (mx * speed - p.vx) * accel;
    p.vz += (mz * speed - p.vz) * accel;
  }
  const aim = inp.aim != null && Number.isFinite(inp.aim) ? inp.aim : null;
  if ((aim != null || len > 0.15) && p.stun <= 0 && p.dash <= 0) {
    const target = aim ?? Math.atan2(mx, mz);
    let d = target - p.ry;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    p.ry += d * Math.min(1, (aim != null ? 22 : 16) * dt);
  }
  const r = PLAYER_R * mods.scale;
  p.x += p.vx * dt;
  collide(p, r, solidAt);
  p.z += p.vz * dt;
  collide(p, r, solidAt);
}

function collide(p: { x: number; z: number; vx: number; vz: number }, r: number, solidAt: (x: number, z: number) => boolean) {
  for (let iter = 0; iter < 2; iter++) {
    const cx0 = Math.round(p.x), cz0 = Math.round(p.z);
    for (let ix = cx0 - 1; ix <= cx0 + 1; ix++) {
      for (let iz = cz0 - 1; iz <= cz0 + 1; iz++) {
        if (!solidAt(ix, iz)) continue;
        const qx = Math.max(ix - 0.5, Math.min(p.x, ix + 0.5));
        const qz = Math.max(iz - 0.5, Math.min(p.z, iz + 0.5));
        const dx = p.x - qx, dz = p.z - qz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          p.x += (dx / d) * (r - d);
          p.z += (dz / d) * (r - d);
          if (Math.abs(dx) > Math.abs(dz)) p.vx *= 0.2; else p.vz *= 0.2;
        } else {
          const ox = p.x - ix, oz = p.z - iz;
          if (Math.abs(ox) > Math.abs(oz)) p.x = ix + Math.sign(ox || 1) * (0.5 + r);
          else p.z = iz + Math.sign(oz || 1) * (0.5 + r);
        }
      }
    }
  }
}

/** Base points multiplier per dish rating (1, 2, 3 stars). */
export const STAR_PAY = [0.6, 0.8, 1];
/** Points for handing a guest the wrong dish (they eat it, but they are not happy). */
export const WRONG_DISH_PTS = 5;
/** Stir meter: gain per stir amount (a full circle ≈ 1.2) and decay per second. */
export const STIR_GAIN = 0.16;
export const STIR_DECAY = 0.07;

/**
 * Rates a delivered dish from 1 to 3 stars. Every dish starts with 3 stars and loses one for
 * food that touched the floor, one for food left on the heat too long, and one for a guest
 * who waited until the last third of their patience.
 */
export function rateDish(parts: Ing[], patienceLeft: number): { stars: 1 | 2 | 3; why: string[] } {
  const why: string[] = [];
  if (parts.some((c) => c.f)) why.push('floor');
  if (parts.some((c) => c.o)) why.push('overdone');
  if (patienceLeft < 0.3) why.push('slow');
  return { stars: Math.max(1, 3 - why.length) as 1 | 2 | 3, why };
}

/** Ingredients and plates can be thrown; hot pots/pans and the extinguisher cannot. */
export function canThrow(it: Item | undefined): boolean { return it?.k === 'ing' || it?.k === 'plate'; }

/** Launch values of a throw (used by the sim and by the client's aim preview). */
export function throwLaunch(power: number) {
  const pw = Math.max(0.5, Math.min(1.6, power));
  return { speed: 7.6 * pw, vy: 2.4 * (0.6 + 0.4 * pw), y: 1.05 };
}

const HEAT = new Set(['stove', 'fryer', 'oven']);
const FLAMMABLE = new Set(['counter', 'board', 'stove', 'fryer', 'oven', 'plates', 'crate', 'trash', 'register']);

export class KitchenSim {
  level: LevelDef;
  mods: ModifierSet;
  map: GameMap;
  tiles: Tile[];
  w: number; h: number;
  items = new Map<number, Item>();
  players: PlayerState[] = [];
  inputs = new Map<string, InputState>();
  orders: Order[] = [];
  events: SimEvent[] = [];
  time = 0; timeLeft: number; score = 0; tick = 0;
  ended = false; paused = false;
  chaos: ChaosState | null = null;
  stats: SimStats = { served: 0, failed: 0, wrong: 0, burnt: 0, fires: 0, extinguished: 0, chops: 0, thrown: 0, bumps: 0, tips: 0, combo: 0, bestCombo: 0, rated: [0, 0, 0] };
  clientMovement: boolean;
  private rng: Rng;
  private nextId = 1;
  private nextOrderId = 1;
  private orderTimer = 2;
  private orderCount = 0;
  private chaosTimer: number;
  private lastChaos = '';
  private fireTimers = new Map<number, number>();
  private sprayCool = new Map<number, number>();
  private returns: { t: number; zone: number }[] = [];
  private warned = new Set<number>();
  private lastPose = new Map<string, { x: number; z: number; t: number }>();
  private fireSpawn = 1;

  constructor(cfg: SimConfig) {
    this.level = cfg.level;
    this.mods = { ...DEFAULT_MODS, ...(cfg.mods ?? {}) };
    this.rng = new Rng(cfg.seed ?? Math.floor(Math.random() * 1e9));
    this.clientMovement = !!cfg.clientMovement;
    const n = Math.max(1, cfg.players.length);
    this.map = buildMap(this.level, n);
    this.tiles = this.map.tiles;
    this.w = this.map.w; this.h = this.map.h;
    this.timeLeft = this.level.duration > 0 ? this.level.duration : -1;
    this.chaosTimer = this.level.chaosEvery ?? 40;
    // initial equipment
    for (const [x, z] of this.map.pots) this.spawn({ k: 'pot', c: [], p: 0, b: 0 }, { k: 'tile', x, z });
    for (const [x, z] of this.map.pans) this.spawn({ k: 'pan', c: [], p: 0, b: 0 }, { k: 'tile', x, z });
    for (const e of this.map.extinguishers) {
      if (e.slot >= n && this.level.shared) continue;
      this.spawn({ k: 'ext', p: 0, b: 0, home: [e.x, e.z], owner: e.slot, idle: 0 }, { k: 'tile', x: e.x, z: e.z });
    }
    const platesStart = this.level.dishes ? 2 + n : 99;
    this.tiles.forEach((t) => { if (t.t === 'plates') t.plates = platesStart; });
    cfg.players.forEach((pl, i) => {
      const sp = this.map.spawns[i % this.map.spawns.length];
      const off = Math.floor(i / this.map.spawns.length) * 0.6;
      this.players.push({
        id: pl.id, slot: i, name: pl.name, skin: pl.skin, x: sp[0] + off, z: sp[1], ry: Math.PI, vx: 0, vz: 0,
        held: null, dash: 0, dashCd: 0, stun: 0, work: null, workT: 0, spraying: false, connected: true, emote: 0,
      });
      this.inputs.set(pl.id, { mx: 0, mz: 0, dash: false });
    });
    if (this.level.goal === 'fires') this.orderTimer = 1e9;
  }

  // ------------------------------------------------------------ helpers
  tile(x: number, z: number): Tile | undefined {
    if (x < 0 || z < 0 || x >= this.w || z >= this.h) return undefined;
    return this.tiles[z * this.w + x];
  }
  solidAt = (x: number, z: number) => { const t = this.tile(x, z); return !t || t.t !== 'floor'; };
  player(id: string) { return this.players.find((p) => p.id === id); }
  friction() { return effectiveFriction(this.mods, this.chaos); }

  private spawn(props: Omit<Item, 'id' | 'loc'>, loc: ItemLoc): Item {
    const it: Item = { ...props, id: this.nextId++, loc } as Item;
    this.items.set(it.id, it);
    this.attach(it);
    return it;
  }
  private attach(it: Item) {
    const l = it.loc;
    if (l.k === 'tile') { const t = this.tile(l.x, l.z); if (t) t.item = it.id; }
    else if (l.k === 'held') { const p = this.player(l.pid); if (p) p.held = it.id; }
  }
  private detach(it: Item) {
    const l = it.loc;
    if (l.k === 'tile') { const t = this.tile(l.x, l.z); if (t && t.item === it.id) t.item = undefined; }
    else if (l.k === 'held') { const p = this.player(l.pid); if (p && p.held === it.id) p.held = null; }
  }
  private move(it: Item, loc: ItemLoc) {
    this.detach(it); it.loc = loc; this.attach(it);
    if (loc.k === 'floor') this.soil(it);
  }
  /** Food that touches the floor stays edible but is marked: the dish gets a worse rating. */
  private soil(it: Item) {
    if (it.ing) it.ing.f = 1;
    if (it.c) for (const c of it.c) c.f = 1;
  }
  private remove(it: Item) { this.detach(it); this.items.delete(it.id); }
  private emit(e: SimEvent) { this.events.push(e); }
  drainEvents(): SimEvent[] { const e = this.events; this.events = []; return e; }

  private tileItem(t: Tile | undefined): Item | undefined { return t?.item != null ? this.items.get(t.item) : undefined; }

  /** Picks the interactable tile in front of a player (or validates an explicit pointer target). */
  findTarget(p: PlayerState, target?: [number, number]): [number, number] | null {
    if (target) {
      const [tx, tz] = target;
      const t = this.tile(tx, tz);
      if (!t || t.t === 'floor' || t.t === 'void') return null;
      return this.distToTile(p, tx, tz) <= POINTER_REACH ? [tx, tz] : null;
    }
    const fx = Math.sin(p.ry), fz = Math.cos(p.ry);
    let best: [number, number] | null = null, bestScore = -1e9;
    const cx = Math.round(p.x), cz = Math.round(p.z);
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const t = this.tile(ix, iz);
      if (!t || t.t === 'floor' || t.t === 'void') continue;
      const d = this.distToTile(p, ix, iz);
      if (d > REACH * this.mods.scale + 0.1) continue;
      let dx = ix - p.x, dz = iz - p.z;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const dot = dx * fx + dz * fz;
      if (dot < 0.25) continue;
      const score = dot * 2 - d * 1.5;
      if (score > bestScore) { bestScore = score; best = [ix, iz]; }
    }
    return best;
  }
  private distToTile(p: { x: number; z: number }, ix: number, iz: number) {
    const qx = Math.max(ix - 0.5, Math.min(p.x, ix + 0.5));
    const qz = Math.max(iz - 0.5, Math.min(p.z, iz + 0.5));
    return Math.hypot(p.x - qx, p.z - qz);
  }
  private frontPoint(p: PlayerState, dist = 0.6) { return [p.x + Math.sin(p.ry) * dist, p.z + Math.cos(p.ry) * dist]; }
  private floorItemNear(x: number, z: number, r = 0.65): Item | undefined {
    let best: Item | undefined, bd = r;
    for (const it of this.items.values()) {
      if (it.loc.k !== 'floor') continue;
      const d = Math.hypot(it.loc.x - x, it.loc.z - z);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  // ------------------------------------------------------------ rules
  private canBoard(ing: Ing) { return ing.s === 'raw' && !!INGREDIENTS[ing.t]?.chop; }
  private plateAccepts(plate: Item, ing: Ing) {
    if ((plate.c?.length ?? 0) >= 9) return false;
    if (ing.s === 'burnt') return false;
    return COMPONENTS.has(ingKey(ing));
  }
  private potAccepts(pot: Item, ing: Ing) {
    const c = pot.c!;
    if (c.some((x) => x.s === 'burnt') || c.length >= 3) return false;
    const def = INGREDIENTS[ing.t];
    if (def?.pot === 'soup' && ing.s === 'chopped') return !c.some((x) => INGREDIENTS[x.t]?.pot === 'boil');
    if (def?.pot === 'boil' && ing.s === 'raw') return c.length === 0;
    return false;
  }
  private panAccepts(pan: Item, ing: Ing) {
    if (pan.c!.length > 0) return false;
    const def = INGREDIENTS[ing.t];
    return !!def?.pan && ((ing.t === 'meat' && ing.s === 'chopped') || (ing.t === 'egg' && ing.s === 'raw'));
  }
  private containerAccepts(cont: Item, ing: Ing) {
    if (cont.k === 'plate') return this.plateAccepts(cont, ing);
    if (cont.k === 'pot') return this.potAccepts(cont, ing);
    if (cont.k === 'pan') return this.panAccepts(cont, ing);
    return false;
  }
  private addToContainer(cont: Item, ing: Ing) {
    const n = cont.c!.length;
    cont.c!.push({ ...ing });
    if (cont.k !== 'plate') { cont.p = n > 0 ? (cont.p * n) / (n + 1) : 0; cont.b = 0; this.warned.delete(cont.id); }
  }
  /** Product a cooked pot/pan pours onto a plate. */
  private product(cont: Item): Ing | null {
    const c = cont.c!;
    if (!c.length || cont.p < 1 || c.some((x) => x.s === 'burnt')) return null;
    let out: Ing;
    if (cont.k === 'pan') out = { t: c[0].t, s: 'cooked' };
    else if (c.length === 1 && INGREDIENTS[c[0].t]?.pot === 'boil') out = { t: c[0].t, s: 'cooked' };
    else if (c.length === 3 && c.every((x) => x.t === c[0].t)) out = { t: `soup_${c[0].t}`, s: 'cooked' };
    else out = { t: 'soup_mixed', s: 'cooked' };
    if (c.some((x) => x.f)) out.f = 1;
    if (c.some((x) => x.o)) out.o = 1;
    return out;
  }
  private pour(cont: Item, plate: Item): boolean {
    const prod = this.product(cont);
    if (!prod || !this.plateAccepts(plate, prod) && prod.t !== 'soup_mixed') return false;
    if ((plate.c?.length ?? 0) >= 9) return false;
    plate.c!.push(prod);
    cont.c = []; cont.p = 0; cont.b = 0; cont.st = 0; this.warned.delete(cont.id);
    return true;
  }
  private canPlaceOn(it: Item, t: Tile): boolean {
    switch (t.t) {
      case 'counter': case 'register': return true;
      case 'board': return it.k === 'ing';
      case 'stove': return it.k === 'pot' || it.k === 'pan';
      case 'fryer': return it.k === 'ing' && !!INGREDIENTS[it.ing!.t]?.fry && it.ing!.s === 'chopped';
      case 'oven': return it.k === 'ing' && !!INGREDIENTS[it.ing!.t]?.bake && it.ing!.s === 'raw';
      default: return false;
    }
  }

  // ------------------------------------------------------------ actions
  interact(pid: string, target?: [number, number]) {
    const p = this.player(pid);
    if (!p || this.ended || this.paused || p.stun > 0) return;
    const held = p.held != null ? this.items.get(p.held) : undefined;
    const tgt = this.findTarget(p, target);
    const [fx, fz] = this.frontPoint(p);
    // floor pickup: anything lying on the floor can be picked up again
    const fi = this.floorItemNear(fx, fz) ?? this.floorItemNear(p.x, p.z, 0.5);
    const fl = fi?.loc as { x: number; z: number } | undefined;
    const floorFirst = fi && fl && (!tgt || Math.hypot(fl.x - p.x, fl.z - p.z) < 0.8);
    if (!held) {
      if (floorFirst) {
        this.move(fi!, { k: 'held', pid }); fi!.idle = 0;
        this.emit({ e: 'pickup', x: p.x, z: p.z, pid });
        return;
      }
    } else if (floorFirst && held.c && fi!.k === 'ing' && this.containerAccepts(held, fi!.ing!)) {
      // scoop a floor ingredient straight onto the held plate / into the pot
      this.addToContainer(held, fi!.ing!); this.remove(fi!);
      this.emit({ e: 'place', x: p.x, z: p.z, pid });
      return;
    } else if (!tgt) {
      // drop onto the floor in front
      if (!this.solidAt(Math.round(fx), Math.round(fz))) {
        this.move(held, { k: 'floor', x: fx, z: fz });
        held.idle = 0;
        this.emit({ e: 'drop', x: fx, z: fz, pid });
      }
      return;
    }
    if (!tgt) return;
    const [tx, tz] = tgt;
    const t = this.tile(tx, tz)!;
    if (t.fire) { this.emit({ e: 'reject', x: tx, z: tz, pid }); return; }
    const ti = this.tileItem(t);
    const ev = (e: SimEvent['e'], d?: any) => this.emit({ e, x: tx, z: tz, pid, d });

    switch (t.t) {
      case 'crate': {
        let type = t.crate!;
        if (this.chaos?.id === 'mixup' && this.rng.next() < 0.4) {
          const all = [...new Set(this.tiles.filter((x) => x.crate).map((x) => x.crate!))];
          type = this.rng.pick(all.length > 1 ? all.filter((a) => a !== t.crate) : all);
        }
        const ing: Ing = { t: type, s: 'raw' };
        if (!held) { this.spawn({ k: 'ing', ing, p: 0, b: 0 }, { k: 'held', pid }); ev('pickup', { crate: type }); }
        else if (held.c && this.containerAccepts(held, ing)) { this.addToContainer(held, ing); ev('place'); }
        else ev('reject');
        return;
      }
      case 'plates': {
        if (!held && (t.plates ?? 0) > 0) {
          if (this.level.dishes) t.plates!--;
          this.spawn({ k: 'plate', c: [], p: 0, b: 0 }, { k: 'held', pid }); ev('pickup', { plate: 1 });
        } else if (held?.k === 'plate' && held.c!.length === 0) {
          if (this.level.dishes) t.plates = (t.plates ?? 0) + 1;
          this.remove(held); ev('place');
        } else if (held?.k === 'ing' && (t.plates ?? 0) > 0 && this.plateAccepts({ c: [] } as unknown as Item, held.ing!)) {
          // put ingredient onto a fresh plate from the stack
          if (this.level.dishes) t.plates!--;
          const plate = this.spawn({ k: 'plate', c: [], p: 0, b: 0 }, { k: 'held', pid });
          plate.c!.push(held.ing!); this.remove(held); p.held = plate.id; ev('place');
        }
        return;
      }
      case 'trash': {
        if (!held) return;
        if (held.k === 'ing') { this.remove(held); ev('trash'); }
        else if (held.c && held.c.length) { held.c = []; held.p = 0; held.b = 0; this.warned.delete(held.id); ev('trash'); }
        return;
      }
      case 'deliver': {
        if (held?.k === 'plate' && held.c!.length) this.deliver(p, held, tx, tz);
        else if (held?.k === 'ing' && this.level.recipes.some((r) => RECIPES[r]?.mini)) this.deliver(p, held, tx, tz);
        else if (held) ev('reject');
        return;
      }
      case 'register': {
        const o = this.orders.find((x) => !x.taken);
        if (o && !held) { o.taken = true; o.time = o.total; ev('take', { recipe: o.recipe }); return; }
        break;
      }
      case 'return': {
        if (!held && ti) { this.move(ti, { k: 'held', pid }); ev('pickup'); }
        else if (held?.k === 'dirty' && ti?.k === 'dirty') { ti.n = (ti.n ?? 1) + (held.n ?? 1); this.remove(held); ev('place'); }
        return;
      }
      case 'sink': {
        if (held?.k === 'dirty') {
          if (!ti) { this.move(held, { k: 'tile', x: tx, z: tz }); ev('place'); }
          else if (ti.k === 'dirty') { ti.n = (ti.n ?? 1) + (held.n ?? 1); this.remove(held); ev('place'); }
        } else if (!held && ti) { this.move(ti, { k: 'held', pid }); ev('pickup'); }
        return;
      }
    }
    // generic surfaces: counter, board, stove, fryer, oven, register
    if (!held) {
      if (ti) { this.move(ti, { k: 'held', pid }); ti.idle = 0; ev('pickup'); }
      return;
    }
    if (!ti) {
      if (this.canPlaceOn(held, t)) {
        this.move(held, { k: 'tile', x: tx, z: tz });
        ev(t.t === 'stove' || t.t === 'fryer' ? 'sizzle' : 'place');
      } else ev('reject');
      return;
    }
    // combine
    if (held.k === 'ing' && ti.c && this.containerAccepts(ti, held.ing!)) {
      this.addToContainer(ti, held.ing!); this.remove(held); ev(ti.k === 'plate' ? 'place' : 'sizzle'); return;
    }
    if (held.c && ti.k === 'ing' && this.containerAccepts(held, ti.ing!)) {
      this.addToContainer(held, ti.ing!); this.remove(ti); ev('place'); return;
    }
    if (held.k === 'plate' && (ti.k === 'pot' || ti.k === 'pan') && this.pour(ti, held)) { ev('pour'); return; }
    if ((held.k === 'pot' || held.k === 'pan') && ti.k === 'plate' && this.pour(held, ti)) { ev('pour'); return; }
    if ((held.k === 'pot' || held.k === 'pan') && (ti.k === 'pot' || ti.k === 'pan') && held.c!.length && !ti.c!.length && ti.k === held.k) {
      ti.c = held.c; ti.p = held.p; ti.b = held.b; held.c = []; held.p = 0; held.b = 0; ev('pour'); return;
    }
    ev('reject');
  }

  /**
   * Hands a dish to a guest. A plate with anything on it is always accepted: the guest whose order
   * matches gets it; otherwise the guest whose order is closest gets the wrong food, rates it with
   * 1 star, pays almost nothing and leaves disgusted.
   */
  private deliver(p: PlayerState, it: Item, x: number, z: number) {
    const ings = it.k === 'plate' ? it.c! : [it.ing!];
    const parts = ings.map(ingKey);
    const cur = (o: Order) => (o.courses ? o.courses[o.course ?? 0] : o.recipe);
    const waiting = this.orders.filter((o) => o.taken);
    let order = waiting.find((o) => matchRecipe(parts, cur(o)));
    const exact = !!order;
    if (!order && it.k === 'plate' && waiting.length) {
      const overlap = (o: Order) => {
        const want = [...(RECIPES[cur(o)]?.parts ?? [])];
        let n = 0;
        for (const q of parts) { const i = want.indexOf(q); if (i >= 0) { n++; want.splice(i, 1); } }
        return n * 2 - want.length;
      };
      order = [...waiting].sort((a, b) => overlap(b) - overlap(a) || a.time - b.time)[0];
    }
    if (!order) { this.stats.wrong++; this.emit({ e: 'wrong', x, z, pid: p.id }); return; }
    const recipe = cur(order);
    const rating = exact ? rateDish(ings, order.time / order.total) : { stars: 1 as const, why: ['wrong'] };
    let pts = recipePoints(recipe);
    if (RECIPES[recipe].boss) pts = Math.round(pts * 1.2);
    pts = exact ? Math.round(pts * STAR_PAY[rating.stars - 1]) : WRONG_DISH_PTS;
    this.stats.rated[rating.stars - 1]++;
    this.remove(it);
    if (it.k === 'plate' && this.level.dishes) this.returns.push({ t: 7, zone: this.tile(x, z)?.zone ?? 0 });
    if (!exact) {
      // wrong food: the guest takes it, pulls a face and leaves
      this.stats.wrong++; this.stats.combo = 0;
      this.score += pts;
      this.orders = this.orders.filter((o) => o !== order);
      this.emit({ e: 'serve', x, z, pid: p.id, d: { pts, tip: 0, recipe, combo: 0, order: order.id, finished: true, stars: 1, why: rating.why, wrong: true } });
      return;
    }
    let finished = true;
    if (order.courses) {
      order.course = (order.course ?? 0) + 1;
      if (order.course < order.courses.length) {
        finished = false;
        order.time = Math.min(order.total, order.time + order.total * 0.25);
        this.emit({ e: 'course', x, z, pid: p.id, d: { course: order.course } });
      } else pts += 120;
    }
    const tip = Math.round(pts * 0.6 * Math.max(0, order.time / order.total) * this.mods.tipMul * (rating.stars / 3));
    this.stats.combo++;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.stats.combo);
    const mul = 1 + Math.min(this.stats.combo - 1, 10) * 0.05;
    const total = Math.round((pts + tip) * mul);
    this.score += total;
    this.stats.tips += tip;
    if (finished) { this.stats.served++; this.orders = this.orders.filter((o) => o !== order); }
    p.emote = 1.2;
    this.emit({ e: 'serve', x, z, pid: p.id, d: { pts: total, tip, recipe, combo: this.stats.combo, order: order.id, finished, stars: rating.stars, why: rating.why } });
  }

  work(pid: string, kind: WorkKind, amount = 1, target?: [number, number]) {
    const p = this.player(pid);
    if (!p || this.ended || this.paused || p.stun > 0 || p.held != null) return;
    amount = Math.max(0, Math.min(amount, 3));
    const tgt = this.findTarget(p, target);
    if (!tgt) return;
    const [tx, tz] = tgt;
    const t = this.tile(tx, tz)!;
    if (t.fire) return;
    const it = this.tileItem(t);
    if (!it) return;
    const ev = (e: SimEvent['e'], d?: any) => this.emit({ e, x: tx, z: tz, pid, d });
    if (kind === 'chop' && t.t === 'board' && it.k === 'ing' && this.canBoard(it.ing!)) {
      const n = Math.max(2, this.mods.chopCount);
      it.p += amount / n;
      p.work = 'chop'; p.workT = 0.35;
      this.stats.chops += amount;
      if (it.p >= 0.999) { it.ing!.s = 'chopped'; it.p = 0; ev('chopdone', { t: it.ing!.t }); }
      else ev('chop', { p: it.p });
      return;
    }
    if (kind === 'stir' && t.t === 'stove' && it.k === 'pot' && it.c!.length && !it.c!.some((x) => x.s === 'burnt')) {
      it.st = Math.min(1, (it.st ?? 0) + STIR_GAIN * amount);
      if (it.p < 1) it.p = Math.min(0.999, it.p + 0.03 * amount);
      else it.b = Math.max(-0.4, it.b - 0.3 * amount);
      p.work = 'stir'; p.workT = 0.4;
      ev('stir', { p: it.p });
      return;
    }
    if (kind === 'toss' && t.t === 'stove' && it.k === 'pan' && it.c!.length && it.c![0].s !== 'burnt') {
      if (it.p < 1) it.p = Math.min(1, it.p + 0.1 * amount);
      else it.b = Math.max(-0.4, it.b - 0.4 * amount);
      p.work = 'toss'; p.workT = 0.45;
      ev('toss', { p: it.p });
      return;
    }
    if (kind === 'wash' && t.t === 'sink' && it.k === 'dirty') {
      it.p += 0.22 * amount;
      p.work = 'wash'; p.workT = 0.4;
      if (it.p >= 1) {
        it.p = 0; it.n = (it.n ?? 1) - 1;
        const stack = this.nearestPlates(tx, tz);
        if (stack) stack.plates = (stack.plates ?? 0) + 1;
        ev('washdone');
        if (it.n <= 0) this.remove(it);
      } else ev('wash', { p: it.p });
    }
  }
  /** Context-sensitive "action" (keyboard hold / tap): chooses chop, stir, toss or wash. */
  action(pid: string, amount = 1, target?: [number, number]) {
    const p = this.player(pid);
    if (!p) return;
    const tgt = this.findTarget(p, target);
    if (!tgt) return;
    const t = this.tile(tgt[0], tgt[1])!;
    const it = this.tileItem(t);
    if (!it) return;
    const kind: WorkKind | null = t.t === 'board' ? 'chop' : t.t === 'sink' ? 'wash' : it.k === 'pot' ? 'stir' : it.k === 'pan' ? 'toss' : null;
    if (kind) this.work(pid, kind, amount, target);
  }
  private nearestPlates(x: number, z: number): Tile | undefined {
    let best: Tile | undefined, bd = 1e9;
    this.tiles.forEach((t, i) => {
      if (t.t !== 'plates') return;
      const d = Math.hypot((i % this.w) - x, Math.floor(i / this.w) - z);
      if (d < bd) { bd = d; best = t; }
    });
    return best;
  }

  /** Throws the held ingredient or plate. power 0.5 (short lob) .. 1.6 (charged long throw), 1 = quick tap. */
  throwItem(pid: string, power = 1) {
    const p = this.player(pid);
    if (!p || p.held == null || this.ended || this.paused || p.stun > 0) return;
    const it = this.items.get(p.held)!;
    if (!canThrow(it)) { this.emit({ e: 'reject', x: p.x, z: p.z, pid }); return; }
    const { speed: sp, vy, y } = throwLaunch(Number.isFinite(power) ? power : 1);
    const sx = Math.sin(p.ry), sz = Math.cos(p.ry);
    this.move(it, { k: 'air', x: p.x + sx * 0.4, y: y * this.mods.scale, z: p.z + sz * 0.4, vx: sx * sp + p.vx * 0.3, vy, vz: sz * sp + p.vz * 0.3, by: pid });
    it.idle = 0;
    this.stats.thrown++;
    p.work = 'throw'; p.workT = 0.3;
    this.emit({ e: 'throw', x: p.x, z: p.z, pid });
  }

  /** Lets the held item fall onto the floor in front (G key). Food that falls gets the floor mark. */
  drop(pid: string) {
    const p = this.player(pid);
    if (!p || p.held == null || this.ended || this.paused || p.stun > 0) return;
    const it = this.items.get(p.held)!;
    for (const d of [0.6, 0.35, 0]) {
      const [fx, fz] = this.frontPoint(p, d);
      if (this.solidAt(Math.round(fx), Math.round(fz))) continue;
      this.move(it, { k: 'floor', x: fx, z: fz });
      it.idle = 0;
      this.emit({ e: 'drop', x: fx, z: fz, pid });
      return;
    }
    this.emit({ e: 'reject', x: p.x, z: p.z, pid });
  }

  setSpray(pid: string, on: boolean) {
    const p = this.player(pid);
    if (!p) return;
    const it = p.held != null ? this.items.get(p.held) : undefined;
    p.spraying = on && it?.k === 'ext';
  }

  dash(pid: string) {
    const p = this.player(pid);
    if (!p || p.dashCd > 0 || p.stun > 0) return;
    p.dash = DASH_TIME; p.dashCd = 0.9;
    this.emit({ e: 'dash', x: p.x, z: p.z, pid });
  }

  setInput(pid: string, inp: InputState) {
    const prev = this.inputs.get(pid);
    this.inputs.set(pid, inp);
    if (inp.dash && !prev?.dash) this.dash(pid);
  }

  /** Multiplayer: client-reported pose, validated against speed and walls. Returns false if rejected. */
  setPose(pid: string, x: number, z: number, ry: number): boolean {
    const p = this.player(pid);
    if (!p || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(ry)) return false;
    const last = this.lastPose.get(pid) ?? { x: p.x, z: p.z, t: this.time - 0.05 };
    const dt = Math.max(0.03, this.time - last.t);
    const maxD = (DASH_SPEED * this.mods.moveMul) * dt * 1.5 + 0.6;
    const d = Math.hypot(x - p.x, z - p.z);
    const inside = this.solidAt(Math.round(x), Math.round(z)) && this.distToTile({ x, z }, Math.round(x), Math.round(z)) < 0.01;
    if (d > maxD || inside) {
      this.emit({ e: 'reject', pid, d: { pose: [p.x, p.z] } });
      return false;
    }
    p.vx = (x - p.x) / dt; p.vz = (z - p.z) / dt;
    p.x = x; p.z = z; p.ry = ry;
    this.lastPose.set(pid, { x, z, t: this.time });
    return true;
  }

  setConnected(pid: string, on: boolean) {
    const p = this.player(pid);
    if (!p) return;
    p.connected = on;
    if (!on) { p.spraying = false; this.inputs.set(pid, { mx: 0, mz: 0, dash: false }); }
  }

  // ------------------------------------------------------------ simulation step
  step(dt: number) {
    if (this.ended || this.paused) return;
    this.tick++;
    this.time += dt;
    if (this.timeLeft > 0) {
      const before = this.timeLeft;
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (before > 30 && this.timeLeft <= 30) this.emit({ e: 'warn', d: { time: 30 } });
      if (this.timeLeft <= 0) { this.ended = true; this.emit({ e: 'end' }); return; }
    }
    const fr = this.friction();
    for (const p of this.players) {
      if (!this.clientMovement) stepMovement(p, this.inputs.get(p.id) ?? { mx: 0, mz: 0, dash: false }, dt, this.mods, fr, this.solidAt);
      p.dash = Math.max(0, p.dash - dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.emote = Math.max(0, p.emote - dt);
      if (p.workT > 0) { p.workT -= dt; if (p.workT <= 0) p.work = null; }
      if (p.spraying && (p.held == null || this.items.get(p.held)?.k !== 'ext')) p.spraying = false;
    }
    this.stepPlayerContacts();
    this.stepCooking(dt);
    this.stepFire(dt);
    this.stepAir(dt);
    this.stepLoose(dt);
    this.stepOrders(dt);
    this.stepChaos(dt);
    for (const r of this.returns) {
      // a guest walks the plate back to the return hatch, arriving when it lands there
      if (r.t > 3 && r.t - dt <= 3) {
        const spot = this.returnTile(r.zone);
        if (spot) this.emit({ e: 'dishback', x: spot[0], z: spot[1] });
      }
      r.t -= dt;
    }
    for (const r of this.returns.filter((x) => x.t <= 0)) this.returnPlate(r.zone);
    this.returns = this.returns.filter((x) => x.t > 0);
  }

  private stepPlayerContacts() {
    const r = PLAYER_R * this.mods.scale * 2;
    for (let i = 0; i < this.players.length; i++) for (let j = i + 1; j < this.players.length; j++) {
      const a = this.players[i], b = this.players[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= r || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d;
      for (const [att, vic, s] of [[a, b, 1], [b, a, -1]] as [PlayerState, PlayerState, number][]) {
        if (att.dash > 0 && vic.stun <= 0) {
          vic.stun = 0.35;
          const ix = nx * s * 7.5, iz = nz * s * 7.5;
          if (!this.clientMovement) { vic.vx = ix; vic.vz = iz; }
          att.dash = 0;
          this.stats.bumps++;
          this.emit({ e: 'bump', x: vic.x, z: vic.z, pid: vic.id, d: { vx: ix, vz: iz, by: att.id } });
        }
      }
      if (!this.clientMovement) {
        const push = (r - d) / 2;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      }
    }
  }

  private stepCooking(dt: number) {
    const cs = this.mods.cookSpeed;
    this.tiles.forEach((t, idx) => {
      if (!HEAT.has(t.t) || t.item == null) return;
      const it = this.items.get(t.item)!;
      const x = idx % this.w, z = Math.floor(idx / this.w);
      let rate = 0;
      let burnt = false;
      if (t.t === 'stove' && (it.k === 'pot' || it.k === 'pan') && it.c!.length) {
        burnt = it.c!.some((c) => c.s === 'burnt');
        rate = it.k === 'pot' ? (INGREDIENTS[it.c![0].t]?.pot === 'boil' ? 1 / 9 : 1 / 10) : 1 / 7;
      } else if (t.t === 'fryer' && it.k === 'ing' && INGREDIENTS[it.ing!.t]?.fry && (it.ing!.s === 'chopped' || it.ing!.s === 'cooked')) {
        rate = 1 / 8;
      } else if (t.t === 'oven' && it.k === 'ing' && INGREDIENTS[it.ing!.t]?.bake && (it.ing!.s === 'raw' || it.ing!.s === 'cooked')) {
        rate = 1 / 11;
      } else if (it.k === 'ing' && it.ing!.s === 'cooked') {
        rate = 1 / 8;
      }
      if (!rate || burnt) return;
      // pots: the stir meter drives the heat. Unstirred soup cooks slowly and catches quickly.
      let burnK = 1;
      if (it.k === 'pot') {
        const st = it.st ?? 0;
        rate *= 0.35 + 0.95 * st;
        burnK = 1.25 - 0.85 * st;
        it.st = Math.max(0, st - STIR_DECAY * dt);
      }
      if (it.k === 'ing' && it.ing!.s === 'cooked' && it.p < 1) it.p = 1;
      if (it.p < 1) {
        it.p += rate * cs * dt;
        if (it.p >= 1) {
          it.p = 1; it.b = -0.35;
          if (it.c) it.c.forEach((c) => (c.s = 'cooked')); else it.ing!.s = 'cooked';
          this.emit({ e: 'ready', x, z });
        }
      } else {
        it.b += (dt / 9) * this.mods.burnMul * burnK;
        if (it.b > 0.45 && !this.warned.has(it.id)) { this.warned.add(it.id); this.emit({ e: 'warn', x, z }); }
        if (it.b > 0.5) { if (it.c) it.c.forEach((c) => (c.o = 1)); else if (it.ing) it.ing.o = 1; }
        if (it.b >= 1) {
          if (it.c) it.c.forEach((c) => (c.s = 'burnt')); else it.ing!.s = 'burnt';
          this.stats.burnt++;
          this.emit({ e: 'burn', x, z });
          this.ignite(x, z);
        }
      }
    });
  }

  ignite(x: number, z: number) {
    const t = this.tile(x, z);
    if (!t || !FLAMMABLE.has(t.t) || t.fire) return;
    t.fire = 1;
    this.stats.fires++;
    this.fireTimers.set(z * this.w + x, 6 / Math.max(0.2, this.mods.fireSpreadMul));
    const it = this.tileItem(t);
    if (it?.k === 'ing') it.ing!.s = 'burnt';
    if (it?.c && it.k !== 'plate') it.c.forEach((c) => (c.s = 'burnt'));
    this.emit({ e: 'fire', x, z });
  }

  private stepFire(dt: number) {
    // spraying
    for (const p of this.players) {
      if (!p.spraying) continue;
      const fx = Math.sin(p.ry), fz = Math.cos(p.ry);
      this.tiles.forEach((t, idx) => {
        if (!t.fire) return;
        const x = idx % this.w, z = Math.floor(idx / this.w);
        const dx = x - p.x, dz = z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.7 || d < 0.01) return;
        if ((dx * fx + dz * fz) / d < 0.6) return;
        t.fire = Math.max(0, t.fire - 1.5 * dt);
        this.sprayCool.set(idx, 1.2);
        if (t.fire <= 0) {
          t.fire = 0; this.fireTimers.delete(idx);
          this.stats.extinguished++;
          if (this.level.goal === 'fires') this.score += 25;
          this.emit({ e: 'extinguish', x, z, pid: p.id });
        }
      });
      // foam pushes other players a little
      for (const o of this.players) {
        if (o === p) continue;
        const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz);
        if (d < 2.2 && d > 0.01 && (dx * fx + dz * fz) / d > 0.8) {
          if (!this.clientMovement) { o.vx += fx * 12 * dt; o.vz += fz * 12 * dt; }
          else if (this.tick % 6 === 0) this.emit({ e: 'bump', pid: o.id, d: { vx: fx * 2.5, vz: fz * 2.5, soft: true } });
        }
      }
    }
    // spread & regrow
    this.tiles.forEach((t, idx) => {
      if (!t.fire) return;
      const cool = (this.sprayCool.get(idx) ?? 0) - dt;
      this.sprayCool.set(idx, cool);
      if (cool <= 0) t.fire = Math.min(1, t.fire + 0.12 * dt);
      const timer = (this.fireTimers.get(idx) ?? 6) - dt;
      if (timer <= 0) {
        this.fireTimers.set(idx, (6 + this.rng.range(0, 3)) / Math.max(0.2, this.mods.fireSpreadMul));
        if (t.fire > 0.5 && this.rng.next() < 0.6 && this.level.goal !== 'fires') {
          const x = idx % this.w, z = Math.floor(idx / this.w);
          const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [x + dx, z + dz]).filter(([nx, nz]) => {
            const n = this.tile(nx, nz); return n && FLAMMABLE.has(n.t) && !n.fire;
          });
          if (nb.length) { const [nx, nz] = this.rng.pick(nb); this.ignite(nx, nz); }
        }
      } else this.fireTimers.set(idx, timer);
    });
    if (this.level.goal === 'fires') {
      this.fireSpawn -= dt;
      const burning = this.tiles.filter((t) => t.fire).length;
      if (this.fireSpawn <= 0 && burning < 2 + this.players.length * 2) {
        this.fireSpawn = this.rng.range(1.2, 2.2) / Math.sqrt(this.players.length);
        const cands: number[] = [];
        this.tiles.forEach((t, i) => { if (FLAMMABLE.has(t.t) && !t.fire && t.t !== 'trash') cands.push(i); });
        if (cands.length) { const i = this.rng.pick(cands); this.ignite(i % this.w, Math.floor(i / this.w)); }
      }
    }
  }

  private stepAir(dt: number) {
    const g = 15 * this.mods.gravity;
    for (const it of [...this.items.values()]) {
      const l = it.loc;
      if (l.k !== 'air') continue;
      const age = (it.idle ?? 0) + dt;
      it.idle = age;
      l.vy -= g * dt;
      const nx = l.x + l.vx * dt, ny = l.y + l.vy * dt, nz = l.z + l.vz * dt;
      // catching
      for (const p of this.players) {
        if (p.held != null || (p.id === l.by && age < 0.35) || p.stun > 0) continue;
        if (Math.hypot(p.x - nx, p.z - nz) < 0.6 && ny < 1.7 && ny > 0.3) {
          this.move(it, { k: 'held', pid: p.id }); it.idle = 0;
          this.emit({ e: 'catch', x: p.x, z: p.z, pid: p.id });
          break;
        }
      }
      if (it.loc.k !== 'air') continue;
      const tx = Math.round(nx), tz = Math.round(nz);
      const t = this.tile(tx, tz);
      if (!t) {
        // hit the outer wall: drop onto the border tile it was flying over
        const bx = Math.round(l.x), bz = Math.round(l.z);
        const bt = this.tile(bx, bz);
        if (bt && bt.t !== 'floor' && bt.t !== 'void') this.land(it, bt, bx, bz, l);
        else this.lose(it);
        continue;
      }
      if (t.t === 'void') {
        if (ny < -1) { this.lose(it); continue; }
      } else if (t.t !== 'floor' && ny <= COUNTER_H + 0.05) {
        this.land(it, t, tx, tz, l);
        continue;
      } else if (t.t === 'floor' && ny <= 0.08) {
        this.move(it, { k: 'floor', x: nx, z: nz }); it.idle = 0;
        this.emit({ e: 'land', x: nx, z: nz });
        continue;
      }
      l.x = nx; l.y = ny; l.z = nz;
    }
  }
  private land(it: Item, t: Tile, tx: number, tz: number, l: { x: number; z: number }) {
    const ti = this.tileItem(t);
    const ev = (e: SimEvent['e'], d?: any) => this.emit({ e, x: tx, z: tz, d });
    it.idle = 0;
    if (!t.fire) {
      if (t.t === 'trash') { this.remove(it); ev('trash'); return; }
      if (t.t === 'deliver' && (it.k === 'ing' || (it.k === 'plate' && it.c!.length))) {
        const parts = it.k === 'plate' ? it.c!.map(ingKey) : [ingKey(it.ing!)];
        const anyGuest = it.k === 'plate' && this.orders.some((o) => o.taken);
        if (anyGuest || this.orders.some((o) => o.taken && matchRecipe(parts, o.courses ? o.courses[o.course ?? 0] : o.recipe))) {
          // credit the thrower; the item is removed straight from the air (the thrower may hold something new)
          const by = this.player((l as any).by) ?? this.players[0];
          this.deliver(by, it, tx, tz);
          return;
        }
      }
      if (ti?.c && it.k === 'ing' && this.containerAccepts(ti, it.ing!)) { this.addToContainer(ti, it.ing!); this.remove(it); ev('place'); return; }
      if (!ti && this.canPlaceOn(it, t)) { this.move(it, { k: 'tile', x: tx, z: tz }); ev('land'); return; }
    }
    // bounce back onto floor before the tile
    const bx = l.x, bz = l.z;
    if (!this.solidAt(Math.round(bx), Math.round(bz))) { this.move(it, { k: 'floor', x: bx, z: bz }); ev('land'); }
    else this.lose(it);
  }
  private lose(it: Item) {
    if (it.k === 'ext') { this.respawnExt(it); return; }
    this.remove(it);
    this.emit({ e: 'trash' });
  }
  private respawnExt(it: Item) {
    const [hx, hz] = it.home!;
    const t = this.tile(hx, hz)!;
    if (t.item == null) this.move(it, { k: 'tile', x: hx, z: hz });
    else {
      // find adjacent floor
      const spot = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dz]) => [hx + dx, hz + dz]).find(([x, z]) => !this.solidAt(x, z));
      this.move(it, spot ? { k: 'floor', x: spot[0], z: spot[1] } : { k: 'tile', x: hx, z: hz });
    }
    it.idle = 0;
    this.emit({ e: 'respawn', x: hx, z: hz, d: { owner: it.owner } });
  }

  private stepLoose(dt: number) {
    for (const it of [...this.items.values()]) {
      if (it.k === 'ext') {
        const atHome = it.loc.k === 'tile' && it.loc.x === it.home![0] && it.loc.z === it.home![1];
        if (atHome || it.loc.k === 'held') { it.idle = 0; continue; }
        it.idle = (it.idle ?? 0) + dt;
        if (it.idle > 15) this.respawnExt(it);
      } else if (it.loc.k === 'floor') {
        it.idle = (it.idle ?? 0) + dt;
      }
    }
    // floor items stay until someone picks them up; only a huge mess gets cleaned up (oldest first)
    const floor = [...this.items.values()].filter((it) => it.loc.k === 'floor' && it.k !== 'ext');
    if (floor.length > MAX_FLOOR_ITEMS) {
      floor.sort((a, b) => (b.idle ?? 0) - (a.idle ?? 0));
      for (const it of floor.slice(0, floor.length - MAX_FLOOR_ITEMS)) this.remove(it);
    }
  }

  private returnTile(zone: number): [number, number] | null {
    const rt = this.tiles.map((t, i) => ({ t, i })).filter(({ t }) => t.t === 'return');
    if (!rt.length) return null;
    const r = rt.find(({ t }) => t.zone === zone) ?? rt[0];
    return [r.i % this.w, Math.floor(r.i / this.w)];
  }
  private returnPlate(zone: number) {
    const spot = this.returnTile(zone);
    if (!spot) { const pl = this.tiles.find((t) => t.t === 'plates'); if (pl) pl.plates = (pl.plates ?? 0) + 1; return; }
    const [x, z] = spot;
    const r = { t: this.tile(x, z)! };
    const ti = this.tileItem(r.t);
    if (ti?.k === 'dirty') ti.n = (ti.n ?? 1) + 1;
    else if (!ti) this.spawn({ k: 'dirty', p: 0, b: 0, n: 1 }, { k: 'tile', x, z });
    this.emit({ e: 'place', x, z, d: { dirty: true } });
  }

  private stepOrders(dt: number) {
    if (this.level.goal === 'fires' || !this.level.recipes.length) return;
    const n = this.players.length;
    for (const o of [...this.orders]) {
      const rate = o.taken ? 1 : 0.55;
      o.time -= dt * rate;
      if (o.time <= 0) {
        this.orders = this.orders.filter((x) => x !== o);
        this.stats.failed++; this.stats.combo = 0;
        this.score = Math.max(0, this.score - 15);
        this.emit({ e: 'expire', d: { recipe: o.recipe, order: o.id } });
      }
    }
    const maxOrders = this.level.maxOrders ?? Math.min(7, 3 + n);
    this.orderTimer -= dt * (this.chaos?.id === 'rush' ? 2.5 : 1);
    if (this.orderTimer <= 0 || this.orders.length === 0 && this.orderTimer > 3 && this.time > 3) {
      if (this.orders.length < maxOrders) this.spawnOrder();
      const interval = this.level.orderInterval / (1 + 0.55 * (n - 1));
      this.orderTimer = interval * this.rng.range(0.8, 1.2) * (this.orders.length <= 1 ? 0.5 : 1);
    }
  }
  private spawnOrder() {
    this.orderCount++;
    const L = this.level;
    let recipe = this.rng.pick(L.recipes);
    let courses: string[] | undefined;
    let pm = 1;
    if (L.courses && this.orderCount % 3 === 2) { courses = [...this.rng.pick(L.courses)]; recipe = 'menu'; pm = 2.6; }
    else if (L.bossRecipe && this.orderCount % 3 === 2) { recipe = L.bossRecipe; pm = 2.3; }
    const total = L.patience * this.mods.patienceMul * pm;
    const o: Order = { id: this.nextOrderId++, recipe, time: total, total, taken: !L.takeOrders, customer: this.rng.int(1000) };
    if (courses) { o.courses = courses; o.course = 0; }
    this.orders.push(o);
    this.emit({ e: 'order', d: { recipe, order: o.id, boss: pm > 1 } });
  }

  private stepChaos(dt: number) {
    if (this.chaos) {
      this.chaos.time -= dt;
      if (this.chaos.time <= 0) { this.emit({ e: 'chaosEnd', d: { id: this.chaos.id } }); this.chaos = null; }
      return;
    }
    const pool = this.level.chaos;
    if (!pool?.length) return;
    this.chaosTimer -= dt;
    if (this.chaosTimer > 0) return;
    this.chaosTimer = (this.level.chaosEvery ?? 40) * this.rng.range(0.85, 1.2);
    let id = this.rng.pick(pool);
    if (id === this.lastChaos && pool.length > 1) id = this.rng.pick(pool.filter((x) => x !== id));
    this.lastChaos = id;
    this.startChaos(id);
  }
  startChaos(id: string) {
    const def = CHAOS[id];
    if (!def) return;
    this.chaos = { id, time: def.dur, total: def.dur };
    this.emit({ e: 'chaos', d: { id } });
    if (id === 'quake') {
      const cands = [...this.items.values()].filter((it) => it.loc.k === 'tile' && it.k !== 'ext' && (it.k === 'ing' || it.k === 'plate') && this.tile((it.loc as any).x, (it.loc as any).z)?.t === 'counter');
      const count = Math.min(cands.length, 2 + this.players.length);
      for (let i = 0; i < count; i++) {
        const it = cands.splice(this.rng.int(cands.length), 1)[0];
        const l = it.loc as { x: number; z: number };
        const spot = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dz]) => [l.x + dx, l.z + dz]).find(([x, z]) => !this.solidAt(x, z));
        if (spot) {
          this.move(it, { k: 'air', x: l.x, y: COUNTER_H + 0.3, z: l.z, vx: (spot[0] - l.x) * 2.2, vy: 3, vz: (spot[1] - l.z) * 2.2, by: '' });
        }
      }
    }
    if (id === 'grease') {
      const cooking = [...this.items.values()].filter((it) => it.loc.k === 'tile' && HEAT.has(this.tile(it.loc.x, it.loc.z)!.t) && (it.c ? it.c.length > 0 : true) && it.k !== 'plate');
      if (cooking.length) {
        const it = this.rng.pick(cooking);
        if (it.p < 1) it.p = Math.min(0.999, it.p + 0.5); else it.b = Math.max(it.b, 0.35);
        const l = it.loc as { x: number; z: number };
        this.emit({ e: 'sizzle', x: l.x, z: l.z, d: { flare: true } });
      }
    }
  }

  // ------------------------------------------------------------ snapshot
  snapshot(): SimSnapshot {
    const fires: [number, number, number][] = [];
    const plates: [number, number, number][] = [];
    this.tiles.forEach((t, i) => {
      if (t.fire) fires.push([i % this.w, Math.floor(i / this.w), t.fire]);
      if (t.t === 'plates') plates.push([i % this.w, Math.floor(i / this.w), t.plates ?? 0]);
    });
    return {
      tick: this.tick, time: this.time, timeLeft: this.timeLeft, score: this.score, coins: 0, orders: this.orders,
      players: this.players, items: [...this.items.values()], fires, plates, chaos: this.chaos, stats: this.stats,
      ended: this.ended, paused: this.paused, queue: this.orders.filter((o) => !o.taken).length,
    };
  }

  /** Client mirror: adopt an authoritative snapshot (keeps the local player's predicted pose). */
  applySnapshot(s: SimSnapshot, keepPoseOf?: string) {
    this.tick = s.tick; this.time = s.time; this.timeLeft = s.timeLeft; this.score = s.score;
    this.orders = s.orders; this.chaos = s.chaos; this.stats = s.stats; this.ended = s.ended; this.paused = s.paused;
    for (const t of this.tiles) { t.item = undefined; t.fire = undefined; }
    this.items.clear();
    for (const it of s.items) { this.items.set(it.id, it); if (it.loc.k === 'tile') { const t = this.tile(it.loc.x, it.loc.z); if (t) t.item = it.id; } }
    for (const [x, z, hp] of s.fires) { const t = this.tile(x, z); if (t) t.fire = hp; }
    for (const [x, z, n] of s.plates) { const t = this.tile(x, z); if (t) t.plates = n; }
    for (const sp of s.players) {
      const p = this.player(sp.id);
      if (!p) { this.players.push({ ...sp }); continue; }
      if (sp.id === keepPoseOf) {
        const { x, z, ry, vx, vz, dash, ...rest } = sp;
        Object.assign(p, rest);
      } else Object.assign(p, sp);
    }
  }
}
