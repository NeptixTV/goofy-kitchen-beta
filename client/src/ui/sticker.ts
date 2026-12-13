// Story stickers: a PNG with a transparent background (like a running-app overlay) that shows a
// round result or your profile stats. Drawn on a canvas, then shared (phone share sheet) or saved.

export interface StickerStat { value: string; label: string }
export interface StickerData {
  name: string; level: number; title: string; color: string;
  headline: string;          // level name / "Mein Profil"
  big: StickerStat;          // the main number
  stats: StickerStat[];      // up to 3 small numbers
  stars?: number;            // 0–3, rounds only
  avatar?: string | null;    // data URL of the chef's head
}
export type StickerStyle = 'bold' | 'list' | 'badge';
export type StickerInk = 'light' | 'dark';

const SIZE = 1080;
const H = "'Fredoka', 'Nunito', system-ui, sans-serif";

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.46 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** Big outlined text that stays readable on any photo. */
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, ink: StickerInk, opts: { align?: CanvasTextAlign; weight?: number; fill?: string; maxW?: number } = {}) {
  ctx.font = `${opts.weight ?? 700} ${size}px ${H}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'alphabetic';
  let w = ctx.measureText(s).width;
  if (opts.maxW && w > opts.maxW) { size = Math.floor(size * (opts.maxW / w)); ctx.font = `${opts.weight ?? 700} ${size}px ${H}`; w = opts.maxW; }
  const fill = opts.fill ?? (ink === 'light' ? '#ffffff' : '#3a2518');
  const edge = ink === 'light' ? '#3a2518' : '#ffffff';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(6, size * 0.16);
  ctx.strokeStyle = edge;
  ctx.strokeText(s, x, y);
  // chunky drop shadow like the game UI
  ctx.fillStyle = edge;
  ctx.fillText(s, x, y + size * 0.07);
  ctx.fillStyle = fill;
  ctx.fillText(s, x, y);
}

function avatarCircle(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy + 8, r, 0, Math.PI * 2); ctx.fillStyle = '#3a2518'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#fffdf6'; ctx.fill();
  if (img) { ctx.clip(); ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2); }
  ctx.restore();
  ctx.lineWidth = 12; ctx.strokeStyle = '#3a2518'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 8; ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(cx, cy, r - 9, 0, Math.PI * 2); ctx.stroke();
}

function stars(ctx: CanvasRenderingContext2D, n: number, cx: number, cy: number, r: number) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * r * 2.3, y = cy - (i === 1 ? r * 0.35 : 0);
    starPath(ctx, x, y + 7, r); ctx.fillStyle = '#3a2518'; ctx.fill();
    starPath(ctx, x, y, r); ctx.fillStyle = i < n ? '#ffc23d' : '#e9dfcc'; ctx.fill();
    ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.strokeStyle = '#3a2518'; ctx.stroke();
  }
}

function wordmark(ctx: CanvasRenderingContext2D, x: number, y: number, ink: StickerInk, align: CanvasTextAlign = 'center') {
  text(ctx, 'GOOFY KITCHEN', x, y, 46, ink, { align, fill: '#ffc23d' });
}

export async function renderSticker(d: StickerData, style: StickerStyle, ink: StickerInk): Promise<HTMLCanvasElement> {
  try { await Promise.all([document.fonts.load(`700 100px Fredoka`), document.fonts.load(`600 40px Fredoka`)]); } catch { /* fall back to system font */ }
  const c = document.createElement('canvas');
  c.width = SIZE; c.height = SIZE;
  const ctx = c.getContext('2d')!;
  const img = d.avatar ? await loadImg(d.avatar) : null;
  const mid = SIZE / 2;

  if (style === 'bold') {
    avatarCircle(ctx, img, mid, 190, 120, d.color);
    text(ctx, d.name, mid, 375, 64, ink, { maxW: 900 });
    text(ctx, d.headline, mid, 445, 44, ink, { weight: 600, maxW: 900 });
    let y = 640;
    if (d.stars !== undefined) { stars(ctx, d.stars, mid, 540, 46); y = 735; }
    text(ctx, d.big.value, mid, y + 20, 190, ink, { maxW: 980 });
    text(ctx, d.big.label.toUpperCase(), mid, y + 90, 42, ink, { weight: 600 });
    const n = Math.min(3, d.stats.length), w = 330;
    d.stats.slice(0, n).forEach((s, i) => {
      const x = mid + (i - (n - 1) / 2) * w;
      text(ctx, s.value, x, y + 210, 84, ink, { maxW: w - 30 });
      text(ctx, s.label, x, y + 262, 34, ink, { weight: 600, maxW: w - 20 });
    });
    wordmark(ctx, mid, 1050, ink);
  } else if (style === 'list') {
    // running-app style: stacked label/value pairs, left aligned
    const x = 90;
    const rows = [d.big, ...d.stats.slice(0, 3)];
    let y = 150;
    text(ctx, d.headline, x, y, 50, ink, { align: 'left', weight: 600, maxW: 900 }); y += 120;
    rows.forEach((r, i) => {
      text(ctx, r.label, x, y, 40, ink, { align: 'left', weight: 600 });
      text(ctx, r.value, x, y + (i === 0 ? 150 : 110), i === 0 ? 150 : 104, ink, { align: 'left', maxW: 900 });
      y += i === 0 ? 220 : 175;
    });
    if (d.stars !== undefined) stars(ctx, d.stars, SIZE - 220, 170, 40);
    avatarCircle(ctx, img, SIZE - 170, SIZE - 210, 100, d.color);
    text(ctx, d.name, SIZE - 170, SIZE - 50, 44, ink, { maxW: 360 });
    wordmark(ctx, x, SIZE - 50, ink, 'left');
  } else {
    // round badge: the only style with a filled shape (the outside stays transparent)
    const R = 470;
    ctx.beginPath(); ctx.arc(mid, mid + 14, R, 0, Math.PI * 2); ctx.fillStyle = '#3a2518'; ctx.fill();
    ctx.beginPath(); ctx.arc(mid, mid, R, 0, Math.PI * 2); ctx.fillStyle = d.color; ctx.fill();
    ctx.lineWidth = 16; ctx.strokeStyle = '#3a2518'; ctx.stroke();
    ctx.setLineDash([26, 20]); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath(); ctx.arc(mid, mid, R - 34, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    avatarCircle(ctx, img, mid, 292, 100, '#ffc23d');
    text(ctx, d.name, mid, 462, 58, 'light', { maxW: 620 });
    if (d.stars !== undefined) stars(ctx, d.stars, mid, 540, 34);
    const by = d.stars !== undefined ? 720 : 660;
    text(ctx, d.big.value, mid, by, 170, 'light', { maxW: 700 });
    text(ctx, d.big.label.toUpperCase(), mid, by + 62, 38, 'light', { weight: 600, maxW: 640 });
    const n = Math.min(2, d.stats.length);
    d.stats.slice(0, n).forEach((s, i) => {
      const x = mid + (i - (n - 1) / 2) * 280;
      text(ctx, s.value, x, by + 160, 64, 'light', { maxW: 250 });
      text(ctx, s.label, x, by + 200, 28, 'light', { weight: 600, maxW: 250 });
    });
    text(ctx, 'GOOFY KITCHEN', mid, 168, 38, 'light', { fill: '#ffc23d', maxW: 400 });
  }
  return c;
}

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));

/** Phone share sheet (Instagram story, WhatsApp …) if available, otherwise a PNG download. */
export async function shareSticker(c: HTMLCanvasElement, fileName: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = await toBlob(c);
  const file = new File([blob], fileName, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: 'Goofy Kitchen' }); return 'shared'; } catch { return 'cancelled'; }
  }
  saveSticker(blob, fileName);
  return 'saved';
}
export async function downloadSticker(c: HTMLCanvasElement, fileName: string) { saveSticker(await toBlob(c), fileName); }
function saveSticker(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
