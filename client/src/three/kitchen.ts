// Builds the static kitchen (floor, walls, counters, stations, dining room) from a GameMap.
// Static meshes are merged per material to keep draw calls low on mobile.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLAYER_COLORS } from '../../../shared/content';
import type { GameMap } from '../../../shared/layout';
import type { Tile } from '../../../shared/types';
import { asset } from './assets';
import { buildRestaurantShell, mergeStatic } from './restaurant';
import { mesh } from './chef';
import { buildIngredient } from './items';
import { brickTexture, floorTexture, labelTexture, marbleTexture, mat, skyTexture, wallTexture, woodTexture, type Theme } from './materials';

export const TOP = 0.9;

class Batcher {
  private groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(obj: THREE.Object3D) {
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.length !== 1) return;
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      const keep = new THREE.BufferGeometry();
      keep.setAttribute('position', g.getAttribute('position'));
      keep.setAttribute('normal', g.getAttribute('normal') ?? new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3));
      const uv = g.getAttribute('uv');
      keep.setAttribute('uv', uv && uv.itemSize === 2 ? uv : new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
      if (!g.getAttribute('normal')) keep.computeVertexNormals();
      g.dispose(); g = keep;
      const list = this.groups.get(mats[0]) ?? [];
      list.push(g);
      this.groups.set(mats[0], list);
    });
  }
  build(): THREE.Group {
    const out = new THREE.Group();
    for (const [m, list] of this.groups) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const me = new THREE.Mesh(merged, m);
      me.castShadow = true; me.receiveShadow = true;
      out.add(me);
    }
    this.groups.clear();
    return out;
  }
}

const rbox = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, r);

export interface StationRefs {
  x: number; z: number; type: string; facing: number;
  glow?: THREE.Mesh; oil?: THREE.Mesh; water?: THREE.Mesh; lamp?: THREE.PointLight; plates?: THREE.Group; bell?: THREE.Object3D;
}

export interface KitchenBuild {
  group: THREE.Group;
  stations: Map<number, StationRefs>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  windowSpots: THREE.Vector3[]; // where customers queue
  registerSpots: THREE.Vector3[];
  decoSlots: THREE.Vector3[];
  stagePos: THREE.Vector3;
  building: { x0: number; x1: number; z0: number; z1: number };
}

function facingOf(map: GameMap, x: number, z: number): number {
  const floor = (dx: number, dz: number) => map.tiles[(z + dz) * map.w + (x + dx)]?.t === 'floor' && x + dx >= 0 && x + dx < map.w;
  if (floor(0, 1)) return 0;
  if (floor(0, -1)) return Math.PI;
  if (floor(1, 0)) return Math.PI / 2;
  if (floor(-1, 0)) return -Math.PI / 2;
  return 0;
}

export function buildKitchen(map: GameMap, th: Theme, opts: { zoneTint: boolean; deco: (string | null)[]; name?: string }): KitchenBuild {
  const root = new THREE.Group();
  const bat = new Batcher();
  const stations = new Map<number, StationRefs>();
  const W = map.w, H = map.h;

  // ---------------------------------------------------------------- floor
  const floorMats = Array.from({ length: map.zones }, (_, z) => new THREE.MeshStandardMaterial({ map: floorTexture(th, opts.zoneTint && map.zones > 1 ? PLAYER_COLORS[z % 4] : undefined), roughness: 0.55, metalness: 0 }));
  const floorGeos: THREE.BufferGeometry[][] = floorMats.map(() => []);
  const voidGeos: THREE.BufferGeometry[] = [];
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const t = map.tiles[z * W + x];
    if (t.t === 'void') {
      const g = new THREE.BoxGeometry(1, 0.05, 1); g.translate(x, -1.6, z); voidGeos.push(g);
      for (const [dx, dz, rot] of [[0, -0.5, 0], [0, 0.5, Math.PI], [-0.5, 0, Math.PI / 2], [0.5, 0, -Math.PI / 2]] as const) {
        const n = map.tiles[(z + dz * 2) * W + (x + dx * 2)];
        if (n && n.t !== 'void') { const wg = new THREE.PlaneGeometry(1, 1.6); wg.rotateY(rot); wg.translate(x + dx, -0.8, z + dz); voidGeos.push(wg); }
      }
      continue;
    }
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(x, 0, z);
    floorGeos[Math.min(t.zone, floorMats.length - 1)].push(g);
  }
  floorGeos.forEach((list, i) => {
    if (!list.length) return;
    const m = new THREE.Mesh(mergeGeometries(list), floorMats[i]);
    m.receiveShadow = true; root.add(m);
  });
  if (voidGeos.length) {
    const vg = mergeGeometries(voidGeos.map((g) => (g.index ? g.toNonIndexed() : g)));
    const vm = new THREE.Mesh(vg, mat(th.id === 'dock' ? '#1d5f86' : '#1a1418', { rough: th.id === 'dock' ? 0.1 : 0.9, side: THREE.DoubleSide }));
    root.add(vm);
  }

  // ---------------------------------------------------------------- counters & stations
  const frontM = mat(th.counterFront, { rough: 0.55 });
  const panelM = mat(new THREE.Color(th.counterFront).offsetHSL(0, 0, 0.06).getStyle(), { rough: 0.5 });
  const handleM = mat('#d9dde2', { metal: 0.85, rough: 0.25 });
  const topTex = th.topKind === 'wood' ? woodTexture(th.counterTop) : th.topKind === 'marble' ? marbleTexture(th.counterTop) : null;
  const topM = topTex ? new THREE.MeshStandardMaterial({ map: topTex, roughness: th.topKind === 'marble' ? 0.25 : 0.6 }) : mat(th.counterTop, { metal: 0.75, rough: 0.3 });
  const steelM = mat('#c9d0d6', { metal: 0.85, rough: 0.28 });
  const darkM = mat('#2a2d33', { rough: 0.5, metal: 0.4 });

  const cabinet = (x: number, z: number, facing: number, front = true, top: THREE.Material = topM) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = facing;
    g.add(mesh(new THREE.BoxGeometry(0.96, 0.82, 0.96), frontM, 0, 0.41, 0));
    g.add(mesh(new THREE.BoxGeometry(1.0, 0.08, 1.0), top, 0, 0.86, 0));
    g.add(mesh(new THREE.BoxGeometry(1.0, 0.06, 0.9), darkM, 0, 0.03, -0.02));
    if (front) {
      g.add(mesh(rbox(0.8, 0.6, 0.03, 0.015), panelM, 0, 0.44, 0.48));
      g.add(mesh(new THREE.BoxGeometry(0.22, 0.03, 0.03), handleM, 0, 0.66, 0.51));
    }
    return g;
  };

  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const t = map.tiles[z * W + x];
    if (t.t === 'floor' || t.t === 'void') continue;
    const facing = facingOf(map, x, z);
    const hasFloorNeighbor = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dz]) => map.tiles[(z + dz) * W + (x + dx)]?.t === 'floor' && x + dx >= 0 && x + dx < W);
    const ref: StationRefs = { x, z, type: t.t, facing };
    const st = new THREE.Group();
    st.position.set(x, 0, z); st.rotation.y = facing;
    const dyn = new THREE.Group();
    dyn.position.set(x, 0, z); dyn.rotation.y = facing;
    switch (t.t) {
      case 'counter': case 'register': case 'return': case 'plates':
        bat.add(cabinet(x, z, facing, hasFloorNeighbor));
        if (t.t === 'register') {
          st.add(mesh(rbox(0.5, 0.22, 0.4), mat('#3a3f4b', { rough: 0.4 }), 0, TOP + 0.11, -0.15));
          const scr = mesh(new THREE.BoxGeometry(0.34, 0.2, 0.03), mat('#5ee0a0', { emissive: '#2fd08a', ei: 0.9 }), 0, TOP + 0.36, -0.2);
          scr.rotation.x = -0.35; st.add(scr);
          st.add(mesh(new THREE.BoxGeometry(0.4, 0.04, 0.2), mat('#e9ecf2', { rough: 0.4 }), 0, TOP + 0.24, 0.02));
        }
        if (t.t === 'return') {
          st.add(mesh(new THREE.BoxGeometry(0.86, 0.03, 0.8), steelM, 0, TOP + 0.02, 0));
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.26), new THREE.MeshBasicMaterial({ map: labelTexture('RÜCKGABE', '#5c6670'), transparent: true }));
          sign.position.set(0, TOP + 0.55, -0.45); st.add(sign);
          st.add(mesh(new THREE.BoxGeometry(0.04, 0.55, 0.04), steelM, -0.3, TOP + 0.28, -0.45));
          st.add(mesh(new THREE.BoxGeometry(0.04, 0.55, 0.04), steelM, 0.3, TOP + 0.28, -0.45));
        }
        if (t.t === 'plates') {
          ref.plates = new THREE.Group(); ref.plates.position.set(x, TOP, z); root.add(ref.plates);
        }
        break;
      case 'board': {
        bat.add(cabinet(x, z, facing, hasFloorNeighbor));
        const b = asset('board');
        if (b) { b.position.set(0, TOP, 0.02); b.rotation.y = Math.PI / 2; st.add(b); }
        else st.add(mesh(rbox(0.78, 0.05, 0.56, 0.02), mat('#d8a56a', { rough: 0.7 }), 0, TOP + 0.025, 0));
        const knife = new THREE.Group();
        knife.add(mesh(new THREE.BoxGeometry(0.26, 0.012, 0.06), mat('#e8ecef', { metal: 0.9, rough: 0.2 }), 0, 0, 0));
        knife.add(mesh(new THREE.BoxGeometry(0.13, 0.03, 0.035), mat('#2a2a2a'), 0.19, 0, 0));
        knife.position.set(0.26, TOP + 0.07, -0.25); knife.rotation.y = 0.5; st.add(knife);
        break;
      }
      case 'stove': {
        const a = asset('stove');
        if (a) { fitStation(a); st.add(a); st.add(mesh(new THREE.BoxGeometry(1.0, 0.04, 1.0), steelM, 0, TOP - 0.02, 0)); }
        else bat.add(cabinet(x, z, facing, false, steelM));
        // burner ring on top
        const burner = mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 28), darkM, 0, TOP + 0.01, 0);
        burner.rotation.x = Math.PI / 2; st.add(burner);
        const glow = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.19, 28), new THREE.MeshBasicMaterial({ color: '#ff5a1f', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.rotation.x = -Math.PI / 2; glow.position.y = TOP + 0.015; dyn.add(glow); ref.glow = glow;
        st.add(mesh(new THREE.BoxGeometry(0.8, 0.12, 0.04), mat('#3a3f47', { metal: 0.6, rough: 0.35 }), 0, 0.72, 0.5));
        for (let i = 0; i < 3; i++) st.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 12), mat('#f2f2f2'), -0.22 + i * 0.22, 0.72, 0.53)).rotation.x = Math.PI / 2;
        break;
      }
      case 'fryer': {
        const a = asset('fryer');
        if (a) { fitStation(a); st.add(a); }
        else bat.add(cabinet(x, z, facing, true, steelM));
        st.add(mesh(new THREE.BoxGeometry(0.66, 0.06, 0.6), darkM, 0, TOP + 0.005, 0));
        const oil = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.52), mat('#e0a12a', { rough: 0.05, metal: 0.3, emissive: '#7a4400', ei: 0.25 }));
        oil.rotation.x = -Math.PI / 2; oil.position.y = TOP + 0.04; dyn.add(oil); ref.oil = oil;
        const basket = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.36), new THREE.MeshStandardMaterial({ color: '#c9d0d6', metalness: 0.9, roughness: 0.3, wireframe: true }));
        basket.position.set(0, TOP + 0.08, 0); st.add(basket);
        st.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.3), darkM, 0, TOP + 0.16, 0.32));
        break;
      }
      case 'oven': {
        bat.add(cabinet(x, z, facing, false, mat('#7d4a3a', { rough: 0.8 })));
        const brickM = new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.85 });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), brickM);
        dome.position.y = TOP; dome.castShadow = true; st.add(dome);
        const mouth = mesh(new THREE.CircleGeometry(0.2, 24, 0, Math.PI), mat('#120806', { rough: 1 }), 0, TOP + 0.01, 0.455);
        st.add(mouth);
        const arch = mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 20, Math.PI), mat('#d9cbb6', { rough: 0.9 }), 0, TOP + 0.01, 0.45);
        st.add(arch);
        st.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.35, 12), brickM, 0.18, TOP + 0.55, -0.18));
        const glow = new THREE.Mesh(new THREE.CircleGeometry(0.19, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.position.set(0, TOP + 0.015, 0.462); dyn.add(glow); ref.glow = glow;
        break;
      }
      case 'sink': {
        const a = asset('sink');
        if (a) { fitStation(a); st.add(a); }
        else bat.add(cabinet(x, z, facing, hasFloorNeighbor, steelM));
        st.add(mesh(new THREE.BoxGeometry(0.62, 0.04, 0.52), darkM, 0, TOP - 0.005, 0.02));
        const water = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.48), mat('#7fd0ff', { rough: 0.05, opacity: 0.7 }));
        water.rotation.x = -Math.PI / 2; water.position.y = TOP + 0.02; dyn.add(water); ref.water = water;
        const tap = mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 16, Math.PI), steelM, 0, TOP + 0.1, -0.3);
        st.add(tap);
        break;
      }
      case 'trash': {
        st.add(mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.86, 24), mat('#4a5560', { metal: 0.5, rough: 0.4 }), 0, 0.43, 0));
        st.add(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 24), mat('#5f6b76', { metal: 0.6, rough: 0.35 }), 0, 0.88, 0));
        st.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 20), mat('#111', { rough: 1 }), 0, 0.91, 0));
        st.add(mesh(new THREE.BoxGeometry(0.16, 0.04, 0.12), mat('#2a2d33'), 0, 0.04, 0.33));
        break;
      }
      case 'deliver': {
        bat.add(cabinet(x, z, facing, false, steelM));
        st.add(mesh(new THREE.BoxGeometry(1.0, 0.04, 1.0), steelM, 0, TOP + 0.02, 0));
        // rollers
        for (let i = 0; i < 4; i++) { const r = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 10), mat('#a8b0b8', { metal: 0.85, rough: 0.25 }), 0, TOP + 0.06, -0.36 + i * 0.24); r.rotation.z = Math.PI / 2; st.add(r); }
        const lamp = mesh(new THREE.ConeGeometry(0.16, 0.18, 20, 1, true), mat('#d63a3a', { rough: 0.4, side: THREE.DoubleSide }), 0, TOP + 1.05, 0);
        st.add(lamp);
        const bulb = mesh(new THREE.SphereGeometry(0.07, 12, 8), mat('#ffb36b', { emissive: '#ff8a3a', ei: 2.2 }), 0, TOP + 0.98, 0);
        st.add(bulb);
        st.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6), darkM, 0, TOP + 1.4, 0));
        const bell = new THREE.Group();
        bell.add(mesh(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#f2c14e', { metal: 0.9, rough: 0.2 })));
        bell.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.015, 16), mat('#2a2a2a'), 0, -0.005, 0));
        bell.position.set(0.36, TOP + 0.04, 0.34); st.add(bell); ref.bell = bell;
        break;
      }
      case 'crate': {
        bat.add(cabinet(x, z, facing, false, mat('#8a5a33', { rough: 0.85 })));
        const wood = new THREE.MeshStandardMaterial({ map: woodTexture('#c08b55'), roughness: 0.8 });
        const cr = new THREE.Group();
        for (const s of [-1, 1]) {
          cr.add(mesh(new THREE.BoxGeometry(0.86, 0.06, 0.05), wood, 0, 0.12, s * 0.42));
          cr.add(mesh(new THREE.BoxGeometry(0.86, 0.06, 0.05), wood, 0, 0.24, s * 0.42));
          cr.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 0.86), wood, s * 0.42, 0.12, 0));
          cr.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 0.86), wood, s * 0.42, 0.24, 0));
        }
        cr.add(mesh(new THREE.BoxGeometry(0.86, 0.04, 0.86), wood, 0, 0.04, 0));
        cr.position.y = TOP - 0.02; st.add(cr);
        const ing = t.crate!;
        for (let i = 0; i < 3; i++) {
          const m = buildIngredient({ t: ing, s: 'raw' });
          m.position.set(-0.2 + i * 0.2, TOP + 0.12 + (i % 2) * 0.04, (i - 1) * 0.12);
          m.rotation.y = i * 2;
          m.scale.setScalar(0.95);
          st.add(m);
        }
        const icon = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), mat('#fff8ea', { rough: 0.7 }));
        icon.position.set(0, 0.55, 0.485); st.add(icon);
        const ic = buildIngredient({ t: ing, s: 'raw' });
        ic.scale.setScalar(0.85); ic.position.set(0, 0.47, 0.5); ic.rotation.x = 0.3;
        st.add(ic);
        break;
      }
    }
    bat.add(st);
    if (dyn.children.length) root.add(dyn);
    stations.set(z * W + x, ref);
  }

  // ---------------------------------------------------------------- walls
  const wallM = new THREE.MeshStandardMaterial({ map: wallTexture(th), roughness: 0.6 });
  const trimM = mat(th.trim, { rough: 0.5 });
  const wallH = 2.6;
  const backZ = -0.5;
  const deliverCols = new Set<number>();
  map.tiles.forEach((t, i) => { if ((t.t === 'deliver' || t.t === 'register') && Math.floor(i / W) === 0) deliverCols.add(i % W); });
  // the back is an open pass: a low half-wall, so the guests (and what they ordered) are always in view
  const halfH = 1.12;
  for (let x = 0; x < W; x++) {
    const seg = new THREE.Group();
    if (!deliverCols.has(x)) {
      const g = new THREE.BoxGeometry(1, halfH, 0.2);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1 + x, uv.getY(i) * halfH);
      seg.add(mesh(g, wallM, x, halfH / 2, backZ - 0.1));
    }
    seg.add(mesh(new THREE.BoxGeometry(1, 0.07, 0.3), trimM, x, deliverCols.has(x) ? 0.04 : halfH + 0.035, backZ - 0.1));
    bat.add(seg);
  }
  for (const sx of [-0.5, W - 0.5]) {
    const g = new THREE.BoxGeometry(0.2, wallH, H + 0.4);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * H, uv.getY(i) * wallH);
    bat.add(mesh(g, wallM, sx + (sx < 0 ? -0.1 : 0.1), wallH / 2, H / 2 - 0.5));
    bat.add(mesh(new THREE.BoxGeometry(0.24, 0.1, H + 0.4), trimM, sx + (sx < 0 ? -0.08 : 0.08), 1.42, H / 2 - 0.5));
  }
  // front skirting
  bat.add(mesh(new THREE.BoxGeometry(W + 0.4, 0.25, 0.2), trimM, W / 2 - 0.5, 0.125, H - 0.4));

  root.add(bat.build());

  // ---------------------------------------------------------------- the restaurant around the kitchen
  const shell = buildRestaurantShell(W, H, th, { name: opts.name, seed: W * 7 + 3 });
  root.add(mergeStatic(shell.group));
  // decorations bought in the restaurant stand in the front dining room
  const decoGroup = new THREE.Group();
  opts.deco.forEach((d, i) => {
    const slot = shell.decoSlots[i];
    if (!d || !slot) return;
    const o = buildDeco(d, th);
    o.position.copy(slot);
    if (i < 4) o.rotation.y = i % 2 ? -Math.PI / 2 : Math.PI / 2; // along the side walls
    decoGroup.add(o);
  });
  root.add(decoGroup);

  const windowSpots: THREE.Vector3[] = [];
  const registerSpots: THREE.Vector3[] = [];
  map.tiles.forEach((t, i) => {
    const x = i % W, z = Math.floor(i / W);
    if (t.t === 'deliver' && z === 0) windowSpots.push(new THREE.Vector3(x, 0, backZ - 0.75));
    if (t.t === 'register') registerSpots.push(new THREE.Vector3(x, 0, z === 0 ? backZ - 0.75 : z - 1));
  });
  if (!windowSpots.length) windowSpots.push(new THREE.Vector3(W / 2, 0, backZ - 0.8));

  return { group: root, stations, bounds: { minX: 0, maxX: W - 1, minZ: 0, maxZ: H - 1 }, windowSpots, registerSpots, decoSlots: shell.decoSlots, stagePos: shell.stagePos, building: shell.bounds };
}

/** Scales a station model to exactly one tile footprint and counter height. */
function fitStation(o: THREE.Object3D) {
  o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o);
  const s = b.getSize(new THREE.Vector3());
  o.scale.set(o.scale.x * (0.98 / Math.max(0.01, s.x)), o.scale.y * (TOP / Math.max(0.01, s.y)), o.scale.z * (0.98 / Math.max(0.01, s.z)));
  o.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(o);
  const c = b2.getCenter(new THREE.Vector3());
  o.position.x -= c.x; o.position.z -= c.z; o.position.y -= b2.min.y;
}

export function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function buildDeco(id: string, th: Theme): THREE.Object3D {
  const g = new THREE.Group();
  const add = (m: THREE.Object3D) => { g.add(m); return m; };
  switch (id) {
    case 'deco_plant':
      add(mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 18), mat('#c2643c', { rough: 0.8 }), 0, 0.25, 0));
      for (let i = 0; i < 9; i++) { const l = add(mesh(new THREE.SphereGeometry(0.22, 12, 8), mat(i % 2 ? '#3f9b3a' : '#2f7f3a', { rough: 0.6 }), Math.sin(i * 2.4) * 0.25, 0.75 + (i % 3) * 0.22, Math.cos(i * 2.4) * 0.25)); l.scale.set(1, 0.35, 0.7); l.rotation.set(0.4, i, 0.3); }
      break;
    case 'deco_lamp':
      add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.2), mat('#222'), 0, 2.6, 0));
      add(mesh(new THREE.ConeGeometry(0.35, 0.3, 24, 1, true), mat(th.accent, { side: THREE.DoubleSide }), 0, 1.95, 0));
      add(mesh(new THREE.SphereGeometry(0.1, 12, 8), mat('#fff3c4', { emissive: '#ffd27a', ei: 2 }), 0, 1.85, 0));
      break;
    case 'deco_banner':
      for (let i = 0; i < 8; i++) { const f = add(mesh(new THREE.ConeGeometry(0.12, 0.25, 3), mat(['#ff5d5d', '#ffd447', '#4ecdc4', '#7b5cff'][i % 4]), -1.4 + i * 0.4, 2.6 - Math.sin((i / 7) * Math.PI) * 0.25, 0)); f.rotation.z = Math.PI; }
      break;
    case 'deco_jukebox':
      add(mesh(rbox(0.8, 1.3, 0.5, 0.12), mat('#a12f3a', { rough: 0.35 }), 0, 0.65, 0));
      add(mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 24, 1, false, 0, Math.PI), mat('#f2c14e', { metal: 0.7, rough: 0.3, emissive: '#ff9d00', ei: 0.3 }), 0, 1.3, 0)).rotation.set(Math.PI / 2, 0, Math.PI / 2);
      add(mesh(new THREE.BoxGeometry(0.5, 0.3, 0.05), mat('#7ee0ff', { emissive: '#3ac0ff', ei: 0.8 }), 0, 0.85, 0.26));
      break;
    case 'deco_trophy':
      add(mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), mat('#3a2a20'), 0, 0.15, 0));
      add(mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.25, 12), mat('#f2c14e', { metal: 0.9, rough: 0.2 }), 0, 0.42, 0));
      add(mesh(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#f2c14e', { metal: 0.9, rough: 0.2, side: THREE.DoubleSide }), 0, 0.78, 0)).rotation.x = Math.PI;
      break;
    case 'deco_fishtank':
      add(mesh(new THREE.BoxGeometry(1.2, 0.5, 0.5), mat('#3a2a20'), 0, 0.25, 0));
      add(mesh(new THREE.BoxGeometry(1.15, 0.6, 0.45), mat('#7fd0ff', { opacity: 0.4, rough: 0.05 }), 0, 0.8, 0));
      for (let i = 0; i < 3; i++) add(mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(['#ff8a3a', '#ffd447', '#ff5d8f'][i], { emissive: '#552200', ei: 0.2 }), -0.3 + i * 0.3, 0.75 + (i % 2) * 0.1, 0)).scale.set(1.5, 1, 0.6);
      break;
    case 'deco_lanterns':
      for (let i = 0; i < 4; i++) { add(mesh(new THREE.SphereGeometry(0.2, 16, 12), mat(i % 2 ? '#ff6b4a' : '#ffd447', { emissive: i % 2 ? '#ff4a2a' : '#ffaa00', ei: 0.6 }), -0.9 + i * 0.6, 2.3 - (i % 2) * 0.15, 0)).scale.set(1, 1.2, 1); }
      break;
    case 'deco_chandelier':
      add(mesh(new THREE.TorusGeometry(0.6, 0.04, 8, 32), mat('#f2c14e', { metal: 0.9, rough: 0.2 }), 0, 2.5, 0)).rotation.x = Math.PI / 2;
      for (let i = 0; i < 6; i++) add(mesh(new THREE.SphereGeometry(0.07, 10, 8), mat('#fff3c4', { emissive: '#ffd27a', ei: 2 }), Math.sin(i) * 0.6, 2.58, Math.cos(i) * 0.6));
      break;
    case 'deco_statue':
      add(mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), mat('#e8e2d6', { rough: 0.6 }), 0, 0.25, 0));
      { const bean = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.4, 8, 16), mat('#f2c14e', { metal: 0.85, rough: 0.25 })); bean.position.y = 1.0; bean.castShadow = true; g.add(bean); }
      add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 16), mat('#f2c14e', { metal: 0.85, rough: 0.25 }), 0, 1.6, 0));
      break;
    case 'deco_table':
    default:
      add(mesh(new THREE.BoxGeometry(0.9, 0.05, 0.9), mat('#f4ece0'), 0, 0.76, 0));
      add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.74, 10), mat('#2a2d33'), 0, 0.37, 0));
  }
  return g;
}
