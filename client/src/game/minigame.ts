// Close-up cooking minigames. The camera moves in on the station and the player works with
// the mouse or a finger: up/down strokes to chop, circles to stir, scrubbing the dirt spots of a
// plate with a sponge to wash. Pure input logic; the session turns the results into sim work
// actions and the view draws knife / spoon / sponge.
import type { MinigameKind } from '../input';

export interface MinigameOut { chops: number; stir: number; wash: number }
export interface DirtSpot { u: number; v: number; r: number; dirt: number }

const KNIFE_TRAVEL = 120; // px of vertical movement for a full knife stroke (at sensitivity 1)
const PLATE_PX = 95;      // px of mouse travel from the plate centre to its rim
const SPOTS = 5;
/** wash work per cleaned spot: the sim needs 1/0.22 ≈ 4.55 per plate, 5 spots × 0.95 covers it */
const WASH_PER_SPOT = 0.95;

const none = (): MinigameOut => ({ chops: 0, stir: 0, wash: 0 });

export class Minigame {
  /** knife height: 0 = on the board, 1 = raised */
  knife = 1;
  /** the knife was lifted high enough, so the next stroke down cuts */
  private armed = true;
  /** number of cuts (drives the sideways knife step and the chop pulse) */
  cuts = 0;
  cutPulse = 0;
  /** spoon angle in screen space (radians) */
  spoon = 0;
  spoonSpeed = 0;
  private stirAcc = 0;
  private lastDir: number | null = null;
  private pend = { dx: 0, dy: 0 };
  /** sponge position on the plate (unit circle; u = screen right, v = screen up) and scrub wobble */
  sponge = { u: 0.55, v: -0.45 };
  scrub = 0;
  spots: DirtSpot[] = [];
  private plateKey = '';
  age = 0;
  /** seconds since the work was finished (chop done) or -1 */
  doneT = -1;

  constructor(public kind: MinigameKind, public target: [number, number]) {}

  /** Wash: new dirt spots for each new plate on top of the stack. */
  setPlate(key: string, seed: number) {
    if (key === this.plateKey) return;
    this.plateKey = key;
    let s = (seed * 2654435761) >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    this.spots = [];
    for (let i = 0; i < SPOTS; i++) {
      const a = (i / SPOTS) * Math.PI * 2 + rnd() * 0.9;
      const d = i === 0 ? rnd() * 0.15 : 0.35 + rnd() * 0.35;
      this.spots.push({ u: Math.cos(a) * d, v: Math.sin(a) * d, r: 0.2 + rnd() * 0.1, dirt: 1 });
    }
  }
  clean() { return this.spots.length ? 1 - this.spots.reduce((a, s) => a + s.dirt, 0) / this.spots.length : 0; }

  /** Pointer movement in pixels. Returns the work to send. */
  move(dx: number, dy: number, sens: number): MinigameOut {
    const out = none();
    if (this.doneT >= 0) return out;
    if (this.kind === 'chop') {
      this.knife = Math.max(0, Math.min(1, this.knife - (dy * sens) / KNIFE_TRAVEL));
      if (this.knife >= 0.55) this.armed = true;
      if (this.armed && this.knife <= 0.04) { this.armed = false; out.chops++; this.cut(); }
    } else if (this.kind === 'wash') {
      const du = (dx * sens) / PLATE_PX, dv = (-dy * sens) / PLATE_PX;
      let u = this.sponge.u + du, v = this.sponge.v + dv;
      const l = Math.hypot(u, v);
      if (l > 1) { u /= l; v /= l; }
      const moved = Math.hypot(u - this.sponge.u, v - this.sponge.v);
      this.sponge = { u, v };
      this.scrub = Math.min(1, this.scrub + moved * 3);
      for (const sp of this.spots) {
        if (sp.dirt <= 0 || Math.hypot(sp.u - u, sp.v - v) > sp.r + 0.16) continue;
        // a few passes over a spot clean it; work is sent in thirds so the bar moves while scrubbing
        const before = Math.ceil(sp.dirt * 3);
        sp.dirt = Math.max(0, sp.dirt - moved * 0.9);
        const after = Math.ceil(sp.dirt * 3);
        if (after < before) out.wash += (WASH_PER_SPOT / 3) * (before - after);
      }
    } else {
      // stirring: the direction of motion turns once per circle, wherever the circle is drawn
      this.pend.dx += dx; this.pend.dy += dy;
      if (Math.hypot(this.pend.dx, this.pend.dy) < 5) return out;
      const dir = Math.atan2(this.pend.dy, this.pend.dx);
      this.pend.dx = 0; this.pend.dy = 0;
      if (this.lastDir != null) {
        let da = dir - this.lastDir;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) < 1.3) {
          this.spoon += da;
          this.spoonSpeed = Math.min(14, this.spoonSpeed + Math.abs(da) * 3);
          this.stirAcc += Math.abs(da) * sens;
          while (this.stirAcc >= Math.PI / 2) { this.stirAcc -= Math.PI / 2; out.stir += 0.3; }
        }
      }
      this.lastDir = dir;
    }
    return out;
  }

  /** Keyboard / button fallback: one cut, a quarter turn, or a scrub of the dirtiest spot. */
  tap(): MinigameOut {
    const out = none();
    if (this.doneT >= 0) return out;
    if (this.kind === 'chop') {
      this.knife = 0; this.armed = false; this.cut();
      setTimeout(() => { this.knife = 1; this.armed = true; }, 90);
      out.chops = 1;
    } else if (this.kind === 'wash') {
      const sp = this.spots.find((s) => s.dirt > 0);
      if (sp) {
        this.sponge = { u: sp.u + (Math.random() - 0.5) * 0.15, v: sp.v + (Math.random() - 0.5) * 0.15 };
        this.scrub = 1;
        const before = Math.ceil(sp.dirt * 3);
        sp.dirt = Math.max(0, sp.dirt - 0.34);
        out.wash = (WASH_PER_SPOT / 3) * (before - Math.ceil(sp.dirt * 3));
      }
    } else {
      this.spoon += Math.PI / 2; this.spoonSpeed = Math.min(14, this.spoonSpeed + 4);
      out.stir = 0.3;
    }
    return out;
  }

  private cut() { this.cuts++; this.cutPulse = 1; }

  update(dt: number) {
    this.age += dt;
    this.cutPulse = Math.max(0, this.cutPulse - dt * 5);
    this.spoonSpeed = Math.max(0, this.spoonSpeed - dt * 6);
    this.scrub = Math.max(0, this.scrub - dt * 3);
    if (this.doneT >= 0) { this.doneT += dt; this.knife = Math.min(1, this.knife + dt * 3); }
  }
}
