// Shared materials, procedural textures and kitchen themes.
import * as THREE from 'three';

const matCache = new Map<string, THREE.Material>();

export function mat(color: string | number, opts: { rough?: number; metal?: number; emissive?: string | number; ei?: number; transparent?: boolean; opacity?: number; flat?: boolean; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${opts.rough ?? 0.6}|${opts.metal ?? 0}|${opts.emissive ?? ''}|${opts.ei ?? 0}|${opts.opacity ?? 1}|${opts.flat ? 1 : 0}|${opts.side ?? 0}`;
  let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color), roughness: opts.rough ?? 0.6, metalness: opts.metal ?? 0,
      emissive: new THREE.Color(opts.emissive ?? 0x000000), emissiveIntensity: opts.ei ?? 0,
      transparent: opts.transparent ?? (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1, flatShading: opts.flat ?? false,
      side: opts.side ?? THREE.FrontSide,
    });
    matCache.set(key, m);
  }
  return m;
}

export const M = {
  white: () => mat('#fbf7ef', { rough: 0.35 }),
  black: () => mat('#1c1a1f', { rough: 0.4 }),
  steel: () => mat('#c9d0d6', { rough: 0.28, metal: 0.85 }),
  darkSteel: () => mat('#5c646c', { rough: 0.35, metal: 0.8 }),
  wood: () => mat('#b77a45', { rough: 0.75 }),
  darkWood: () => mat('#7a4b2a', { rough: 0.8 }),
  gold: () => mat('#f2c14e', { rough: 0.25, metal: 0.9 }),
  glass: () => mat('#cfefff', { rough: 0.05, metal: 0.1, opacity: 0.35 }),
};

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = 1, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noise(g: CanvasRenderingContext2D, w: number, h: number, amt: number, n = 1800) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * amt;
    g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

export interface Theme {
  id: string; floorA: string; floorB: string; grout: string; wall: string; wallTile: string; trim: string;
  counterFront: string; counterTop: string; topKind: 'wood' | 'steel' | 'marble'; sky: [string, string]; hemi: [string, string];
  sun: string; outside: string; accent: string; fog: string;
}

export const THEMES: Record<string, Theme> = {
  bistro: { id: 'bistro', floorA: '#e9dcc6', floorB: '#c96f4a', grout: '#a88f72', wall: '#f3ead8', wallTile: '#e6f0ea', trim: '#2f6f63', counterFront: '#2f6f63', counterTop: '#c48a55', topKind: 'wood', sky: ['#ffd9a8', '#ff9f80'], hemi: ['#fff1dc', '#6b5844'], sun: '#ffe6c4', outside: '#7fae6b', accent: '#e85d3f', fog: '#f6dcc0' },
  diner: { id: 'diner', floorA: '#f4f1ea', floorB: '#d63a3a', grout: '#b9b2a6', wall: '#fbe9d0', wallTile: '#f7f2ea', trim: '#d63a3a', counterFront: '#3d84c6', counterTop: '#d9dde2', topKind: 'steel', sky: ['#a8e0ff', '#ffd1e8'], hemi: ['#f4f7ff', '#5a4a52'], sun: '#fff4e0', outside: '#5e6d80', accent: '#ffcc33', fog: '#f7e3d6' },
  dock: { id: 'dock', floorA: '#b58a5c', floorB: '#9b7149', grout: '#6d4e32', wall: '#e4efe9', wallTile: '#cfe7ec', trim: '#24506b', counterFront: '#24506b', counterTop: '#d8c3a0', topKind: 'wood', sky: ['#9fd6ff', '#e9f6ff'], hemi: ['#e8f6ff', '#40506b'], sun: '#fffaf0', outside: '#3f8fc0', accent: '#f08a4b', fog: '#d7ebf2' },
  bakery: { id: 'bakery', floorA: '#fff3f5', floorB: '#f3b8c8', grout: '#d9b4bd', wall: '#fff6ec', wallTile: '#fde6ee', trim: '#d9748f', counterFront: '#f2c6d4', counterTop: '#f5f1ec', topKind: 'marble', sky: ['#ffe4f0', '#fff6d8'], hemi: ['#fff4f6', '#6e5560'], sun: '#fff0e6', outside: '#a8d8a0', accent: '#8a5cc2', fog: '#fbe4ea' },
  night: { id: 'night', floorA: '#3a3f5c', floorB: '#262a40', grout: '#1a1d2c', wall: '#2f3350', wallTile: '#3c4166', trim: '#f2c14e', counterFront: '#1f2338', counterTop: '#6b6f8a', topKind: 'marble', sky: ['#1b1f3a', '#4a3b6b'], hemi: ['#9aa6ff', '#1a1626'], sun: '#b9c4ff', outside: '#141830', accent: '#f2c14e', fog: '#1b1f33' },
};

export function themeFor(id: string | undefined): Theme {
  const k = (id ?? 'bistro').replace('theme_', '');
  return THEMES[k] ?? THEMES.bistro;
}

const texCache = new Map<string, THREE.Texture>();
function cached(key: string, make: () => THREE.Texture) {
  let t = texCache.get(key);
  if (!t) { t = make(); texCache.set(key, t); }
  return t;
}

export function floorTexture(th: Theme, tint?: string): THREE.Texture {
  return cached('floor' + th.id + (tint ?? ''), () => canvasTex(256, 256, (g) => {
    const s = 128;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      g.fillStyle = (x + y) % 2 ? th.floorB : th.floorA;
      if (th.id === 'dock') g.fillStyle = (y % 2) ? th.floorA : th.floorB;
      g.fillRect(x * s, y * s, s, s);
    }
    if (tint) { g.fillStyle = tint; g.globalAlpha = 0.16; g.fillRect(0, 0, 256, 256); g.globalAlpha = 1; }
    noise(g, 256, 256, 0.05, 2500);
    g.strokeStyle = th.grout; g.lineWidth = 4;
    if (th.id === 'dock') {
      for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
      g.lineWidth = 2;
      for (let y = 0; y < 256; y += 64) { const o = (y / 64) % 2 ? 96 : 32; g.beginPath(); g.moveTo(o, y); g.lineTo(o, y + 64); g.stroke(); g.beginPath(); g.moveTo(o + 128, y); g.lineTo(o + 128, y + 64); g.stroke(); }
    } else {
      for (let i = 0; i <= 256; i += s) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    }
    // soft bevel highlight
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) g.strokeRect(x * s + 4, y * s + 4, s - 8, s - 8);
  }));
}

export function wallTexture(th: Theme): THREE.Texture {
  return cached('wall' + th.id, () => canvasTex(256, 256, (g) => {
    g.fillStyle = th.wallTile; g.fillRect(0, 0, 256, 256);
    noise(g, 256, 256, 0.04, 1200);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3;
    for (let y = 0; y < 256; y += 32) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
      const off = (y / 32) % 2 ? 32 : 0;
      for (let x = off; x < 256; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,255,255,0.25)';
    for (let y = 0; y < 256; y += 32) for (let x = ((y / 32) % 2 ? 32 : 0); x < 256; x += 64) g.fillRect(x + 4, y + 4, 56, 4);
  }));
}

export function woodTexture(color: string): THREE.Texture {
  return cached('wood' + color, () => canvasTex(256, 256, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(60,30,10,${0.05 + Math.random() * 0.08})`;
      g.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * 256;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 4);
      g.stroke();
    }
    g.strokeStyle = 'rgba(40,20,5,0.25)'; g.lineWidth = 2;
    for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    noise(g, 256, 256, 0.05, 1200);
  }));
}

export function marbleTexture(color: string): THREE.Texture {
  return cached('marble' + color, () => canvasTex(256, 256, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(120,110,130,${0.08 + Math.random() * 0.12})`;
      g.lineWidth = 0.5 + Math.random() * 1.5;
      let x = Math.random() * 256, y = 0;
      g.beginPath(); g.moveTo(x, y);
      while (y < 256) { x += (Math.random() - 0.5) * 30; y += 10 + Math.random() * 20; g.lineTo(x, y); }
      g.stroke();
    }
  }));
}

export function brickTexture(): THREE.Texture {
  return cached('brick', () => canvasTex(256, 256, (g) => {
    g.fillStyle = '#8f4a33'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < 256; x += 64) {
      const v = 160 + Math.random() * 40;
      g.fillStyle = `rgb(${v},${v * 0.48},${v * 0.32})`;
      g.fillRect(x + 3, y + 3, 58, 26);
    }
    noise(g, 256, 256, 0.08, 1500);
  }));
}

export function skyTexture(th: Theme): THREE.Texture {
  return cached('sky' + th.id, () => {
    const t = canvasTex(16, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, th.sky[0]); gr.addColorStop(1, th.sky[1]);
      g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

/** Soft radial textures used by the particle system atlas. */
export function particleAtlas(): THREE.Texture {
  return cached('atlas', () => {
    const t = canvasTex(512, 128, (g) => {
      // 0: soft dot
      const dot = (cx: number, inner: string, outer: string) => {
        const gr = g.createRadialGradient(cx, 64, 0, cx, 64, 60);
        gr.addColorStop(0, inner); gr.addColorStop(1, outer);
        g.fillStyle = gr; g.fillRect(cx - 64, 0, 128, 128);
      };
      dot(64, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
      // 1: smoke puff (lumpy)
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const gr = g.createRadialGradient(192 + Math.cos(a) * 18, 64 + Math.sin(a) * 18, 0, 192 + Math.cos(a) * 18, 64 + Math.sin(a) * 18, 40);
        gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(128, 0, 128, 128);
      }
      // 2: star
      g.save(); g.translate(320, 64); g.fillStyle = '#fff'; g.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 56; const a = (i / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill(); g.restore();
      // 3: heart
      g.save(); g.translate(448, 70); g.fillStyle = '#fff'; g.beginPath();
      g.moveTo(0, 40); g.bezierCurveTo(-70, -10, -30, -60, 0, -25); g.bezierCurveTo(30, -60, 70, -10, 0, 40); g.fill(); g.restore();
    }, 1);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

export function labelTexture(text: string, bg: string, fg = '#fff', w = 256, h = 96): THREE.Texture {
  return cached('label' + text + bg + fg, () => {
    const t = canvasTex(w, h, (g) => {
      g.fillStyle = bg;
      const r = 24;
      g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, r); g.fill();
      g.fillStyle = fg; g.font = `700 ${Math.floor(h * 0.45)}px Fredoka, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 2);
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

export function galaxyTexture(): THREE.Texture {
  return cached('galaxy', () => canvasTex(256, 256, (g) => {
    const gr = g.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#2b1055'); gr.addColorStop(0.5, '#5b2a9b'); gr.addColorStop(1, '#1d3a8a');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random()})`;
      const s = Math.random() * 2.5;
      g.fillRect(Math.random() * 256, Math.random() * 256, s, s);
    }
  }));
}
