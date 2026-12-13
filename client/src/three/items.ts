// Procedural food & kitchenware models plus plate composition (burger stacks, cakes, bowls).
import * as THREE from 'three';
import type { Ing, Item } from '../../../shared/types';
import { asset } from './assets';
import { mesh, starGeo } from './chef';
import { mat } from './materials';

const geo = new Map<string, THREE.BufferGeometry>();
const G = <T extends THREE.BufferGeometry>(k: string, f: () => T): T => { let g = geo.get(k) as T; if (!g) { g = f(); geo.set(k, g); } return g; };
const sph = (r: number, sx = 1, sy = 1, sz = 1, seg = 18) => G(`sp${r}${sx}${sy}${sz}${seg}`, () => { const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)); g.scale(sx, sy, sz); return g; });
const cyl = (rt: number, rb: number, h: number, seg = 24) => G(`cy${rt}${rb}${h}${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const box = (w: number, h: number, d: number) => G(`bx${w}${h}${d}`, () => new THREE.BoxGeometry(w, h, d));

function lumpy(r: number, amt: number, seed: number, detail = 3) {
  return G(`lump${r}${amt}${seed}${detail}`, () => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 23 + seed) * Math.sin(v.y * 19 + seed * 2) * Math.sin(v.z * 21 + seed * 3);
      v.multiplyScalar(1 + n * amt);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  });
}

const C = {
  tomato: () => mat('#e8432f', { rough: 0.32 }), tomatoIn: () => mat('#ff7a5c', { rough: 0.5 }), leaf: () => mat('#3f9b3a', { rough: 0.6 }),
  lettuce: () => mat('#78c24a', { rough: 0.55 }), lettuceD: () => mat('#4f9a32', { rough: 0.55 }),
  onion: () => mat('#c27bc9', { rough: 0.38 }), onionIn: () => mat('#f2dff2', { rough: 0.5 }),
  mush: () => mat('#b98a5e', { rough: 0.6 }), mushStem: () => mat('#f3e6d1', { rough: 0.7 }),
  meatRaw: () => mat('#e0687c', { rough: 0.5 }), fat: () => mat('#ffe5e5', { rough: 0.6 }), meatCooked: () => mat('#6b3a24', { rough: 0.7 }),
  bun: () => mat('#e3a04f', { rough: 0.55 }), bunIn: () => mat('#f7dcae', { rough: 0.8 }), seed: () => mat('#fff6dc', { rough: 0.6 }),
  cheese: () => mat('#f7c93c', { rough: 0.45 }),
  potato: () => mat('#c8a064', { rough: 0.85 }), potatoIn: () => mat('#f2e2a8', { rough: 0.7 }), fries: () => mat('#f5bd3c', { rough: 0.55 }),
  fish: () => mat('#8db8d8', { rough: 0.3, metal: 0.25 }), fishFillet: () => mat('#ff9a6b', { rough: 0.4 }), batter: () => mat('#e7a943', { rough: 0.75 }),
  rice: () => mat('#fbf8ee', { rough: 0.75 }), sack: () => mat('#d8c39a', { rough: 0.95 }),
  noodles: () => mat('#f1d37f', { rough: 0.5 }), broth: () => mat('#e2a85b', { rough: 0.15, opacity: 0.85 }),
  dough: () => mat('#f2dcb0', { rough: 0.8 }), cake: () => mat('#e8b265', { rough: 0.7 }), cakeTop: () => mat('#c9843e', { rough: 0.7 }),
  straw: () => mat('#e8364f', { rough: 0.35 }), cream: () => mat('#fffaf2', { rough: 0.35 }),
  eggShell: () => mat('#fff2da', { rough: 0.45 }), eggWhite: () => mat('#ffffff', { rough: 0.35 }), yolk: () => mat('#ffb01f', { rough: 0.25 }),
  burnt: () => mat('#231a17', { rough: 0.9, emissive: '#ff4d00', ei: 0.08 }),
};

// ------------------------------------------------------------------ single ingredients
export function buildIngredient(ing: Ing, onPlate = false): THREE.Object3D {
  const g = new THREE.Group();
  const add = (m: THREE.Object3D) => { g.add(m); return m; };
  const { t, s } = ing;
  if (s === 'burnt') {
    const a = asset('toast');
    if (a && (t === 'bun' || t === 'dough')) { a.scale.setScalar(0.85); add(a); return g; }
    add(mesh(lumpy(0.13, 0.25, 3), C.burnt(), 0, 0.09, 0));
    add(mesh(lumpy(0.08, 0.3, 5), C.burnt(), 0.08, 0.06, 0.05));
    return g;
  }
  switch (t) {
    case 'tomato':
      if (s === 'raw') {
        add(mesh(sph(0.15, 1, 0.82, 1), C.tomato(), 0, 0.13, 0));
        for (let i = 0; i < 5; i++) { const l = add(mesh(box(0.035, 0.01, 0.09), C.leaf(), Math.sin(i * 1.26) * 0.04, 0.255, Math.cos(i * 1.26) * 0.04)); l.rotation.y = i * 1.26; }
        add(mesh(cyl(0.012, 0.015, 0.06, 6), C.leaf(), 0, 0.28, 0));
      } else {
        for (let i = 0; i < 4; i++) {
          const sl = new THREE.Group();
          sl.add(mesh(cyl(0.1, 0.1, 0.035, 20), C.tomato()));
          sl.add(mesh(cyl(0.085, 0.085, 0.037, 20), C.tomatoIn()));
          sl.position.set((i % 2) * 0.1 - 0.05, 0.03 + Math.floor(i / 2) * 0.04, (i < 2 ? -0.04 : 0.05));
          sl.rotation.set(0.1 * i, 0, 0.15 * (i - 1.5));
          add(sl);
        }
      }
      break;
    case 'lettuce':
      if (s === 'raw') {
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(mesh(lumpy(0.11, 0.18, i), i % 2 ? C.lettuce() : C.lettuceD(), Math.sin(a) * 0.07, 0.11, Math.cos(a) * 0.07)); }
        add(mesh(lumpy(0.12, 0.15, 9), C.lettuce(), 0, 0.18, 0));
      } else {
        for (let i = 0; i < 9; i++) { const l = add(mesh(box(0.14, 0.015, 0.05), i % 2 ? C.lettuce() : C.lettuceD(), (Math.random() - 0.5) * 0.18, 0.02 + i * 0.012, (Math.random() - 0.5) * 0.18)); l.rotation.y = Math.random() * 3; }
      }
      break;
    case 'onion':
      if (s === 'raw') {
        add(mesh(G('onion', () => new THREE.LatheGeometry([0, 0.07, 0.13, 0.14, 0.1, 0.03, 0].map((r, i) => new THREE.Vector2(r, i * 0.045)), 24)), C.onion(), 0, 0.0, 0));
        add(mesh(cyl(0.008, 0.02, 0.07, 6), C.leaf(), 0, 0.3, 0));
      } else {
        for (let i = 0; i < 4; i++) { const r = add(mesh(G('oring' + i, () => new THREE.TorusGeometry(0.09 - i * 0.012, 0.018, 8, 22)), i % 2 ? C.onion() : C.onionIn(), (i - 1.5) * 0.06, 0.03, (i % 2) * 0.05)); r.rotation.x = Math.PI / 2; }
      }
      break;
    case 'mushroom':
      if (s === 'raw' || s === 'cooked') {
        add(mesh(cyl(0.045, 0.06, 0.13, 14), C.mushStem(), 0, 0.07, 0));
        add(mesh(G('cap', () => new THREE.SphereGeometry(0.14, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), C.mush(), 0, 0.12, 0));
        for (let i = 0; i < 5; i++) add(mesh(sph(0.018), C.mushStem(), Math.sin(i * 1.3) * 0.08, 0.2 + (i % 2) * 0.03, Math.cos(i * 1.3) * 0.08));
      } else {
        for (let i = 0; i < 4; i++) { const sl = add(mesh(G('mslice', () => { const sh = new THREE.Shape(); sh.absarc(0, 0.04, 0.07, 0, Math.PI, false); sh.lineTo(-0.03, 0.04); sh.lineTo(-0.03, -0.04); sh.lineTo(0.03, -0.04); sh.lineTo(0.03, 0.04); return new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false }); }), C.mushStem(), (i - 1.5) * 0.06, 0.06, 0)); sl.rotation.x = -Math.PI / 2 + 0.2; }
      }
      break;
    case 'meat':
      if (s === 'raw') {
        add(mesh(G('steak', () => { const g2 = new THREE.CylinderGeometry(0.17, 0.17, 0.09, 20); g2.scale(1.2, 1, 0.85); return g2; }), C.meatRaw(), 0, 0.05, 0));
        for (let i = 0; i < 3; i++) { const f = add(mesh(box(0.22, 0.092, 0.012), C.fat(), 0, 0.05, -0.06 + i * 0.06)); f.rotation.y = 0.3 + i * 0.2; }
      } else {
        const cooked = s === 'cooked';
        add(mesh(G('patty', () => { const c2 = new THREE.CylinderGeometry(0.15, 0.155, 0.06, 26); return c2; }), cooked ? C.meatCooked() : C.meatRaw(), 0, 0.035, 0));
        if (cooked) for (let i = 0; i < 3; i++) add(mesh(box(0.24, 0.005, 0.02), mat('#3a1d10'), 0, 0.067, -0.07 + i * 0.07));
      }
      break;
    case 'bun':
      add(mesh(cyl(0.16, 0.15, 0.06, 26), C.bunIn(), 0, 0.03, 0));
      add(mesh(G('bundome', () => new THREE.SphereGeometry(0.165, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2)), C.bun(), 0, 0.09, 0));
      for (let i = 0; i < 9; i++) { const sd = add(mesh(sph(0.012, 1.6, 0.6, 1), C.seed(), Math.sin(i * 2.4) * 0.09 * ((i % 3) / 2 + 0.3), 0.09 + 0.15 - (i % 3) * 0.03, Math.cos(i * 2.4) * 0.09 * ((i % 3) / 2 + 0.3))); sd.rotation.y = i; }
      break;
    case 'cheese':
      if (s === 'raw') {
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.28, 0); sh.lineTo(0, 0.18); sh.closePath();
        const w = add(mesh(G('wedge', () => new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }).center()), C.cheese(), 0, 0.09, 0));
        w.rotation.y = 0.5;
        for (let i = 0; i < 3; i++) add(mesh(sph(0.022), mat('#e3a925'), -0.04 + i * 0.05, 0.06 + (i % 2) * 0.04, 0.07));
      } else {
        add(mesh(box(0.24, 0.02, 0.24), C.cheese(), 0, 0.02, 0)).rotation.y = Math.PI / 4;
      }
      break;
    case 'potato':
      if (s === 'raw') add(mesh(lumpy(0.13, 0.08, 2), C.potato(), 0, 0.1, 0)).scale.set(1.25, 0.85, 0.95);
      else {
        const m = s === 'cooked' ? C.fries() : C.potatoIn();
        if (s === 'cooked' && !onPlate) {
          add(mesh(cyl(0.13, 0.09, 0.16, 18), mat('#d8402f', { rough: 0.6 }), 0, 0.08, 0));
        }
        for (let i = 0; i < 12; i++) {
          const f = add(mesh(box(0.03, 0.2, 0.03), m, (Math.random() - 0.5) * 0.14, s === 'cooked' && !onPlate ? 0.2 : 0.04 + (i % 3) * 0.03, (Math.random() - 0.5) * 0.12));
          if (s === 'cooked' && !onPlate) f.rotation.set((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.5);
          else f.rotation.set(Math.PI / 2, 0, Math.random() * 3);
        }
      }
      break;
    case 'fish':
      if (s === 'raw') {
        const body = add(mesh(G('fishbody', () => new THREE.LatheGeometry([0, 0.05, 0.085, 0.09, 0.07, 0.03, 0.01].map((r, i) => new THREE.Vector2(r, i * 0.055)), 18)), C.fish(), -0.15, 0.09, 0));
        body.rotation.z = -Math.PI / 2; body.scale.set(1, 1, 0.65);
        const tail = add(mesh(G('tail', () => new THREE.ConeGeometry(0.09, 0.12, 3)), C.fish(), 0.2, 0.09, 0));
        tail.rotation.z = Math.PI / 2; tail.scale.set(1, 1, 0.3);
        add(mesh(sph(0.018), mat('#111'), -0.11, 0.12, 0.05));
      } else if (s === 'chopped') {
        add(mesh(box(0.26, 0.06, 0.13), C.fishFillet(), 0, 0.035, 0));
        for (let i = 0; i < 4; i++) { const st = add(mesh(box(0.012, 0.062, 0.135), mat('#ffe0cc'), -0.09 + i * 0.06, 0.036, 0)); st.rotation.y = 0.3; }
      } else {
        add(mesh(lumpy(0.12, 0.12, 7, 2), C.batter(), 0, 0.06, 0)).scale.set(1.5, 0.5, 0.8);
      }
      break;
    case 'rice':
      if (s === 'raw') {
        add(mesh(lumpy(0.14, 0.06, 4), C.sack(), 0, 0.13, 0)).scale.set(1, 1.15, 0.9);
        add(mesh(cyl(0.05, 0.07, 0.06, 10), C.sack(), 0, 0.29, 0));
        add(mesh(G('tie', () => new THREE.TorusGeometry(0.05, 0.01, 6, 14)), mat('#8a5a2b'), 0, 0.27, 0)).rotation.x = Math.PI / 2;
      } else add(mesh(lumpy(0.12, 0.1, 11), C.rice(), 0, 0.06, 0)).scale.set(1.1, 0.7, 1.1);
      break;
    case 'noodles':
      if (s === 'raw') {
        for (let i = 0; i < 14; i++) { const n = add(mesh(cyl(0.008, 0.008, 0.3, 5), C.noodles(), Math.sin(i * 2.1) * 0.04, 0.05 + (i % 3) * 0.018, Math.cos(i * 2.1) * 0.04)); n.rotation.z = Math.PI / 2; }
        add(mesh(G('ntie', () => new THREE.TorusGeometry(0.065, 0.012, 6, 14)), mat('#d85a3a'), 0, 0.06, 0)).rotation.y = Math.PI / 2;
      } else add(mesh(G('nknot', () => new THREE.TorusKnotGeometry(0.08, 0.022, 90, 8, 3, 7)), C.noodles(), 0, 0.07, 0)).scale.set(1, 0.6, 1);
      break;
    case 'dough':
      if (s === 'raw') add(mesh(lumpy(0.13, 0.05, 6), C.dough(), 0, 0.09, 0)).scale.set(1.1, 0.75, 1.1);
      else {
        add(mesh(cyl(0.17, 0.17, 0.1, 30), C.cake(), 0, 0.05, 0));
        add(mesh(cyl(0.171, 0.171, 0.02, 30), C.cakeTop(), 0, 0.1, 0));
      }
      break;
    case 'strawberry':
      if (s === 'raw') {
        const b = add(mesh(G('straw', () => new THREE.LatheGeometry([0, 0.05, 0.085, 0.09, 0.07, 0.0].map((r, i) => new THREE.Vector2(r, i * 0.035)), 16)), C.straw(), 0, 0.0, 0));
        b.rotation.x = Math.PI; b.position.y = 0.19;
        for (let i = 0; i < 5; i++) { const l = add(mesh(box(0.03, 0.008, 0.07), C.leaf(), Math.sin(i * 1.26) * 0.03, 0.19, Math.cos(i * 1.26) * 0.03)); l.rotation.y = i * 1.26; }
      } else {
        for (let i = 0; i < 2; i++) { const h = add(mesh(G('shalf', () => new THREE.SphereGeometry(0.07, 14, 10, 0, Math.PI)), C.straw(), (i - 0.5) * 0.12, 0.05, 0)); h.rotation.y = i ? 0 : Math.PI; h.scale.set(1, 1.2, 1); }
      }
      break;
    case 'cream': {
      for (let i = 0; i < 4; i++) add(mesh(G('cr' + i, () => new THREE.TorusGeometry(0.1 - i * 0.022, 0.035 - i * 0.004, 10, 24)), C.cream(), 0, 0.04 + i * 0.045, 0)).rotation.x = Math.PI / 2;
      add(mesh(G('crtip', () => new THREE.ConeGeometry(0.03, 0.07, 10)), C.cream(), 0, 0.23, 0));
      break;
    }
    case 'egg':
      if (s === 'raw') add(mesh(G('egg', () => new THREE.LatheGeometry([0, 0.06, 0.08, 0.075, 0.055, 0.0].map((r, i) => new THREE.Vector2(r, i * 0.04)), 18)), C.eggShell(), 0, 0, 0));
      else {
        add(mesh(lumpy(0.13, 0.12, 8, 2), C.eggWhite(), 0, 0.01, 0)).scale.set(1.1, 0.15, 1);
        add(mesh(G('yolk', () => new THREE.SphereGeometry(0.05, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), C.yolk(), 0.01, 0.025, 0.01));
      }
      break;
    default:
      if (t.startsWith('soup')) {
        const col = t === 'soup_tomato' ? '#d8432c' : t === 'soup_onion' ? '#d9b26a' : t === 'soup_mushroom' ? '#a9825a' : '#7d6d44';
        add(mesh(cyl(0.13, 0.13, 0.02, 24), mat(col, { rough: 0.15 }), 0, 0.1, 0));
      } else add(mesh(sph(0.1), mat('#999'), 0, 0.1, 0));
  }
  return g;
}

// ------------------------------------------------------------------ plates & compositions
const LAYER_H: Record<string, number> = { 'meat:cooked': 0.065, 'cheese:chopped': 0.02, 'lettuce:chopped': 0.03, 'tomato:chopped': 0.03, 'dough:cooked': 0.12, 'cream:raw': 0.06, 'strawberry:chopped': 0.06, 'egg:cooked': 0.03 };

function burgerLayer(k: string): THREE.Object3D {
  const g = new THREE.Group();
  switch (k) {
    case 'lettuce:chopped':
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const l = mesh(sph(0.07, 1.4, 0.25, 1), i % 2 ? C.lettuce() : C.lettuceD(), Math.sin(a) * 0.12, 0.012, Math.cos(a) * 0.12); l.rotation.y = a; g.add(l); }
      break;
    case 'tomato:chopped':
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; g.add(mesh(cyl(0.075, 0.075, 0.025, 18), C.tomato(), Math.sin(a) * 0.07, 0.013, Math.cos(a) * 0.07)); }
      break;
    case 'cheese:chopped':
      g.add(mesh(box(0.27, 0.02, 0.27), C.cheese(), 0, 0.01, 0)).rotation.y = Math.PI / 4 + Math.random() * 0.3;
      break;
    case 'meat:cooked':
      g.add(mesh(cyl(0.16, 0.165, 0.065, 26), C.meatCooked(), 0, 0.032, 0));
      break;
    case 'egg:cooked':
      g.add(mesh(lumpy(0.14, 0.1, 8, 2), C.eggWhite(), 0, 0.01, 0)).scale.set(1.1, 0.15, 1);
      g.add(mesh(G('yolk', () => new THREE.SphereGeometry(0.05, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), C.yolk(), 0, 0.02, 0));
      break;
    default: {
      const [t, s] = k.split(':');
      g.add(buildIngredient({ t, s: s as Ing['s'] }, true));
    }
  }
  return g;
}

export function buildPlateBase(dirty = false): THREE.Object3D {
  const a = asset('plate');
  if (a && !dirty) return a;
  const g = new THREE.Group();
  g.add(mesh(G('plate', () => new THREE.LatheGeometry([[0, 0], [0.18, 0], [0.22, 0.015], [0.28, 0.04], [0.28, 0.045], [0.2, 0.025], [0, 0.025]].map(([r, y]) => new THREE.Vector2(r, y)), 32)), mat(dirty ? '#d9d3c2' : '#fbfaf6', { rough: 0.25 })));
  if (dirty) for (let i = 0; i < 4; i++) g.add(mesh(sph(0.04, 1.5, 0.1, 1), mat('#8a6a3a', { rough: 0.9 }), Math.sin(i * 1.7) * 0.12, 0.03, Math.cos(i * 1.7) * 0.12));
  return g;
}

export function buildPlate(contents: Ing[]): THREE.Object3D {
  const g = new THREE.Group();
  g.add(buildPlateBase());
  const keys = contents.map((c) => `${c.t}:${c.s}`);
  const y0 = 0.035;
  const hasBun = keys.includes('bun:raw');
  const cakeCount = keys.filter((k) => k === 'dough:cooked').length;
  const bowlKey = keys.find((k) => k.startsWith('soup') || k === 'rice:cooked' || k === 'noodles:cooked');
  if (hasBun) {
    // burger: bottom bun, layers in placement order, top bun
    let y = y0;
    const bottom = new THREE.Group();
    bottom.add(mesh(cyl(0.16, 0.15, 0.06, 26), C.bun()));
    bottom.add(mesh(cyl(0.155, 0.155, 0.005, 26), C.bunIn(), 0, 0.031, 0));
    bottom.position.y = y + 0.03; g.add(bottom); y += 0.06;
    for (const k of keys) {
      if (k === 'bun:raw') continue;
      const l = burgerLayer(k); l.position.y = y; g.add(l); y += LAYER_H[k] ?? 0.05;
    }
    const top = mesh(G('bundome', () => new THREE.SphereGeometry(0.165, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2)), C.bun(), 0, y, 0);
    g.add(top);
    for (let i = 0; i < 9; i++) g.add(mesh(sph(0.012, 1.6, 0.6, 1), C.seed(), Math.sin(i * 2.4) * 0.09 * ((i % 3) / 2 + 0.3), y + 0.15 - (i % 3) * 0.03, Math.cos(i * 2.4) * 0.09 * ((i % 3) / 2 + 0.3)));
    return g;
  }
  if (cakeCount > 0) {
    let y = y0;
    let r = 1;
    const rest = keys.filter((k) => k !== 'dough:cooked');
    for (let i = 0; i < cakeCount; i++) {
      const layer = new THREE.Group();
      layer.add(mesh(cyl(0.17 * r, 0.17 * r, 0.1, 30), C.cake(), 0, 0.05, 0));
      layer.add(mesh(cyl(0.172 * r, 0.172 * r, 0.025, 30), C.cream(), 0, 0.1, 0));
      layer.position.y = y; g.add(layer);
      y += 0.11; r *= 0.78;
    }
    rest.forEach((k, i) => {
      const [t, s] = k.split(':');
      const o = buildIngredient({ t, s: s as Ing['s'] }, true);
      const a = (i / Math.max(1, rest.length)) * Math.PI * 2;
      const rr = rest.length > 1 ? 0.07 * r : 0;
      o.scale.setScalar(0.7); o.position.set(Math.sin(a) * rr, y, Math.cos(a) * rr);
      g.add(o);
    });
    return g;
  }
  if (bowlKey) {
    const bowl = asset('bowl') ?? (() => { const b = new THREE.Group(); b.add(mesh(G('bowl', () => new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.16, 0.05], [0.18, 0.13], [0.17, 0.13], [0.15, 0.06], [0, 0.03]].map(([r2, y]) => new THREE.Vector2(r2, y)), 28)), mat('#f4f0e6', { rough: 0.3 }))); return b; })();
    bowl.position.y = y0; g.add(bowl);
    const [bt] = bowlKey.split(':');
    if (bt.startsWith('soup')) {
      const col = bt === 'soup_tomato' ? '#d8432c' : bt === 'soup_onion' ? '#d9b26a' : bt === 'soup_mushroom' ? '#a9825a' : '#7d6d44';
      g.add(mesh(cyl(0.14, 0.14, 0.02, 28), mat(col, { rough: 0.12 }), 0, y0 + 0.1, 0));
      g.add(mesh(sph(0.02), mat('#ffffff', { opacity: 0.6 }), 0.05, y0 + 0.115, 0.02));
    } else if (bt === 'rice') {
      g.add(mesh(lumpy(0.12, 0.1, 11), C.rice(), 0, y0 + 0.11, 0)).scale.set(1.1, 0.55, 1.1);
    } else {
      g.add(mesh(cyl(0.14, 0.14, 0.02, 28), C.broth(), 0, y0 + 0.095, 0));
      g.add(mesh(G('nknot', () => new THREE.TorusKnotGeometry(0.08, 0.022, 90, 8, 3, 7)), C.noodles(), 0, y0 + 0.11, 0)).scale.set(1, 0.35, 1);
    }
    const rest = keys.filter((k) => k !== bowlKey);
    rest.forEach((k, i) => {
      const [t, s] = k.split(':');
      const o = buildIngredient({ t, s: s as Ing['s'] }, true);
      o.scale.setScalar(0.55);
      if (bt === 'rice' && t === 'fish') { o.position.set(0, y0 + 0.15, 0); o.scale.setScalar(0.8); }
      else { const a = i * 1.9 + 0.6; o.position.set(Math.sin(a) * 0.06, y0 + 0.12, Math.cos(a) * 0.06); }
      g.add(o);
    });
    return g;
  }
  // generic arrangement
  contents.forEach((c, i) => {
    const o = buildIngredient(c, true);
    const n = contents.length;
    const a = (i / n) * Math.PI * 2 + 0.4;
    const r = n > 1 ? 0.1 : 0;
    o.scale.setScalar(n > 2 ? 0.7 : 0.85);
    o.position.set(Math.sin(a) * r, y0, Math.cos(a) * r);
    g.add(o);
  });
  return g;
}

// ------------------------------------------------------------------ containers & tools
export interface ContainerRefs { liquid?: THREE.Mesh; content?: THREE.Object3D; bubbles?: THREE.Object3D }

export function buildPot(item: Item): THREE.Object3D {
  const g = new THREE.Group();
  const a = asset('pot');
  if (a) g.add(a);
  else {
    g.add(mesh(G('potbody', () => new THREE.CylinderGeometry(0.24, 0.22, 0.26, 28, 1, true)), mat('#8a96a3', { metal: 0.85, rough: 0.3, side: THREE.DoubleSide }), 0, 0.13, 0));
    g.add(mesh(cyl(0.22, 0.22, 0.02, 28), mat('#6b7580', { metal: 0.8, rough: 0.35 }), 0, 0.01, 0));
    for (const s of [-1, 1]) g.add(mesh(box(0.08, 0.03, 0.05), mat('#2b2b2b'), s * 0.28, 0.22, 0));
  }
  const c = item.c ?? [];
  if (c.length) {
    const burnt = c.some((x) => x.s === 'burnt');
    let col = new THREE.Color('#000');
    for (const x of c) col.add(new THREE.Color(x.t === 'tomato' ? '#d8432c' : x.t === 'onion' ? '#e0c07a' : x.t === 'mushroom' ? '#a9825a' : x.t === 'rice' ? '#f6f3ea' : x.t === 'noodles' ? '#efd27c' : '#888'));
    col.multiplyScalar(1 / c.length);
    if (burnt) col = new THREE.Color('#1d1612');
    const level = 0.08 + c.length * 0.045;
    const liquid = mesh(cyl(0.2, 0.2, 0.02, 28), mat('#' + col.getHexString(), { rough: burnt ? 0.9 : 0.15 }), 0, level, 0);
    liquid.name = 'liquid';
    g.add(liquid);
    if (!burnt) c.forEach((x, i) => {
      if (x.t === 'rice' || x.t === 'noodles') return;
      const chunk = mesh(sph(0.04, 1, 0.6, 1, 10), mat(x.t === 'tomato' ? '#ff6a4d' : x.t === 'onion' ? '#f6e3f2' : '#c49a6a'), Math.sin(i * 2.1) * 0.1, level + 0.012, Math.cos(i * 2.1) * 0.1);
      chunk.name = 'chunk';
      g.add(chunk);
    });
  }
  return g;
}

export function buildPan(item: Item): THREE.Object3D {
  const g = new THREE.Group();
  const a = asset('pan');
  if (a) g.add(a);
  else {
    g.add(mesh(G('panb', () => new THREE.CylinderGeometry(0.24, 0.2, 0.06, 28)), mat('#2c2d33', { rough: 0.35, metal: 0.6 }), 0, 0.03, 0));
    const h = mesh(box(0.3, 0.03, 0.05), mat('#3d2a1c'), 0.38, 0.06, 0); g.add(h);
  }
  const c = item.c ?? [];
  if (c.length) {
    const o = c[0].s === 'burnt' ? buildIngredient(c[0]) : c[0].t === 'meat' ? burgerLayer(c[0].s === 'cooked' ? 'meat:cooked' : 'meat:chopped') : buildIngredient(c[0]);
    if (c[0].t === 'meat' && c[0].s !== 'cooked' && c[0].s !== 'burnt') { o.clear(); o.add(mesh(cyl(0.15, 0.155, 0.06, 26), C.meatRaw(), 0, 0.03, 0)); }
    o.position.y = 0.045;
    o.name = 'content';
    g.add(o);
  }
  return g;
}

/** Big, chunky fire extinguisher (easy to spot): red tank, player-colour band, white label,
 *  pressure gauge, handle and a black hose with a horn. */
export function buildExtinguisher(color: string): THREE.Object3D {
  const outer = new THREE.Group();
  const g = new THREE.Group();
  const red = mat('#d7261e', { rough: 0.3, metal: 0.2 });
  const black = mat('#2b2b2b', { rough: 0.6 });
  g.add(mesh(G('extb', () => new THREE.CapsuleGeometry(0.085, 0.26, 6, 18)), red, 0, 0.2, 0));
  g.add(mesh(cyl(0.089, 0.089, 0.05, 18), mat(color, { rough: 0.4 }), 0, 0.27, 0));
  g.add(mesh(cyl(0.088, 0.088, 0.09, 18), mat('#f4f1ea', { rough: 0.5 }), 0, 0.16, 0));
  g.add(mesh(cyl(0.086, 0.086, 0.012, 18), red, 0, 0.16, 0));
  g.add(mesh(cyl(0.03, 0.04, 0.06, 10), black, 0, 0.4, 0));
  // gauge
  const gauge = mesh(cyl(0.028, 0.028, 0.012, 14), mat('#ffffff', { rough: 0.3 }), 0.035, 0.39, 0.03);
  gauge.rotation.x = Math.PI / 2; gauge.rotation.z = 0.6; g.add(gauge);
  const needle = mesh(box(0.004, 0.022, 0.004), mat('#d7261e'), 0.035, 0.392, 0.037);
  needle.rotation.z = -0.7; g.add(needle);
  // handle + lever
  g.add(mesh(box(0.15, 0.022, 0.045), mat('#d9dde2', { metal: 0.7 }), 0, 0.45, 0));
  const lever = mesh(box(0.13, 0.018, 0.04), mat('#d9dde2', { metal: 0.7 }), -0.01, 0.48, 0);
  lever.rotation.z = 0.25; g.add(lever);
  // hose down the side and a horn pointing forward
  const hose = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.43, 0.02), new THREE.Vector3(0.06, 0.45, 0.06), new THREE.Vector3(0.1, 0.34, 0.08), new THREE.Vector3(0.1, 0.24, 0.1),
  ]), 12, 0.013, 6), black);
  g.add(hose);
  const horn = mesh(G('nozzle', () => new THREE.CylinderGeometry(0.018, 0.034, 0.16, 10)), black, 0.1, 0.2, 0.15);
  horn.rotation.x = Math.PI / 2; g.add(horn);
  g.scale.setScalar(1.55);
  outer.add(g);
  return outer;
}

export function buildDirtyStack(n: number): THREE.Object3D {
  const g = new THREE.Group();
  for (let i = 0; i < Math.min(n, 6); i++) { const p = buildPlateBase(true); p.position.y = i * 0.04; p.rotation.y = i; g.add(p); }
  return g;
}

export function buildItem(item: Item, extColor = '#ffffff'): THREE.Object3D {
  let o: THREE.Object3D;
  switch (item.k) {
    case 'ing': o = buildIngredient(item.ing!); break;
    case 'plate': o = buildPlate(item.c ?? []); break;
    case 'pot': o = buildPot(item); break;
    case 'pan': o = buildPan(item); break;
    case 'ext': return buildExtinguisher(extColor);
    case 'dirty': return buildDirtyStack(item.n ?? 1);
  }
  if (soiled(item)) addFloorDirt(o, item.k === 'ing' ? 0.13 : 0.2, item.id);
  return o;
}

/** Food that touched the floor: crumbs and dust specks on top, so it is visible why the dish rates lower. */
function soiled(item: Item) { return !!item.ing?.f || !!item.c?.some((c) => c.f); }
function addFloorDirt(g: THREE.Object3D, r: number, seed: number) {
  const dirt = mat('#6b5540', { rough: 1 });
  const dust = mat('#b9a58a', { rough: 1 });
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2, d = r * (0.25 + rnd() * 0.75);
    const m = mesh(sph(0.012 + rnd() * 0.012, 1, 0.6, 1, 6), i % 3 ? dirt : dust, Math.cos(a) * d, 0.1 + rnd() * 0.08, Math.sin(a) * d);
    m.name = 'dirt';
    g.add(m);
  }
}

export function itemKey(item: Item): string {
  const c = item.c ? item.c.map((x) => x.t + x.s[0]).join(',') : '';
  return `${item.k}|${item.ing ? item.ing.t + item.ing.s : ''}|${c}|${item.n ?? ''}|${soiled(item) ? 'f' : ''}`;
}

/** Close-up tools: kitchen knife and wooden spoon (pivot at the working end). */
export function buildKnife(): THREE.Group {
  const g = new THREE.Group();
  const steel = mat('#dfe5ea', { metal: 0.85, rough: 0.22 });
  const edge = mat('#ffffff', { metal: 0.9, rough: 0.12 });
  const wood = mat('#5a3420', { rough: 0.6 });
  const rivet = mat('#c9ccd1', { metal: 0.8, rough: 0.3 });
  // blade lies along +z, edge pointing down at y = 0
  g.add(mesh(box(0.012, 0.09, 0.3), steel, 0, 0.05, 0.02));
  g.add(mesh(box(0.013, 0.012, 0.3), edge, 0, 0.006, 0.02));
  const tip = mesh(cyl(0.0, 0.045, 0.012, 3), steel, 0, 0.055, -0.15); tip.rotation.z = Math.PI / 2; g.add(tip);
  g.add(mesh(box(0.03, 0.045, 0.16), wood, 0, 0.075, 0.25));
  for (const z of [0.2, 0.28]) { const r = mesh(cyl(0.008, 0.008, 0.034, 8), rivet, 0, 0.075, z); r.rotation.z = Math.PI / 2; g.add(r); }
  g.traverse((o) => { o.castShadow = true; });
  return g;
}
export function buildSponge(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(box(0.15, 0.045, 0.1), mat('#f7d64a', { rough: 0.95 }), 0, 0.0225, 0));
  g.add(mesh(box(0.15, 0.02, 0.1), mat('#4c9a5b', { rough: 1 }), 0, 0.055, 0));
  for (let i = 0; i < 6; i++) g.add(mesh(sph(0.012, 1, 1, 1, 6), mat('#e8c23a', { rough: 1 }), -0.05 + (i % 3) * 0.05, 0.03, i < 3 ? 0.051 : -0.051));
  return g;
}
export function buildSpoon(): THREE.Group {
  const g = new THREE.Group();
  const wood = mat('#c98f55', { rough: 0.7 });
  const bowl = mesh(sph(0.045, 1, 0.45, 1.35, 12), wood, 0, 0, 0); g.add(bowl);
  const handle = mesh(cyl(0.012, 0.016, 0.5, 10), wood, 0, 0.25, 0); g.add(handle);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

export function buildStar(color = '#ffd447'): THREE.Mesh {
  const s = mesh(starGeo(), mat(color, { emissive: color, ei: 0.5, metal: 0.3, rough: 0.3 }));
  return s;
}
