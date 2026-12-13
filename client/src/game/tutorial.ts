// Guided first shift: one step at a time, with an arrow over the station to use, the keys (or
// touch gestures) to press and a short text. Each step finishes by itself when the simulation
// shows it was done, so the player learns by doing. Shown on the first level until finished or
// skipped, and again from the story screen ("Tutorial").
import { INGREDIENTS } from '../../../shared/content';
import type { KitchenSim } from '../../../shared/sim';
import type { Item, PlayerState } from '../../../shared/types';
import type { KeyAction } from '../settings';

export const TUT_KEY = 'goofy.tutorial.v1';
export const TUT_LEVEL = 'c1l1';

export type TutId = 'move' | 'grab' | 'board' | 'chop' | 'cook' | 'stir' | 'serve' | 'extras' | 'done';
const ORDER: TutId[] = ['move', 'grab', 'board', 'chop', 'cook', 'stir', 'serve', 'extras', 'done'];

export interface TutView {
  id: TutId; n: number; total: number;
  /** keys to show; 'move' = WASD block */
  keys: (KeyAction | 'move' | 'mouse')[];
  /** world positions (tile coords) to point an arrow at */
  targets: [number, number][];
  /** the step was just completed: show a tick for a moment */
  flash: number;
  /** needs a "next" button (no action to detect) */
  manual: boolean;
}

export function tutorialWanted(levelId: string): boolean {
  if (levelId !== TUT_LEVEL) return false;
  try { return !localStorage.getItem(TUT_KEY); } catch { return false; }
}
export function markTutorialDone() { try { localStorage.setItem(TUT_KEY, '1'); } catch { /* private mode */ } }
export function resetTutorial() { try { localStorage.removeItem(TUT_KEY); } catch { /* private mode */ } }

export class Tutorial {
  i = 0;
  private t = 0;
  private flash = 0;
  private start: [number, number] | null = null;
  private served0 = -1;
  finished = false;

  get id(): TutId { return ORDER[this.i]; }

  next() {
    if (this.finished) return;
    this.i = Math.min(ORDER.length - 1, this.i + 1);
    this.t = 0; this.flash = 1;
  }
  skip() { this.finished = true; markTutorialDone(); }

  update(sim: KitchenSim, me: PlayerState | undefined, dt: number) {
    if (this.finished || !me) return;
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 1.4);
    if (!this.start) this.start = [me.x, me.z];
    if (this.served0 < 0) this.served0 = sim.stats.served + sim.stats.wrong;
    const items = [...sim.items.values()];
    const held = me.held != null ? sim.items.get(me.held) : undefined;
    const all = (pred: (it: Item) => boolean) => items.some(pred);
    const anyChopped = all((it) => (it.k === 'ing' && it.ing?.s === 'chopped') || !!it.c?.some((c) => c.s !== 'raw'));
    const pot = items.find((it) => it.k === 'pot' && !!it.c?.length);
    const filledPlate = all((it) => it.k === 'plate' && !!it.c?.length);
    switch (this.id) {
      case 'move':
        if (Math.hypot(me.x - this.start[0], me.z - this.start[1]) > 1.6) this.next();
        break;
      case 'grab':
        if (held?.k === 'ing') this.next();
        break;
      case 'board':
        if (all((it) => it.k === 'ing' && it.ing?.s === 'raw' && it.loc.k === 'tile' && sim.tile(it.loc.x, it.loc.z)?.t === 'board')) this.next();
        else if (anyChopped) { this.next(); this.next(); }
        break;
      case 'chop':
        if (anyChopped) this.next();
        break;
      case 'cook':
        if (pot) this.next();
        else if (filledPlate) { this.next(); this.next(); }
        break;
      case 'stir':
        if (pot && ((pot.st ?? 0) > 0.45 || pot.p >= 1)) this.next();
        else if (!pot && filledPlate) this.next();
        break;
      case 'serve':
        if (sim.stats.served + sim.stats.wrong > this.served0) this.next();
        break;
      case 'extras':
        break;
      case 'done':
        if (this.t > 4) this.skip();
        break;
    }
  }

  view(sim: KitchenSim, me: PlayerState | undefined): TutView | null {
    if (this.finished) return null;
    const id = this.id;
    const zone = me ? sim.tile(Math.round(me.x), Math.round(me.z))?.zone ?? 0 : 0;
    const tiles = (pred: (t: ReturnType<KitchenSim['tile']> & object, x: number, z: number) => boolean) => {
      const out: [number, number][] = [];
      for (let z = 0; z < sim.map.h; z++) for (let x = 0; x < sim.map.w; x++) {
        const tl = sim.tile(x, z);
        if (tl && tl.zone === zone && pred(tl, x, z)) out.push([x, z]);
      }
      return out;
    };
    const itemOn = (x: number, z: number) => { const tl = sim.tile(x, z); return tl?.item != null ? sim.items.get(tl.item) : undefined; };
    const held = me?.held != null ? sim.items.get(me.held) : undefined;
    let keys: TutView['keys'] = [];
    let targets: [number, number][] = [];
    switch (id) {
      case 'move': keys = ['move', 'mouse', 'dash']; break;
      case 'grab': keys = ['interact']; targets = tiles((t) => t.t === 'crate' && !!t.crate && !!INGREDIENTS[t.crate]?.chop); break;
      case 'board': keys = ['interact']; targets = tiles((t, x, z) => t.t === 'board' && !itemOn(x, z)); break;
      case 'chop': keys = ['action']; targets = tiles((t, x, z) => t.t === 'board' && itemOn(x, z)?.ing?.s === 'raw'); break;
      case 'cook': keys = ['interact']; targets = [...tiles((t, x, z) => t.t === 'stove' && itemOn(x, z)?.k === 'pot'), ...tiles((t) => t.t === 'plates')]; break;
      case 'stir': keys = ['action']; targets = tiles((t, x, z) => itemOn(x, z)?.k === 'pot' && !!itemOn(x, z)?.c?.length); break;
      case 'serve':
        keys = ['interact', 'throw'];
        targets = held?.k === 'plate' && held.c?.length ? tiles((t) => t.t === 'deliver') : [...tiles((t) => t.t === 'plates'), ...tiles((t) => t.t === 'deliver')];
        break;
      case 'extras': keys = ['throw', 'drop', 'dash', 'emote']; break;
    }
    // one arrow per kind is enough: the nearest few
    if (me && targets.length > 3) targets = targets.sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.z) - Math.hypot(b[0] - me.x, b[1] - me.z)).slice(0, 3);
    return { id, n: this.i + 1, total: ORDER.length - 1, keys, targets, flash: this.flash, manual: id === 'extras' };
  }
}
