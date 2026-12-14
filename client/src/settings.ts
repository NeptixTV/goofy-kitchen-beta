// Player settings: persisted locally (and mirrored to the account), applied live.
import { t } from './i18n';
import type { Quality } from './three/engine';

export type Lang = 'de' | 'en';
export type KeyAction = 'up' | 'down' | 'left' | 'right' | 'interact' | 'action' | 'throw' | 'drop' | 'dash' | 'emote' | 'pause';

export interface Settings {
  lang: Lang;
  master: number; music: number; sfx: number; mute: boolean;
  quality: Quality; resScale: number; showFps: boolean; particles: number;
  fullscreen: boolean;
  camZoom: number; camTilt: number; camShake: boolean; camFollow: number;
  sensitivity: number; gestures: boolean;
  /** chef turns toward the mouse cursor (twin-stick style) */
  mouseAim: boolean;
  /** close-up chopping / stirring minigames */
  minigames: boolean;
  touch: 'auto' | 'on' | 'off'; joystickSize: number; leftHanded: boolean; vibration: boolean;
  keys: Record<KeyAction, string[]>;
  keysV?: number;
}

/** Codes may be keyboard codes (KeyboardEvent.code) or mouse buttons: MouseLeft, MouseRight, MouseMiddle, Mouse4, Mouse5. */
export const DEFAULT_KEYS: Record<KeyAction, string[]> = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  interact: ['MouseLeft', 'KeyF', 'KeyE'], action: ['KeyR', 'ControlLeft'], throw: ['MouseRight', 'KeyQ'], drop: ['KeyG'], dash: ['Space', 'ShiftLeft'], emote: ['KeyX'], pause: ['Escape', 'KeyP'],
};
const KEYS_VERSION = 3;
export const MOUSE_CODES = ['MouseLeft', 'MouseMiddle', 'MouseRight', 'Mouse4', 'Mouse5'];
export function mouseCode(button: number): string { return MOUSE_CODES[button] ?? 'Mouse' + button; }

function defaultQuality(): Quality {
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.innerWidth < 1100);
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile) return cores >= 4 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : 'medium';
}

export const DEFAULT_SETTINGS: Settings = {
  lang: navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en',
  master: 0.9, music: 0.55, sfx: 0.8, mute: false,
  quality: defaultQuality(), resScale: 1, showFps: false, particles: 1,
  fullscreen: false,
  camZoom: 1, camTilt: 1, camShake: true, camFollow: 1,
  sensitivity: 1, gestures: true, mouseAim: true, minigames: true,
  touch: 'auto', joystickSize: 1, leftHanded: false, vibration: true,
  keys: DEFAULT_KEYS, keysV: KEYS_VERSION,
};

const KEY = 'goofy.settings.v1';

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const keys: Record<KeyAction, string[]> = { ...DEFAULT_KEYS, ...(raw.keys ?? {}) };
    if (raw.keys && (raw.keysV ?? 1) < KEYS_VERSION) {
      // v2: mouse buttons became bindable – left click grabs, right click throws (unless the player already uses them)
      const used = new Set(Object.values(keys).flat());
      if (!used.has('MouseLeft')) keys.interact = ['MouseLeft', ...keys.interact];
      if (!used.has('MouseRight')) keys.throw = ['MouseRight', ...keys.throw];
    }
    if (raw.keys && (raw.keysV ?? 1) < 3) {
      // v3: F grabs like the left mouse button, R is the action key, G drops
      if (keys.action?.includes('KeyF')) {
        keys.action = keys.action.filter((c) => c !== 'KeyF');
        if (!Object.values(keys).flat().includes('KeyR')) keys.action = ['KeyR', ...keys.action];
        keys.interact = [...keys.interact.slice(0, 1), 'KeyF', ...keys.interact.slice(1)].slice(0, 3);
      }
      if (!Object.values(keys).flat().includes('KeyG')) keys.drop = ['KeyG'];
    }
    if (!keys.drop) keys.drop = [];
    return { ...DEFAULT_SETTINGS, ...raw, keys, keysV: KEYS_VERSION };
  } catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s: Settings) { localStorage.setItem(KEY, JSON.stringify(s)); }

export function isTouchDevice() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }
export function touchEnabled(s: Settings) { return s.touch === 'on' || (s.touch === 'auto' && isTouchDevice() && matchMedia('(pointer: coarse)').matches); }

export function keyLabel(code: string): string {
  if (code.startsWith('Mouse')) return t('m_' + code);
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    Space: '␣', ShiftLeft: '⇧', ShiftRight: '⇧R', ControlLeft: 'Strg', ControlRight: 'Strg R', Enter: '↵', Escape: 'Esc', Tab: 'Tab',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', AltLeft: 'Alt', Backspace: '⌫', MouseLeft: '🖱L', MouseRight: '🖱R',
  };
  return map[code] ?? code;
}
