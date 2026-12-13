// GPU particle system (one draw call per blend mode) for steam, smoke, fire, foam, sparkles, hearts.
import * as THREE from 'three';
import { particleAtlas } from './materials';

export type PKind = 'dot' | 'smoke' | 'star' | 'heart';
const SLOT: Record<PKind, number> = { dot: 0, smoke: 1, star: 2, heart: 3 };

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; r: number; g: number; b: number; a: number; slot: number; drag: number; grav: number }

const VERT = `
attribute float size; attribute vec4 pcolor; attribute float slot;
varying vec4 vColor; varying float vSlot;
uniform float scale;
void main() {
  vColor = pcolor; vSlot = slot;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * scale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D atlas;
varying vec4 vColor; varying float vSlot;
void main() {
  vec2 uv = vec2((gl_PointCoord.x + vSlot) / 4.0, 1.0 - gl_PointCoord.y);
  vec4 t = texture2D(atlas, uv);
  gl_FragColor = vec4(vColor.rgb * t.rgb, vColor.a * t.a);
  if (gl_FragColor.a < 0.01) discard;
}`;

class Layer {
  points: THREE.Points;
  ps: P[] = [];
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array; private col: Float32Array; private size: Float32Array; private slot: Float32Array;
  constructor(private max: number, additive: boolean, mat: THREE.ShaderMaterial) {
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max); this.slot = new Float32Array(max);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('slot', new THREE.BufferAttribute(this.slot, 1).setUsage(THREE.DynamicDrawUsage));
    const m = mat.clone();
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.uniforms = mat.uniforms;
    this.points = new THREE.Points(this.geo, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 11 : 10;
  }
  update(dt: number) {
    const ps = this.ps;
    let n = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += p.grav * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      ps[n++] = p;
    }
    ps.length = n;
    for (let i = 0; i < n && i < this.max; i++) {
      const p = ps[i];
      const k = p.life / p.max;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.col[i * 4] = p.r; this.col[i * 4 + 1] = p.g; this.col[i * 4 + 2] = p.b;
      this.col[i * 4 + 3] = p.a * Math.min(1, k * 3) * Math.min(1, (1 - k) * 8 + 0.2);
      this.size[i] = p.size * (1 + (1 - k) * p.grow);
      this.slot[i] = p.slot;
    }
    this.geo.setDrawRange(0, Math.min(n, this.max));
    for (const a of Object.values(this.geo.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class Particles {
  group = new THREE.Group();
  private normal: Layer; private add: Layer;
  private material: THREE.ShaderMaterial;
  budget = 1;
  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      uniforms: { atlas: { value: particleAtlas() }, scale: { value: 600 } },
    });
    this.normal = new Layer(1400, false, this.material);
    this.add = new Layer(1000, true, this.material);
    this.group.add(this.normal.points, this.add.points);
  }
  setScale(h: number) { this.material.uniforms.scale.value = h * 0.9; }

  emit(o: { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; spread?: number; life?: number; size?: number; grow?: number; color?: string | THREE.Color; alpha?: number; kind?: PKind; additive?: boolean; drag?: number; grav?: number; count?: number }) {
    const count = Math.max(1, Math.round((o.count ?? 1) * this.budget));
    const c = o.color instanceof THREE.Color ? o.color : new THREE.Color(o.color ?? '#ffffff');
    const layer = o.additive ? this.add : this.normal;
    for (let i = 0; i < count; i++) {
      if (layer.ps.length > 1400) return;
      const sp = o.spread ?? 0;
      const life = (o.life ?? 1) * (0.75 + Math.random() * 0.5);
      layer.ps.push({
        x: o.x + (Math.random() - 0.5) * sp * 0.3, y: o.y, z: o.z + (Math.random() - 0.5) * sp * 0.3,
        vx: (o.vx ?? 0) + (Math.random() - 0.5) * sp, vy: (o.vy ?? 0) + (Math.random() - 0.5) * sp * 0.5, vz: (o.vz ?? 0) + (Math.random() - 0.5) * sp,
        life, max: life, size: (o.size ?? 0.3) * (0.8 + Math.random() * 0.4), grow: o.grow ?? 0.5,
        r: c.r, g: c.g, b: c.b, a: o.alpha ?? 1, slot: SLOT[o.kind ?? 'dot'], drag: o.drag ?? 1, grav: o.grav ?? 0,
      });
    }
  }

  // presets
  steam(x: number, y: number, z: number) { this.emit({ x, y, z, vy: 0.6, spread: 0.25, life: 1.4, size: 0.35, grow: 1.6, color: '#ffffff', alpha: 0.35, kind: 'smoke', drag: 0.5 }); }
  smoke(x: number, y: number, z: number, dark = true) { this.emit({ x, y, z, vy: 1, spread: 0.4, life: 1.8, size: 0.5, grow: 2, color: dark ? '#2a2622' : '#9a9590', alpha: 0.55, kind: 'smoke', drag: 0.4 }); }
  flame(x: number, y: number, z: number, s = 1) {
    this.emit({ x, y, z, vy: 1.6 * s, spread: 0.5 * s, life: 0.55, size: 0.45 * s, grow: -0.6, color: '#ff7a1a', alpha: 0.95, kind: 'dot', additive: true, drag: 1.5 });
    this.emit({ x, y: y + 0.05, z, vy: 1.2 * s, spread: 0.3 * s, life: 0.4, size: 0.28 * s, grow: -0.5, color: '#ffd23a', alpha: 1, kind: 'dot', additive: true, drag: 1.5 });
  }
  foam(x: number, y: number, z: number, dx: number, dz: number) {
    this.emit({ x, y, z, vx: dx * 5, vy: 0.4, vz: dz * 5, spread: 1.4, life: 0.7, size: 0.32, grow: 1.4, color: '#f2fbff', alpha: 0.9, kind: 'smoke', drag: 2.2, grav: -2, count: 3 });
  }
  sparkle(x: number, y: number, z: number, color = '#ffe066', count = 14) {
    this.emit({ x, y, z, vy: 2.2, spread: 3.5, life: 0.9, size: 0.22, grow: -0.6, color, alpha: 1, kind: 'star', additive: true, drag: 2.2, grav: -4, count });
  }
  hearts(x: number, y: number, z: number) { this.emit({ x, y, z, vy: 1.6, spread: 1.4, life: 1.3, size: 0.32, grow: 0.2, color: '#ff5d8f', alpha: 1, kind: 'heart', drag: 1.5, count: 5 }); }
  dust(x: number, y: number, z: number) { this.emit({ x, y, z, vy: 0.3, spread: 0.9, life: 0.6, size: 0.25, grow: 1.5, color: '#d8cbb8', alpha: 0.5, kind: 'smoke', drag: 3 }); }
  chips(x: number, y: number, z: number, color: string) { this.emit({ x, y, z, vy: 1.8, spread: 2, life: 0.45, size: 0.09, grow: 0, color, alpha: 1, kind: 'dot', drag: 1, grav: -9, count: 4 }); }
  bubbles(x: number, y: number, z: number, color = '#ffffff') { this.emit({ x, y, z, vy: 0.35, spread: 0.25, life: 0.5, size: 0.08, grow: 0.8, color, alpha: 0.7, kind: 'dot', drag: 1 }); }
  confetti(x: number, y: number, z: number) {
    for (const c of ['#ff5d5d', '#ffd447', '#4ecdc4', '#7b5cff', '#ff8fab']) this.emit({ x, y, z, vy: 4, spread: 5, life: 1.6, size: 0.14, grow: 0, color: c, alpha: 1, kind: 'dot', drag: 1.2, grav: -6, count: 8 });
  }

  update(dt: number) { this.normal.update(dt); this.add.update(dt); }
  clear() { this.normal.ps.length = 0; this.add.ps.length = 0; }
}
