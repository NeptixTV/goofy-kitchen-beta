// 3D presentation of a running kitchen: chefs, items, stations, fire, customers, camera and
// world-space overlay (progress bars, name tags, floating texts).
import * as THREE from 'three';
import { PLAYER_COLORS, RECIPES } from '../../../shared/content';
import type { GameMap } from '../../../shared/layout';
import type { Item, LevelDef, SimEvent, SimSnapshot, SkinConfig } from '../../../shared/types';
import { Chef } from './chef';
import { setupLights, type View } from './engine';
import { Particles } from './fx';
import { buildIngredient, buildItem, buildKnife, buildPlateBase, buildSponge, buildSpoon, itemKey } from './items';
import { TOP, buildKitchen, mulberry, type KitchenBuild } from './kitchen';
import { recipeIcon } from './icons';
import { t } from '../i18n';
import { skyTexture, type Theme } from './materials';

interface ChefView { chef: Chef; pos: THREE.Vector3; ry: number; speed: number; last: THREE.Vector3; slot: number; name: string; dustT: number }
interface ItemView { obj: THREE.Object3D; key: string; pos: THREE.Vector3; fresh: boolean; spin: number }
interface Customer { chef: Chef; pos: THREE.Vector3; target: THREE.Vector3; leaving: boolean; mood: 'happy' | 'angry' | null; t: number; ry: number; react?: string }

/** Guest reaction above the head after eating: by stars, or disgust for the wrong dish. */
function reactionFor(stars: number | undefined, wrong: boolean): string {
  if (wrong) return '🤮';
  return stars === 3 ? '😋' : stars === 2 ? '🙂' : stars === 1 ? '😖' : '😋';
}

export interface ViewSettings { zoom: number; tilt: number; shake: boolean; follow: number; quality: string }

/** Close-up tool state drawn during a minigame. */
export interface ToolState {
  kind: 'chop' | 'stir' | 'wash'; x: number; z: number;
  /** chop: knife height 0..1, cut count, pulse 0..1 · stir: spoon angle, speed */
  knife: number; cuts: number; pulse: number; spoon: number; speed: number;
  /** wash: sponge on the plate (unit circle, u = screen right, v = away), dirt spots, plates in the sink */
  sponge?: { u: number; v: number }; scrub?: number; spots?: { u: number; v: number; r: number; dirt: number }[]; stack?: number;
}

/** A guest carrying their empty plate back to the return hatch. */
interface Returner { chef: Chef; plate: THREE.Object3D; pos: THREE.Vector3; target: THREE.Vector3; exit: THREE.Vector3; phase: 0 | 1 | 2; t: number; face: number }

const CUSTOMER_SKINS = ['#8ecae6', '#ffb4a2', '#b5e48c', '#cdb4db', '#ffd166', '#a0c4ff', '#f4a261', '#90be6d'];
const FACES = ['face_happy', 'face_dots', 'face_sleepy', 'face_wink', 'face_focus', 'face_big', 'face_closed'];
const HATS = ['hat_none', 'hat_cap', 'hat_beanie', 'hat_party', 'hat_beret', 'hat_bucket', 'hat_tophat', 'hat_cowboy', 'hat_flower', 'hat_none'];
const HAIRS = ['hair_short', 'hair_curly', 'hair_ponytail', 'hair_afro', 'hair_bob', 'hair_none', 'hair_bun', 'hair_spiky', 'hair_long'];
const OUTFITS = ['outfit_hoodie', 'outfit_overalls', 'outfit_tshirt', 'outfit_raincoat', 'outfit_sailor', 'outfit_tux'];

export class GameView implements View {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  kitchen: KitchenBuild;
  particles = new Particles();
  chefs = new Map<string, ChefView>();
  items = new Map<number, ItemView>();
  customers = new Map<number, Customer>();
  snap: SimSnapshot | null = null;
  localId = '';
  target: [number, number] | null = null;
  settings: ViewSettings = { zoom: 1, tilt: 1, shake: true, follow: 1, quality: 'high' };
  /** close-up camera target (minigame) */
  focus: { x: number; z: number } | null = null;
  /** camera look-ahead toward the mouse (world units) */
  lookAhead = new THREE.Vector3();
  tool: ToolState | null = null;
  /** throw preview: arc points ending at the landing spot */
  aimArc: THREE.Vector3[] | null = null;
  /** tutorial: stations to point a bouncing arrow at */
  tutMarks: [number, number][] = [];
  private knife = buildKnife();
  private spoon = buildSpoon();
  private washSet = new THREE.Group();
  private sponge = buildSponge();
  private dirtSpots: THREE.Mesh[] = [];
  private washRay = new THREE.Raycaster();
  private returners: Returner[] = [];
  private arcDots: THREE.Mesh[] = [];
  private landRing: THREE.Mesh;
  private focusK = 0;
  private lights: ReturnType<typeof setupLights>;
  private fireLights: THREE.PointLight[] = [];
  private spots = new Map<string, THREE.SpotLight>();
  private highlight: THREE.Group;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private shakeT = 0;
  private dark = 0;
  private overlay: HTMLElement;
  private ovEls = new Map<string, HTMLElement>();
  private floaters: { el: HTMLElement; x: number; y: number; z: number; t: number }[] = [];
  private plateCounts = new Map<string, number>();
  private time = 0;
  private hemiBase: number; private sunBase: number;
  private customerSeed = mulberry(42);
  private firstFrame = true;

  constructor(public map: GameMap, public level: LevelDef, public theme: Theme, overlay: HTMLElement, opts: { deco: (string | null)[]; shadow: number }) {
    this.overlay = overlay;
    this.scene.background = skyTexture(theme);
    this.scene.fog = new THREE.Fog(theme.fog, 26, 60);
    this.kitchen = buildKitchen(map, theme, { zoneTint: true, deco: opts.deco });
    this.scene.add(this.kitchen.group);
    const cx = (map.w - 1) / 2, cz = (map.h - 1) / 2;
    this.lights = setupLights(this.scene, { hemi: theme.hemi, sun: theme.sun, shadow: opts.shadow, area: { cx, cz: cz - 1.5, r: Math.max(map.w, map.h + 6) * 0.62 } });
    this.hemiBase = this.lights.hemi.intensity; this.sunBase = this.lights.sun.intensity;
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight('#ff7a2a', 0, 4.5, 1.6);
      this.fireLights.push(l); this.scene.add(l);
    }
    // warm lamps above long kitchens
    for (let x = 2; x < map.w; x += 6) {
      const pl = new THREE.PointLight('#ffd9a0', 0.9, 7, 1.8);
      pl.position.set(x, 3.2, cz);
      this.scene.add(pl);
    }
    this.scene.add(this.particles.group);
    // target highlight frame
    this.highlight = new THREE.Group();
    const hm = new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.85, depthWrite: false });
    for (const [w, d, x, z] of [[1, 0.05, 0, -0.48], [1, 0.05, 0, 0.48], [0.05, 1, -0.48, 0], [0.05, 1, 0.48, 0]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), hm); b.position.set(x, 0, z); this.highlight.add(b);
    }
    this.highlight.visible = false;
    this.scene.add(this.highlight);
    // minigame tools + throw preview
    this.knife.visible = false; this.spoon.visible = false;
    this.scene.add(this.knife, this.spoon);
    // wash close-up: a plate on top of the stack, its dirt spots and the sponge
    const clean = buildPlateBase(false);
    this.washSet.add(clean);
    const dirtGeo = new THREE.CircleGeometry(1, 20);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(dirtGeo, new THREE.MeshStandardMaterial({ color: i % 2 ? '#8a6a3a' : '#a0522d', roughness: 1, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      this.dirtSpots.push(m); this.washSet.add(m);
    }
    this.washSet.add(this.sponge);
    this.washSet.visible = false;
    this.scene.add(this.washSet);
    const dotMat = new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.9, depthWrite: false });
    const dotGeo = new THREE.SphereGeometry(0.045, 10, 8);
    for (let i = 0; i < 14; i++) { const d = new THREE.Mesh(dotGeo, dotMat); d.visible = false; this.arcDots.push(d); this.scene.add(d); }
    this.landRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 28), new THREE.MeshBasicMaterial({ color: '#ffd447', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    this.landRing.rotation.x = -Math.PI / 2;
    this.landRing.visible = false;
    this.scene.add(this.landRing);
    this.camera.position.set(cx, 12, map.h + 8);
  }

  dispose() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.overlay.innerHTML = '';
  }

  setSnapshot(s: SimSnapshot) { this.snap = s; }

  resize(_w: number, h: number) { this.particles.setScale(h); }

  // ---------------------------------------------------------------- events -> effects
  onEvents(events: SimEvent[]) {
    for (const ev of events) {
      const x = ev.x ?? 0, z = ev.z ?? 0;
      switch (ev.e) {
        case 'chop': case 'chopdone': {
          const it = this.itemAt(x, z);
          if (it) this.squash.set(it.id, 1);
          const col = it?.ing ? ({ tomato: '#e8432f', lettuce: '#6fbf3a', onion: '#e3c4ea', meat: '#e0687c', potato: '#f2e2a8', fish: '#ff9a6b', cheese: '#f7c93c', mushroom: '#c89c6d', strawberry: '#e8364f' } as Record<string, string>)[it.ing.t] ?? '#fff' : '#fff';
          this.particles.chips(x, TOP + 0.15, z, col);
          if (ev.e === 'chopdone') this.particles.sparkle(x, TOP + 0.3, z, '#fff3b0', 6);
          break;
        }
        case 'serve':
          this.particles.sparkle(x, TOP + 0.5, z, '#ffd447', 18);
          this.particles.confetti(x, TOP + 0.6, z);
          this.floatText(`+${ev.d?.pts ?? 0}`, x, TOP + 1, z, 'good');
          if (ev.d?.stars) {
            const n = ev.d.stars as number;
            this.floatText('★'.repeat(n) + '☆'.repeat(3 - n), x, TOP + 1.45, z, 'stars s' + n);
            // why a star was lost, right where the dish was served
            const why = (ev.d.why as string[] | undefined)?.map((w) => t('why_' + w)).join(' · ');
            if (why) this.floatText(why, x, TOP + 1.8, z, 'why');
          }
          if (ev.d?.finished !== false) this.customerLeave(ev.d?.order, !ev.d?.wrong, reactionFor(ev.d?.stars, !!ev.d?.wrong));
          break;
        case 'course': this.floatText('✓', x, TOP + 1, z, 'good'); break;
        case 'wrong': this.floatText('✗', x, TOP + 1, z, 'bad'); break;
        case 'expire': this.customerLeave(ev.d?.order, false, '😠'); break;
        case 'fire': this.particles.smoke(x, TOP + 0.4, z); this.shake(0.25); break;
        case 'extinguish': this.particles.steam(x, TOP + 0.3, z); this.particles.steam(x, TOP + 0.5, z); break;
        case 'burn': this.particles.smoke(x, TOP + 0.4, z); this.particles.smoke(x, TOP + 0.6, z); break;
        case 'bump': this.particles.sparkle(x, 0.9, z, '#ffffff', 8); this.shake(0.12); break;
        case 'dash': this.particles.dust(x, 0.1, z); break;
        case 'land': case 'drop': this.particles.dust(x, 0.15, z); break;
        case 'washdone': this.particles.bubbles(x, TOP + 0.2, z, '#cfefff'); this.particles.sparkle(x, TOP + 0.3, z, '#cfefff', 5); break;
        case 'wash': this.particles.bubbles(x, TOP + 0.1, z, '#ffffff'); break;
        case 'chaos': if (ev.d?.id === 'quake') this.shake(1.2); break;
        case 'respawn': this.particles.sparkle(x, TOP + 0.3, z, '#ff6b6b', 10); break;
        case 'toss': this.particles.chips(x, TOP + 0.3, z, '#ffd27a'); break;
        case 'pour': this.particles.steam(x, TOP + 0.3, z); break;
        case 'dishback': this.spawnReturner(x, z); break;
      }
    }
  }

  shake(a: number) { if (this.settings.shake) this.shakeT = Math.max(this.shakeT, a); }

  private itemAt(x: number, z: number): Item | undefined {
    return this.snap?.items.find((i) => i.loc.k === 'tile' && i.loc.x === x && i.loc.z === z);
  }

  // ---------------------------------------------------------------- overlay helpers
  /** minY: keep the element at least this many px below the top edge (order bubbles of guests out of view) */
  private ov(key: string, cls: string, html: string, p: THREE.Vector3, minY?: number): void {
    let el = this.ovEls.get(key);
    if (!el) { el = document.createElement('div'); el.className = 'wui ' + cls; this.overlay.appendChild(el); this.ovEls.set(key, el); }
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    const v = p.clone().project(this.camera);
    const hidden = v.z > 1;
    let y = ((1 - v.y) / 2) * window.innerHeight;
    if (minY != null && y < minY) { y = minY; cls += ' pinned'; }
    if (el.className !== 'wui ' + cls) el.className = 'wui ' + cls;
    el.style.transform = `translate(${((v.x + 1) / 2) * window.innerWidth}px, ${y}px) translate(-50%,-50%)`;
    el.style.display = hidden ? 'none' : '';
    el.dataset.seen = '1';
  }
  floatText(text: string, x: number, y: number, z: number, cls: string) {
    const el = document.createElement('div');
    el.className = 'wui float ' + cls;
    el.textContent = text;
    this.overlay.appendChild(el);
    this.floaters.push({ el, x, y, z, t: 0 });
  }

  /** A fed guest walks their empty plate to the return hatch (the sim drops it there 3 s later). */
  private spawnReturner(x: number, z: number) {
    // the return hatch is in an outer wall: the guest walks up to it from outside
    const back = z <= 0 ? -1 : z >= this.map.h - 1 ? 1 : 0;
    const side = back === 0 ? (x <= 0 ? -1 : 1) : 0;
    const spotX = x + side * 1.05, spotZ = z + back * 1.05;
    const fromLeft = this.customerSeed() < 0.5;
    const start = back !== 0 ? new THREE.Vector3(x + (fromLeft ? -7 : 7), 0, spotZ + back * 0.4) : new THREE.Vector3(spotX + side * 0.4, 0, z + 6);
    const r = mulberry(Math.floor(this.time * 1000));
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
    const skin: SkinConfig = {
      body: pick(CUSTOMER_SKINS), outfit: pick(OUTFITS), outfitColor: pick(['#e63946', '#2a9d8f', '#3d405b', '#f4a261']), hat: pick(HATS), hair: pick(HAIRS),
      hairColor: pick(['#6e4529', '#2b2b2b', '#f2c14e']), face: 'face_happy', accessory: 'acc_none',
    };
    const chef = new Chef(skin, undefined, false);
    chef.root.scale.setScalar(0.92);
    chef.root.position.copy(start);
    const plate = buildPlateBase(true);
    chef.root.add(plate);
    plate.position.set(0, 0.62, 0.32);
    this.scene.add(chef.root);
    this.returners.push({ chef, plate, pos: start, target: new THREE.Vector3(spotX, 0, spotZ), exit: start.clone(), phase: 0, t: 0, face: Math.atan2(x - spotX, z - spotZ) });
  }
  private updateReturners(dt: number) {
    for (const rt of [...this.returners]) {
      rt.t += dt;
      const goal = rt.phase === 2 ? rt.exit : rt.target;
      const d = goal.clone().sub(rt.pos);
      const dist = d.length();
      let speed = 0;
      if (dist > 0.05) { d.normalize(); speed = rt.phase === 2 ? 3.5 : 3.2; rt.pos.addScaledVector(d, Math.min(dist, speed * dt)); rt.chef.root.rotation.y = Math.atan2(d.x, d.z); }
      else if (rt.phase === 0) { rt.phase = 1; rt.t = 0; rt.chef.root.rotation.y = rt.face; }
      if (rt.phase === 1 && rt.t > 0.7) { rt.phase = 2; rt.plate.visible = false; rt.t = 0; }
      rt.chef.root.position.copy(rt.pos);
      rt.chef.update(dt, { speed, holding: rt.plate.visible, work: null, dash: false, stun: false, emote: rt.phase === 2 && rt.t < 0.8 ? 0.8 - rt.t : 0, spraying: false });
      if (rt.phase === 2 && dist <= 0.05) { this.scene.remove(rt.chef.root); this.returners.splice(this.returners.indexOf(rt), 1); }
    }
  }

  private squash = new Map<number, number>();

  /** Food on the board being chopped: the whole piece shrinks while a pile of cut pieces grows beside it. */
  private chopVisual(it: Item, iv: ItemView, dt: number) {
    const cutting = it.k === 'ing' && it.ing?.s === 'raw' && it.loc.k === 'tile' && it.p > 0;
    let pile = iv.obj.getObjectByName('cutpile');
    if (!cutting) { if (pile) pile.visible = false; return; }
    if (!pile) {
      pile = buildIngredient({ t: it.ing!.t, s: 'chopped' });
      pile.name = 'cutpile';
      iv.obj.add(pile);
    }
    const p = Math.min(1, it.p);
    pile.visible = true;
    pile.position.set(0.16, 0, 0.04);
    pile.scale.setScalar(0.25 + p * 0.75);
    const sq = Math.max(0, (this.squash.get(it.id) ?? 0) - dt * 6);
    this.squash.set(it.id, sq);
    for (const c of iv.obj.children) {
      if (c === pile) continue;
      if (c.userData.bx == null) { c.userData.bx = c.position.x; c.userData.bs = c.scale.clone(); }
      const bs = c.userData.bs as THREE.Vector3;
      c.scale.set(bs.x * (1 - p * 0.62), bs.y * (1 - sq * 0.18), bs.z * (1 + sq * 0.06));
      c.position.x = c.userData.bx - p * 0.07;
    }
  }

  private recipeUrls = new Map<string, string | null>();
  private recipeUrl(id: string): string | null {
    if (!this.recipeUrls.has(id)) { this.recipeUrls.set(id, null); recipeIcon(id, (u) => this.recipeUrls.set(id, u)); }
    return this.recipeUrls.get(id) ?? null;
  }

  // ---------------------------------------------------------------- customers
  private syncCustomers(dt: number) {
    const s = this.snap!;
    const spots = this.kitchen.windowSpots;
    const taken = s.orders.filter((o) => o.taken);
    const waiting = s.orders.filter((o) => !o.taken);
    const place = (id: number, target: THREE.Vector3, seed: number) => {
      let c = this.customers.get(id);
      if (!c) {
        const r = mulberry(seed * 13 + 7);
        const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
        const skin: SkinConfig = {
          body: pick(CUSTOMER_SKINS), outfit: pick(OUTFITS), outfitColor: pick(['#e63946', '#2a9d8f', '#3d405b', '#f4a261', '#7b5cff']), hat: pick(HATS), hair: pick(HAIRS),
          hairColor: pick(['#6e4529', '#2b2b2b', '#f2c14e', '#c8553d']), face: pick(FACES), accessory: pick(['acc_none', 'acc_none', 'acc_glasses', 'acc_mustache', 'acc_clown']),
          shape: pick(['chibi', 'bean', 'round', 'tall', 'tiny']), mouth: pick(['smile', 'grin', 'o', 'cat', 'teeth']), brows: pick(['normal', 'thick', 'none', 'worried']),
          nose: pick(['button', 'round', 'none', 'long']), hatColor: pick(['#ffffff', '#e63946', '#3d84c6', '#f2c14e', '#2a9d8f']), pattern: pick(['plain', 'plain', 'stripes', 'dots', 'checker']),
          neck: pick(['neck_none', 'neck_none', 'neck_scarf', 'neck_tie', 'neck_bowtie']),
        };
        const chef = new Chef(skin, undefined, false);
        chef.root.scale.setScalar(0.92);
        const start = new THREE.Vector3(target.x + (this.customerSeed() < 0.5 ? -9 : 9), 0, target.z - 1.5);
        c = { chef, pos: start, target: target.clone(), leaving: false, mood: null, t: 0, ry: 0 };
        chef.root.position.copy(start);
        this.scene.add(chef.root);
        this.customers.set(id, c);
      }
      if (!c.leaving) c.target.copy(target);
    };
    taken.forEach((o, i) => {
      const spot = spots[i % spots.length];
      const row = Math.floor(i / spots.length);
      place(o.id, new THREE.Vector3(spot.x + (row % 2 ? 0.35 : 0), 0, spot.z - row * 0.95), o.customer);
    });
    const reg = this.kitchen.registerSpots[0];
    if (reg) waiting.forEach((o, i) => place(o.id, new THREE.Vector3(reg.x, 0, reg.z - i * 0.9), o.customer));
    for (const [id, c] of this.customers) {
      const alive = s.orders.some((o) => o.id === id);
      if (!alive && !c.leaving) this.customerLeave(id, true);
      c.t += dt;
      const d = c.target.clone().sub(c.pos);
      const dist = d.length();
      const sp = c.leaving ? 4 : 3;
      if (dist > 0.05) { d.normalize(); c.pos.addScaledVector(d, Math.min(dist, sp * dt)); c.ry = Math.atan2(d.x, d.z); }
      else if (!c.leaving) c.ry += (Math.PI * 0 - c.ry) * Math.min(1, dt * 5);
      c.chef.root.position.copy(c.pos);
      c.chef.root.rotation.y = c.ry;
      const order = s.orders.find((o) => o.id === id);
      const angry = order ? order.time / order.total < 0.25 : c.mood === 'angry';
      c.chef.update(dt, { speed: dist > 0.05 ? sp : 0, holding: false, work: null, dash: false, stun: angry && !c.leaving ? true : false, emote: c.mood === 'happy' && c.t < 1.2 ? 1.2 - c.t : 0, spraying: false });
      if (angry && Math.random() < dt * 3) this.particles.smoke(c.pos.x, 1.5, c.pos.z, false);
      // what this guest ordered, right above their head (so the dish goes to the right person)
      const head = new THREE.Vector3(c.pos.x, 2.05, c.pos.z);
      if (order && order.taken && !c.leaving && dist < 1.2) {
        const rid = order.courses ? order.courses[order.course ?? 0] : order.recipe;
        const url = this.recipeUrl(rid);
        const frac = Math.max(0, order.time / order.total);
        const cls = 'cust-order' + (frac < 0.25 ? ' urgent' : frac < 0.5 ? ' warn' : '');
        this.ov('co' + id, cls, `${url ? `<img src="${url}" alt="">` : `<b>${escapeHtml(RECIPES[rid]?.name.de ?? rid)}</b>`}<i style="width:${Math.round(frac * 100)}%"></i>`, head, 96);
      } else if (c.leaving && c.react && c.t < 2.6) {
        this.ov('cr' + id, 'cust-react', c.react, head, 96);
      }
      if (c.leaving && c.t > 3.5) { this.scene.remove(c.chef.root); this.customers.delete(id); }
    }
  }
  private customerLeave(id: number | undefined, happy: boolean, react?: string) {
    if (id == null) return;
    const c = this.customers.get(id);
    if (!c || c.leaving) return;
    c.leaving = true; c.t = 0; c.mood = happy ? 'happy' : 'angry'; c.react = react;
    c.target.set(c.pos.x + (c.pos.x > this.map.w / 2 ? 10 : -10), 0, c.pos.z - 2);
    if (happy) this.particles.hearts(c.pos.x, 1.4, c.pos.z);
    else this.particles.smoke(c.pos.x, 1.4, c.pos.z, true);
  }

  // ---------------------------------------------------------------- per-frame
  update(dt: number) {
    this.time += dt;
    const s = this.snap;
    if (!s) return;
    for (const el of this.ovEls.values()) el.dataset.seen = '';

    // ---- chefs
    const seen = new Set<string>();
    for (const p of s.players) {
      seen.add(p.id);
      let cv = this.chefs.get(p.id);
      const color = PLAYER_COLORS[p.slot % 4];
      if (!cv) {
        const chef = new Chef(p.skin, color);
        chef.root.position.set(p.x, 0, p.z);
        this.scene.add(chef.root);
        cv = { chef, pos: new THREE.Vector3(p.x, 0, p.z), ry: p.ry, speed: 0, last: new THREE.Vector3(p.x, 0, p.z), slot: p.slot, name: p.name, dustT: 0 };
        this.chefs.set(p.id, cv);
      }
      cv.chef.setSkin(p.skin);
      const k = p.id === this.localId ? 1 : Math.min(1, dt * 14);
      cv.pos.x += (p.x - cv.pos.x) * k; cv.pos.z += (p.z - cv.pos.z) * k;
      let dr = p.ry - cv.ry;
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      cv.ry += dr * (p.id === this.localId ? 1 : Math.min(1, dt * 14));
      const moved = cv.pos.distanceTo(cv.last) / Math.max(dt, 1e-3);
      cv.speed += (moved - cv.speed) * Math.min(1, dt * 10);
      cv.last.copy(cv.pos);
      cv.chef.root.position.copy(cv.pos);
      cv.chef.root.rotation.y = cv.ry;
      cv.chef.root.scale.setScalar((p as any).scale ?? 1);
      cv.chef.root.visible = p.connected !== false || true;
      cv.chef.update(dt, { speed: cv.speed, holding: p.held != null, work: p.work, dash: p.dash > 0, stun: p.stun > 0, emote: p.emote, spraying: p.spraying });
      cv.dustT -= dt;
      if (cv.speed > 3 && cv.dustT <= 0) { this.particles.dust(cv.pos.x, 0.05, cv.pos.z); cv.dustT = 0.18; }
      if (p.spraying) {
        const fx = Math.sin(cv.ry), fz = Math.cos(cv.ry);
        this.particles.foam(cv.pos.x + fx * 0.6, 0.75, cv.pos.z + fz * 0.6, fx, fz);
      }
      const tagCls = 'tag' + (p.id === this.localId ? ' me' : '') + (p.connected === false ? ' off' : '');
      this.ov('tag' + p.id, tagCls, `<span style="--c:${color}">${escapeHtml(p.name)}</span>`, new THREE.Vector3(cv.pos.x, 1.85, cv.pos.z));
      // blackout spotlights
      if (this.dark > 0.05) {
        let sl = this.spots.get(p.id);
        if (!sl) {
          sl = new THREE.SpotLight('#ffe9c4', 0, 9, 0.55, 0.6, 1.2);
          this.scene.add(sl, sl.target); this.spots.set(p.id, sl);
        }
        sl.intensity = 40 * this.dark;
        sl.position.set(cv.pos.x, 5, cv.pos.z + 1);
        sl.target.position.set(cv.pos.x + Math.sin(cv.ry) * 1.2, 0, cv.pos.z + Math.cos(cv.ry) * 1.2);
      } else for (const sl of this.spots.values()) sl.intensity = 0;
    }
    for (const [id, cv] of this.chefs) if (!seen.has(id)) { this.scene.remove(cv.chef.root); this.chefs.delete(id); }

    // ---- items
    const liveItems = new Set<number>();
    for (const it of s.items) {
      liveItems.add(it.id);
      const key = itemKey(it);
      let iv = this.items.get(it.id);
      if (!iv || iv.key !== key) {
        if (iv) this.scene.remove(iv.obj);
        const extColor = it.k === 'ext' ? PLAYER_COLORS[(it.owner ?? 0) % 4] : '#fff';
        const obj = buildItem(it, extColor);
        const pos = iv?.pos ?? new THREE.Vector3();
        iv = { obj, key, pos, fresh: !iv, spin: 0 };
        this.scene.add(obj);
        this.items.set(it.id, iv);
      }
      const tp = this.itemTarget(it);
      if (iv.fresh || this.firstFrame) { iv.pos.copy(tp.pos); iv.fresh = false; }
      else {
        const k = it.loc.k === 'held' ? Math.min(1, dt * 28) : it.loc.k === 'air' ? Math.min(1, dt * 30) : Math.min(1, dt * 18);
        iv.pos.lerp(tp.pos, k);
      }
      iv.obj.position.copy(iv.pos);
      if (it.loc.k === 'air') { iv.spin += dt * 10; iv.obj.rotation.set(iv.spin, iv.spin * 0.7, 0); }
      else { iv.obj.rotation.set(0, tp.ry, 0); iv.spin = 0; }
      // tossing animation for pans
      if (it.k === 'pan') {
        const l = it.loc;
        const holder = l.k === 'tile' ? s.players.find((p) => p.work === 'toss' && Math.hypot(p.x - l.x, p.z - l.z) < 1.6) : null;
        const content = iv.obj.getObjectByName('content');
        if (content) content.position.y = 0.045 + (holder ? Math.abs(Math.sin(this.time * 12)) * 0.25 : 0);
      }
      this.itemDynamics(it, iv, dt);
      this.chopVisual(it, iv, dt);
    }
    for (const [id, iv] of this.items) if (!liveItems.has(id)) { this.scene.remove(iv.obj); this.items.delete(id); }

    // ---- stations (glow, plate stacks)
    for (const ref of this.kitchen.stations.values()) {
      if (ref.glow) {
        const it = this.itemAt(ref.x, ref.z);
        const active = !!it && (it.c ? it.c.length > 0 : true) && !(it.c ?? [it.ing]).some((c) => c?.s === 'burnt');
        const m = ref.glow.material as THREE.MeshBasicMaterial;
        const target = active ? 0.55 + Math.sin(this.time * 8) * 0.1 : ref.type === 'oven' ? 0.15 : 0;
        m.opacity += (target - m.opacity) * Math.min(1, dt * 5);
      }
      if (ref.oil) {
        const it = this.itemAt(ref.x, ref.z);
        if (it && Math.random() < dt * 25) this.particles.bubbles(ref.x + (Math.random() - 0.5) * 0.4, TOP + 0.06, ref.z + (Math.random() - 0.5) * 0.4, '#ffe9a8');
      }
    }
    for (const [x, z, n] of s.plates) {
      const k = `${x},${z}`;
      const shown = Math.min(n, 6);
      if (this.plateCounts.get(k) !== shown) {
        this.plateCounts.set(k, shown);
        const ref = this.kitchen.stations.get(z * this.map.w + x);
        if (ref?.plates) {
          ref.plates.clear();
          for (let i = 0; i < shown; i++) { const p = buildPlateBase(); p.position.y = i * 0.035; ref.plates.add(p); }
        }
      }
      if (this.map.tiles[z * this.map.w + x] && n < 99) this.ov(`pc${k}`, 'count', String(n), new THREE.Vector3(x, TOP + 0.45, z));
    }

    // ---- fire
    const fires = [...s.fires].sort((a, b) => b[2] - a[2]);
    fires.forEach(([x, z, hp]) => {
      if (Math.random() < dt * 40 * this.particles.budget) this.particles.flame(x + (Math.random() - 0.5) * 0.5, TOP + 0.1, z + (Math.random() - 0.5) * 0.5, 0.6 + hp * 0.8);
      if (Math.random() < dt * 6) this.particles.smoke(x, TOP + 0.9, z);
      if (hp < 1) this.ov(`fire${x},${z}`, 'bar fire', `<i style="width:${Math.round(hp * 100)}%"></i>`, new THREE.Vector3(x, TOP + 1.1, z));
    });
    this.fireLights.forEach((l, i) => {
      const f = fires[i];
      if (f) { l.position.set(f[0], TOP + 0.8, f[1]); l.intensity = (4 + Math.sin(this.time * 20 + i) * 1.2) * f[2]; }
      else l.intensity = 0;
    });

    // ---- blackout / slippery
    const wantDark = s.chaos?.id === 'blackout' || (this.level as any).__dark ? 1 : 0;
    this.dark += (wantDark - this.dark) * Math.min(1, dt * 3);
    this.lights.hemi.intensity = this.hemiBase * (1 - this.dark * 0.88);
    this.lights.sun.intensity = this.sunBase * (1 - this.dark * 0.93);
    this.lights.fill.intensity = 0.45 * (1 - this.dark);

    // ---- customers
    this.syncCustomers(dt);
    this.updateReturners(dt);
    this.tutMarks.forEach(([x, z], i) => this.ov('tut' + i, 'tut-arrow', '<i></i>', new THREE.Vector3(x, TOP + 0.95, z)));

    // ---- target highlight
    if (this.target) {
      this.highlight.visible = true;
      this.highlight.position.set(this.target[0], TOP + 0.01, this.target[1]);
      const sc = 1 + Math.sin(this.time * 6) * 0.03;
      this.highlight.scale.set(sc, 1, sc);
    } else this.highlight.visible = false;
    if (this.focus) this.highlight.visible = false;

    // ---- minigame tools & throw preview
    this.updateTools(dt);

    // ---- camera
    this.updateCamera(dt);

    // ---- particles & overlay
    this.particles.update(dt);
    for (const f of [...this.floaters]) {
      f.t += dt;
      const v = new THREE.Vector3(f.x, f.y + f.t * 0.8, f.z).project(this.camera);
      f.el.style.transform = `translate(${((v.x + 1) / 2) * window.innerWidth}px, ${((1 - v.y) / 2) * window.innerHeight}px) translate(-50%,-50%) scale(${1 + Math.min(f.t, 0.15) * 2})`;
      f.el.style.opacity = String(Math.max(0, 1 - (f.t - 0.6) * 1.6));
      if (f.t > 1.3) { f.el.remove(); this.floaters.splice(this.floaters.indexOf(f), 1); }
    }
    for (const [k, el] of this.ovEls) if (!el.dataset.seen) { el.remove(); this.ovEls.delete(k); }
    this.firstFrame = false;
  }

  private itemTarget(it: Item): { pos: THREE.Vector3; ry: number } {
    const l = it.loc;
    if (l.k === 'tile') {
      const ref = this.kitchen.stations.get(l.z * this.map.w + l.x);
      const p = new THREE.Vector3(l.x, TOP, l.z);
      let ry = 0;
      if (ref) {
        ry = ref.facing;
        if (ref.type === 'board') p.y += 0.045;
        else if (ref.type === 'fryer') p.y -= 0.03;
        else if (ref.type === 'oven') { p.x += Math.sin(ref.facing) * 0.28; p.z += Math.cos(ref.facing) * 0.28; p.y += 0.0; }
        else if (ref.type === 'sink') p.y -= 0.12;
        else if (ref.type === 'deliver') p.y += 0.08;
        if (it.k === 'pan') ry = ref.facing + Math.PI / 2;
      }
      if (it.k === 'ext') ry += Math.PI / 2;
      return { pos: p, ry };
    }
    if (l.k === 'held') {
      const cv = this.chefs.get(l.pid);
      if (!cv) return { pos: new THREE.Vector3(), ry: 0 };
      const off = cv.chef.holdOffset();
      if (it.k === 'ext') off.set(0, 0.42, 0.42);
      if (it.k === 'pot' || it.k === 'pan') off.y -= 0.08;
      off.multiplyScalar(cv.chef.root.scale.x);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), cv.ry);
      return { pos: cv.pos.clone().add(off), ry: cv.ry + (it.k === 'pan' ? Math.PI / 2 : 0) };
    }
    if (l.k === 'floor') return { pos: new THREE.Vector3(l.x, 0.01, l.z), ry: (it.id * 1.3) % 6 };
    return { pos: new THREE.Vector3(l.x, l.y - 0.1, l.z), ry: 0 };
  }

  private itemDynamics(it: Item, iv: ItemView, dt: number) {
    const p = iv.pos;
    const onHeat = it.loc.k === 'tile' && ['stove', 'fryer', 'oven'].includes(this.map.tiles[it.loc.z * this.map.w + it.loc.x]?.t);
    const contents = it.c ?? (it.ing ? [it.ing] : []);
    const burnt = contents.some((c) => c.s === 'burnt');
    const cooking = onHeat && contents.length > 0 && !burnt;
    if (it.k === 'pot' && contents.length) {
      const liq = iv.obj.getObjectByName('liquid');
      if (liq && cooking) liq.position.y += Math.sin(this.time * 14) * 0.0006;
      if (cooking && Math.random() < dt * (it.p >= 1 ? 7 : 4)) this.particles.steam(p.x, p.y + 0.35, p.z);
      if (cooking && Math.random() < dt * 10) this.particles.bubbles(p.x + (Math.random() - 0.5) * 0.25, p.y + 0.2, p.z + (Math.random() - 0.5) * 0.25);
      iv.obj.traverse((o) => { if (o.name === 'chunk') o.position.y += Math.sin(this.time * 6 + o.id) * 0.0008; });
    }
    if (it.k === 'pan' && cooking && Math.random() < dt * 8) this.particles.chips(p.x, p.y + 0.12, p.z, '#ffd27a');
    if (cooking && it.b > 0.4 && Math.random() < dt * 8) this.particles.smoke(p.x, p.y + 0.3, p.z, it.b > 0.7);
    if (burnt && Math.random() < dt * 3) this.particles.smoke(p.x, p.y + 0.3, p.z);
    // progress overlays
    const top = new THREE.Vector3(p.x, p.y + 0.62, p.z);
    const id = 'it' + it.id;
    if (it.loc.k === 'tile' || it.loc.k === 'held') {
      if (cooking && it.p < 1 && it.p > 0) this.ov(id, 'bar cook', `<i style="width:${Math.round(it.p * 100)}%"></i>`, top);
      else if (cooking && it.p >= 1 && it.b > 0.2) this.ov(id, 'warn' + (Math.sin(this.time * 14) > 0 ? ' blink' : ''), '!', top);
      else if (cooking && it.p >= 1) this.ov(id, 'done', '✓', top);
      else if (it.k === 'ing' && it.p > 0 && it.ing?.s === 'raw') this.ov(id, 'bar chop', `<i style="width:${Math.round(it.p * 100)}%"></i>`, top);
      else if (it.k === 'dirty' && it.p > 0) this.ov(id, 'bar wash', `<i style="width:${Math.round(it.p * 100)}%"></i>`, top);
      else if (it.k === 'plate' && it.c && it.c.length && it.loc.k === 'tile') {
        const match = Object.entries(RECIPES).find(([, r]) => r.parts.length === it.c!.length && [...r.parts].sort().join() === it.c!.map((c) => c.t + ':' + c.s).sort().join());
        if (match) this.ov(id, 'ready', '★', top);
      }
      if (it.k === 'pot' && contents.length && !burnt && it.p < 1 && !onHeat) this.ov(id + 'n', 'count', `${contents.length}/3`, top);
      // stir meter under every cooking pot: stirring keeps the heat up and stops burning
      if (it.k === 'pot' && cooking && !this.focus) {
        const st = it.st ?? 0;
        this.ov(id + 's', 'bar stirm' + (st < 0.2 ? ' low' : ''), `<i style="width:${Math.round(st * 100)}%"></i>`, new THREE.Vector3(p.x, p.y + 0.42, p.z));
      }
    }
  }

  private updateTools(_dt: number) {
    const tl = this.tool;
    const me = this.chefs.get(this.localId);
    this.knife.visible = tl?.kind === 'chop';
    this.spoon.visible = tl?.kind === 'stir';
    this.washSet.visible = tl?.kind === 'wash';
    if (tl && me) {
      // tools point from the station toward the chef (handle on the chef's side)
      const ry = Math.atan2(me.pos.x - tl.x, me.pos.z - tl.z);
      if (tl.kind === 'wash') {
        // local -z points away from the chef (screen up), +x is screen right
        const w = this.washSet;
        // the plate being scrubbed sits on top of the water (TOP + 0.02), the rest of the stack below
        const top = TOP + 0.03;
        w.position.set(tl.x, top, tl.z);
        w.rotation.set(0, ry, 0);
        const R = 0.21;
        w.updateMatrixWorld(true);
        const plate = w.children[0];
        this.dirtSpots.forEach((m, i) => {
          const sp = tl.spots?.[i];
          m.visible = !!sp && sp.dirt > 0.01;
          if (!sp) return;
          // lay the spot onto the plate's surface (the plate model's height varies)
          const lx = sp.u * R, lz = -sp.v * R;
          const from = w.localToWorld(new THREE.Vector3(lx, 0.5, lz));
          this.washRay.set(from, new THREE.Vector3(0, -1, 0));
          const hit = this.washRay.intersectObject(plate, true)[0];
          const ly = hit ? w.worldToLocal(hit.point.clone()).y : 0.05;
          m.position.set(lx, ly + 0.004 + i * 0.001, lz);
          m.scale.setScalar(sp.r * R * (0.45 + sp.dirt * 0.55));
          (m.material as THREE.MeshStandardMaterial).opacity = 0.25 + sp.dirt * 0.75;
        });
        const sg = tl.sponge ?? { u: 0, v: 0 };
        const wob = (tl.scrub ?? 0) * Math.sin(this.time * 40) * 0.25;
        this.sponge.position.set(sg.u * R, 0.07, -sg.v * R);
        this.sponge.rotation.set(0, wob, 0);
      } else if (tl.kind === 'chop') {
        const side = ((tl.cuts % 7) / 6 - 0.5) * 0.2;
        const k = this.knife;
        k.position.set(tl.x + Math.cos(ry) * side, TOP + 0.05 + tl.knife * 0.3, tl.z - Math.sin(ry) * side);
        k.rotation.set(0, ry, 0);
        k.rotateX(-0.12 - tl.knife * 0.22 + tl.pulse * 0.08);
      } else {
        const s = this.spoon;
        const a = tl.spoon;
        s.position.set(tl.x + Math.cos(a) * 0.1, TOP + 0.17, tl.z + Math.sin(a) * 0.1);
        s.rotation.set(0, 0, 0);
        s.rotateY(-a);
        s.rotateZ(-0.38 - Math.min(0.2, tl.speed * 0.015));
      }
    }
    // throw arc
    const arc = this.aimArc;
    this.arcDots.forEach((d, i) => {
      const p = arc && arc.length > 1 ? arc[Math.round((i / (this.arcDots.length - 1)) * (arc.length - 1))] : null;
      d.visible = !!p;
      if (p) { d.position.copy(p); d.scale.setScalar(0.6 + (i / this.arcDots.length) * 0.6); }
    });
    if (arc && arc.length) {
      const end = arc[arc.length - 1];
      this.landRing.visible = true;
      this.landRing.position.set(end.x, end.y + 0.02, end.z);
      this.landRing.scale.setScalar(1 + Math.sin(this.time * 10) * 0.08);
    } else this.landRing.visible = false;
  }

  private updateCamera(dt: number) {
    const map = this.map;
    const me = this.chefs.get(this.localId);
    // close-up for minigames: over the chef's shoulder, looking down onto the station
    this.focusK += ((this.focus ? 1 : 0) - this.focusK) * Math.min(1, dt * 6);
    if (this.focus && me) {
      let dx = this.focus.x - me.pos.x, dz = this.focus.z - me.pos.z;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const fpos = new THREE.Vector3(this.focus.x - dx * 0.78, TOP + 1.72, this.focus.z - dz * 0.78);
      const flook = new THREE.Vector3(this.focus.x + dx * 0.05, TOP + 0.08, this.focus.z + dz * 0.05);
      const k = Math.min(1, dt * 7);
      this.camPos.lerp(fpos, k); this.camLook.lerp(flook, k);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      const cv = me.chef.root;
      cv.visible = this.focusK < 0.6; // keep our own head out of the shot
      this.lights.sun.position.set(this.focus.x - 6, 14, this.focus.z + 8);
      this.lights.sun.target.position.set(this.focus.x, 0, this.focus.z);
      return;
    }
    if (me) me.chef.root.visible = true;
    const aspect = this.camera.aspect;
    // fit the whole kitchen: vertical fov 36° → visible width ≈ 0.65·d·aspect, visible depth ≈ 0.78·d
    const halfTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const fitW = (map.w + 0.6) / (2 * halfTan * Math.max(0.5, aspect));
    const fitH = (map.h + 3.6) /(2 * halfTan / Math.sin(0.95 * this.settings.tilt));
    const followX = map.w > 15 && fitW > fitH * 1.25;
    const tilt = 0.95 * this.settings.tilt;
    // phones: no grass border – the kitchen fills the screen and the camera follows the chef instead
    const phone = Math.min(window.innerWidth, window.innerHeight) < 560;
    let dist: number;
    let tx = (map.w - 1) / 2, tz = (map.h - 1) / 2 + 0.3;
    if (phone) {
      // zoom so the kitchen covers the screen (measured last frame), then follow the chef but never
      // past the kitchen walls
      dist = Math.min(18, Math.max(5, this.phoneDist)) / this.settings.zoom;
      const e = this.phoneExt;
      const cx = (map.w - 1) / 2, cz = (map.h - 1) / 2 + 0.3;
      const loX = -0.55 + e.left, hiX = map.w - 0.45 - e.right;
      const loZ = -0.9 + e.up, hiZ = map.h - 0.3 - e.down;
      if (me) {
        tx = loX < hiX ? THREE.MathUtils.clamp(me.pos.x, loX, hiX) : cx;
        tz = loZ < hiZ ? THREE.MathUtils.clamp(me.pos.z, loZ, hiZ) : cz;
      }
    } else {
      dist = Math.max(9, followX ? Math.max(fitH, 15 / (2 * halfTan * Math.max(0.5, aspect))) : Math.max(fitW, fitH));
      dist = Math.min(dist, aspect < 0.8 ? 36 : 26) / this.settings.zoom;
      if (me) {
        if (followX) tx = THREE.MathUtils.clamp(me.pos.x, 5, map.w - 6);
        else tx += (me.pos.x - tx) * 0.12;
        tz += (me.pos.z - tz) * 0.12;
      }
    }
    // look around a little toward the mouse
    if (me) { tx += this.lookAhead.x; tz += this.lookAhead.z; }
    const look = new THREE.Vector3(tx, 0.4, tz - 0.25);
    const pos = new THREE.Vector3(tx, dist * Math.sin(tilt), tz + dist * Math.cos(tilt) * 0.82);
    const k = this.firstFrame ? 1 : Math.min(1, dt * 4 * this.settings.follow);
    this.camPos.lerp(pos, k); this.camLook.lerp(look, k);
    if (this.firstFrame) { this.camPos.copy(pos); this.camLook.copy(look); }
    this.camera.position.copy(this.camPos);
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const a = Math.min(0.25, this.shakeT * 0.3);
      this.camera.position.x += (Math.random() - 0.5) * a; this.camera.position.y += (Math.random() - 0.5) * a;
    }
    this.camera.lookAt(this.camLook);
    if (phone) this.measurePhoneView(map, tx, tz);
    // keep the shadow camera on the action
    this.lights.sun.position.set(tx - 6, 14, tz + 8);
    this.lights.sun.target.position.set(tx, 0, tz - 1.5);
  }

  /** Phone camera: distance and how far the screen reaches from the look point (counter height). */
  private phoneDist = 10;
  private phoneExt = { left: 5, right: 5, up: 3, down: 3 };
  private measurePhoneView(map: GameMap, tx: number, tz: number) {
    const h = TOP - 0.1;
    // the left 72 px hold the order rail on phones: keep the kitchen to the right of it
    const l = this.groundPoint(72, window.innerHeight * 0.55, h), r = this.groundPoint(window.innerWidth - 1, window.innerHeight * 0.55, h);
    const u = this.groundPoint(window.innerWidth / 2, 1, h), d = this.groundPoint(window.innerWidth / 2, window.innerHeight - 1, h);
    if (!l || !r || !u || !d) return;
    this.phoneExt = { left: tx - l.x, right: r.x - tx, up: tz - u.z, down: d.z - tz };
    // cover: the tighter of width/depth fits exactly, the other one scrolls with the chef
    const w = r.x - l.x, dep = d.z - u.z;
    const ratio = Math.min(w / (map.w + 0.2), dep / (map.h + 1.4));
    if (ratio > 0.2 && Math.abs(ratio - 1) > 0.01) this.phoneDist = this.phoneDist / Math.pow(ratio, 0.35);
  }

  /** Screen point → world point on the horizontal plane at height h. */
  groundPoint(cx: number, cy: number, h = 0): THREE.Vector3 | null {
    const v = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(v, this.camera);
    const hit = new THREE.Vector3();
    return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), hit) ? hit : null;
  }

  /** Raycast screen point to a tile coordinate. */
  pickTile(cx: number, cy: number): [number, number] | null {
    const v = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(v, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);
    const hit = new THREE.Vector3();
    if (!rc.ray.intersectPlane(plane, hit)) return null;
    const x = Math.round(hit.x), z = Math.round(hit.z);
    if (x < 0 || z < 0 || x >= this.map.w || z >= this.map.h) return null;
    return [x, z];
  }
}

function escapeHtml(s: string) { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)); }
