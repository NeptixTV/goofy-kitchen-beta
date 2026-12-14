// Shared UI pieces: icon set, buttons, panels, modals, sliders, toggles, avatars.
import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import type { SkinConfig } from '../../../shared/types';
import { audio } from '../audio';
import { chefIcon, recipeIcon, cachedIcon } from '../three/icons';
import { t } from '../i18n';

// ------------------------------------------------------------------ icons (hand-made, stroke style)
/** Cog wheel outline with 8 teeth. */
function gearPath(): string {
  const pts: string[] = [];
  const n = 8, ro = 9.2, ri = 7, cx = 12, cy = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, w = Math.PI / n;
    const p = (r: number, ang: number) => `${(cx + Math.cos(ang) * r).toFixed(2)} ${(cy + Math.sin(ang) * r).toFixed(2)}`;
    pts.push(p(ri, a - w * 0.62), p(ro, a - w * 0.38), p(ro, a + w * 0.38), p(ri, a + w * 0.62));
  }
  return 'M' + pts.join('L') + 'Z';
}
const P: Record<string, ReactNode> = {
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none" />,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><circle cx="17" cy="9" r="2.6" /><path d="M16 13.6c2.9 0 5 1.9 5 4.9" /></>,
  user: <><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c0-4 3.4-6.4 7.5-6.4s7.5 2.4 7.5 6.4" /></>,
  star: <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z" fill="currentColor" strokeLinejoin="round" />,
  starO: <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z" strokeLinejoin="round" />,
  coin: <><circle cx="12" cy="12" r="8.2" fill="#ffc23d" /><circle cx="12" cy="12" r="5.2" /><path d="M12 9.3v5.4" /></>,
  spoon: <><ellipse cx="12" cy="7.4" rx="3.6" ry="4.4" fill="#ffd86b" /><path d="M12 11.8v8.6" strokeWidth="3" /></>,
  bug: <><ellipse cx="12" cy="14.5" rx="4.8" ry="5.8" fill="rgba(255,255,255,.18)" /><path d="M9.2 9.2a2.8 2.8 0 015.6 0M12 9v11.2M7.2 12.5H3.5M7.2 16.5H4M16.8 12.5h3.7M16.8 16.5H20M8.3 19.6L6 21.5M15.7 19.6L18 21.5M10 6.8L8.6 4M14 6.8L15.4 4" strokeLinecap="round" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2.2" /><path d="M10.5 18.5h3" strokeLinecap="round" /></>,
  gear: <><path d={gearPath()} strokeLinejoin="round" /><circle cx="12" cy="12" r="3" /></>,
  hand: <path d="M8.2 12.6V6.4a1.45 1.45 0 012.9 0v4.8M11.1 10.9V4.9a1.45 1.45 0 012.9 0v6.2M14 11.1V6.2a1.45 1.45 0 012.9 0v6M16.9 10.6V9a1.45 1.45 0 012.9 0v5.6c0 3.6-2.7 6.4-6.4 6.4h-1c-2.1 0-3.5-.9-4.8-2.6L4.4 14.6a1.5 1.5 0 012.3-1.9l1.5 1.7" fill="rgba(255,255,255,.18)" />,
  drop: <path d="M12 3.5c3 4 5.8 7.2 5.8 10.6a5.8 5.8 0 01-11.6 0c0-3.4 2.8-6.6 5.8-10.6z" strokeLinejoin="round" />,
  chart: <><path d="M4 20h16" /><rect x="5.5" y="12" width="3" height="6" rx=".8" /><rect x="10.5" y="7" width="3" height="11" rx=".8" /><rect x="15.5" y="10" width="3" height="8" rx=".8" /></>,
  pen: <><path d="M15.5 4.5l4 4L9 19l-5 1 1-5z" strokeLinejoin="round" /><path d="M13.5 6.5l4 4" /></>,
  run: <><path d="M10 5.5l8 6.5-8 6.5" strokeWidth="2.8" /><path d="M3 8.5h4M2 12h5M3 15.5h4" /></>,
  throwArc: <><path d="M4.5 19c1.2-7 6.5-11.5 14-11" /><path d="M15.5 4.5l3.5 3.5-3.8 3" strokeWidth="2.6" /><circle cx="5" cy="19" r="1.6" fill="currentColor" /></>,
  hat: <><path d="M6.5 14.5c-2.8-.6-3.6-5 .2-6 .5-3.4 5-4.4 6.3-1.4 1.6-2.8 6.2-1.8 6.3 1.7 3.4 1.2 2.4 5.3-.3 5.7z" /><path d="M6.8 14.5h10.6v4.2H6.8z" /></>,
  store: <><path d="M3.5 9.5l1.6-5h13.8l1.6 5" /><path d="M3.5 9.5c0 1.6 1.3 2.6 2.8 2.6s2.9-1 2.9-2.6c0 1.6 1.3 2.6 2.8 2.6s2.8-1 2.8-2.6c0 1.6 1.3 2.6 2.9 2.6s2.8-1 2.8-2.6" /><path d="M5 12v8h14v-8M10 20v-4.5h4V20" /></>,
  back: <path d="M14.5 5.5L8 12l6.5 6.5" strokeWidth="3" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" strokeWidth="3" />,
  lock: <><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.4" /><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" /></>,
  crown: <path d="M4 18h16l1-10-5 4-4-6-4 6-5-4z" fill="#ffc23d" strokeLinejoin="round" />,
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2.2" /><path d="M15.5 8.5V6.2c0-1-.8-1.7-1.7-1.7H6.2c-1 0-1.7.8-1.7 1.7v7.6c0 1 .8 1.7 1.7 1.7h2.3" /></>,
  chat: <path d="M5 5.5h14c1 0 1.5.6 1.5 1.5v8c0 1-.6 1.5-1.5 1.5h-8l-4.5 3.5v-3.5H5c-1 0-1.5-.6-1.5-1.5v-8c0-1 .6-1.5 1.5-1.5z" />,
  send: <path d="M4 12l16-7-6 15-3-6z" strokeLinejoin="round" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" strokeWidth="3" />,
  refresh: <><path d="M19 12a7 7 0 11-2.1-5" /><path d="M19 4.5v4h-4" /></>,
  trophy: <><path d="M7.5 4.5h9v4a4.5 4.5 0 01-9 0z" fill="#ffc23d" /><path d="M7.5 6H4.5c0 3 1.5 4.5 3.4 4.6M16.5 6h3c0 3-1.5 4.5-3.4 4.6M12 13v4M8.5 20h7M9.5 17h5" /></>,
  fire: <path d="M12 21c-4 0-6.5-2.8-6.5-6.3 0-3.7 3-5.4 3.5-9.2 2.2 1.3 3.2 3.4 3 5.5 1.2-.5 2-1.8 2-3.3 2.5 2 4.5 4.5 4.5 7.3 0 3.4-2.5 6-6.5 6z" fill="#ff7a3c" strokeLinejoin="round" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  volume: <><path d="M4.5 9.5h3.5l4.5-4v13l-4.5-4H4.5z" strokeLinejoin="round" /><path d="M16 9c1.3 1.6 1.3 4.4 0 6M18.5 6.5c2.6 3 2.6 8 0 11" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  pad: <><path d="M7 7.5h10a4.5 4.5 0 014.4 5.4l-.8 3.6a2.6 2.6 0 01-4.6 1.1L14.5 16h-5L8 17.6a2.6 2.6 0 01-4.6-1.1l-.8-3.6A4.5 4.5 0 017 7.5z" /><path d="M7.5 10.5v3M6 12h3" /><circle cx="16" cy="11" r=".6" fill="currentColor" /><circle cx="17.5" cy="13" r=".6" fill="currentColor" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17" /></>,
  plus: <path d="M12 5v14M5 12h14" strokeWidth="3" />,
  dice: <><rect x="4.5" y="4.5" width="15" height="15" rx="3.5" /><circle cx="9" cy="9" r="1.2" fill="currentColor" /><circle cx="15" cy="15" r="1.2" fill="currentColor" /><circle cx="15" cy="9" r="1.2" fill="currentColor" /><circle cx="9" cy="15" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></>,
  door: <><path d="M6 20.5V4.5h9v16" /><path d="M15 6.5h3v14M4 20.5h16" /><circle cx="12.5" cy="12.5" r=".9" fill="currentColor" /></>,
  qr: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" /></>,
  pot: <><path d="M5 10.5h14v5.5a4 4 0 01-4 4H9a4 4 0 01-4-4z" /><path d="M3 10.5h18M9.5 7.5c0-1.5 1-2 2.5-2s2.5.5 2.5 2" /><path d="M8.5 4c.6-.7.6-1.3 0-2M15.5 4c.6-.7.6-1.3 0-2" /></>,
  knife: <path d="M4 19.5L15.5 8 18 5.5c1-1 2.5.5 1.5 1.5L12 14.5l-2-.5-.5 2-5.5 3.5z" strokeLinejoin="round" />,
  mail: <><rect x="3.5" y="6" width="17" height="12" rx="2" /><path d="M4 7l8 6 8-6" /></>,
  block: <><circle cx="12" cy="12" r="8.5" /><path d="M6 6l12 12" /></>,
  flag: <><path d="M5.5 21V4" /><path d="M5.5 4.5h11.5l-2.5 4 2.5 4H5.5" strokeLinejoin="round" /></>,
  trash: <><path d="M5 7h14M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></>,
  sparkle: <path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor" strokeLinejoin="round" />,
  bell: <><path d="M4 17.5h16M5.5 17.5a6.5 6.5 0 0113 0" /><path d="M12 11v.01M12 8.5v2" strokeWidth="2.6" /><path d="M3 20.5h18" /></>,
  map: <><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" strokeLinejoin="round" /><path d="M9 4.5v13M15 6.5v13" /></>,
  brush: <><path d="M14.5 4.5l5 5-7.5 7.5-5-5z" strokeLinejoin="round" /><path d="M7 12c-2.5 0-3.5 2-3.5 4.5 0 1.5-.5 2.5-1 3 3.5 0 7.5-.5 7.5-4.5" /></>,
  bolt: <path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z" fill="currentColor" strokeLinejoin="round" />,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.6v.4" strokeWidth="3" /></>,
};
export function Icon({ name, size = 22, style, className }: { name: keyof typeof P | string; size?: number; style?: CSSProperties; className?: string }) {
  return (
    <svg className={'ico ' + (className ?? '')} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden>
      {P[name] ?? P.info}
    </svg>
  );
}

// ------------------------------------------------------------------ buttons
type BtnColor = 'tomato' | 'mustard' | 'mint' | 'berry' | 'sky' | 'paper' | 'ink' | 'pink';
export function Btn(props: { children?: ReactNode; onClick?: () => void; color?: BtnColor; icon?: string; big?: boolean; small?: boolean; disabled?: boolean; className?: string; title?: string; style?: CSSProperties; type?: 'button' | 'submit'; silent?: boolean; wide?: boolean }) {
  const { children, onClick, color = 'paper', icon, big, small, disabled, className, title, style, type = 'button', silent, wide } = props;
  return (
    <button
      type={type} title={title} style={style} disabled={disabled}
      className={`btn c-${color}${big ? ' big' : ''}${small ? ' small' : ''}${wide ? ' wide' : ''} ${className ?? ''}`}
      onPointerEnter={() => !disabled && audio.sfx('hover')}
      onClick={() => { if (disabled) return; if (!silent) audio.sfx('click'); onClick?.(); }}
    >
      {icon && <Icon name={icon} size={big ? 28 : small ? 18 : 22} />}
      {children && <span>{children}</span>}
    </button>
  );
}
export function IconBtn({ icon, onClick, title, color = 'paper', className }: { icon: string; onClick?: () => void; title?: string; color?: BtnColor; className?: string }) {
  return <Btn icon={icon} onClick={onClick} title={title} color={color} className={'icon-only ' + (className ?? '')} />;
}

// ------------------------------------------------------------------ layout
export function Screen({ title, onBack, children, right, className, tag }: { title: string; onBack?: () => void; children: ReactNode; right?: ReactNode; className?: string; tag?: string }) {
  return (
    <div className={'screen ' + (className ?? '')}>
      <header className="screen-head">
        {onBack && <IconBtn icon="back" onClick={() => { audio.sfx('back'); onBack(); }} title={t('back')} className="back-btn" />}
        <h1 className="screen-title"><span>{title}</span>{tag && <em>{tag}</em>}</h1>
        <div className="head-right">{right}</div>
      </header>
      <div className="screen-body">{children}</div>
    </div>
  );
}
export function Panel({ children, className, style, title }: { children: ReactNode; className?: string; style?: CSSProperties; title?: ReactNode }) {
  return <section className={'panel ' + (className ?? '')} style={style}>{title && <h2 className="panel-title">{title}</h2>}{children}</section>;
}
export function Modal({ children, onClose, title, className }: { children: ReactNode; onClose?: () => void; title?: ReactNode; className?: string }) {
  useEffect(() => { audio.sfx('open'); }, []);
  return (
    <div className="modal-back" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={'modal panel ' + (className ?? '')}>
        {title && <h2 className="panel-title">{title}</h2>}
        {onClose && <IconBtn icon="close" onClick={onClose} className="modal-x" />}
        {children}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; icon?: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tb) => (
        <button key={tb.id} role="tab" className={'tab' + (tb.id === value ? ' on' : '')} onClick={() => { audio.sfx('click'); onChange(tb.id); }}>
          {tb.icon && <Icon name={tb.icon} size={18} />}<span>{tb.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Slider({ label, value, min = 0, max = 1, step = 0.01, onChange, fmt }: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="field slider">
      <span className="field-label">{label}<b>{fmt ? fmt(value) : Math.round(pct) + '%'}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--p': pct + '%' } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="field toggle" onClick={(e) => { e.preventDefault(); audio.sfx('click'); onChange(!value); }}>
      <span className="field-label">{label}</span>
      <span className={'switch' + (value ? ' on' : '')}><i /></span>
    </label>
  );
}
export function Segmented<T extends string>({ label, options, value, onChange }: { label?: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="field">
      {label && <span className="field-label">{label}</span>}
      <div className="segmented">
        {options.map((o) => <button key={o.id} className={o.id === value ? 'on' : ''} onClick={() => { audio.sfx('click'); onChange(o.id); }}>{o.label}</button>)}
      </div>
    </div>
  );
}
export function Swatches({ colors, value, onChange }: { colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="swatches">
      {colors.map((c) => <button key={c} className={'swatch' + (c.toLowerCase() === value.toLowerCase() ? ' on' : '')} style={{ background: c }} onClick={() => { audio.sfx('click'); onChange(c); }} aria-label={c} />)}
      <label className="swatch custom" title="Eigene Farbe" style={{ background: value }}>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        <Icon name="brush" size={16} />
      </label>
    </div>
  );
}

export function Stars({ n, max = 3, size = 22, anim }: { n: number; max?: number; size?: number; anim?: boolean }) {
  return (
    <span className={'stars' + (anim ? ' anim' : '')}>
      {Array.from({ length: max }, (_, i) => <Icon key={i} name={i < n ? 'star' : 'starO'} size={size} className={i < n ? 'on' : 'off'} style={{ animationDelay: `${i * 0.25}s` }} />)}
    </span>
  );
}
export function Coins({ coins, spoons }: { coins: number; spoons?: number }) {
  return (
    <div className="wallet">
      <span className="pill coin"><Icon name="coin" size={20} />{coins.toLocaleString()}</span>
      {spoons != null && <span className="pill spoon"><Icon name="spoon" size={20} />{spoons}</span>}
    </div>
  );
}

// ------------------------------------------------------------------ 3D-rendered images
export function useChefIcon(skin: SkinConfig | undefined, framing: 'head' | 'body' | 'hat' = 'head', priority = false) {
  const [url, setUrl] = useState<string | null>(null);
  const key = skin ? JSON.stringify(skin) + framing : '';
  useEffect(() => {
    if (!skin) return;
    let live = true;
    chefIcon(skin, framing, (u) => { if (live) setUrl(u); }, priority);
    return () => { live = false; };
  }, [key]);
  return url;
}
export function Avatar({ skin, size = 56, className, ring }: { skin?: SkinConfig; size?: number; className?: string; ring?: string }) {
  const url = useChefIcon(skin, 'head', true);
  return (
    <span className={'avatar ' + (className ?? '')} style={{ width: size, height: size, borderColor: ring }}>
      {url ? <img src={url} alt="" draggable={false} /> : <i className="avatar-ph" />}
    </span>
  );
}
export function RecipeImg({ id, size = 64 }: { id: string; size?: number }) {
  const [url, setUrl] = useState<string | null>(cachedIcon('r:' + id) ?? null);
  useEffect(() => { let live = true; recipeIcon(id, (u) => live && setUrl(u)); return () => { live = false; }; }, [id]);
  return url ? <img className="recipe-img" src={url} width={size} height={size} alt="" draggable={false} /> : <span className="recipe-img ph" style={{ width: size, height: size }} />;
}

export function useInterval(fn: () => void, ms: number, deps: unknown[] = []) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => { const id = setInterval(() => ref.current(), ms); return () => clearInterval(id); }, deps);
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span className="field-label">{label}</span>{children}</label>;
}
