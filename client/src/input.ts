// Game input: remappable keyboard + mouse buttons (WASD walk, mouse aim, left click grab, right click throw),
// close-up minigame strokes, and touch joystick / buttons / gestures.
import { mouseCode, type KeyAction, type Settings } from './settings';
import type { WorkKind } from '../../shared/types';

export type MinigameKind = 'chop' | 'stir' | 'wash';

export interface InputSink {
  interact(target?: [number, number]): void;
  action(amount: number, target?: [number, number]): void;
  work(kind: WorkKind, amount: number, target: [number, number]): void;
  throwItem(dir?: [number, number], power?: number): void;
  /** drop the held item onto the floor in front */
  drop(): void;
  dash(): void;
  spray(on: boolean): void;
  emote(): void;
  pause(): void;
  heldKind(): string | null;
  stationAt(x: number, z: number): string | null; // tile type or null
  pickTile(cx: number, cy: number): [number, number] | null;
  chefScreen(): { x: number; y: number } | null;
  worldDirFromScreen(dx: number, dy: number): [number, number];
  setHover(t: [number, number] | null): void;
  gestureFx(kind: string, x: number, y: number): void;
  /** close-up minigames (chop / stir) */
  minigame(): MinigameKind | null;
  startMinigame(target?: [number, number]): boolean;
  minigameMove(dx: number, dy: number): void;
  minigameTap(): void;
  endMinigame(): void;
  /** throw charge preview (null = none) */
  setCharge(power: number | null): void;
}

interface Stroke {
  id: number; target: [number, number] | null; station: string | null; startX: number; startY: number; startT: number;
  lastX: number; lastY: number; moved: number; angAcc: number; lastAng: number | null; dirY: number; dirX: number;
  revY: number; revX: number; ampY: number; ampX: number; anchorX: number; anchorY: number; drag: boolean; worked: boolean; mg: boolean;
}

const TAP_MS = 180;      // shorter press = normal throw
const CHARGE_MS = 700;   // full charge after this much extra holding

export class Input {
  enabled = true;
  private keys = new Set<string>();
  private holdCode: string | null = null;
  private holdTarget: [number, number] | undefined;
  private sprayCode: string | null = null;
  private charge: { start: number; code: string } | null = null;
  private actionTimer = 0;
  private stroke: Stroke | null = null;
  private lastTouch = -1e9;
  private joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
  /** last known mouse position (for mouse aim) */
  mouse: { x: number; y: number; t: number } | null = null;
  touchButtons = new Set<string>();
  onJoystick?: (state: { active: boolean; ox: number; oy: number; x: number; y: number }) => void;
  private off: (() => void)[] = [];

  constructor(private el: HTMLElement, private sink: InputSink, public settings: Settings) {
    const on = (t: EventTarget, ev: string, fn: (e: any) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(ev, fn, opts); this.off.push(() => t.removeEventListener(ev, fn, opts));
    };
    on(window, 'keydown', (e: KeyboardEvent) => this.keyDown(e));
    on(window, 'keyup', (e: KeyboardEvent) => this.keyUp(e));
    on(window, 'blur', () => this.cancelAll());
    // mouse buttons use mouse events: pointer events skip chorded buttons (e.g. right click while left is held)
    on(el, 'mousedown', (e: MouseEvent) => this.mDown(e));
    on(window, 'mouseup', (e: MouseEvent) => this.mUp(e));
    on(el, 'pointerdown', (e: PointerEvent) => this.pDown(e));
    on(window, 'pointermove', (e: PointerEvent) => this.pMove(e));
    on(window, 'pointerup', (e: PointerEvent) => this.pUp(e));
    on(window, 'pointercancel', (e: PointerEvent) => this.pUp(e));
    on(el, 'contextmenu', (e: Event) => e.preventDefault());
    on(el, 'auxclick', (e: Event) => e.preventDefault());
  }
  dispose() { this.off.forEach((f) => f()); this.off = []; this.sink.spray(false); this.sink.setCharge(null); }

  private actionOf(code: string): KeyAction | null {
    for (const [a, list] of Object.entries(this.settings.keys) as [KeyAction, string[]][]) if (list?.includes(code)) return a;
    return null;
  }
  private down(action: KeyAction) { return this.settings.keys[action]?.some((c) => this.keys.has(c)); }

  /** Releases everything that is held (window blur, pause, game end). */
  cancelAll() {
    this.keys.clear();
    if (this.sprayCode) { this.sprayCode = null; this.sink.spray(false); }
    this.holdCode = null;
    if (this.charge) { this.charge = null; this.sink.setCharge(null); }
  }

  // ------------------------------------------------------------ unified press / release
  private pressAction(a: KeyAction, code: string, target?: [number, number]) {
    const mg = this.sink.minigame();
    switch (a) {
      case 'interact':
        if (mg) { this.sink.endMinigame(); return; }
        this.sink.interact(target);
        return;
      case 'action':
        if (mg) { this.sink.minigameTap(); return; }
        this.beginWork(code, target);
        return;
      case 'throw': {
        if (mg) { this.sink.minigameTap(); return; }
        const hk = this.sink.heldKind();
        if (hk === 'ing' || hk === 'plate') { this.charge = { start: performance.now(), code }; return; }
        if (hk === 'ext' || !hk) { this.beginWork(code, target); return; }
        this.sink.throwItem(); // pots & pans: the sim answers with a "nope"
        return;
      }
      case 'drop': if (mg) this.sink.endMinigame(); this.sink.drop(); return;
      case 'dash': if (mg) this.sink.endMinigame(); this.sink.dash(); return;
      case 'emote': this.sink.emote(); return;
      case 'pause': if (mg) this.sink.endMinigame(); this.sink.pause(); return;
      default: if (mg && ['up', 'down', 'left', 'right'].includes(a)) this.sink.endMinigame();
    }
  }
  /** Action / empty-handed right click: spray, open a close-up minigame, or hold to work. */
  private beginWork(code: string, target?: [number, number]) {
    if (this.sink.heldKind() === 'ext') { this.sprayCode = code; this.sink.spray(true); return; }
    if (this.settings.minigames && !this.sink.heldKind() && this.sink.startMinigame(target)) return;
    this.holdCode = code; this.holdTarget = target;
    this.sink.action(1, target);
    this.actionTimer = 0.2;
  }
  private release(code: string) {
    if (this.sprayCode === code) { this.sprayCode = null; this.sink.spray(false); }
    if (this.holdCode === code) this.holdCode = null;
    if (this.charge?.code === code) {
      const power = this.chargePower();
      this.charge = null; this.sink.setCharge(null);
      if (this.enabled) this.sink.throwItem(undefined, power);
    }
  }
  private chargePower() {
    if (!this.charge) return 1;
    const held = performance.now() - this.charge.start;
    return held < TAP_MS ? 1 : 1 + Math.min(1, (held - TAP_MS) / CHARGE_MS) * 0.6;
  }

  // ------------------------------------------------------------ keyboard
  private keyDown(e: KeyboardEvent) {
    const a = this.actionOf(e.code);
    if (!this.enabled) {
      if (a === 'pause' && !e.repeat && !this.keys.has(e.code)) { this.keys.add(e.code); this.sink.pause(); e.preventDefault(); }
      return;
    }
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (this.keys.has(e.code)) { e.preventDefault(); return; }
    this.keys.add(e.code);
    if (a) { this.pressAction(a, e.code); e.preventDefault(); }
  }
  private keyUp(e: KeyboardEvent) {
    this.keys.delete(e.code);
    this.release(e.code);
  }

  // ------------------------------------------------------------ mouse buttons
  private mDown(e: MouseEvent) {
    // compatibility mouse events emulated from a touch
    if ((e as any).sourceCapabilities?.firesTouchEvents || performance.now() - this.lastTouch < 900) return;
    const code = mouseCode(e.button);
    if (e.button === 1) e.preventDefault(); // no auto-scroll
    if (!this.enabled || this.keys.has(code)) return;
    this.keys.add(code);
    this.mouse = { x: e.clientX, y: e.clientY, t: performance.now() };
    const a = this.actionOf(code);
    if (!a) return;
    let target: [number, number] | undefined;
    const tile = this.sink.pickTile(e.clientX, e.clientY);
    if (tile && this.sink.stationAt(tile[0], tile[1])) target = tile;
    this.pressAction(a, code, target);
  }
  private mUp(e: MouseEvent) {
    const code = mouseCode(e.button);
    if (!this.keys.has(code)) return;
    this.keys.delete(code);
    this.release(code);
  }

  /** Touch action button (hold to act). */
  setHoldAction(on: boolean) {
    if (on) { if (!this.keys.has('Touch')) { this.keys.add('Touch'); this.pressAction('action', 'Touch'); } }
    else { this.keys.delete('Touch'); this.release('Touch'); }
  }
  /** Touch throw button: press = throw, hold = charge. */
  setThrowHeld(on: boolean) {
    if (on) { if (!this.keys.has('TouchThrow')) { this.keys.add('TouchThrow'); this.pressAction('throw', 'TouchThrow'); } }
    else { this.keys.delete('TouchThrow'); this.release('TouchThrow'); }
  }
  press(btn: 'interact' | 'throw' | 'dash' | 'emote' | 'pause') {
    if (btn === 'throw') { this.setThrowHeld(true); this.setThrowHeld(false); return; }
    this.pressAction(btn, 'Touch-' + btn);
  }

  /** Mouse position to aim at, if the mouse was used recently (null = face the walking direction). */
  aimPoint(): { x: number; y: number } | null {
    if (!this.settings.mouseAim || !this.mouse || !this.enabled) return null;
    const anyMouse = [...this.keys].some((k) => k.startsWith('Mouse'));
    return anyMouse || performance.now() - this.mouse.t < 4000 ? this.mouse : null;
  }

  /** per-frame: movement vector (world x/z, camera looks along -z) and repeated actions */
  update(dt: number): { mx: number; mz: number } {
    let mx = 0, mz = 0;
    if (this.enabled) {
      if (this.down('left')) mx -= 1;
      if (this.down('right')) mx += 1;
      if (this.down('up')) mz -= 1;
      if (this.down('down')) mz += 1;
      if (this.joy.active) {
        const r = 52 * this.settings.joystickSize;
        const dx = (this.joy.x - this.joy.ox) / r, dy = (this.joy.y - this.joy.oy) / r;
        const l = Math.hypot(dx, dy);
        if (l > 0.12) { const k = Math.min(1, l) / l; mx += dx * k; mz += dy * k; }
      }
      const l = Math.hypot(mx, mz);
      if (l > 1) { mx /= l; mz /= l; }
      if (this.holdCode && this.sink.heldKind() !== 'ext' && !this.sink.minigame()) {
        this.actionTimer -= dt;
        if (this.actionTimer <= 0) { this.sink.action(1, this.holdTarget); this.actionTimer = 0.2 / this.settings.sensitivity; }
      }
      if (this.charge) {
        const hk = this.sink.heldKind();
        if (hk !== 'ing' && hk !== 'plate') { this.charge = null; this.sink.setCharge(null); }
        else this.sink.setCharge(performance.now() - this.charge.start < TAP_MS ? null : this.chargePower());
      }
    }
    return { mx, mz };
  }

  // ------------------------------------------------------------ pointer (touch / pen; mouse only moves)
  private joystickZone(e: PointerEvent) {
    if (e.pointerType !== 'touch') return false;
    const left = this.settings.leftHanded ? e.clientX > window.innerWidth * 0.55 : e.clientX < window.innerWidth * 0.45;
    return left && e.clientY > window.innerHeight * 0.3;
  }

  private pDown(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    this.lastTouch = performance.now();
    if (!this.enabled) return;
    if (this.joystickZone(e) && !this.joy.active) {
      this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, active: true };
      this.onJoystick?.(this.joy);
      return;
    }
    const mg = !!this.sink.minigame();
    const target = mg ? null : this.sink.pickTile(e.clientX, e.clientY);
    const station = target ? this.sink.stationAt(target[0], target[1]) : null;
    const chef = this.sink.chefScreen();
    const onChef = chef && Math.hypot(chef.x - e.clientX, chef.y - (e.clientY + 30)) < 70;
    const drag = !mg && !!onChef && this.sink.heldKind() != null;
    this.stroke = {
      id: e.pointerId, target, station, startX: e.clientX, startY: e.clientY, startT: performance.now(), lastX: e.clientX, lastY: e.clientY,
      moved: 0, angAcc: 0, lastAng: null, dirY: 0, dirX: 0, revY: 0, revX: 0, ampY: 0, ampX: 0, anchorX: e.clientX, anchorY: e.clientY, drag, worked: false, mg,
    };
    try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  private pMove(e: PointerEvent) {
    if (this.joy.active && e.pointerId === this.joy.id) { this.joy.x = e.clientX; this.joy.y = e.clientY; this.onJoystick?.(this.joy); return; }
    if (e.pointerType === 'mouse') {
      const prev = this.mouse;
      this.mouse = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (!this.enabled) return;
      if (this.sink.minigame()) {
        const dx = e.movementX || (prev ? e.clientX - prev.x : 0), dy = e.movementY || (prev ? e.clientY - prev.y : 0);
        this.sink.minigameMove(dx, dy);
      } else this.sink.setHover(this.sink.pickTile(e.clientX, e.clientY));
      return;
    }
    const s = this.stroke;
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.lastX, dy = e.clientY - s.lastY;
    const d = Math.hypot(dx, dy);
    if (d < 1.5) return;
    s.moved += d;
    if (s.mg) { s.worked = true; this.sink.minigameMove(dx, dy); s.lastX = e.clientX; s.lastY = e.clientY; return; }
    if (s.drag) { s.lastX = e.clientX; s.lastY = e.clientY; this.sink.setHover(this.sink.pickTile(e.clientX, e.clientY)); return; }
    if (!this.settings.gestures || !s.target || !s.station) { s.lastX = e.clientX; s.lastY = e.clientY; return; }
    const sens = this.settings.sensitivity;
    const work = (kind: WorkKind, amt = 1) => { s.worked = true; this.sink.work(kind, amt, s.target!); this.sink.gestureFx(kind, e.clientX, e.clientY); };
    const kind = s.station === 'board' ? 'chop' : s.station === 'sink' ? 'wash' : s.station === 'pot' ? 'stir' : s.station === 'pan' ? 'toss' : null;
    // swiping on a board / pot opens the close-up instead (when enabled)
    if ((kind === 'chop' || kind === 'stir' || kind === 'wash') && this.settings.minigames && s.moved > 10 && this.sink.startMinigame(s.target)) {
      s.mg = true; s.worked = true; s.lastX = e.clientX; s.lastY = e.clientY; return;
    }
    if (kind === 'stir') {
      const ang = Math.atan2(dy, dx);
      if (s.lastAng != null) {
        let da = ang - s.lastAng;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) < 1.2) s.angAcc += Math.abs(da);
      }
      s.lastAng = ang;
      if (s.angAcc > Math.PI * 0.9 / sens) { s.angAcc = 0; work('stir'); }
    } else if (kind === 'chop') {
      const sy = Math.sign(dy);
      s.ampY = Math.max(s.ampY, Math.abs(e.clientY - s.anchorY));
      if (sy && sy !== s.dirY) {
        if (s.dirY !== 0 && s.ampY > 16 / sens) { if (s.dirY > 0) work('chop'); s.ampY = 0; }
        s.dirY = sy; s.anchorY = e.clientY;
      }
    } else if (kind === 'wash') {
      const sx = Math.sign(dx);
      s.ampX = Math.max(s.ampX, Math.abs(e.clientX - s.anchorX));
      if (sx && sx !== s.dirX) {
        if (s.dirX !== 0 && s.ampX > 18 / sens) { work('wash'); s.ampX = 0; }
        s.dirX = sx; s.anchorX = e.clientX;
      }
    } else if (kind === 'toss') {
      const sy = Math.sign(dy);
      s.ampY = Math.max(s.ampY, Math.abs(e.clientY - s.anchorY));
      if (sy && sy !== s.dirY) {
        if (s.dirY < 0 && s.ampY > 22 / sens) work('toss');
        s.ampY = 0; s.dirY = sy; s.anchorY = e.clientY;
      }
    }
    s.lastX = e.clientX; s.lastY = e.clientY;
  }

  private pUp(e: PointerEvent) {
    if (this.joy.active && e.pointerId === this.joy.id) { this.joy.active = false; this.onJoystick?.(this.joy); return; }
    const s = this.stroke;
    if (!s || e.pointerId !== s.id) return;
    this.stroke = null;
    if (!this.enabled) return;
    if (s.drag) {
      this.sink.setHover(null);
      if (s.moved < 12) { this.sink.interact(); return; }
      const t = this.sink.pickTile(e.clientX, e.clientY);
      if (t && this.sink.stationAt(t[0], t[1])) { this.sink.interact(t); return; }
      const chef = this.sink.chefScreen();
      if (chef) this.sink.throwItem(this.sink.worldDirFromScreen(e.clientX - chef.x, e.clientY - chef.y), Math.min(1.6, 0.7 + s.moved / 260));
      return;
    }
    if (s.worked || s.mg) return;
    const quick = performance.now() - s.startT < 450 && s.moved < 14;
    if (quick) {
      // tap: use the tapped station, or the one in front when tapping empty floor / the chef
      if (s.target && s.station) {
        const st = s.station;
        if (this.settings.minigames && !this.sink.heldKind() && (st === 'board' || st === 'pot' || st === 'sink') && this.sink.startMinigame(s.target)) return;
        this.sink.interact(s.target);
      } else this.sink.interact();
    }
  }
}
