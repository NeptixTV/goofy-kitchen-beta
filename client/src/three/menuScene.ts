// Live 3D background for all menus: a cosy kitchen with wandering, working chefs, plus a stage in
// front of it where the player's own chef (or the lobby line-up) is shown and can be spun around.
import * as THREE from 'three';
import { LEVELS, PLAYER_COLORS } from '../../../shared/content';
import { buildMap, type GameMap } from '../../../shared/layout';
import type { SkinConfig } from '../../../shared/types';
import { Chef, type ChefAnim } from './chef';
import { setupLights, type View } from './engine';
import { Particles } from './fx';
import { buildItem } from './items';
import { TOP, buildKitchen, mulberry } from './kitchen';
import { mat, skyTexture, themeFor } from './materials';

export type MenuMode = 'overview' | 'character' | 'lobby' | 'focus' | 'restaurant';

interface Npc { chef: Chef; pos: THREE.Vector3; ry: number; path: [number, number][]; work: string | null; workT: number; wait: number; speed: number }
interface Show { chef: Chef; spin: number; jump: number; id: string; target: THREE.Vector3; pos: THREE.Vector3 }

const NPC_SKINS: SkinConfig[] = [
  { body: '#ffd2a6', outfit: 'outfit_chef', outfitColor: '#ffffff', hat: 'hat_tall', hair: 'hair_short', hairColor: '#3a2a20', face: 'face_happy', accessory: 'acc_mustache', shape: 'round', mouth: 'grin', brows: 'thick', nose: 'round', hatColor: '#ffffff' },
  { body: '#8ecae6', outfit: 'outfit_apron', outfitColor: '#f4a261', hat: 'hat_bandana', hair: 'hair_bun', hairColor: '#f2c14e', face: 'face_big', accessory: 'acc_none', shape: 'chibi', mouth: 'cat', brows: 'normal', nose: 'button', hatColor: '#e63946', pattern: 'dots' },
  { body: '#b5e48c', outfit: 'outfit_overalls', outfitColor: '#3d84c6', hat: 'hat_beanie', hair: 'hair_spiky', hairColor: '#6e4529', face: 'face_dots', accessory: 'acc_glasses', shape: 'tall', mouth: 'teeth', brows: 'worried', nose: 'long', hatColor: '#ffc93c' },
];

export class MenuScene implements View {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  mode: MenuMode = 'overview';
  private map: GameMap;
  private particles = new Particles();
  private npcs: Npc[] = [];
  private shows = new Map<string, Show>();
  private stage = new THREE.Group();
  private stagePos: THREE.Vector3;
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3();
  private t = 0;
  private orbit = 0;
  private userSpin = 0; private dragging = false; private lastX = 0; private spinVel = 0;
  private steamSpots: THREE.Vector3[] = [];
  private decoSlots: THREE.Vector3[] = [];
  private kitchenGroup: THREE.Group | null = null;
  private themeId = '';
  private decoKey = '';
  private lights: ReturnType<typeof setupLights>;
  private spot: THREE.SpotLight;
  private offPointer: (() => void) | null = null;
  focusId: string | null = null;

  constructor(theme: string, deco: (string | null)[]) {
    this.map = buildMap(LEVELS[0], 1);
    const cx = (this.map.w - 1) / 2, cz = (this.map.h - 1) / 2;
    this.lights = setupLights(this.scene, { hemi: ['#fff1dc', '#6b5844'], sun: '#ffe6c4', shadow: 2048, area: { cx, cz: cz + 1.5, r: 9.5 } });
    this.stagePos = new THREE.Vector3(cx, 0, this.map.h - 0.3 + 1.9); // centre of the front dining room (see restaurant.ts)
    this.buildStage();
    this.setTheme(theme, deco);
    this.scene.add(this.particles.group);
    // NPC cooks
    const r = mulberry(5);
    NPC_SKINS.forEach((skin, i) => {
      const chef = new Chef(skin, undefined, false);
      const spot = this.floorTiles()[Math.floor(r() * this.floorTiles().length)];
      const pos = new THREE.Vector3(spot[0], 0, spot[1]);
      chef.root.position.copy(pos);
      this.scene.add(chef.root);
      this.npcs.push({ chef, pos, ry: 0, path: [], work: null, workT: 0, wait: i * 0.8, speed: 2.4 + r() * 0.8 });
    });
    this.spot = new THREE.SpotLight('#fff3dc', 0, 9, 0.5, 0.55, 1.2);
    this.spot.position.set(this.stagePos.x, 4.4, this.stagePos.z + 1.6);
    this.spot.target.position.copy(this.stagePos);
    this.spot.castShadow = true;
    this.scene.add(this.spot, this.spot.target);
    this.camPos.set(cx, 9, this.map.h + 9); this.camLook.set(cx, 0, cz);
  }

  setTheme(themeId: string, deco: (string | null)[], name = '') {
    const key = deco.join(',') + '|' + name;
    if (themeId === this.themeId && key === this.decoKey && this.kitchenGroup) return;
    this.themeId = themeId; this.decoKey = key;
    const th = themeFor(themeId);
    if (this.kitchenGroup) this.scene.remove(this.kitchenGroup);
    const k = buildKitchen(this.map, th, { zoneTint: false, deco, name });
    this.kitchenGroup = k.group;
    this.scene.add(k.group);
    this.decoSlots = k.decoSlots;
    this.scene.background = skyTexture(th);
    this.scene.fog = new THREE.Fog(th.fog, 26, 60);
    this.lights.hemi.color.set(th.hemi[0]); this.lights.hemi.groundColor.set(th.hemi[1]);
    this.lights.sun.color.set(th.sun);
    // props on the counters: soup on the stoves, veggies on boards, plates
    this.steamSpots = [];
    const props = new THREE.Group();
    let soup = 0;
    for (const ref of k.stations.values()) {
      if (ref.type === 'stove' && soup < 2) {
        const it = buildItem({ id: 0, k: 'pot', c: [{ t: soup ? 'onion' : 'tomato', s: 'cooked' }, { t: 'tomato', s: 'cooked' }, { t: 'tomato', s: 'cooked' }], p: 0.6, b: 0, loc: { k: 'tile', x: ref.x, z: ref.z } } as any);
        it.position.set(ref.x, TOP, ref.z); props.add(it); this.steamSpots.push(new THREE.Vector3(ref.x, TOP + 0.4, ref.z)); soup++;
      } else if (ref.type === 'board') {
        const it = buildItem({ id: 0, k: 'ing', ing: { t: 'tomato', s: 'raw' }, p: 0, b: 0, loc: { k: 'tile', x: ref.x, z: ref.z } } as any);
        it.position.set(ref.x, TOP + 0.045, ref.z); props.add(it);
      }
    }
    k.group.add(props);
  }

  private buildStage() {
    const s = this.stage;
    s.position.copy(this.stagePos);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.05, 0.18, 48), mat('#e9c9a3', { rough: 0.55 }));
    disc.position.y = 0.09; disc.receiveShadow = true; disc.castShadow = true;
    s.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.06, 10, 64), mat('#ff5a3c', { rough: 0.35 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.17; s.add(rim);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(i % 2 ? '#ffc93c' : '#ffffff', { emissive: i % 2 ? '#ffb000' : '#fff4d6', ei: 0.9 }));
      b.position.set(Math.cos(a) * 2.03, 0.12, Math.sin(a) * 2.03);
      s.add(b);
    }
    this.scene.add(s);
  }

  private floorCache: [number, number][] | null = null;
  private floorTiles(): [number, number][] {
    if (this.floorCache) return this.floorCache;
    const out: [number, number][] = [];
    for (let z = 1; z < this.map.h - 1; z++) for (let x = 1; x < this.map.w - 1; x++) if (this.map.tiles[z * this.map.w + x].t === 'floor') out.push([x, z]);
    return (this.floorCache = out);
  }
  private path(from: [number, number], to: [number, number]): [number, number][] {
    const W = this.map.w, H = this.map.h;
    const prev = new Map<number, number>();
    const start = from[1] * W + from[0], goal = to[1] * W + to[0];
    const q = [start]; prev.set(start, -1);
    while (q.length) {
      const c = q.shift()!;
      if (c === goal) break;
      const cx = c % W, cz = Math.floor(c / W);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 1 || nz < 1 || nx >= W - 1 || nz >= H - 1) continue;
        const n = nz * W + nx;
        if (prev.has(n) || this.map.tiles[n].t !== 'floor') continue;
        prev.set(n, c); q.push(n);
      }
    }
    if (!prev.has(goal)) return [];
    const out: [number, number][] = [];
    for (let c = goal; c !== -1 && c !== start; c = prev.get(c)!) out.unshift([c % W, Math.floor(c / W)]);
    return out;
  }

  // ------------------------------------------------------------ showcase chefs
  setShowcase(list: { id: string; skin: SkinConfig; slot?: number }[], keepSkinOf?: string) {
    const ids = new Set(list.map((l) => l.id));
    for (const [id, s] of this.shows) if (!ids.has(id)) { this.scene.remove(s.chef.root); this.shows.delete(id); }
    const n = list.length;
    list.forEach((l, i) => {
      let s = this.shows.get(l.id);
      const color = l.slot != null ? PLAYER_COLORS[l.slot % 4] : undefined;
      if (!s) {
        const chef = new Chef(l.skin, color, l.slot != null);
        const pos = this.stagePos.clone().add(new THREE.Vector3(0, 0.18, 0));
        chef.root.position.copy(pos);
        this.scene.add(chef.root);
        s = { chef, spin: 0, jump: 0.8, id: l.id, target: pos.clone(), pos };
        this.shows.set(l.id, s);
      } else if (l.id !== keepSkinOf) s.chef.setSkin(l.skin);
      if (color) s.chef.setColor(color);
      const spread = n > 1 ? Math.min(1.05, 3.2 / n) : 0;
      s.target.set(this.stagePos.x + (i - (n - 1) / 2) * spread, 0.18, this.stagePos.z + (n > 2 ? Math.abs(i - (n - 1) / 2) * -0.15 : 0));
    });
  }
  /** play a happy jump on a showcase chef */
  cheer(id: string) { const s = this.shows.get(id); if (s) s.jump = 1.2; }
  updateSkin(id: string, skin: SkinConfig) { this.shows.get(id)?.chef.setSkin(skin); }

  setMode(m: MenuMode) { this.mode = m; if (m !== 'character' && m !== 'focus') this.userSpin = 0; }

  attachPointer(el: HTMLElement) {
    this.offPointer?.();
    const down = (e: PointerEvent) => { if (this.mode === 'overview') return; this.dragging = true; this.lastX = e.clientX; };
    const move = (e: PointerEvent) => { if (!this.dragging) return; const dx = e.clientX - this.lastX; this.lastX = e.clientX; this.userSpin += dx * 0.012; this.spinVel = dx * 0.012; };
    const up = () => { this.dragging = false; };
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    this.offPointer = () => { el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }
  dispose() { this.offPointer?.(); }

  resize(_w: number, h: number) { this.particles.setScale(h); }

  update(dt: number) {
    this.t += dt;
    const anim = (o: Partial<ChefAnim>): ChefAnim => ({ speed: 0, holding: false, work: null, dash: false, stun: false, emote: 0, spraying: false, ...o });
    // NPC cooks wander between stations and work
    const tiles = this.floorTiles();
    for (const n of this.npcs) {
      if (n.wait > 0) {
        n.wait -= dt;
        n.workT -= dt;
        n.chef.update(dt, anim({ work: n.workT > 0 ? n.work : null }));
        if (n.work === 'chop' && Math.random() < dt * 5) this.particles.chips(n.pos.x + Math.sin(n.ry) * 0.9, TOP + 0.15, n.pos.z + Math.cos(n.ry) * 0.9, '#e8432f');
        n.chef.root.rotation.y = n.ry;
        continue;
      }
      if (!n.path.length) {
        const cur: [number, number] = [Math.round(n.pos.x), Math.round(n.pos.z)];
        const goal = tiles[Math.floor(Math.random() * tiles.length)];
        n.path = this.path(cur, goal);
        if (!n.path.length) { n.wait = 1; continue; }
      }
      const [tx, tz] = n.path[0];
      const d = new THREE.Vector3(tx - n.pos.x, 0, tz - n.pos.z);
      const dist = d.length();
      if (dist < 0.05) {
        n.path.shift();
        if (!n.path.length) {
          // face a neighbouring station and do some work
          const gx = Math.round(n.pos.x), gz = Math.round(n.pos.z);
          const dirs: [number, number, number][] = [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]];
          const st = dirs.find(([dx, dz]) => { const t = this.map.tiles[(gz + dz) * this.map.w + gx + dx]; return t && t.t !== 'floor' && t.t !== 'void'; });
          if (st) {
            n.ry = st[2];
            const tt = this.map.tiles[(gz + st[1]) * this.map.w + gx + st[0]].t;
            n.work = tt === 'board' ? 'chop' : tt === 'stove' ? 'stir' : tt === 'sink' ? 'wash' : null;
            n.wait = 1.5 + Math.random() * 2.5; n.workT = n.work ? n.wait - 0.3 : 0;
          } else n.wait = 0.6 + Math.random();
        }
      } else {
        d.normalize();
        n.pos.addScaledVector(d, Math.min(dist, n.speed * dt));
        const target = Math.atan2(d.x, d.z);
        let dr = target - n.ry;
        while (dr > Math.PI) dr -= Math.PI * 2;
        while (dr < -Math.PI) dr += Math.PI * 2;
        n.ry += dr * Math.min(1, dt * 12);
      }
      n.chef.root.position.copy(n.pos);
      n.chef.root.rotation.y = n.ry;
      n.chef.update(dt, anim({ speed: n.path.length ? n.speed : 0 }));
    }
    for (const sp of this.steamSpots) if (Math.random() < dt * 3) this.particles.steam(sp.x, sp.y, sp.z);

    // showcase chefs on the stage
    if (!this.dragging) { this.spinVel *= Math.pow(0.04, dt); this.userSpin += this.spinVel; }
    const showMode = this.mode !== 'overview' && this.mode !== 'restaurant';
    for (const s of this.shows.values()) {
      s.pos.lerp(s.target, Math.min(1, dt * 6));
      s.jump = Math.max(0, s.jump - dt);
      const solo = this.shows.size === 1;
      s.chef.root.position.copy(s.pos);
      s.chef.root.rotation.y = (solo ? this.userSpin + Math.sin(this.t * 0.6) * 0.25 : Math.sin(this.t * 0.8 + s.pos.x) * 0.2 + (this.focusId === s.id ? this.userSpin : 0));
      s.chef.root.visible = showMode;
      s.chef.update(dt, anim({ emote: s.jump > 0 ? s.jump : 0, speed: s.pos.distanceTo(s.target) > 0.05 ? 3 : 0 }));
    }
    // the stage pops up for character/lobby views and folds away in the overview
    const sc = this.stage.scale.x + ((showMode ? 1 : 0) - this.stage.scale.x) * Math.min(1, dt * 7);
    this.stage.scale.setScalar(Math.max(0.001, sc));
    this.stage.visible = sc > 0.01;
    this.spot.intensity += ((showMode ? 7 : 0) - this.spot.intensity) * Math.min(1, dt * 3);

    // camera
    const cx = (this.map.w - 1) / 2, cz = (this.map.h - 1) / 2;
    const aspect = this.camera.aspect;
    const wide = aspect > 1.15;
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    if (this.mode === 'overview') {
      this.orbit += dt * 0.05;
      const a = Math.sin(this.orbit) * 0.35;
      // the whole restaurant: kitchen, dining room in front, garden around it
      const dist = wide ? 17 : 24;
      pos.set(cx + Math.sin(a) * dist * 0.55, wide ? 11.5 : 15, cz + Math.cos(a) * dist * 0.8 + 4);
      look.set(cx, 0, cz + 2.4);
    } else if (this.mode === 'restaurant') {
      // the dining room with the decoration slots, seen from above the entrance; slow sway
      this.orbit += dt * 0.08;
      const a = Math.sin(this.orbit) * 0.18;
      const fz = this.stagePos.z + 1.4;
      const roomW = this.map.w + 1;
      // wide screens: the panel covers the right ~38 %, so the room is framed in the left part
      const back = Math.max(9, roomW * (wide ? 1.1 : 1.0) / Math.min(1, aspect * 0.9));
      const off = wide ? roomW * 0.25 : 0;
      pos.set(cx + Math.sin(a) * 3 + off, back * 0.95, fz + back * 0.8);
      look.set(cx + off, 0, fz - 2.2);
    } else if (this.mode === 'lobby') {
      const n = Math.max(1, this.shows.size);
      const dist = (wide ? 5.2 : 7.4) + n * 0.25;
      pos.set(this.stagePos.x, 1.9, this.stagePos.z + dist);
      look.set(this.stagePos.x, 0.85, this.stagePos.z);
      if (wide) look.x += 0.0; else look.y -= 0.6;
    } else {
      // character / focus: close-up; on wide screens the chef sits left of centre (UI panel on the right)
      const fs = this.focusId ? this.shows.get(this.focusId) : [...this.shows.values()][0];
      const base = fs ? fs.pos : this.stagePos;
      // frame the whole character incl. hat: taller shapes pull the camera back and up
      const top = (fs ? fs.chef.headTop : 1.22) + 0.35;
      const mid = base.y + top * 0.5;
      const dist = (wide ? 2.2 : 3.0) + top * (wide ? 1.25 : 1.6);
      pos.set(base.x, mid + 0.45 + top * 0.12, base.z + dist);
      look.set(base.x + (wide ? 0.75 + top * 0.18 : 0), wide ? mid : mid - top * 0.45, base.z);
    }
    const k = Math.min(1, dt * 2.4);
    this.camPos.lerp(pos, k); this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.particles.update(dt);
  }
}
