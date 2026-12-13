// The restaurant building around a kitchen: a dining room in front of the kitchen (where the lobby stage and
// the bought decorations are), the guest room behind the serving hatch, closed walls with windows, open ceiling
// beams, an entrance with the restaurant's sign and a garden/street outside. Everything is procedural.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mesh } from './chef';
import { mat, skyTexture, type Theme } from './materials';

export const FRONT_DEPTH = 5.6;   // dining room in front of the kitchen
export const BACK_DEPTH = 6.2;    // guest room behind the hatch
const WALL_H = 2.6;

export interface ShellBuild {
  group: THREE.Group;
  /** six spots for bought decorations, all inside the front dining room */
  decoSlots: THREE.Vector3[];
  /** centre of the free area in the front dining room (lobby stage) */
  stagePos: THREE.Vector3;
  /** building footprint (outer wall faces) */
  bounds: { x0: number; x1: number; z0: number; z1: number };
}

// ------------------------------------------------------------------ textures
const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true) {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}
function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, color: (i: number) => string, size = 2) {
  for (let i = 0; i < n; i++) { g.fillStyle = color(i); g.fillRect(Math.random() * w, Math.random() * h, size, size); }
}
const shade = (c: string, l: number) => new THREE.Color(c).offsetHSL(0, 0, l).getStyle();

function grassTex(base: string) {
  return canvasTex('grass' + base, 256, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    speckle(g, 256, 256, 2600, (i) => (i % 3 ? shade(base, 0.06) : shade(base, -0.07)), 3);
    for (let i = 0; i < 26; i++) { // little flowers / clover
      g.fillStyle = ['#fff6d8', '#ffd447', '#ff9ab0'][i % 3];
      const x = Math.random() * 256, y = Math.random() * 256;
      g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
    }
  });
}
function paveTex() {
  return canvasTex('pave', 256, 256, (g) => {
    g.fillStyle = '#b8ab9a'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < 256; x += 64) {
      const v = 196 + Math.random() * 26;
      g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.88})`;
      g.fillRect(x + 2, y + 2, 60, 28);
    }
    speckle(g, 256, 256, 900, () => 'rgba(80,60,40,0.12)');
  });
}
function plankTex(color: string) {
  return canvasTex('plank' + color, 256, 256, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const y = row * 32; const off = (row * 97) % 256;
      const v = (Math.random() - 0.5) * 0.08;
      g.fillStyle = shade(color, v); g.fillRect(0, y, 256, 32);
      g.strokeStyle = 'rgba(60,30,10,0.35)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
      for (const x of [off, (off + 128) % 256]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
      for (let i = 0; i < 4; i++) { g.strokeStyle = `rgba(70,35,10,${0.05 + Math.random() * 0.07})`; g.lineWidth = 1; const yy = y + 4 + Math.random() * 24; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(80, yy + 3, 170, yy - 3, 256, yy + 1); g.stroke(); }
    }
  });
}
/** Lower wooden wainscot panels + painted upper wall with a thin stripe. */
function wainscotTex(th: Theme) {
  return canvasTex('wain' + th.id, 256, 256, (g) => {
    g.fillStyle = th.wall; g.fillRect(0, 0, 256, 256);
    speckle(g, 256, 140, 500, () => 'rgba(0,0,0,0.03)');
    // subtle vertical stripes in the paint
    g.fillStyle = 'rgba(255,255,255,0.18)';
    for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 12, 150);
    // chair rail + panels (lower ~40 %)
    const panel = th.trim;
    g.fillStyle = panel; g.fillRect(0, 150, 256, 106);
    g.fillStyle = shade(panel, 0.08);
    for (let x = 8; x < 256; x += 64) g.fillRect(x, 166, 48, 76);
    g.strokeStyle = shade(panel, -0.12); g.lineWidth = 3;
    for (let x = 8; x < 256; x += 64) g.strokeRect(x, 166, 48, 76);
    g.fillStyle = shade(panel, -0.15); g.fillRect(0, 146, 256, 8);
  });
}
function ginghamTex(color: string) {
  return canvasTex('ging' + color, 64, 64, (g) => {
    g.fillStyle = '#fffaf2'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = color; g.globalAlpha = 0.55;
    for (let i = 0; i < 64; i += 16) { g.fillRect(i, 0, 8, 64); g.fillRect(0, i, 64, 8); }
    g.globalAlpha = 1;
  });
}
function signTex(text: string, bg: string) {
  return canvasTex('sign' + text + bg, 512, 128, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#f6e7c8'; g.lineWidth = 6; g.strokeRect(10, 10, 492, 108);
    g.fillStyle = '#fff6e0';
    let size = 64;
    g.font = `700 ${size}px Fredoka, Nunito, sans-serif`;
    while (g.measureText(text).width > 450 && size > 26) { size -= 2; g.font = `700 ${size}px Fredoka, Nunito, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 68);
  }, false);
}

// ------------------------------------------------------------------ small props
function tableSet(th: Theme, seats: 2 | 4, rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const dark = mat('#3b2a22', { rough: 0.6 });
  const cloth = new THREE.MeshStandardMaterial({ map: ginghamTex(th.accent), roughness: 0.85 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 28), cloth); top.position.y = 0.76; top.castShadow = top.receiveShadow = true; g.add(top);
  const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.58, 0.2, 28, 1, true), cloth); drape.position.y = 0.66; g.add(drape);
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.6, 10), dark, 0, 0.32, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 18), dark, 0, 0.02, 0));
  // plates, glasses and a little vase
  const plateM = mat('#ffffff', { rough: 0.35 });
  const n = seats;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (n === 2 ? Math.PI / 2 : Math.PI / 4);
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.02, 20), plateM, Math.sin(a) * 0.32, 0.8, Math.cos(a) * 0.32));
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.09, 10), mat('#dff3ff', { opacity: 0.6, rough: 0.05 }), Math.sin(a + 0.5) * 0.3, 0.84, Math.cos(a + 0.5) * 0.3));
    // chair
    const ch = new THREE.Group();
    const seatM = mat(th.trim, { rough: 0.6 });
    ch.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.4), seatM, 0, 0.46, 0));
    ch.add(mesh(new THREE.BoxGeometry(0.4, 0.42, 0.05), seatM, 0, 0.7, -0.19));
    for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) ch.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), dark, lx, 0.22, lz));
    ch.position.set(Math.sin(a) * 0.82, 0, Math.cos(a) * 0.82);
    ch.rotation.y = a + Math.PI;
    g.add(ch);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.14, 12), mat('#e8f4fa', { opacity: 0.7, rough: 0.05 }), 0, 0.86, 0));
  const flower = ['#ff5d8f', '#ffd447', '#ff7a3c', '#9b7bff'][Math.floor(rand() * 4)];
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(flower, { rough: 0.5 }), Math.sin(i * 2.1) * 0.04, 0.97 + (i % 2) * 0.03, Math.cos(i * 2.1) * 0.04));
  return g;
}

function tree(rand: () => number, dark = false): THREE.Group {
  const g = new THREE.Group();
  const h = 1.3 + rand() * 0.9;
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.16, h, 8), mat('#7a4f32', { rough: 0.9 }), 0, h / 2, 0));
  const leaf = dark ? ['#25503a', '#2e6145'] : ['#4f9d45', '#62b354', '#3f8a3d'];
  for (let i = 0; i < 4; i++) {
    const r = 0.55 + rand() * 0.35;
    const s = mesh(new THREE.IcosahedronGeometry(r, 1), mat(leaf[i % leaf.length], { rough: 0.8, flat: true }), (rand() - 0.5) * 0.6, h + 0.25 + i * 0.28, (rand() - 0.5) * 0.6);
    g.add(s);
  }
  return g;
}
function bush(rand: () => number, dark = false): THREE.Group {
  const g = new THREE.Group();
  const c = dark ? '#2a5840' : ['#5aa64c', '#4b9a44', '#6cb85a'][Math.floor(rand() * 3)];
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.IcosahedronGeometry(0.32 + rand() * 0.2, 1), mat(c, { rough: 0.85, flat: true }), (i - 1) * 0.35, 0.25, (rand() - 0.5) * 0.3));
  if (!dark && rand() < 0.6) for (let i = 0; i < 4; i++) g.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(['#ff9ab0', '#fff6d8', '#ffd447'][i % 3]), (rand() - 0.5) * 1.0, 0.45 + rand() * 0.15, (rand() - 0.5) * 0.4 + 0.2));
  return g;
}
function lampPost(night: boolean): THREE.Group {
  const g = new THREE.Group();
  const m = mat('#2b2d38', { rough: 0.5, metal: 0.4 });
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.6, 10), m, 0, 1.3, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.08, 12), m, 0, 2.62, 0));
  g.add(mesh(new THREE.SphereGeometry(0.15, 14, 10), mat('#fff1c4', { emissive: '#ffcc6a', ei: night ? 2.4 : 0.8 }), 0, 2.78, 0));
  return g;
}
function bench(): THREE.Group {
  const g = new THREE.Group();
  const w = mat('#a8693f', { rough: 0.7 }); const m = mat('#2b2d38', { rough: 0.5 });
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.BoxGeometry(1.3, 0.04, 0.1), w, 0, 0.42, -0.12 + i * 0.12));
  for (let i = 0; i < 2; i++) g.add(mesh(new THREE.BoxGeometry(1.3, 0.1, 0.04), w, 0, 0.62 + i * 0.13, -0.2));
  for (const s of [-0.55, 0.55]) g.add(mesh(new THREE.BoxGeometry(0.05, 0.42, 0.36), m, s, 0.21, -0.03));
  return g;
}
function planter(len: number, th: Theme, rand: () => number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(len, 0.32, 0.36), mat(th.counterFront, { rough: 0.6 }), 0, 0.16, 0));
  g.add(mesh(new THREE.BoxGeometry(len - 0.06, 0.04, 0.3), mat('#5a3b28', { rough: 1 }), 0, 0.32, 0));
  for (let x = -len / 2 + 0.2; x < len / 2 - 0.1; x += 0.28) {
    const c = ['#ff5d8f', '#ffd447', '#ff7a3c', '#fff6d8', '#9b7bff'][Math.floor(rand() * 5)];
    g.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), mat('#4f9d45', { rough: 0.8 }), x, 0.4, (rand() - 0.5) * 0.12));
    g.add(mesh(new THREE.SphereGeometry(0.055, 8, 6), mat(c, { rough: 0.5 }), x + 0.03, 0.5, (rand() - 0.5) * 0.12));
  }
  return g;
}

/** A window seen from inside (sky + frame + sill) on a wall facing +x/-x/+z. */
function windowOn(th: Theme, w: number, h: number): THREE.Group {
  const g = new THREE.Group();
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: skyTexture(th) }));
  g.add(sky);
  // soft hint of a garden in the window
  const hedge = new THREE.Mesh(new THREE.PlaneGeometry(w, h * 0.28), mat(th.id === 'dock' ? '#3f8fc0' : th.id === 'night' ? '#1f3d33' : '#6fae5c', { rough: 1 }));
  hedge.position.set(0, -h * 0.36, 0.002); g.add(hedge);
  const fr = mat('#fffaf0', { rough: 0.5 });
  const t = 0.07;
  g.add(mesh(new THREE.BoxGeometry(w + t * 2, t, 0.06), fr, 0, h / 2, 0.02));
  g.add(mesh(new THREE.BoxGeometry(w + t * 2, t, 0.06), fr, 0, -h / 2, 0.02));
  g.add(mesh(new THREE.BoxGeometry(t, h, 0.06), fr, -w / 2, 0, 0.02));
  g.add(mesh(new THREE.BoxGeometry(t, h, 0.06), fr, w / 2, 0, 0.02));
  g.add(mesh(new THREE.BoxGeometry(t * 0.6, h, 0.05), fr, 0, 0, 0.02));
  g.add(mesh(new THREE.BoxGeometry(w * 1.1, 0.06, 0.16), mat(th.trim), 0, -h / 2 - 0.04, 0.06));
  // little curtains
  const cur = mat(th.accent, { rough: 0.9 });
  for (const s of [-1, 1]) { const c = mesh(new THREE.BoxGeometry(w * 0.18, h * 1.05, 0.04), cur, s * (w / 2 + w * 0.05), 0.02, 0.07); g.add(c); }
  g.add(mesh(new THREE.BoxGeometry(w * 1.35, 0.05, 0.05), mat('#6b4a33'), 0, h / 2 + 0.1, 0.08));
  return g;
}

// ------------------------------------------------------------------ the shell
export function buildRestaurantShell(W: number, H: number, th: Theme, opts: { name?: string; seed?: number } = {}): ShellBuild {
  const group = new THREE.Group();
  let s = (opts.seed ?? W * 131 + H) >>> 0;
  const rand = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const night = th.id === 'night';
  const x0 = -0.7, x1 = W - 0.3;               // outer faces of the side walls
  const kFront = H - 0.3, kBack = -0.7;         // kitchen extent along z (walls)
  const zF = kFront + FRONT_DEPTH;              // front edge of the dining room
  const zB = kBack - BACK_DEPTH;                // back wall of the guest room
  const cx = (W - 1) / 2;
  const inner0 = x0 + 0.2, inner1 = x1 - 0.2;   // inner faces

  // ---------------- floors
  const plank = plankTex(th.topKind === 'wood' ? shade(th.counterTop, -0.02) : th.id === 'night' ? '#5a4a6a' : '#c49a6c');
  const floorMat = (w: number, d: number) => { const t = plank.clone(); t.needsUpdate = true; t.repeat.set(w / 2.2, d / 2.2); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.62 }); };
  const front = new THREE.Mesh(new THREE.PlaneGeometry(inner1 - inner0, zF - kFront), floorMat(inner1 - inner0, zF - kFront));
  front.rotation.x = -Math.PI / 2; front.position.set((inner0 + inner1) / 2, 0.002, (kFront + zF) / 2); front.receiveShadow = true; group.add(front);
  const backF = new THREE.Mesh(new THREE.PlaneGeometry(inner1 - inner0, kBack - zB), floorMat(inner1 - inner0, kBack - zB));
  backF.rotation.x = -Math.PI / 2; backF.position.set((inner0 + inner1) / 2, 0.002, (kBack + zB) / 2); backF.receiveShadow = true; group.add(backF);
  // a rug under the stage area
  const rug = new THREE.Mesh(new THREE.CircleGeometry(2.25, 48), mat('#efdcbc', { rough: 0.95 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(cx, 0.006, kFront + 1.9); rug.receiveShadow = true; group.add(rug);
  const rugIn = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.15, 48), mat(shade(th.accent, -0.05), { rough: 0.95 }));
  rugIn.rotation.x = -Math.PI / 2; rugIn.position.set(cx, 0.008, kFront + 1.9); group.add(rugIn);

  // ---------------- walls (inside: wainscot; outside: brick-ish plaster) + caps
  const inTex = wainscotTex(th);
  const wallIn = (len: number) => { const t = inTex.clone(); t.needsUpdate = true; t.repeat.set(len / 2, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 }); };
  const outM = mat(night ? '#4a4566' : th.id === 'dock' ? '#cfe3ea' : '#e8c3a0', { rough: 0.9 });
  const capM = mat(night ? '#5b5678' : '#f6ecdc', { rough: 0.6 });
  const addWall = (xa: number, za: number, xb: number, zb: number, h = WALL_H, inside: 1 | -1 = 1) => {
    // wall between two points (axis aligned), 0.2 thick; 'inside' tells which side faces the room
    const len = Math.hypot(xb - xa, zb - za);
    const alongX = Math.abs(xb - xa) > Math.abs(zb - za);
    const box = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.2, h, alongX ? 0.2 : len), outM);
    box.position.set((xa + xb) / 2, h / 2, (za + zb) / 2); box.castShadow = box.receiveShadow = true; group.add(box);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(len, h), wallIn(len));
    face.position.copy(box.position);
    if (alongX) { face.position.z += 0.101 * inside; face.rotation.y = inside > 0 ? 0 : Math.PI; }
    else { face.position.x += 0.101 * inside; face.rotation.y = inside > 0 ? Math.PI / 2 : -Math.PI / 2; }
    face.receiveShadow = true; group.add(face);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len + 0.06 : 0.28, 0.08, alongX ? 0.28 : len + 0.06), capM);
    cap.position.set(box.position.x, h + 0.04, box.position.z); group.add(cap);
    return { face, box };
  };
  // side walls of the front dining room and of the guest room (the kitchen has its own)
  addWall(x0 + 0.1, kFront, x0 + 0.1, zF, WALL_H, 1);
  addWall(x1 - 0.1, kFront, x1 - 0.1, zF, WALL_H, -1);
  addWall(x0 + 0.1, zB, x0 + 0.1, kBack, WALL_H, 1);
  addWall(x1 - 0.1, zB, x1 - 0.1, kBack, WALL_H, -1);
  addWall(x0, zB + 0.1, x1, zB + 0.1, WALL_H, 1);
  // caps on the kitchen's own side walls so every wall top looks finished
  for (const x of [x0 + 0.1, x1 - 0.1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, kFront - kBack + 0.06), capM); c.position.set(x, WALL_H + 0.04, (kFront + kBack) / 2); group.add(c); }
  // front: low wall with flower boxes and an entrance in the middle (cut-away view stays open)
  const gap = 1.6;
  const lowH = 0.55;
  const lowM = mat(th.counterFront, { rough: 0.6 });
  for (const [a, b] of [[x0, cx - gap / 2], [cx + gap / 2, x1]] as const) {
    const len = b - a;
    group.add(mesh(new THREE.BoxGeometry(len, lowH, 0.2), lowM, (a + b) / 2, lowH / 2, zF - 0.1));
    const p = planter(len - 0.1, th, rand); p.position.set((a + b) / 2, lowH, zF - 0.1); group.add(p);
  }
  // entrance: door mat + two posts with the restaurant sign on top
  const doorMat = new THREE.Mesh(new THREE.PlaneGeometry(gap - 0.2, 0.7), mat('#8a3b2e', { rough: 1 }));
  doorMat.rotation.x = -Math.PI / 2; doorMat.position.set(cx, 0.008, zF - 0.45); group.add(doorMat);
  const postM = mat('#5b3a26', { rough: 0.7 });
  for (const sx of [-1, 1]) group.add(mesh(new THREE.BoxGeometry(0.14, 2.3, 0.14), postM, cx + sx * (gap / 2 + 0.05), 1.15, zF - 0.1));
  const signM = new THREE.MeshStandardMaterial({ map: signTex(opts.name || 'Goofy Kitchen', th.trim), roughness: 0.6 });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(gap + 1.2, 0.48, 0.08), [postM, postM, postM, postM, signM, signM]);
  signBoard.position.set(cx, 2.42, zF - 0.1); signBoard.castShadow = true; group.add(signBoard);
  // striped awning above the sign
  const awn = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, gap + 1.4, 16, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ map: stripeTex(th.accent), roughness: 0.8, side: THREE.DoubleSide }));
  awn.rotation.z = Math.PI / 2; awn.rotation.y = 0; awn.position.set(cx, 2.68, zF + 0.05); awn.scale.set(1, 1, 0.8); group.add(awn);

  // ---------------- windows on the side walls (inside the dining rooms)
  for (const z of [kFront + 1.7, kFront + 4.0]) {
    const l = windowOn(th, 1.3, 1.0); l.position.set(inner0 + 0.003, 1.65, z); l.rotation.y = Math.PI / 2; group.add(l);
    const r = windowOn(th, 1.3, 1.0); r.position.set(inner1 - 0.003, 1.65, z); r.rotation.y = -Math.PI / 2; group.add(r);
  }
  for (let x = inner0 + 1.6; x < inner1 - 1; x += 3.2) { const w = windowOn(th, 1.6, 1.0); w.position.set(x, 1.7, zB + 0.203); group.add(w); }
  for (const z of [kBack - 2.2, kBack - 4.6]) {
    const l = windowOn(th, 1.2, 0.95); l.position.set(inner0 + 0.003, 1.65, z); l.rotation.y = Math.PI / 2; group.add(l);
    const r = windowOn(th, 1.2, 0.95); r.position.set(inner1 - 0.003, 1.65, z); r.rotation.y = -Math.PI / 2; group.add(r);
  }

  // ---------------- hanging lamps (no ceiling: the camera looks in like into a dollhouse)
  const shadeM = mat(th.accent, { rough: 0.5, side: THREE.DoubleSide });
  const bulbM = mat('#fff3c4', { emissive: '#ffcf7a', ei: night ? 2.6 : 1.4 });
  const pendant = (x: number, z: number) => {
    group.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.55), mat('#222'), x, WALL_H - 0.35, z));
    group.add(mesh(new THREE.ConeGeometry(0.2, 0.16, 18, 1, true), shadeM, x, WALL_H - 0.66, z));
    group.add(mesh(new THREE.SphereGeometry(0.055, 10, 8), bulbM, x, WALL_H - 0.74, z));
  };

  // ---------------- tables (keep the middle of the front room free for the stage)
  const leftX = inner0 + 1.05, rightX = inner1 - 1.05;
  const stageClear = 2.6;
  for (const z of [kFront + 1.5, kFront + 3.9]) for (const x of [leftX, rightX]) {
    if (Math.abs(x - cx) < stageClear) continue;
    const t = tableSet(th, 2, rand); t.position.set(x, 0, z); t.rotation.y = 0; group.add(t);
    pendant(x, z);
  }
  // wider buildings (multiplayer) get extra tables between the walls and the stage
  for (let x = leftX + 2.4; x < cx - stageClear - 0.6; x += 2.4) for (const z of [kFront + 1.5, kFront + 3.9]) { const t = tableSet(th, 4, rand); t.position.set(x, 0, z); group.add(t); pendant(x, z); }
  for (let x = rightX - 2.4; x > cx + stageClear + 0.6; x -= 2.4) for (const z of [kFront + 1.5, kFront + 3.9]) { const t = tableSet(th, 4, rand); t.position.set(x, 0, z); group.add(t); pendant(x, z); }
  // guest room behind the hatch: tables further back so the queue at the hatch has room
  for (let x = inner0 + 1.2; x < inner1 - 0.8; x += 2.6) {
    const t = tableSet(th, rand() < 0.5 ? 2 : 4, rand); t.position.set(x + rand() * 0.3, 0, kBack - 3.4 - rand() * 1.4); group.add(t);
    pendant(t.position.x, t.position.z);
  }
  pendant(cx - 1.6, kFront + 1.9); pendant(cx + 1.6, kFront + 1.9);

  // ---------------- decoration slots (front dining room, along the walls and at the entrance)
  const decoSlots = [
    new THREE.Vector3(inner0 + 0.45, 0, kFront + 0.45), new THREE.Vector3(inner1 - 0.45, 0, kFront + 0.45),
    new THREE.Vector3(inner0 + 0.45, 0, kFront + 2.75), new THREE.Vector3(inner1 - 0.45, 0, kFront + 2.75),
    new THREE.Vector3(cx - gap / 2 - 0.9, 0, zF - 0.75), new THREE.Vector3(cx + gap / 2 + 0.9, 0, zF - 0.75),
  ];

  // ---------------- outside: lawn, path, sidewalk, trees, bushes, lamps, benches
  const lawnColor = th.id === 'dock' ? '#2f7fb0' : night ? '#24412f' : th.outside;
  const ring = 1.3;
  {
    // lawn (or water) as a frame around the building, so nothing covers the kitchen floor or its holes
    const lawnM = new THREE.MeshStandardMaterial({ map: th.id === 'dock' ? waterTex() : grassTex(lawnColor), roughness: th.id === 'dock' ? 0.15 : 0.95, metalness: th.id === 'dock' ? 0.1 : 0 });
    const ax0 = x0 - ring, ax1 = x1 + ring, az0 = zB - ring, az1 = zF + ring, M = 40;
    const parts: THREE.BufferGeometry[] = [];
    const rect = (xa: number, xb: number, za: number, zb: number) => {
      const g = new THREE.PlaneGeometry(xb - xa, zb - za); g.rotateX(-Math.PI / 2); g.translate((xa + xb) / 2, -0.03, (za + zb) / 2);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute; const pos = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 3, pos.getZ(i) / 3); // world-space uv, 3 m per tile
      parts.push(g);
    };
    rect(ax0 - M, ax1 + M, az0 - M, az0); rect(ax0 - M, ax1 + M, az1, az1 + M);
    rect(ax0 - M, ax0, az0, az1); rect(ax1, ax1 + M, az0, az1);
    const lawn = new THREE.Mesh(mergeGeometries(parts), lawnM); lawn.receiveShadow = true; group.add(lawn);
  }
  // sidewalk ring around the building + path to the entrance
  const paveT = paveTex();
  const pave = (w: number, d: number, x: number, z: number) => { const t = paveT.clone(); t.needsUpdate = true; t.repeat.set(w / 1.6, d / 1.6); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); p.rotation.x = -Math.PI / 2; p.position.set(x, -0.01, z); p.receiveShadow = true; group.add(p); };
  pave(x1 - x0 + ring * 2, ring, cx, zF + ring / 2);
  pave(x1 - x0 + ring * 2, ring, cx, zB - ring / 2);
  pave(ring, zF - zB, x0 - ring / 2, (zF + zB) / 2);
  pave(ring, zF - zB, x1 + ring / 2, (zF + zB) / 2);
  if (th.id === 'dock') {
    // wooden jetty instead of a lawn
    // wooden jetty edge under the sidewalk ring (the kitchen's own floor stays untouched)
    const jm = mat('#8a6440', { rough: 0.8 });
    const jw = x1 - x0 + ring * 2 + 0.4, jd = zF - zB + ring * 2 + 0.4;
    group.add(mesh(new THREE.BoxGeometry(jw, 0.3, ring + 0.2), jm, cx, -0.17, zF + ring / 2 + 0.1));
    group.add(mesh(new THREE.BoxGeometry(jw, 0.3, ring + 0.2), jm, cx, -0.17, zB - ring / 2 - 0.1));
    group.add(mesh(new THREE.BoxGeometry(ring + 0.2, 0.3, jd), jm, x0 - ring / 2 - 0.1, -0.17, (zF + zB) / 2));
    group.add(mesh(new THREE.BoxGeometry(ring + 0.2, 0.3, jd), jm, x1 + ring / 2 + 0.1, -0.17, (zF + zB) / 2));
    for (let x = x0 - ring; x <= x1 + ring; x += 2) for (const z of [zB - ring, zF + ring]) group.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 8), mat('#6b4a2f'), x, -0.3, z));
  } else {
    const outsideSpots: [number, number][] = [];
    for (let i = 0; i < 26; i++) {
      const side = i % 3;
      const x = side === 0 ? x0 - ring - 1 - rand() * 7 : side === 1 ? x1 + ring + 1 + rand() * 7 : cx + (rand() - 0.5) * (W + 18);
      const z = side === 2 ? zB - ring - 1 - rand() * 6 : zB + rand() * (zF - zB + 5);
      if (outsideSpots.some(([a, b]) => Math.hypot(a - x, b - z) < 1.6)) continue;
      outsideSpots.push([x, z]);
      const o = rand() < 0.45 ? tree(rand, night) : bush(rand, night);
      o.position.set(x, 0, z); o.rotation.y = rand() * 6; group.add(o);
    }
    // a hedge row in front, low enough not to hide anything
    for (let x = x0 - ring - 6; x < x1 + ring + 6; x += 1.1) {
      if (Math.abs(x - cx) < gap / 2 + 0.8) continue;
      const b = bush(rand, night); b.scale.setScalar(0.65); b.position.set(x, 0, zF + ring + 0.5); group.add(b);
    }
  }
  for (const sx of [-1, 1]) {
    const lp = lampPost(night); lp.position.set(cx + sx * (gap / 2 + 1.1), 0, zF + ring * 0.55); group.add(lp);
    const bn = bench(); bn.position.set(sx < 0 ? x0 - 0.75 : x1 + 0.75, 0, kFront + 2.5); bn.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2; group.add(bn);
  }

  return {
    group, decoSlots, stagePos: new THREE.Vector3(cx, 0, kFront + 1.9),
    bounds: { x0, x1, z0: zB, z1: zF },
  };
}

function stripeTex(color: string) {
  return canvasTex('stripe' + color, 128, 16, (g) => {
    for (let x = 0; x < 128; x += 16) { g.fillStyle = (x / 16) % 2 ? '#fffaf0' : color; g.fillRect(x, 0, 16, 16); }
  });
}
function waterTex() {
  return canvasTex('water', 128, 128, (g) => {
    g.fillStyle = '#2f7fb0'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2;
    for (let i = 0; i < 18; i++) { const x = Math.random() * 128, y = Math.random() * 128; g.beginPath(); g.arc(x, y, 6 + Math.random() * 6, 0.2, Math.PI - 0.2); g.stroke(); }
  });
}

/** Merge many small static meshes of the shell into few draw calls. */
export function mergeStatic(group: THREE.Group): THREE.Group {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const keep: THREE.Object3D[] = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || (m.material as THREE.MeshBasicMaterial).map) { if (m.isMesh) keep.push(m); return; }
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    const list = byMat.get(m.material) ?? []; list.push(g); byMat.set(m.material, list);
  });
  const out = new THREE.Group();
  for (const [m, list] of byMat) {
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    const me = new THREE.Mesh(merged, m); me.castShadow = true; me.receiveShadow = true; out.add(me);
  }
  for (const k of keep) { const c = k.clone(); k.getWorldPosition(c.position); k.getWorldQuaternion(c.quaternion); k.getWorldScale(c.scale); out.add(c); }
  return out;
}
