// Tiny global store (useSyncExternalStore) + app-level actions.
import { useSyncExternalStore } from 'react';
import type { LobbyInfo, MeProfile } from '../../shared/types';
import { api, ApiErr, setToken, token, type Config } from './net/api';
import { getSocket, resetSocket } from './net/socket';
import { loadSettings, saveSettings, type Settings } from './settings';
import { errText, setLang, t } from './i18n';
import { startGame } from './game/flow';

export type Screen = 'boot' | 'auth' | 'menu' | 'story' | 'fun' | 'mp' | 'lobby' | 'wardrobe' | 'restaurant' | 'friends' | 'settings' | 'profile' | 'credits' | 'game';

export interface Toast { id: number; text: string; kind: 'info' | 'good' | 'bad' | 'gold'; icon?: string }
export interface Invite { id: number; from: string; fromId: string; code: string; lobbyName: string }
export interface ChatMsg { from: string; name: string; text: string; at: number }

export interface AppState {
  screen: Screen;
  prev: Screen[];
  me: MeProfile | null;
  config: Config | null;
  feedback: { level?: string } | null;
  settings: Settings;
  lobby: LobbyInfo | null;
  chat: ChatMsg[];
  toasts: Toast[];
  invites: Invite[];
  online: boolean;
  friendPing: number; // bump to refresh friend lists
  editor: boolean;    // character editor modal open
  joinCode: string | null;
  gameId: number;
  viewCard: string | null; // user id whose player card is shown as a popup
}

const listeners = new Set<() => void>();
let state: AppState = {
  screen: 'boot', prev: [], me: null, config: null, feedback: null, settings: loadSettings(), lobby: null, chat: [], toasts: [], invites: [],
  online: false, friendPing: 0, editor: false, joinCode: new URLSearchParams(location.search).get('join'), gameId: 0, viewCard: null,
};
setLang(state.settings.lang);

export const store = {
  get: () => state,
  set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
    const p = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...p };
    listeners.forEach((l) => l());
  },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
};

export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => sel(state));
}

// ------------------------------------------------------------------ navigation
export function go(screen: Screen) {
  store.set((s) => ({ screen, prev: s.screen === screen ? s.prev : [...s.prev.slice(-8), s.screen] }));
}
export function back(fallback: Screen = 'menu') {
  store.set((s) => {
    const prev = [...s.prev];
    let to = prev.pop() ?? fallback;
    while (to === 'game' || to === 'boot' || to === 'auth' || to === s.screen || (to === 'lobby' && !s.lobby)) {
      const next = prev.pop();
      if (!next) { to = s.screen === fallback ? 'menu' : fallback; break; }
      to = next;
    }
    return { screen: to, prev };
  });
}

// ------------------------------------------------------------------ toasts
let toastId = 1;
export function toast(text: string, kind: Toast['kind'] = 'info', icon?: string) {
  const id = toastId++;
  store.set((s) => ({ toasts: [...s.toasts.slice(-4), { id, text, kind, icon }] }));
  setTimeout(() => store.set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), kind === 'gold' ? 4200 : 3000);
}
export function toastErr(e: unknown) {
  toast(errText(e instanceof ApiErr ? e.code : 'unknown'), 'bad');
}

// ------------------------------------------------------------------ settings
let settingsSync: ReturnType<typeof setTimeout> | null = null;
export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  saveSettings(settings);
  if (patch.lang) setLang(patch.lang);
  store.set({ settings });
  if (settingsSync) clearTimeout(settingsSync);
  settingsSync = setTimeout(() => { if (token) api.updateMe({ settings }).catch(() => {}); }, 1500);
}

// ------------------------------------------------------------------ account
export function setMe(me: MeProfile) { store.set({ me }); }

export async function afterAuth(res: { token: string; me: MeProfile; linked?: boolean; welcomeSkin?: boolean }) {
  setToken(res.token);
  // server-side settings win if present (new device)
  if (res.me.settings && Object.keys(res.me.settings).length) {
    const merged = { ...state.settings, ...res.me.settings, keys: { ...state.settings.keys, ...(res.me.settings.keys ?? {}) } };
    saveSettings(merged); setLang(merged.lang);
    store.set({ settings: merged });
  }
  store.set({ me: res.me });
  if (res.linked) toast(t('linked'), 'good', '🔗');
  if (res.welcomeSkin) toast(t('welcomeSkin'), 'gold', '⭐');
  resetSocket();
  connectSocket();
  if (state.joinCode) go('mp'); else go('menu');
}

export async function logout() {
  try { await api.logout(); } catch { /* ignore */ }
  setToken(null);
  resetSocket();
  store.set({ me: null, lobby: null, chat: [], screen: 'auth', prev: [] });
}

export async function refreshMe() {
  try { store.set({ me: await api.me() }); } catch (e) { if (e instanceof ApiErr && e.status === 401) { setToken(null); store.set({ me: null, screen: 'auth' }); } }
}

// ------------------------------------------------------------------ socket wiring (app level)
let inviteId = 1;
const wired = new WeakSet<object>();
export function connectSocket() {
  const s = getSocket();
  if (wired.has(s)) return s;
  wired.add(s);
  s.on('game:load', (d: any) => startGame({ kind: 'online', ...d }));
  s.on('connect', () => store.set({ online: true }));
  s.on('disconnect', () => store.set({ online: false }));
  s.on('connect_error', () => store.set({ online: false }));
  s.on('lobby:update', (lobby: LobbyInfo) => {
    const meId = state.me?.id;
    if (!lobby.players.some((p) => p.id === meId)) return;
    const was = state.lobby;
    store.set({ lobby });
    if (!was && state.screen !== 'game') go('lobby');
  });
  s.on('lobby:kicked', () => { store.set({ lobby: null, chat: [] }); if (state.screen === 'lobby' || state.screen === 'game') go('mp'); toast(t('kicked'), 'bad', '👢'); });
  s.on('lobby:host', ({ hostId }: { hostId: string }) => {
    const p = state.lobby?.players.find((x) => x.id === hostId);
    if (p) toast(`${p.name} ${t('newHost')}`, 'info', '👑');
  });
  s.on('lobby:chat', (m: ChatMsg) => store.set((st) => ({ chat: [...st.chat.slice(-60), m] })));
  s.on('invite', (inv: Omit<Invite, 'id'>) => store.set((st) => ({ invites: [...st.invites.filter((i) => i.code !== inv.code), { ...inv, id: inviteId++ }] })));
  s.on('friends:changed', (d: { type: string; from?: string }) => {
    store.set((st) => ({ friendPing: st.friendPing + 1 }));
    if (d.type === 'request') toast(`${d.from} ${t('friendReq')}`, 'info', '💌');
    if (d.type === 'accepted') toast(`${d.from}: ${t('friendAdded')}`, 'good', '🤝');
  });
  s.on('presence', () => store.set((st) => ({ friendPing: st.friendPing + 1 })));
  return s;
}
