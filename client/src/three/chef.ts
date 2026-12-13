// The "Goofy" chef: a big-headed, simple and funny character with lots of customisation
// (5 body shapes, 39 hats, hair, eyes, mouths, brows, noses, face/neck/back accessories,
// outfits with patterns, colours and size) and procedural animation.
import * as THREE from 'three';
import { normalizeSkin } from '../../../shared/content';
import type { SkinConfig } from '../../../shared/types';
import { galaxyTexture, mat } from './materials';

const geoCache = new Map<string, THREE.BufferGeometry>();
const G = <T extends THREE.BufferGeometry>(key: string, make: () => T): T => {
  let g = geoCache.get(key) as T | undefined;
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
};
const sphere = (r: number, w = 24, h = 18) => G(`s${r}${w}${h}`, () => new THREE.SphereGeometry(r, w, h));
const dome = (r: number, theta = Math.PI / 2, w = 28) => G(`d${r}${theta}${w}`, () => new THREE.SphereGeometry(r, w, 14, 0, Math.PI * 2, 0, theta));
const cyl = (rt: number, rb: number, h: number, seg = 24, open = false) => G(`c${rt}${rb}${h}${seg}${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
const cone = (r: number, h: number, seg = 20) => G(`k${r}${h}${seg}`, () => new THREE.ConeGeometry(r, h, seg));
const torus = (r: number, t: number, arc = Math.PI * 2, seg = 32) => G(`t${r}${t}${arc}${seg}`, () => new THREE.TorusGeometry(r, t, 10, seg, arc));
const box = (w: number, h: number, d: number) => G(`b${w}${h}${d}`, () => new THREE.BoxGeometry(w, h, d));
const capsule = (r: number, l: number) => G(`cp${r}${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 14));

export function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  return o;
}

function starShape(outer = 1, inner = 0.45, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}
function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9); s.bezierCurveTo(-1.6, 0.2, -0.7, 1.3, 0, 0.45); s.bezierCurveTo(0.7, 1.3, 1.6, 0.2, 0, -0.9);
  return s;
}
export const starGeo = () => G('star', () => new THREE.ExtrudeGeometry(starShape(), { depth: 0.35, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }).center());
const heartGeo = () => G('heart', () => new THREE.ExtrudeGeometry(heartShape(), { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }).center());

// ------------------------------------------------------------------ shapes
interface Dims { h: number; r: number; headY: number; headR: number }
export const SHAPES: Record<string, Dims> = {
  chibi: { h: 0.52, r: 0.27, headY: 0.86, headR: 0.36 },
  bean: { h: 0.74, r: 0.32, headY: 0.94, headR: 0.32 },
  round: { h: 0.56, r: 0.37, headY: 0.84, headR: 0.3 },
  tall: { h: 0.86, r: 0.24, headY: 1.13, headR: 0.3 },
  tiny: { h: 0.36, r: 0.22, headY: 0.66, headR: 0.34 },
};

function bodyPoints(d: Dims, y0 = 0, y1 = 1, grow = 0): THREE.Vector2[] {
  const { h, r } = d;
  const pts = [[0.001, 0], [r * 0.78, 0.01], [r, h * 0.22], [r * 1.02, h * 0.55], [r * 0.9, h * 0.86], [r * 0.6, h * 1.0], [0.001, h * 1.06]];
  const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return curve.getPoints(36).filter((p) => p.y >= y0 * h - 1e-6 && p.y <= y1 * h + 1e-6).map((p) => new THREE.Vector2(Math.max(0.001, p.x + (p.x > 0.01 ? grow : 0)), p.y));
}
const bodyGeo = (shape: string, d: Dims, y0 = 0, y1 = 1.1, grow = 0, phiStart = 0, phiLen = Math.PI * 2) =>
  G(`body${shape}${y0}${y1}${grow}${phiStart}${phiLen}`, () => new THREE.LatheGeometry(bodyPoints(d, y0, y1, grow), 36, phiStart, phiLen));

// pattern textures for outfits
const patCache = new Map<string, THREE.Texture>();
const clothCache = new Map<string, THREE.Material>();
function patternTex(color: string, pattern: string): THREE.Texture | null {
  if (pattern === 'plain') return null;
  const key = color + pattern;
  let t = patCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = color; g.fillRect(0, 0, 128, 128);
  const base = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 }; base.getHSL(hsl);
  const alt = new THREE.Color().setHSL(hsl.h, hsl.s, hsl.l > 0.6 ? hsl.l - 0.25 : Math.min(0.95, hsl.l + 0.3)).getStyle();
  g.fillStyle = alt;
  if (pattern === 'stripes') for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 14);
  if (pattern === 'dots') for (let y = 8; y < 128; y += 32) for (let x = (y / 32) % 2 ? 24 : 8; x < 128; x += 32) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); }
  if (pattern === 'checker') for (let y = 0; y < 128; y += 32) for (let x = (y / 32) % 2 ? 32 : 0; x < 128; x += 64) g.fillRect(x, y, 32, 32);
  if (pattern === 'stars') for (let i = 0; i < 6; i++) {
    const x = 16 + (i % 3) * 44, y = 22 + Math.floor(i / 3) * 64 + (i % 2) * 14;
    g.beginPath();
    for (let k = 0; k < 10; k++) { const rr = k % 2 ? 5 : 12; const a = (k / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.fill();
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  patCache.set(key, t);
  return t;
}
function clothMat(color: string, pattern: string): THREE.Material {
  const tex = patternTex(color, pattern);
  if (!tex) return mat(color, { rough: 0.72 });
  const key = color + pattern;
  let m = clothCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 }); clothCache.set(key, m); }
  return m;
}
const shade = (c: string, dl: number) => new THREE.Color(c).offsetHSL(0, 0, dl).getStyle();

export interface ChefAnim {
  speed: number; holding: boolean; work: string | null; dash: boolean; stun: boolean; emote: number; spraying: boolean;
}

/** How a hat sits: 'band' = headband/ears (hair stays free), 'top' = sits on top of the head, 'cover' = covers the crown. */
export type HatKind = 'none' | 'band' | 'top' | 'cover';
const BAND_HATS = new Set(['hat_bandana', 'hat_flower', 'hat_antenna', 'hat_bunny', 'hat_cat', 'hat_devil', 'hat_halo']);
const TOP_HATS = new Set(['hat_toque', 'hat_star', 'hat_tall', 'hat_party', 'hat_cone', 'hat_fez', 'hat_crown', 'hat_burger', 'hat_cowboy',
  'hat_tophat', 'hat_sombrero', 'hat_wizard', 'hat_santa', 'hat_pirate']);
export function hatKind(hat: string): HatKind {
  if (!hat || hat === 'hat_none') return 'none';
  if (BAND_HATS.has(hat)) return 'band';
  if (TOP_HATS.has(hat)) return 'top';
  return 'cover';
}

export class Chef {
  root = new THREE.Group();
  private sizeG = new THREE.Group();
  private body = new THREE.Group();
  private parts = new THREE.Group();
  private head = new THREE.Group();
  private hatG = new THREE.Group();
  private handL!: THREE.Mesh; private handR!: THREE.Mesh;
  private footL!: THREE.Mesh; private footR!: THREE.Mesh;
  private eyes = new THREE.Group();
  private spinners: THREE.Object3D[] = [];
  private bobbers: THREE.Object3D[] = [];
  private flames: THREE.Object3D[] = [];
  private dizzy = new THREE.Group();
  private ring: THREE.Mesh;
  private d: Dims = SHAPES.chibi;
  private phase = 0; private t = Math.random() * 10; private blinkT = 2 + Math.random() * 3; private emoteSpin = 0;
  skinKey = '';
  /** approximate height of the top of the head (without hat), in world units */
  get headTop() { return (this.d.headY + this.d.headR) * this.sizeG.scale.x; }
  /** height of the eyes, used to frame close-ups */
  get eyeY() { return this.d.headY * this.sizeG.scale.x; }

  constructor(skin: SkinConfig, color?: string, private showRing = true) {
    this.root.add(this.sizeG);
    this.sizeG.add(this.body);
    this.body.add(this.parts);
    const ringMat = new THREE.MeshBasicMaterial({ color: color ?? '#ffffff', transparent: true, opacity: 0.6, depthWrite: false });
    this.ring = new THREE.Mesh(G('ring', () => new THREE.RingGeometry(0.42, 0.5, 40)), ringMat);
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.015; this.ring.visible = showRing && !!color;
    this.root.add(this.ring);
    for (let i = 0; i < 3; i++) {
      const s = mesh(starGeo(), mat('#ffd84a', { emissive: '#ffb800', ei: 0.6 }));
      s.scale.setScalar(0.06);
      this.dizzy.add(s);
    }
    this.dizzy.visible = false;
    this.sizeG.add(this.dizzy);
    this.setSkin(skin);
  }

  setSkin(raw: SkinConfig) {
    const skin = normalizeSkin(raw);
    const key = JSON.stringify(skin);
    if (key === this.skinKey) return;
    this.skinKey = key;
    this.parts.clear();
    this.head.clear(); this.hatG.clear(); this.eyes.clear();
    this.spinners = []; this.bobbers = []; this.flames = [];
    if (this.footL) this.sizeG.remove(this.footL, this.footR);
    if (this.handL) this.body.remove(this.handL, this.handR);
    const d = (this.d = SHAPES[skin.shape] ?? SHAPES.chibi);
    this.sizeG.scale.setScalar(skin.size);
    const bodyM = mat(skin.body, { rough: 0.5 });
    this.parts.add(mesh(bodyGeo(skin.shape, d), bodyM));
    // head
    this.head.position.y = d.headY;
    this.head.add(mesh(sphere(d.headR, 32, 24), bodyM));
    this.parts.add(this.head);
    this.head.add(this.eyes);
    this.dizzy.position.y = d.headY + d.headR + 0.25;
    // feet & hands
    const shoeM = mat(skin.shoeColor, { rough: 0.55 });
    const footGeo = G('foot', () => { const g = new THREE.SphereGeometry(0.1, 16, 12); g.scale(1, 0.6, 1.35); return g; });
    this.footL = mesh(footGeo, shoeM, -d.r * 0.5, 0.05, 0.03);
    this.footR = mesh(footGeo, shoeM, d.r * 0.5, 0.05, 0.03);
    this.sizeG.add(this.footL, this.footR);
    const handM = skin.gloves ? mat('#ffffff', { rough: 0.45 }) : bodyM;
    this.handL = mesh(sphere(0.085), handM); this.handR = mesh(sphere(0.085), handM);
    this.body.add(this.handL, this.handR);
    this.buildOutfit(skin);
    this.buildFace(skin);
    const lift = this.buildHair(skin);
    this.buildHat(skin, lift);
    this.buildAccessory(skin);
    this.buildNeck(skin);
    this.buildBack(skin);
  }

  // place an object on the head sphere surface (yaw around Y, pitch up)
  private onHead(o: THREE.Object3D, yaw: number, pitch: number, out = 0) {
    const r = this.d.headR + out;
    o.position.set(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r);
    o.lookAt(o.position.clone().multiplyScalar(2));
    this.head.add(o);
    return o;
  }
  private onBody(o: THREE.Object3D, yFrac: number, yaw: number, out = 0) {
    const pts = bodyPoints(this.d);
    const y = yFrac * this.d.h;
    let r = 0.2;
    for (let i = 1; i < pts.length; i++) if (pts[i].y >= y) { const a = pts[i - 1], b = pts[i]; r = a.x + ((y - a.y) / (b.y - a.y || 1)) * (b.x - a.x); break; }
    r += out;
    o.position.set(Math.sin(yaw) * r, y, Math.cos(yaw) * r);
    o.lookAt(o.position.x * 2, y, o.position.z * 2);
    this.parts.add(o);
    return o;
  }

  // ------------------------------------------------------------ face
  private buildFace(skin: Required<SkinConfig>) {
    const white = mat('#ffffff', { rough: 0.2 });
    const dark = mat('#1d1820', { rough: 0.25 });
    const iris = mat(skin.eyeColor, { rough: 0.2 });
    const S = this.d.headR / 0.33;
    const eye = (side: number, big = 1, yaw = 0.36) => {
      const g = new THREE.Group();
      g.scale.setScalar(S);
      const style = skin.face;
      if (style === 'face_closed') {
        const a = mesh(torus(0.05, 0.014, Math.PI, 16), dark); g.add(a);
      } else {
        if (style !== 'face_dots') {
          const w = mesh(G('eyeW', () => { const s = new THREE.SphereGeometry(0.085, 20, 16); s.scale(1, 1.2, 0.5); return s; }), white);
          w.scale.setScalar(big); g.add(w);
        }
        if (style === 'face_star') { const st = mesh(starGeo(), mat('#ffc61a', { emissive: '#ff9d00', ei: 0.4 }), 0, 0, 0.045); st.scale.setScalar(0.05 * big); g.add(st); }
        else if (style === 'face_heart') { const h = mesh(heartGeo(), mat('#ff3d6e', { emissive: '#c4002e', ei: 0.3 }), 0, 0, 0.045); h.scale.setScalar(0.04 * big); g.add(h); }
        else if (style === 'face_spiral') { for (let i = 0; i < 3; i++) g.add(mesh(torus(0.018 + i * 0.018, 0.006, Math.PI * 2, 20), dark, 0, 0, 0.044)); }
        else {
          const pr = style === 'face_dots' ? 0.055 : style === 'face_focus' ? 0.038 : 0.048 * big;
          const p = mesh(G('pupil' + pr + style, () => { const s = new THREE.SphereGeometry(pr, 16, 12); s.scale(1, style === 'face_dots' ? 1.35 : 1.15, 0.55); return s; }), style === 'face_dots' ? dark : iris, 0, -0.006, 0.04);
          g.add(p);
          if (style !== 'face_dots') g.add(mesh(sphere(0.012 * big, 8, 6), dark, 0, -0.006, 0.062));
          g.add(mesh(sphere(0.015, 8, 6), white, 0.018, 0.02, 0.066));
        }
        if (style === 'face_sleepy') {
          const lid = mesh(G('lid', () => new THREE.SphereGeometry(0.09, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), mat(skin.body, { rough: 0.5 }), 0, 0.004, 0.004);
          lid.scale.set(1, 1.25, 0.6); lid.rotation.x = 0.2; g.add(lid);
        }
      }
      this.onHead(g, yaw * side, 0.1, 0.0);
      this.head.remove(g);
      this.eyes.add(g);
      return g;
    };
    if (skin.face === 'face_cyclops') eye(0, 1.6, 0);
    else if (skin.face === 'face_wink') {
      eye(-1);
      const closed = new THREE.Group(); closed.scale.setScalar(S);
      closed.add(mesh(torus(0.05, 0.014, Math.PI, 16), dark));
      this.onHead(closed, 0.36, 0.1, 0.005);
    } else if (skin.face === 'face_silly') { eye(-1, 1.3); eye(1, 0.75); }
    else if (skin.face === 'face_big') { eye(-1, 1.35, 0.4); eye(1, 1.35, 0.4); }
    else { eye(-1); eye(1); }

    // brows
    const browY = skin.face === 'face_big' ? 0.42 : 0.36;
    const browM = mat(shade(skin.hairColor, -0.05), { rough: 0.6 });
    const brow = (side: number, rot: number, w = 0.11, th = 0.022) => {
      const g = new THREE.Group(); g.scale.setScalar(S);
      const b = mesh(box(w, th, 0.02), browM); b.rotation.z = rot; g.add(b);
      this.onHead(g, side * 0.36, browY, 0.008);
    };
    switch (skin.brows) {
      case 'normal': brow(-1, -0.12); brow(1, 0.12); break;
      case 'thick': brow(-1, -0.1, 0.13, 0.04); brow(1, 0.1, 0.13, 0.04); break;
      case 'angry': brow(-1, -0.45); brow(1, 0.45); break;
      case 'worried': brow(-1, 0.4); brow(1, -0.4); break;
      case 'uni': { const g = new THREE.Group(); g.scale.setScalar(S); g.add(mesh(box(0.38, 0.035, 0.02), browM)); this.onHead(g, 0, browY, 0.012); break; }
    }
    if (skin.face === 'face_focus' && skin.brows === 'none') { brow(-1, -0.35); brow(1, 0.35); }

    // nose
    const noseM = mat(shade(skin.body, -0.06), { rough: 0.45 });
    switch (skin.nose) {
      case 'button': { const n = mesh(sphere(0.035 * S, 12, 10), noseM); this.onHead(n, 0, -0.08, 0.005); break; }
      case 'round': { const n = mesh(sphere(0.06 * S, 14, 12), mat(shade(skin.body, -0.1), { rough: 0.4 })); this.onHead(n, 0, -0.08, 0.01); break; }
      case 'long': { const g = new THREE.Group(); const n = mesh(cone(0.04 * S, 0.16 * S, 12), noseM); n.rotation.x = Math.PI / 2; n.position.z = 0.07 * S; g.add(n); this.onHead(g, 0, -0.08, 0); break; }
      case 'pig': {
        const g = new THREE.Group(); g.scale.setScalar(S);
        const n = mesh(cyl(0.055, 0.055, 0.05, 18), mat('#ff9fb4', { rough: 0.45 })); n.rotation.x = Math.PI / 2; g.add(n);
        for (const s of [-1, 1]) g.add(mesh(sphere(0.012, 8, 6), dark, s * 0.02, 0, 0.026));
        this.onHead(g, 0, -0.1, 0.01); break;
      }
    }

    // mouth
    const m = new THREE.Group(); m.scale.setScalar(S);
    const pinkM = mat('#ff6b8b', { rough: 0.4 });
    switch (skin.mouth) {
      case 'grin': { const a = mesh(torus(0.08, 0.016, Math.PI, 20), dark); a.rotation.z = Math.PI; m.add(a); const t = mesh(G('teethHalf', () => new THREE.CircleGeometry(0.075, 20, Math.PI, Math.PI)), white, 0, 0, 0.004); m.add(t); break; }
      case 'open': { const o = mesh(G('openM', () => { const s = new THREE.SphereGeometry(0.05, 16, 12); s.scale(1.2, 1, 0.4); return s; }), mat('#5a1a22', { rough: 0.6 })); m.add(o); m.add(mesh(sphere(0.025, 10, 8), pinkM, 0, -0.022, 0.01)); break; }
      case 'teeth': { const a = mesh(torus(0.06, 0.014, Math.PI, 20), dark); a.rotation.z = Math.PI; m.add(a); for (const s of [-1, 1]) m.add(mesh(box(0.025, 0.035, 0.012), white, s * 0.014, -0.075, 0)); break; }
      case 'tongue': { const a = mesh(torus(0.06, 0.014, Math.PI, 20), dark); a.rotation.z = Math.PI; m.add(a); const tg = mesh(capsule(0.025, 0.03), pinkM, 0.015, -0.07, 0.01); tg.rotation.x = 0.4; m.add(tg); break; }
      case 'cat': for (const s of [-1, 1]) { const a = mesh(torus(0.028, 0.012, Math.PI, 12), dark, s * 0.028, 0, 0); a.rotation.z = Math.PI; m.add(a); } break;
      case 'o': m.add(mesh(torus(0.025, 0.011, Math.PI * 2, 16), dark)); break;
      case 'flat': m.add(mesh(box(0.09, 0.016, 0.02), dark)); break;
      case 'frown': { const a = mesh(torus(0.05, 0.014, Math.PI, 20), dark, 0, -0.03, 0); m.add(a); break; }
      default: { const a = mesh(torus(0.06, 0.015, Math.PI, 20), dark); a.rotation.z = Math.PI; m.add(a); }
    }
    this.onHead(m, 0, -0.3, -0.003);
    if (skin.cheeks) {
      const blushM = mat('#ff7f93', { opacity: 0.5, rough: 1 });
      for (const s of [-1, 1]) { const c = new THREE.Mesh(G('blush', () => new THREE.CircleGeometry(0.05, 20)), blushM); c.scale.setScalar(S); this.onHead(c, s * 0.62, -0.15, 0.004); }
    }
  }

  // ------------------------------------------------------------ outfit
  private buildOutfit(skin: Required<SkinConfig>) {
    const d = this.d, sh = skin.shape;
    const oc = skin.outfitColor;
    const om = clothMat(oc, skin.pattern);
    const add = (o: THREE.Object3D) => { this.parts.add(o); return o; };
    const shell = (y0: number, y1: number, m: THREE.Material, grow = 0.018, ps = 0, pl = Math.PI * 2) => add(mesh(bodyGeo(sh, d, y0, y1, grow, ps, pl), m));
    const buttons = (color: string, y0: number, n: number, yaw = 0, step = 0.18) => {
      for (let i = 0; i < n; i++) this.onBody(mesh(sphere(0.022, 10, 8), mat(color, { rough: 0.3, metal: 0.4 })), y0 - i * step, yaw, 0.012);
    };
    const collar = (m: THREE.Material, y = 0.98) => { const c = mesh(torus(d.r * 0.62, 0.035), m, 0, d.h * y, 0); c.rotation.x = Math.PI / 2; add(c); };
    switch (skin.outfit) {
      case 'outfit_apron': {
        shell(0.08, 0.95, om, 0.016, -1.15, 2.3);
        collar(om, 0.97);
        this.onBody(mesh(box(0.15, 0.09, 0.02), mat(shade(oc, -0.08), { rough: 0.7 })), 0.35, 0, 0.022);
        break;
      }
      case 'outfit_chef': shell(0.04, 1.0, om); collar(om); buttons('#2b2b2b', 0.85, 3, -0.3); buttons('#2b2b2b', 0.85, 3, 0.3); break;
      case 'outfit_tshirt': shell(0.35, 1.0, om); collar(mat(shade(oc, -0.12)), 0.97); this.onBody(mesh(starGeo(), mat('#ffffff', { rough: 0.5 })), 0.65, 0, 0.02).scale.setScalar(0.05); break;
      case 'outfit_raincoat': {
        shell(0.03, 1.0, om); collar(om);
        buttons('#ffffff', 0.85, 4, 0, 0.2);
        const hood = mesh(torus(0.22, 0.07, Math.PI * 1.2, 24), om, 0, d.h * 1.02, -d.r * 0.55); hood.rotation.set(-0.5, 0, -Math.PI * 0.1); add(hood);
        break;
      }
      case 'outfit_hoodie': {
        shell(0.04, 1.02, om);
        const hood = mesh(torus(0.22, 0.08, Math.PI * 1.2, 24), om, 0, d.h * 1.02, -d.r * 0.55); hood.rotation.set(-0.4, 0, -Math.PI * 0.1); add(hood);
        this.onBody(mesh(box(0.26, 0.11, 0.03), mat(shade(oc, -0.1), { rough: 0.8 })), 0.35, 0, 0.02);
        for (const s of [-1, 1]) this.onBody(mesh(cyl(0.008, 0.008, 0.14, 6), mat('#ffffff')), 0.82, s * 0.2, 0.02);
        break;
      }
      case 'outfit_sailor': {
        shell(0.04, 1.0, mat('#ffffff', { rough: 0.6 }));
        const c = mesh(bodyGeo(sh, d, 0.78, 1.02, 0.03, Math.PI * 0.55, Math.PI * 0.9), om); add(c);
        const tie = new THREE.Group(); tie.add(mesh(cone(0.06, 0.12, 3), mat('#e53935'))); (tie.children[0] as THREE.Mesh).rotation.z = Math.PI;
        this.onBody(tie, 0.8, 0, 0.03);
        for (let i = 0; i < 2; i++) { const s = mesh(torus(d.r * 1.03, 0.012), om, 0, d.h * (0.15 + i * 0.06), 0); s.rotation.x = Math.PI / 2; add(s); }
        break;
      }
      case 'outfit_overalls': {
        shell(0.02, 0.6, om);
        shell(0.6, 0.9, om, 0.022, -0.65, 1.3);
        for (const s of [-1, 1]) {
          this.onBody(mesh(box(0.05, d.h * 0.4, 0.03), om), 0.95, s * 0.38, 0.0);
          this.onBody(mesh(sphere(0.025, 10, 8), mat('#f2c14e', { metal: 0.8, rough: 0.3 })), 0.82, s * 0.4, 0.028);
        }
        break;
      }
      case 'outfit_kimono': {
        shell(0.03, 1.0, om);
        shell(0.4, 0.55, mat('#f6e7c1', { rough: 0.6 }), 0.032);
        for (const s of [-1, 1]) this.onBody(mesh(box(0.05, 0.26, 0.02), mat('#ffffff')), 0.84, s * 0.14, 0.022).rotateZ(s * 0.5);
        break;
      }
      case 'outfit_dino': {
        shell(0.02, 1.02, om);
        this.onBody(mesh(G('belly', () => { const s = new THREE.SphereGeometry(0.2, 18, 14); s.scale(1, 1.2, 0.35); return s; }), mat('#f6eab0', { rough: 0.7 })), 0.45, 0, -0.04);
        for (let i = 0; i < 4; i++) { const sp = mesh(cone(0.06, 0.14, 4), mat('#f2c14e', { rough: 0.5 })); this.onBody(sp, 0.25 + i * 0.22, Math.PI, 0.02); sp.rotateX(-Math.PI / 2); }
        const tail = mesh(cone(0.11, 0.42, 14), om, 0, d.h * 0.18, -d.r - 0.12); tail.rotation.x = -1.2; add(tail);
        break;
      }
      case 'outfit_hero': {
        shell(0.03, 1.0, om);
        shell(0.28, 0.38, mat('#f2c14e', { metal: 0.6, rough: 0.3 }), 0.03);
        this.onBody(mesh(starGeo(), mat('#ffffff', { emissive: '#ffffff', ei: 0.2 })), 0.7, 0, 0.03).scale.setScalar(0.07);
        break;
      }
      case 'outfit_tux': {
        shell(0.03, 1.0, mat('#22222a', { rough: 0.45 }));
        shell(0.5, 1.0, mat('#ffffff', { rough: 0.5 }), 0.024, -0.35, 0.7);
        buttons('#22222a', 0.82, 2);
        this.bowtie(oc === '#ffffff' ? '#d32f2f' : oc, 0.97);
        break;
      }
      case 'outfit_astronaut': {
        shell(0.03, 1.02, mat('#f4f6fa', { rough: 0.5 }));
        add(mesh(box(0.38, d.h * 0.6, 0.18), mat('#d7dce4', { rough: 0.5 }), 0, d.h * 0.55, -d.r - 0.06));
        this.onBody(mesh(box(0.2, 0.12, 0.03), mat('#3a4357')), 0.6, 0, 0.03);
        ['#ff5252', '#ffd740', '#69f0ae'].forEach((c, i) => this.onBody(mesh(sphere(0.018, 8, 6), mat(c, { emissive: c, ei: 0.8 })), 0.6, -0.12 + i * 0.12, 0.05));
        collar(mat(oc, { metal: 0.6, rough: 0.3 }), 1.0);
        break;
      }
      case 'outfit_galaxy': {
        const gm = new THREE.MeshStandardMaterial({ map: galaxyTexture(), roughness: 0.4, emissive: new THREE.Color('#4b2a99'), emissiveIntensity: 0.35 });
        shell(0.03, 1.0, gm);
        collar(mat('#f2c14e', { metal: 0.8, rough: 0.25 }));
        break;
      }
    }
  }

  private bowtie(color: string, yFrac: number) {
    const g = new THREE.Group();
    const m = mat(color, { rough: 0.45 });
    for (const s of [-1, 1]) { const c = mesh(cone(0.05, 0.1, 12), m, s * 0.05, 0, 0); c.rotation.z = s * Math.PI / 2; g.add(c); }
    g.add(mesh(sphere(0.025, 10, 8), m));
    this.onBody(g, yFrac, 0, 0.035);
  }

  // ------------------------------------------------------------ hair (relative to head centre, designed for r=0.33)
  private buildHair(skin: Required<SkinConfig>): number {
    const g = new THREE.Group();
    g.scale.setScalar(this.d.headR / 0.33);
    const hm = mat(skin.hairColor, { rough: 0.65 });
    const add = (o: THREE.Object3D) => { g.add(o); return o; };
    const kind = hatKind(skin.hat);
    const mode = kind === 'none' || kind === 'band' ? 'show' : skin.hatHair;
    if (mode === 'hide') { this.head.add(g); return 0; }
    if (mode === 'tuck') { this.buildTuckedHair(skin.hair, kind, hm, add); this.head.add(g); return 0; }
    const cap = (theta = 1.25, back = 0.03) => { const c = add(mesh(dome(0.345, theta), hm, 0, 0.0, -back)); c.rotation.x = -0.25; return c; };
    let lift = 0;
    switch (skin.hair) {
      case 'hair_short': cap(); for (let i = 0; i < 3; i++) add(mesh(sphere(0.08, 12, 10), hm, -0.1 + i * 0.1, 0.27, 0.14)); break;
      case 'hair_spiky': cap(1.1); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const c = add(mesh(cone(0.07, 0.22, 8), hm, Math.sin(a) * 0.17, 0.3, Math.cos(a) * 0.15 - 0.03)); c.rotation.set(Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7); } lift = 0.06; break;
      case 'hair_bun': cap(); add(mesh(sphere(0.13, 16, 12), hm, 0, 0.36, -0.12)); lift = 0.05; break;
      case 'hair_pigtails': cap(); for (const s of [-1, 1]) { add(mesh(sphere(0.1, 14, 10), hm, s * 0.34, 0.05, -0.05)); const t = add(mesh(capsule(0.06, 0.16), hm, s * 0.4, -0.12, -0.05)); t.rotation.z = s * 0.3; add(mesh(sphere(0.035, 8, 6), mat('#ff6b8b'), s * 0.31, 0.12, -0.05)); } break;
      case 'hair_ponytail': cap(); { const t = add(mesh(capsule(0.075, 0.28), hm, 0, -0.05, -0.37)); t.rotation.x = 0.35; } add(mesh(sphere(0.045, 10, 8), mat('#ff6b8b'), 0, 0.12, -0.33)); break;
      case 'hair_curly': for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; const r = 0.27 + (i % 2) * 0.05; add(mesh(sphere(0.09, 12, 8), hm, Math.sin(a) * r, 0.16 + (i % 3) * 0.05, Math.cos(a) * r * 0.9 - 0.05)); } add(mesh(sphere(0.24, 18, 14), hm, 0, 0.2, -0.03)); lift = 0.06; break;
      case 'hair_bob': add(mesh(dome(0.37, 2.0), hm, 0, 0, -0.03)).rotation.x = -0.5; break;
      case 'hair_side': cap(); { const sw = add(mesh(G('swoop', () => { const s = new THREE.SphereGeometry(0.16, 16, 12); s.scale(1.4, 0.55, 0.9); return s; }), hm, 0.08, 0.28, 0.12)); sw.rotation.z = -0.35; } break;
      case 'hair_long': cap(1.4); { const p = add(mesh(G('longhair', () => { const s = new THREE.CapsuleGeometry(0.22, 0.35, 6, 14); s.scale(1.25, 1, 0.45); return s; }), hm, 0, -0.22, -0.24)); p.rotation.x = 0.1; } break;
      case 'hair_mohawk': for (let i = 0; i < 6; i++) { const c = add(mesh(cone(0.07, 0.26, 10), hm, 0, 0.32 + Math.sin((i / 5) * Math.PI) * 0.05, 0.2 - i * 0.08)); c.rotation.x = -0.5 + i * 0.18; } lift = 0.08; break;
      case 'hair_afro': add(mesh(sphere(0.48, 24, 18), hm, 0, 0.12, -0.06)); lift = 0.2; break;
    }
    g.position.y = 0;
    this.head.add(g);
    // a hat over sticking-out hair sits on top of it
    if (kind === 'cover') lift += 0.06;
    return lift * (this.d.headR / 0.33);
  }

  /**
   * Hair that fits under a hat: the crown stays under the hat, only what would naturally peek out below the
   * brim is shown (sideburns, nape, fringe under top hats, ponytails, braids, curls around the head).
   */
  private buildTuckedHair(hair: string, kind: HatKind, hm: THREE.Material, add: (o: THREE.Object3D) => THREE.Object3D) {
    if (hair === 'hair_none') return;
    // a thin cap that stays inside every hat: below the brim it frames the face like sideburns + nape
    const capR = kind === 'top' ? 0.34 : 0.336;
    const cap = add(mesh(dome(capR, kind === 'top' ? 1.3 : 1.62), hm, 0, -0.01, -0.035));
    cap.rotation.x = -0.42; // tilted back: covers the nape, leaves the forehead free
    // a few short strands peeking out at the temples
    for (const s of [-1, 1]) add(mesh(sphere(0.07, 12, 10), hm, s * 0.29, 0.02, 0.06));
    const ring = (n: number, y: number, r: number, size: number, from = -Math.PI * 0.62, to = Math.PI * 0.62) => {
      for (let i = 0; i < n; i++) {
        const a = Math.PI + from + ((to - from) * i) / Math.max(1, n - 1);
        add(mesh(sphere(size, 12, 10), hm, Math.sin(a) * r, y + (i % 2) * 0.03, Math.cos(a) * r - 0.03));
      }
    };
    switch (hair) {
      case 'hair_short': case 'hair_side':
        if (kind === 'top') for (let i = 0; i < 3; i++) add(mesh(sphere(0.07, 12, 10), hm, -0.09 + i * 0.09, 0.22, 0.2));
        break;
      case 'hair_spiky':
        // spikes poke out sideways under the brim
        for (let i = 0; i < 7; i++) {
          const a = Math.PI + (-0.75 + (1.5 * i) / 6) * Math.PI;
          const c = add(mesh(cone(0.05, 0.14, 8), hm, Math.sin(a) * 0.31, 0.04, Math.cos(a) * 0.31 - 0.02));
          c.rotation.set(Math.cos(a) * 1.25, 0, -Math.sin(a) * 1.25);
        }
        break;
      case 'hair_bun': add(mesh(sphere(0.1, 14, 10), hm, 0, -0.02, -0.36)); break;
      case 'hair_mohawk': for (let i = 0; i < 3; i++) { const c = add(mesh(cone(0.05, 0.14, 8), hm, 0, 0.05 - i * 0.08, -0.33 - i * 0.02)); c.rotation.x = -1.5 - i * 0.2; } break;
      case 'hair_curly': ring(11, 0.0, 0.32, 0.075); break;
      case 'hair_afro': ring(13, -0.01, 0.35, 0.11, -Math.PI * 0.72, Math.PI * 0.72); ring(7, 0.1, 0.34, 0.09); break;
      case 'hair_bob': {
        const b = add(mesh(dome(0.355, 2.0), hm, 0, -0.03, -0.04)); b.rotation.x = -0.75;
        break;
      }
      case 'hair_pigtails':
        for (const s of [-1, 1]) { add(mesh(sphere(0.09, 14, 10), hm, s * 0.33, -0.02, -0.06)); const t = add(mesh(capsule(0.06, 0.16), hm, s * 0.39, -0.17, -0.06)); t.rotation.z = s * 0.3; add(mesh(sphere(0.035, 8, 6), mat('#ff6b8b'), s * 0.31, 0.06, -0.06)); }
        break;
      case 'hair_ponytail': { const t = add(mesh(capsule(0.075, 0.26), hm, 0, -0.1, -0.37)); t.rotation.x = 0.35; add(mesh(sphere(0.045, 10, 8), mat('#ff6b8b'), 0, 0.05, -0.34)); break; }
      case 'hair_long': { const p = add(mesh(G('longhair', () => { const s = new THREE.CapsuleGeometry(0.22, 0.35, 6, 14); s.scale(1.25, 1, 0.45); return s; }), hm, 0, -0.24, -0.25)); p.rotation.x = 0.1; break; }
    }
  }

  // ------------------------------------------------------------ hats (relative to head centre, designed for r=0.33)
  private buildHat(skin: Required<SkinConfig>, lift: number) {
    const g = this.hatG;
    g.position.y = lift;
    g.scale.setScalar(this.d.headR / 0.33);
    const hc = skin.hatColor;
    const hm = mat(hc, { rough: 0.6 });
    const hm2 = mat(shade(hc, hc === '#ffffff' ? -0.12 : 0.15), { rough: 0.6 });
    const white = mat('#ffffff', { rough: 0.6 });
    const gold = mat('#f2c14e', { metal: 0.9, rough: 0.22, emissive: '#7a5200', ei: 0.15 });
    const steel = mat('#c4ccd4', { metal: 0.85, rough: 0.28 });
    const dark = mat('#1f1b24', { rough: 0.5 });
    const add = (o: THREE.Object3D) => { g.add(o); return o; };
    const capDome = (r = 0.355, theta = 1.25, m: THREE.Material = hm) => add(mesh(dome(r, theta), m));
    const band = (m: THREE.Material = hm, y = 0.17, r = 0.3, t = 0.04) => { const b = add(mesh(torus(r, t), m, 0, y, 0)); b.rotation.x = Math.PI / 2; return b; };
    switch (skin.hat) {
      case 'hat_toque': case 'hat_star': {
        add(mesh(cyl(0.27, 0.29, 0.18, 28), hm, 0, 0.27, 0));
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(mesh(sphere(0.15, 16, 12), hm, Math.sin(a) * 0.17, 0.44, Math.cos(a) * 0.17)); }
        add(mesh(sphere(0.19, 18, 14), hm, 0, 0.5, 0));
        if (skin.hat === 'hat_star') { const st = add(mesh(starGeo(), mat('#ffd447', { emissive: '#ffb300', ei: 0.7, metal: 0.4, rough: 0.3 }), 0, 0.28, 0.29)); st.scale.setScalar(0.08); }
        break;
      }
      case 'hat_tall':
        add(mesh(cyl(0.27, 0.29, 0.18, 28), hm, 0, 0.27, 0));
        add(mesh(cyl(0.29, 0.25, 0.45, 28), hm, 0, 0.55, 0));
        for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; add(mesh(sphere(0.13, 14, 10), hm, Math.sin(a) * 0.19, 0.8, Math.cos(a) * 0.19)); }
        add(mesh(sphere(0.17, 16, 12), hm, 0, 0.86, 0));
        break;
      case 'hat_cap': case 'hat_capback': {
        const c = new THREE.Group();
        c.add(mesh(dome(0.355, 1.25), hm));
        const v = mesh(G('visor', () => new THREE.CylinderGeometry(0.26, 0.26, 0.025, 24, 1, false, -Math.PI / 2, Math.PI)), hm2, 0, 0.12, 0.25); v.rotation.x = 0.15; c.add(v);
        c.add(mesh(sphere(0.035, 8, 6), hm2, 0, 0.355, 0));
        if (skin.hat === 'hat_capback') c.rotation.y = Math.PI;
        add(c);
        break;
      }
      case 'hat_beanie':
        capDome(0.36, 1.45);
        band(hm2, 0.05, 0.355, 0.06);
        add(mesh(sphere(0.09, 12, 10), white, 0, 0.42, 0));
        break;
      case 'hat_bandana':
        band(hm, 0.12, 0.335, 0.055);
        add(mesh(sphere(0.06, 10, 8), hm, 0, 0.12, -0.34));
        for (const s of [-1, 1]) { const tl = add(mesh(box(0.07, 0.18, 0.02), hm, s * 0.05, 0.02, -0.36)); tl.rotation.z = s * 0.3; }
        break;
      case 'hat_beret': {
        const b = add(mesh(G('beret', () => { const s = new THREE.SphereGeometry(0.38, 24, 12); s.scale(1, 0.32, 1); return s; }), hm, 0.03, 0.27, 0)); b.rotation.z = -0.25;
        add(mesh(cyl(0.015, 0.02, 0.06, 6), hm, 0.0, 0.4, 0));
        break;
      }
      case 'hat_bucket':
        capDome(0.35, 1.2);
        add(mesh(cyl(0.34, 0.5, 0.1, 28, true), mat(hc, { rough: 0.7, side: THREE.DoubleSide }), 0, 0.1, 0));
        break;
      case 'hat_pot':
        add(mesh(cyl(0.36, 0.34, 0.3, 28), steel, 0, 0.25, 0));
        band(steel, 0.38, 0.36, 0.02).rotation.x = Math.PI / 2;
        for (const s of [-1, 1]) add(mesh(box(0.14, 0.04, 0.06), dark, s * 0.42, 0.3, 0));
        add(mesh(sphere(0.05, 10, 8), dark, 0, 0.43, 0));
        break;
      case 'hat_party': {
        const c = add(mesh(cone(0.17, 0.5, 24), hm, 0.04, 0.55, 0)); c.rotation.z = -0.15;
        for (let i = 0; i < 3; i++) { const r = add(mesh(torus(0.15 - i * 0.04, 0.014, Math.PI * 2, 24), mat('#ffd447'), 0.03 + i * 0.022, 0.4 + i * 0.13, 0)); r.rotation.set(Math.PI / 2, 0.15, 0); }
        add(mesh(sphere(0.055, 10, 8), mat('#ff5d8f'), 0.12, 0.82, 0));
        break;
      }
      case 'hat_cone': {
        add(mesh(box(0.36, 0.04, 0.36), mat('#ff7a1a', { rough: 0.5 }), 0, 0.3, 0));
        add(mesh(cone(0.18, 0.55, 20), mat('#ff7a1a', { rough: 0.45 }), 0, 0.6, 0));
        for (let i = 0; i < 2; i++) add(mesh(cyl(0.135 - i * 0.05, 0.15 - i * 0.05, 0.06, 20), white, 0, 0.5 + i * 0.16, 0));
        break;
      }
      case 'hat_flower':
        band(mat('#6bb36b'), 0.2, 0.3, 0.025);
        for (let i = 0; i < 5; i++) {
          const a = -0.9 + i * 0.45;
          const fl = new THREE.Group();
          for (let k = 0; k < 5; k++) fl.add(mesh(sphere(0.035, 8, 6), mat(['#ff7eb6', '#ffd447', '#ffffff', '#b28dff', '#ff8a5b'][i]), Math.cos(k * 1.26) * 0.04, Math.sin(k * 1.26) * 0.04, 0));
          fl.add(mesh(sphere(0.03, 8, 6), mat('#ffb703'), 0, 0, 0.01));
          fl.position.set(Math.sin(a) * 0.31, 0.22, Math.cos(a) * 0.31); fl.lookAt(fl.position.clone().multiplyScalar(2));
          add(fl);
        }
        break;
      case 'hat_antenna':
        band(hm, 0.22, 0.3, 0.025);
        for (const s of [-1, 1]) {
          const st = add(mesh(cyl(0.01, 0.01, 0.3, 6), dark, s * 0.12, 0.42, 0)); st.rotation.z = -s * 0.3;
          const ball = add(mesh(sphere(0.05, 12, 10), mat('#ff5d8f', { emissive: '#ff2d6f', ei: 0.4 }), s * 0.17, 0.57, 0));
          this.bobbers.push(ball);
        }
        break;
      case 'hat_fez':
        add(mesh(cyl(0.2, 0.25, 0.26, 24), mat('#c0262c', { rough: 0.55 }), 0, 0.38, 0));
        { const t = add(mesh(cyl(0.01, 0.01, 0.2, 6), dark, 0.12, 0.42, 0)); t.rotation.z = 0.4; add(mesh(sphere(0.03, 8, 6), dark, 0.18, 0.33, 0)); }
        break;
      case 'hat_santa': {
        band(white, 0.18, 0.33, 0.07);
        const c = add(mesh(cone(0.3, 0.55, 24), mat('#d62828', { rough: 0.55 }), 0.06, 0.48, -0.04)); c.rotation.z = -0.45;
        add(mesh(sphere(0.08, 12, 10), white, 0.3, 0.64, -0.04));
        break;
      }
      case 'hat_mushroom': {
        const c = add(mesh(G('mushcap', () => { const s = new THREE.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, 0, 1.25); s.scale(1, 0.75, 1); return s; }), mat('#e63946', { rough: 0.45 }), 0, 0.05, 0));
        c.castShadow = true;
        for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; add(mesh(sphere(0.06, 10, 8), white, Math.sin(a) * 0.3, 0.28 + (i % 2) * 0.04, Math.cos(a) * 0.3)); }
        add(mesh(sphere(0.07, 10, 8), white, 0, 0.42, 0));
        break;
      }
      case 'hat_tomato':
        add(mesh(G('tomhat', () => { const s = new THREE.SphereGeometry(0.33, 24, 18); s.scale(1, 0.75, 1); return s; }), mat('#e8432f', { rough: 0.3 }), 0, 0.33, 0));
        for (let i = 0; i < 5; i++) { const l = add(mesh(box(0.06, 0.015, 0.18), mat('#3f9b3a'), Math.sin(i * 1.26) * 0.08, 0.57, Math.cos(i * 1.26) * 0.08)); l.rotation.y = i * 1.26; }
        add(mesh(cyl(0.02, 0.025, 0.1, 6), mat('#3f9b3a'), 0, 0.62, 0));
        break;
      case 'hat_hardhat':
        capDome(0.37, 1.3, mat('#ffcc00', { rough: 0.35 }));
        add(mesh(cyl(0.44, 0.44, 0.03, 28), mat('#ffcc00', { rough: 0.35 }), 0, 0.1, 0.02));
        add(mesh(box(0.06, 0.06, 0.6), mat('#ffd633', { rough: 0.35 }), 0, 0.35, 0));
        break;
      case 'hat_bunny':
        band(hm, 0.2, 0.3, 0.025);
        for (const s of [-1, 1]) {
          const e = new THREE.Group();
          e.add(mesh(capsule(0.07, 0.32), hm));
          e.add(mesh(G('earin', () => { const c = new THREE.CapsuleGeometry(0.04, 0.25, 4, 10); c.scale(1, 1, 0.4); return c; }), mat('#ffb3c6'), 0, 0, 0.04));
          e.position.set(s * 0.12, 0.52, 0); e.rotation.z = -s * 0.2;
          add(e); this.bobbers.push(e);
        }
        break;
      case 'hat_cat':
        band(hm, 0.2, 0.3, 0.025);
        for (const s of [-1, 1]) {
          const e = add(mesh(cone(0.11, 0.2, 4), hm, s * 0.17, 0.35, 0)); e.rotation.set(0, Math.PI / 4, -s * 0.3);
          const ei = add(mesh(cone(0.06, 0.12, 4), mat('#ffb3c6'), s * 0.17, 0.34, 0.04)); ei.rotation.set(0, Math.PI / 4, -s * 0.3);
        }
        break;
      case 'hat_egg': {
        add(mesh(dome(0.37, 1.0), mat('#fff4dc', { rough: 0.45 }), 0, 0.05, 0));
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const sp = add(mesh(cone(0.04, 0.07, 3), mat('#fff4dc', { rough: 0.45 }), Math.sin(a) * 0.2, 0.31, Math.cos(a) * 0.2)); sp.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3); }
        break;
      }
      case 'hat_cowboy': {
        const br = mat(hc === '#ffffff' ? '#a9744f' : hc, { rough: 0.7 });
        add(mesh(cyl(0.22, 0.27, 0.28, 24), br, 0, 0.4, 0));
        add(mesh(G('cbrim', () => { const g2 = new THREE.CylinderGeometry(0.6, 0.6, 0.03, 32); const p = g2.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + Math.pow(Math.abs(x) / 0.6, 3) * 0.12); } g2.computeVertexNormals(); return g2; }), br, 0, 0.26, 0));
        band(mat('#5a3a22'), 0.3, 0.255, 0.025);
        break;
      }
      case 'hat_propeller': {
        const segs = ['#e63946', '#ffd447', '#2a9d8f', '#3d84c6'];
        segs.forEach((c, i) => add(mesh(G('prop' + i, () => new THREE.SphereGeometry(0.355, 12, 10, (i * Math.PI) / 2, Math.PI / 2, 0, 1.3)), mat(c, { rough: 0.55 }))));
        add(mesh(cyl(0.015, 0.015, 0.1, 6), dark, 0, 0.4, 0));
        const prop = new THREE.Group();
        for (const s of [0, Math.PI]) { const b = mesh(box(0.3, 0.012, 0.06), mat('#ff5d8f')); b.position.x = 0.15 * (s ? -1 : 1); prop.add(b); }
        prop.position.y = 0.45; add(prop); this.spinners.push(prop);
        break;
      }
      case 'hat_devil':
        for (const s of [-1, 1]) { const h = add(mesh(cone(0.06, 0.2, 12), mat('#d62828', { rough: 0.35 }), s * 0.18, 0.33, 0.04)); h.rotation.z = -s * 0.5; }
        break;
      case 'hat_grad':
        capDome(0.35, 1.2, dark);
        add(mesh(box(0.62, 0.03, 0.62), dark, 0, 0.36, 0)).rotation.y = Math.PI / 4;
        add(mesh(cyl(0.008, 0.008, 0.25, 6), mat('#f2c14e'), 0.3, 0.25, 0));
        add(mesh(sphere(0.03, 8, 6), mat('#f2c14e'), 0.3, 0.12, 0));
        break;
      case 'hat_frog':
        capDome(0.37, 1.55, mat('#6cc04a', { rough: 0.5 }));
        for (const s of [-1, 1]) {
          add(mesh(sphere(0.11, 14, 12), mat('#6cc04a', { rough: 0.5 }), s * 0.15, 0.36, 0.08));
          add(mesh(sphere(0.075, 12, 10), white, s * 0.15, 0.38, 0.15));
          add(mesh(sphere(0.04, 10, 8), dark, s * 0.15, 0.38, 0.21));
        }
        break;
      case 'hat_chick':
        capDome(0.37, 1.5, mat('#ffd93d', { rough: 0.5 }));
        { const b = add(mesh(cone(0.05, 0.1, 10), mat('#ff8c1a'), 0, 0.3, 0.3)); b.rotation.x = Math.PI / 2; }
        for (const s of [-1, 1]) add(mesh(sphere(0.03, 8, 6), dark, s * 0.09, 0.36, 0.25));
        for (let i = 0; i < 3; i++) { const f = add(mesh(cone(0.03, 0.12, 6), mat('#ffd93d'), -0.04 + i * 0.04, 0.42, 0)); f.rotation.z = (i - 1) * 0.4; }
        break;
      case 'hat_tophat': {
        const th = mat(hc === '#ffffff' ? '#222228' : hc, { rough: 0.45 });
        add(mesh(cyl(0.42, 0.42, 0.03, 28), th, 0, 0.26, 0));
        add(mesh(cyl(0.25, 0.24, 0.5, 28), th, 0, 0.52, 0));
        band(mat('#c0262c'), 0.33, 0.245, 0.03);
        break;
      }
      case 'hat_sombrero': {
        const sm = mat('#e9c46a', { rough: 0.7 });
        add(mesh(cyl(0.85, 0.85, 0.03, 36), sm, 0, 0.24, 0));
        add(mesh(cyl(0.18, 0.28, 0.38, 24), sm, 0, 0.44, 0));
        band(mat('#e63946'), 0.3, 0.27, 0.035);
        band(mat('#2a9d8f'), 0.36, 0.25, 0.025);
        add(mesh(torus(0.84, 0.035), mat('#e63946'), 0, 0.26, 0)).rotation.x = Math.PI / 2;
        break;
      }
      case 'hat_burger': {
        const bun = mat('#e3a04f', { rough: 0.55 });
        add(mesh(cyl(0.3, 0.29, 0.07, 26), bun, 0, 0.27, 0));
        add(mesh(cyl(0.31, 0.31, 0.06, 26), mat('#6b3a24', { rough: 0.7 }), 0, 0.33, 0));
        add(mesh(box(0.48, 0.02, 0.48), mat('#f7c93c'), 0, 0.37, 0)).rotation.y = Math.PI / 4;
        add(mesh(cyl(0.33, 0.33, 0.025, 26), mat('#78c24a'), 0, 0.39, 0));
        add(mesh(dome(0.31, Math.PI / 2), bun, 0, 0.4, 0));
        for (let i = 0; i < 9; i++) add(mesh(sphere(0.018, 6, 5), white, Math.sin(i * 2.4) * 0.18 * ((i % 3) / 2 + 0.3), 0.66 - (i % 3) * 0.05, Math.cos(i * 2.4) * 0.18 * ((i % 3) / 2 + 0.3)));
        break;
      }
      case 'hat_wizard': {
        const wm = mat(hc === '#ffffff' ? '#3d3fa8' : hc, { rough: 0.55 });
        add(mesh(cyl(0.48, 0.48, 0.03, 32), wm, 0, 0.24, 0));
        const c = add(mesh(cone(0.3, 0.8, 24), wm, 0.05, 0.64, 0)); c.rotation.z = -0.18;
        for (let i = 0; i < 4; i++) { const st = add(mesh(starGeo(), mat('#ffd447', { emissive: '#ffb300', ei: 0.6 }), Math.sin(i * 1.7) * 0.18, 0.4 + i * 0.12, 0.2 - i * 0.04)); st.scale.setScalar(0.035); }
        break;
      }
      case 'hat_pirate':
        add(mesh(G('tricorn', () => { const s = new THREE.SphereGeometry(0.45, 24, 12); s.scale(1, 0.3, 0.7); return s; }), dark, 0, 0.27, 0));
        add(mesh(dome(0.3, Math.PI / 2), dark, 0, 0.27, 0));
        add(mesh(sphere(0.06, 10, 8), white, 0, 0.4, 0.27));
        break;
      case 'hat_halo': {
        const h = add(mesh(torus(0.22, 0.03), mat('#ffe680', { emissive: '#ffd447', ei: 1.4, metal: 0.4 }), 0, 0.55, 0)); h.rotation.x = Math.PI / 2;
        this.bobbers.push(h);
        break;
      }
      case 'hat_viking':
        capDome(0.37, 1.45, steel);
        band(mat('#d4a73a', { metal: 0.85, rough: 0.3 }), 0.06, 0.36, 0.035);
        for (const s of [-1, 1]) { const h = add(mesh(cone(0.07, 0.32, 14), mat('#f4ead2', { rough: 0.5 }), s * 0.38, 0.25, 0)); h.rotation.z = s * -0.9; }
        break;
      case 'hat_knight':
        add(mesh(dome(0.38, 2.1), steel, 0, 0, 0));
        add(mesh(box(0.42, 0.04, 0.05), dark, 0, 0.06, 0.35));
        add(mesh(box(0.05, 0.25, 0.04), steel, 0, 0.06, 0.37));
        { const p = add(mesh(cone(0.07, 0.35, 12), mat('#e63946'), 0, 0.5, -0.05)); p.rotation.x = -0.4; }
        break;
      case 'hat_astro': {
        const glass = new THREE.MeshPhysicalMaterial({ color: '#d9f2ff', roughness: 0.02, metalness: 0, transmission: 0.6, transparent: true, opacity: 0.35, thickness: 0.1 });
        const gl = new THREE.Mesh(sphere(0.5, 32, 24), glass); gl.position.y = -0.02; add(gl);
        band(mat('#e8ecf2', { metal: 0.5, rough: 0.3 }), -0.38, 0.32, 0.06);
        break;
      }
      case 'hat_crown':
        add(mesh(cyl(0.2, 0.2, 0.14, 24, true), gold, 0, 0.36, 0));
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(mesh(cone(0.045, 0.12, 8), gold, Math.sin(a) * 0.19, 0.49, Math.cos(a) * 0.19)); }
        for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const c = ['#e53935', '#1e88e5', '#43a047'][i]; add(mesh(sphere(0.03, 8, 6), mat(c, { emissive: c, ei: 0.4 }), Math.sin(a) * 0.205, 0.36, Math.cos(a) * 0.205)); }
        break;
    }
    this.head.add(g);
  }

  // ------------------------------------------------------------ face accessories
  private buildAccessory(skin: Required<SkinConfig>) {
    const S = this.d.headR / 0.33;
    const black = mat('#1f1b24', { rough: 0.3 });
    const lenses = (lensM: THREE.Material | null, ringM: THREE.Material, shape: 'round' | 'heart' = 'round', sides = [-1, 1]) => {
      for (const s of sides) {
        const g = new THREE.Group(); g.scale.setScalar(S);
        if (shape === 'heart') { const h = mesh(heartGeo(), lensM ?? black); h.scale.setScalar(0.07); g.add(h); }
        else { g.add(mesh(torus(0.085, 0.013, Math.PI * 2, 24), ringM)); if (lensM) g.add(mesh(G('lens', () => new THREE.CircleGeometry(0.08, 20)), lensM)); }
        this.onHead(g, s * 0.36, 0.1, 0.05);
      }
      if (sides.length === 2) { const br = new THREE.Group(); br.scale.setScalar(S); br.add(mesh(box(0.09, 0.014, 0.014), ringM)); this.onHead(br, 0, 0.13, 0.055); }
    };
    switch (skin.accessory) {
      case 'acc_glasses': lenses(mat('#dff3ff', { opacity: 0.25, rough: 0.05 }), black); break;
      case 'acc_sunglasses': lenses(mat('#141418', { rough: 0.1, metal: 0.5 }), black); break;
      case 'acc_heartglasses': lenses(mat('#ff3d6e', { rough: 0.15, opacity: 0.85 }), black, 'heart'); break;
      case 'acc_monocle': {
        lenses(null, mat('#e0b64a', { metal: 0.9, rough: 0.25 }), 'round', [1]);
        const ch = mesh(cyl(0.004, 0.004, 0.3, 4), mat('#e0b64a', { metal: 0.9 })); this.onHead(ch, 0.5, -0.4, 0.02);
        break;
      }
      case 'acc_goggles': {
        const strap = mesh(torus(this.d.headR + 0.01, 0.03, Math.PI * 2, 36), mat('#3a3f4b'), 0, 0.1 * S, 0); strap.rotation.x = Math.PI / 2 - 0.05; this.head.add(strap);
        for (const s of [-1, 1]) {
          const g = new THREE.Group(); g.scale.setScalar(S);
          const rim = mesh(cyl(0.1, 0.1, 0.06, 20), mat('#ff8a3a', { rough: 0.4 })); rim.rotation.x = Math.PI / 2; g.add(rim);
          g.add(mesh(G('glens', () => new THREE.CircleGeometry(0.085, 20)), mat('#8fd8ff', { rough: 0.05, metal: 0.2, opacity: 0.6 }), 0, 0, 0.031));
          this.onHead(g, s * 0.35, 0.1, 0.03);
        }
        break;
      }
      case 'acc_eyepatch': {
        const strap = mesh(torus(this.d.headR + 0.005, 0.012, Math.PI * 2, 36), black, 0, 0.12 * S, 0); strap.rotation.set(Math.PI / 2, 0.35, 0); this.head.add(strap);
        const p = mesh(G('patch', () => new THREE.CircleGeometry(0.09, 20)), black); p.scale.setScalar(S); this.onHead(p, 0.36, 0.1, 0.035);
        break;
      }
      case 'acc_mask': {
        const g = new THREE.Group(); g.scale.setScalar(S);
        g.add(mesh(G('mask', () => { const s = new THREE.BoxGeometry(0.46, 0.12, 0.03); return s; }), mat(skin.outfitColor === '#ffffff' ? '#1f1b24' : skin.outfitColor, { rough: 0.5 })));
        this.onHead(g, 0, 0.1, 0.06);
        break;
      }
      case 'acc_mustache': {
        const g = new THREE.Group(); g.scale.setScalar(S);
        for (const s of [-1, 1]) { const m = mesh(G('must', () => { const c = new THREE.CapsuleGeometry(0.032, 0.09, 6, 10); c.rotateZ(Math.PI / 2); return c; }), mat(skin.hairColor, { rough: 0.6 }), s * 0.06, 0, 0); m.rotation.z = s * 0.35; g.add(m); }
        this.onHead(g, 0, -0.18, 0.015);
        break;
      }
      case 'acc_beard': {
        const b = mesh(G('beard', () => { const s = new THREE.SphereGeometry(0.26, 20, 14, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55); return s; }), mat(skin.hairColor, { rough: 0.7 }));
        b.scale.set(S * 1.05, S * 1.15, S * 0.85); b.position.set(0, -0.08 * S, 0.12 * S); this.head.add(b);
        break;
      }
      case 'acc_clown': { const n = mesh(sphere(0.07 * S, 16, 12), mat('#ff2d2d', { rough: 0.25 })); this.onHead(n, 0, -0.08, 0.03); break; }
      case 'acc_headphones': {
        const hm = mat('#2a2d3a', { rough: 0.4 });
        const r = this.d.headR + 0.03;
        this.head.add(mesh(torus(r, 0.025, Math.PI, 32), hm, 0, 0, 0));
        for (const s of [-1, 1]) { const cup = mesh(cyl(0.1, 0.1, 0.08, 20), mat('#ff5d8f', { rough: 0.4 }), s * r, 0, 0); cup.rotation.z = Math.PI / 2; this.head.add(cup); }
        break;
      }
    }
  }

  private buildNeck(skin: Required<SkinConfig>) {
    const d = this.d;
    const add = (o: THREE.Object3D) => { this.parts.add(o); return o; };
    switch (skin.neck) {
      case 'neck_bowtie': this.bowtie('#d32f2f', 0.97); break;
      case 'neck_tie': {
        const g = new THREE.Group(); const m = mat('#3d84c6', { rough: 0.45 });
        g.add(mesh(box(0.06, 0.04, 0.03), m, 0, 0, 0));
        const b = mesh(box(0.07, d.h * 0.45, 0.02), m, 0, -d.h * 0.25, 0); g.add(b);
        this.onBody(g, 0.96, 0, 0.03);
        break;
      }
      case 'neck_scarf': {
        const sm = clothMat('#e8524a', 'stripes');
        const t = add(mesh(torus(d.r * 0.7, 0.07), sm, 0, d.h * 0.98, 0)); t.rotation.x = Math.PI / 2;
        const end = mesh(box(0.1, 0.26, 0.05), sm); this.onBody(end, 0.7, 0.4, 0.05); end.rotateZ(0.15);
        break;
      }
      case 'neck_bandana': { const c = mesh(cone(0.13, 0.2, 3), mat('#e63946', { rough: 0.6 })); c.rotation.z = Math.PI; this.onBody(c, 0.86, 0, 0.03); break; }
      case 'neck_lei': for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add(mesh(sphere(0.045, 8, 6), mat(['#ff7eb6', '#ffd447', '#ff8a5b', '#b28dff'][i % 4], { rough: 0.6 }), Math.sin(a) * d.r * 0.75, d.h * 0.98 - Math.max(0, Math.cos(a)) * 0.06, Math.cos(a) * d.r * 0.75)); } break;
      case 'neck_pearls': for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; add(mesh(sphere(0.022, 8, 6), mat('#fbf6ee', { rough: 0.15, metal: 0.2 }), Math.sin(a) * d.r * 0.72, d.h * 0.97 - Math.max(0, Math.cos(a)) * 0.08, Math.cos(a) * d.r * 0.72)); } break;
      case 'neck_medal': {
        for (const s of [-1, 1]) { const rb = mesh(box(0.05, 0.22, 0.02), mat(s < 0 ? '#e63946' : '#3d84c6')); this.onBody(rb, 0.88, s * 0.12, 0.03); rb.rotateZ(s * 0.35); }
        const md = mesh(cyl(0.07, 0.07, 0.025, 20), mat('#f2c14e', { metal: 0.9, rough: 0.2, emissive: '#7a5200', ei: 0.2 })); md.rotation.x = Math.PI / 2;
        const g = new THREE.Group(); g.add(md); this.onBody(g, 0.72, 0, 0.04);
        break;
      }
    }
  }

  private buildBack(skin: Required<SkinConfig>) {
    const d = this.d;
    const back = new THREE.Group();
    back.position.set(0, d.h * 0.6, -d.r - 0.02);
    const add = (o: THREE.Object3D) => { back.add(o); return o; };
    switch (skin.back) {
      case 'back_backpack':
        add(mesh(G('bp', () => new THREE.CapsuleGeometry(0.15, 0.12, 6, 14)), mat('#3d84c6', { rough: 0.6 }), 0, 0, -0.08));
        add(mesh(box(0.22, 0.1, 0.06), mat('#2c6aa3'), 0, -0.06, -0.2));
        break;
      case 'back_cape': {
        const c = mesh(G('cape', () => new THREE.CylinderGeometry(0.22, 0.42, 0.75, 20, 1, true, Math.PI * 0.6, Math.PI * 0.8)), mat(skin.outfitColor === '#ffffff' ? '#c0262c' : skin.outfitColor, { rough: 0.6, side: THREE.DoubleSide }), 0, -0.02, 0.08);
        c.rotation.y = Math.PI; add(c); this.bobbers.push(c);
        break;
      }
      case 'back_spatula': {
        const g = new THREE.Group();
        g.add(mesh(cyl(0.025, 0.025, 0.6, 8), mat('#3d2a1c'), 0, 0, 0));
        g.add(mesh(box(0.22, 0.26, 0.02), mat('#c9d0d6', { metal: 0.8, rough: 0.3 }), 0, 0.42, 0));
        g.position.set(0.05, 0.05, -0.06); g.rotation.z = 0.4; add(g);
        break;
      }
      case 'back_balloon': {
        add(mesh(cyl(0.004, 0.004, 0.8, 4), mat('#ffffff'), 0.1, 0.45, -0.05));
        const b = add(mesh(G('balloon', () => { const s = new THREE.SphereGeometry(0.18, 18, 14); s.scale(1, 1.2, 1); return s; }), mat('#ff3d6e', { rough: 0.2 }), 0.1, 0.95, -0.05));
        this.bobbers.push(b);
        break;
      }
      case 'back_tail': {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0, -0.32, -0.2), new THREE.Vector3(0.05, -0.1, -0.35), new THREE.Vector3(0.1, 0.15, -0.3)]);
        const t = add(mesh(G('tail', () => new THREE.TubeGeometry(curve, 20, 0.04, 8)), mat(skin.body, { rough: 0.5 })));
        this.bobbers.push(t);
        break;
      }
      case 'back_shell': {
        const s = add(mesh(G('shell', () => { const g = new THREE.SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 1.1, 0.6); return g; }), mat('#5a9a3a', { rough: 0.6 }), 0, 0, 0));
        s.rotation.x = -Math.PI / 2;
        for (let i = 0; i < 5; i++) add(mesh(cyl(0.06, 0.06, 0.02, 6), mat('#8bc34a'), Math.sin(i * 1.26) * 0.12, Math.cos(i * 1.26) * 0.12, -0.16)).rotation.x = Math.PI / 2;
        break;
      }
      case 'back_wings': case 'back_batwings': {
        const bat = skin.back === 'back_batwings';
        for (const s of [-1, 1]) {
          const w = new THREE.Group();
          const m = mat(bat ? '#3a2a4a' : '#ffffff', { rough: 0.6, side: THREE.DoubleSide });
          if (bat) { const sh = mesh(G('batwing', () => { const p = new THREE.Shape(); p.moveTo(0, 0); p.lineTo(0.45, 0.2); p.lineTo(0.38, 0.02); p.lineTo(0.3, -0.08); p.lineTo(0.2, 0); p.lineTo(0.12, -0.1); p.closePath(); return new THREE.ShapeGeometry(p); }), m); w.add(sh); }
          else for (let i = 0; i < 3; i++) { const f = mesh(G('feather', () => { const g = new THREE.SphereGeometry(0.12, 14, 10); g.scale(1.6, 0.6, 0.25); return g; }), m, 0.15 + i * 0.06, 0.08 - i * 0.07, 0); f.rotation.z = 0.3 - i * 0.2; w.add(f); }
          w.scale.x = s; w.rotation.y = -s * 0.5; w.position.x = s * 0.05;
          add(w); this.bobbers.push(w);
        }
        break;
      }
      case 'back_jetpack': {
        for (const s of [-1, 1]) {
          add(mesh(cyl(0.08, 0.08, 0.36, 16), mat('#c4ccd4', { metal: 0.8, rough: 0.3 }), s * 0.09, 0, -0.08));
          add(mesh(cone(0.08, 0.1, 16), mat('#e63946'), s * 0.09, 0.23, -0.08));
          const fl = add(mesh(cone(0.06, 0.18, 12), mat('#ffb347', { emissive: '#ff7a1a', ei: 2, opacity: 0.85 }), s * 0.09, -0.28, -0.08));
          fl.rotation.x = Math.PI; this.flames.push(fl);
        }
        break;
      }
    }
    if (back.children.length) this.parts.add(back);
  }

  setColor(color: string) { (this.ring.material as THREE.MeshBasicMaterial).color.set(color); this.ring.visible = this.showRing; }

  update(dt: number, a: ChefAnim) {
    this.t += dt;
    const t = this.t, d = this.d;
    const sp = Math.min(1, a.speed / 4.3);
    this.phase += dt * (6 + 8 * sp) * (sp > 0.05 ? 1 : 0);
    const ph = this.phase;
    let bob = Math.abs(Math.sin(ph)) * 0.06 * sp;
    let sy = 1 + Math.sin(t * 2.2) * 0.015 - Math.sin(ph * 2) * 0.035 * sp;
    let lean = 0.1 * sp;
    if (a.dash) { sy = 0.88; lean = 0.35; }
    if (a.emote > 0) { bob += Math.sin(Math.min(1, (1.2 - a.emote) / 0.6) * Math.PI) * 0.35; this.emoteSpin += dt * 9; } else this.emoteSpin = 0;
    this.body.position.y = bob;
    this.body.scale.set(1 + (1 - sy) * 0.5, sy, 1 + (1 - sy) * 0.5);
    this.body.rotation.x = lean;
    this.body.rotation.y = a.emote > 0 ? Math.min(Math.PI * 2, this.emoteSpin) : 0;
    this.body.rotation.z = a.stun ? Math.sin(t * 14) * 0.18 : Math.sin(ph) * 0.04 * sp;
    // head wobble (big heads are funny when they bounce)
    this.head.rotation.z = Math.sin(ph) * 0.06 * sp + (a.stun ? Math.sin(t * 9) * 0.15 : 0);
    this.head.rotation.x = -lean * 0.4 + Math.sin(t * 1.7) * 0.02;
    this.head.position.y = d.headY + Math.abs(Math.cos(ph)) * 0.025 * sp;
    // feet
    this.footL.position.z = 0.03 + Math.sin(ph) * 0.13 * sp;
    this.footR.position.z = 0.03 - Math.sin(ph) * 0.13 * sp;
    this.footL.position.y = 0.05 + Math.max(0, Math.cos(ph)) * 0.06 * sp;
    this.footR.position.y = 0.05 + Math.max(0, -Math.cos(ph)) * 0.06 * sp;
    // hands (relative to body size)
    const L = this.handL.position, R = this.handR.position;
    const hy = d.h * 0.62, side = d.r + 0.11, fz = d.r + 0.13;
    if (a.spraying) { L.set(-0.14, hy + Math.sin(t * 40) * 0.01, fz); R.set(0.14, hy + 0.02, fz); }
    else if (a.work === 'chop') { const k = Math.abs(Math.sin(t * 18)); R.set(0.2, hy + k * 0.22, fz); L.set(-0.2, hy - 0.05, fz - 0.02); }
    else if (a.work === 'stir') { R.set(0.08 + Math.cos(t * 9) * 0.1, hy + 0.08, fz + Math.sin(t * 9) * 0.08); L.set(-side, hy - 0.1, 0.1); }
    else if (a.work === 'toss') { const k = Math.max(0, Math.sin(t * 12)); L.set(-0.18, hy + k * 0.15, fz); R.set(0.18, hy + k * 0.15, fz); }
    else if (a.work === 'wash') { L.set(-0.15 + Math.sin(t * 16) * 0.08, hy, fz); R.set(0.15 - Math.sin(t * 16) * 0.08, hy, fz); }
    else if (a.work === 'throw') { R.set(0.2, hy + 0.25, fz + 0.1); L.set(-side, hy - 0.1, 0.1); }
    else if (a.holding) { L.set(-0.2, hy, fz - 0.03); R.set(0.2, hy, fz - 0.03); }
    else if (a.emote > 0) { L.set(-side, hy + 0.35, 0.05); R.set(side, hy + 0.35, 0.05); }
    else { const sw = Math.sin(ph) * 0.14 * sp; L.set(-side, hy - 0.15 + Math.sin(t * 2) * 0.01, sw); R.set(side, hy - 0.15 + Math.sin(t * 2 + 1) * 0.01, -sw); }
    // blink
    this.blinkT -= dt;
    const blink = this.blinkT < 0.12;
    if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 3.5;
    for (const e of this.eyes.children) e.scale.y = (blink ? 0.12 : 1) * e.scale.x;
    // accessory animation
    for (const s of this.spinners) s.rotation.y += dt * (8 + sp * 14);
    this.bobbers.forEach((b, i) => { b.rotation.x = Math.sin(t * 4 + i) * 0.08 + sp * 0.15; });
    this.flames.forEach((f) => f.scale.setScalar(0.8 + Math.random() * 0.4 + sp * 0.5));
    // dizzy stars
    this.dizzy.visible = a.stun;
    if (a.stun) { this.dizzy.rotation.y += dt * 6; this.dizzy.children.forEach((s, i) => s.position.set(Math.cos(i * 2.1) * 0.28, Math.sin(t * 5 + i) * 0.03, Math.sin(i * 2.1) * 0.28)); }
  }

  /** where held items are displayed (relative to root) */
  holdOffset(): THREE.Vector3 {
    const s = this.sizeG.scale.x;
    return new THREE.Vector3(0, (this.d.h * 0.62 + this.body.position.y) * s + 0.02, (this.d.r + 0.2) * s);
  }
}
