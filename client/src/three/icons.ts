// Offscreen thumbnails rendered from the real 3D models: recipe icons, ingredient icons,
// chef portraits and wardrobe previews. Rendered lazily through a queue so the UI never stalls.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RECIPES, normalizeSkin } from '../../../shared/content';
import type { Ing, SkinConfig } from '../../../shared/types';
import { Chef } from './chef';
import { buildIngredient, buildPlate } from './items';

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
const cache = new Map<string, string>();
const waiting = new Map<string, ((url: string) => void)[]>();
const queue: { key: string; build: () => { obj: THREE.Object3D; framing: Framing } }[] = [];
let pumping = false;

type Framing = 'item' | 'head' | 'body' | 'hat';
const SIZE = 160;

function init() {
  if (renderer) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  scene.environmentIntensity = 0.45;
  scene.add(new THREE.HemisphereLight('#fff6e6', '#6b5844', 0.85));
  const key = new THREE.DirectionalLight('#fff4e6', 2.0); key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight('#bcd6ff', 0.8); rim.position.set(-3, 2, -2); scene.add(rim);
  camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
}

export function visibleBox(obj: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  obj.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      tmp.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
      box.union(tmp);
    }
    o.children.forEach(walk);
  };
  walk(obj);
  return box;
}

function frame(obj: THREE.Object3D, framing: Framing) {
  const box = visibleBox(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (framing === 'item') {
    const r = Math.max(size.x, size.y, size.z) * 0.62 + 0.02;
    const dist = r / Math.tan(THREE.MathUtils.degToRad(15));
    camera.position.set(center.x, center.y + dist * 0.55, center.z + dist * 0.84);
    camera.lookAt(center);
  } else if (framing === 'body') {
    const dist = size.y * 0.5 / Math.tan(THREE.MathUtils.degToRad(15)) * 1.12;
    camera.position.set(center.x + dist * 0.25, center.y + size.y * 0.08, center.z + dist);
    camera.lookAt(center.x, center.y - size.y * 0.02, center.z);
  } else {
    // head / hat close-up: top 55% of the character
    const topY = box.max.y;
    const h = framing === 'hat' ? Math.max(0.65, size.y * 0.55) : Math.max(0.6, size.y * 0.5);
    const cy = topY - h * 0.52;
    const dist = (h * 0.6) / Math.tan(THREE.MathUtils.degToRad(15));
    camera.position.set(center.x + dist * 0.28, cy + h * 0.12, center.z + dist);
    camera.lookAt(center.x, cy, center.z);
  }
}

function pump() {
  if (pumping) return;
  pumping = true;
  const run = () => {
    const start = performance.now();
    while (queue.length && performance.now() - start < 12) {
      const job = queue.shift()!;
      if (cache.has(job.key)) { flush(job.key); continue; }
      init();
      const { obj, framing } = job.build();
      scene.add(obj);
      obj.updateMatrixWorld(true);
      frame(obj, framing);
      renderer!.render(scene, camera);
      const url = renderer!.domElement.toDataURL('image/png');
      scene.remove(obj);
      cache.set(job.key, url);
      flush(job.key);
    }
    if (queue.length) requestAnimationFrame(run); else pumping = false;
  };
  requestAnimationFrame(run);
}
function flush(key: string) {
  const url = cache.get(key)!;
  for (const cb of waiting.get(key) ?? []) cb(url);
  waiting.delete(key);
}

function request(key: string, build: () => { obj: THREE.Object3D; framing: Framing }, cb: (url: string) => void, priority = false) {
  const hit = cache.get(key);
  if (hit) { cb(hit); return; }
  const list = waiting.get(key);
  if (list) { list.push(cb); return; }
  waiting.set(key, [cb]);
  const job = { key, build };
  if (priority) queue.unshift(job); else queue.push(job);
  pump();
}
export const cachedIcon = (key: string) => cache.get(key);

export function recipeIcon(id: string, cb: (url: string) => void) {
  const r = RECIPES[id];
  if (!r) return;
  request('r:' + id, () => {
    const parts: Ing[] = r.parts.map((p) => { const [t, s] = p.split(':'); return { t, s: s as Ing['s'] }; });
    const obj = buildPlate(parts);
    obj.rotation.y = -0.4;
    return { obj, framing: 'item' };
  }, cb, true);
}
export function ingIcon(ing: Ing, cb: (url: string) => void) {
  request(`i:${ing.t}:${ing.s}`, () => { const obj = buildIngredient(ing); obj.rotation.y = -0.5; return { obj, framing: 'item' }; }, cb, true);
}

export function objectIcon(key: string, build: () => THREE.Object3D, cb: (url: string) => void) {
  request('o:' + key, () => ({ obj: build(), framing: 'item' }), cb);
}

const skinKey =(s: SkinConfig) => JSON.stringify(normalizeSkin(s));
export function chefIcon(skin: SkinConfig, framing: 'head' | 'body' | 'hat', cb: (url: string) => void, priority = false) {
  request(`c:${framing}:${skinKey(skin)}`, () => {
    const c = new Chef(skin, undefined, false);
    c.update(0.016, { speed: 0, holding: false, work: null, dash: false, stun: false, emote: 0, spraying: false });
    c.root.rotation.y = -0.18;
    return { obj: c.root, framing };
  }, cb, priority);
}
