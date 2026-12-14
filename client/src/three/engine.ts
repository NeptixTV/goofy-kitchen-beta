// WebGL renderer, post-processing and the frame loop. One canvas is shared by all 3D views
// (menu background, kitchen, character showcase).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export interface View {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(dt: number, t: number): void;
  resize?(w: number, h: number): void;
}

export class Engine {
  renderer: THREE.WebGLRenderer;
  view: View | null = null;
  envMap: THREE.Texture;
  quality: Quality = 'high';
  resScale = 1;
  fps = 60;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private gtao: GTAOPass | null = null;
  private last = performance.now();
  private t = 0;
  private frames = 0; private fpsT = 0;
  private listeners = new Set<(dt: number) => void>();
  onResize?: (w: number, h: number) => void;

  constructor(public canvas: HTMLCanvasElement) {
    // MSAA on the screen buffer: low/medium render straight to it (no post chain), which keeps
    // edges smooth on phones where post-processing would cost too much
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.t += dt;
      this.frames++; this.fpsT += dt;
      if (this.fpsT > 1) { this.fps = this.frames / this.fpsT; this.frames = 0; this.fpsT = 0; this.adapt(); }
      for (const l of this.listeners) l(dt);
      if (this.view && !document.hidden) {
        this.view.update(dt, this.t);
        if (this.composer) this.composer.render(dt); else this.renderer.render(this.view.scene, this.view.camera);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  onFrame(fn: (dt: number) => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  setView(v: View) {
    this.view = v;
    v.scene.environment = this.envMap;
    v.scene.environmentIntensity = 0.4;
    this.rebuildComposer();
    this.resize();
  }

  setQuality(q: Quality, resScale = 1) {
    this.quality = q; this.resScale = resScale;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.type = q === 'medium' ? THREE.PCFShadowMap : THREE.PCFShadowMap;
    this.view?.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    this.rebuildComposer();
    this.resize();
  }

  shadowSize() { return this.quality === 'ultra' ? 4096 : this.quality === 'high' ? 2048 : 1024; }

  /** Dynamic resolution: when the frame rate drops (weak phones, hot device), render a little
   *  smaller; when there is headroom again, go back up. Keeps the game smooth instead of choppy. */
  private autoScale = 1;
  private slow = 0; private fast = 0;
  private adapt() {
    if (document.hidden || !this.view) return;
    if (this.fps < 48) { this.slow++; this.fast = 0; } else if (this.fps > 57) { this.fast++; this.slow = 0; } else { this.slow = 0; this.fast = 0; }
    let next = this.autoScale;
    if (this.slow >= 3 && next > 0.7) { next = Math.max(0.7, next - 0.1); this.slow = 0; }
    if (this.fast >= 5 && next < 1) { next = Math.min(1, next + 0.1); this.fast = 0; }
    if (next !== this.autoScale) { this.autoScale = next; this.resize(); }
  }

  private rebuildComposer() {
    this.composer?.dispose();
    this.composer = null; this.gtao = null;
    // low/medium: direct rendering with MSAA (fast and sharp on phones); high/ultra: post chain
    if (!this.view || this.quality === 'low' || this.quality === 'medium') return;
    const { scene, camera } = this.view;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.quality === 'ultra' ? 4 : 0 });
    const c = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(scene, camera);
    c.addPass(this.renderPass);
    if (this.quality === 'ultra' || this.quality === 'high') {
      const gtao = new GTAOPass(scene, camera, 1, 1);
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.blendIntensity = 0.85;
      gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1, scale: 1 });
      c.addPass(gtao); this.gtao = gtao;
    }
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.35, 1.7);
    c.addPass(bloom);
    c.addPass(new OutputPass());
    if (this.quality !== 'ultra') c.addPass(new SMAAPass());
    this.composer = c;
  }

  /** small JPEG of the current 3D picture (for bug reports); read right after rendering, so no
   *  preserveDrawingBuffer is needed */
  snapshot(maxW = 720): string | null {
    if (!this.view) return null;
    try {
      if (this.composer) this.composer.render(0); else this.renderer.render(this.view.scene, this.view.camera);
      const src = this.renderer.domElement, k = Math.min(1, maxW / src.width);
      const c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
      c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.7);
    } catch { return null; }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    // without a post chain the pixel budget can go higher: phones get a crisp picture
    // phones have few CSS pixels but 2–3x dense screens: rendering at 1x looks blurry/pixelated there
    const phone = Math.min(w, h) < 560;
    const dprMax = this.quality === 'ultra' ? 2 : this.quality === 'high' ? (phone ? 2 : 1.6) : this.quality === 'medium' ? (phone ? 2.25 : 2) : (phone ? 2 : 1.5);
    const dpr = window.devicePixelRatio || 1;
    const floor = phone ? Math.min(dpr, 1.5) : 0.75;
    const pr = Math.max(floor, Math.min(dpr, dprMax) * this.resScale * this.autoScale);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(pr);
    this.composer?.setSize(w, h);
    if (this.view) {
      this.view.camera.aspect = w / h;
      this.view.camera.updateProjectionMatrix();
      this.view.resize?.(w, h);
    }
    this.onResize?.(w, h);
  }
}

export function setupLights(scene: THREE.Scene, opts: { hemi: [string, string]; sun: string; shadow: number; area: { cx: number; cz: number; r: number } }) {
  const hemi = new THREE.HemisphereLight(opts.hemi[0], opts.hemi[1], 0.75);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(opts.sun, 2.4);
  sun.position.set(opts.area.cx - 6, 14, opts.area.cz + 8);
  sun.target.position.set(opts.area.cx, 0, opts.area.cz);
  sun.castShadow = true;
  sun.shadow.mapSize.set(opts.shadow, opts.shadow);
  const r = opts.area.r;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 50 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#bcd6ff', 0.45);
  fill.position.set(opts.area.cx + 8, 6, opts.area.cz - 4);
  scene.add(fill);
  return { hemi, sun, fill };
}
