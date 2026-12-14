// REST client for the Goofy Kitchen server.
import type { MeProfile, PlayerCardInfo, Privacy, ProfileCard, PublicProfile, SkinConfig } from '../../../shared/types';

const TOKEN_KEY = 'goofy.token';
export let token: string | null = localStorage.getItem(TOKEN_KEY);
export function setToken(t: string | null) {
  token = t;
  if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY);
}

export class ApiErr extends Error { constructor(public code: string, public status = 0) { super(code); } }

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch { throw new ApiErr('network'); }
  let data: any = null;
  try { data = await r.json(); } catch { /* empty */ }
  if (!r.ok) throw new ApiErr(data?.error ?? 'unknown', r.status);
  return data as T;
}

export interface Rewards { coins: number; xp: number; spoons: number; stars: number; prevStars: number; newBest: boolean; unlocked: string[]; achievements: string[]; levelUps: number; level: number }
export interface Config { googleClientId: string | null; lanUrl: string | null; db: string; version: string }
export interface FriendEntry extends PublicProfile { friend?: boolean; pending?: boolean }
type AuthRes = { token: string; me: MeProfile; linked?: boolean; welcomeSkin?: boolean };

export const api = {
  config: () => req<Config>('GET', '/api/config'),
  guest: () => req<AuthRes>('POST', '/api/auth/guest'),
  register: (email: string, password: string, username: string) => req<AuthRes>('POST', '/api/auth/register', { email, password, username }),
  login: (email: string, password: string) => req<AuthRes>('POST', '/api/auth/login', { email, password }),
  google: (credential: string) => req<AuthRes>('POST', '/api/auth/google', { credential }),
  logout: () => req<{ ok: true }>('POST', '/api/auth/logout'),
  password: (oldPassword: string, newPassword: string) => req<{ ok: true }>('POST', '/api/auth/password', { oldPassword, newPassword }),
  me: () => req<MeProfile>('GET', '/api/me'),
  updateMe: (patch: { username?: string; restaurantName?: string; skin?: Partial<SkinConfig>; settings?: unknown; deco?: (string | null)[]; theme?: string; card?: Partial<ProfileCard>; privacy?: Partial<Privacy> }) => req<MeProfile>('PUT', '/api/me', patch),
  buy: (id: string) => req<{ me: MeProfile; achievements: string[] }>('POST', '/api/shop/buy', { id }),
  upgrade: (id: string) => req<{ me: MeProfile }>('POST', '/api/restaurant/upgrade', { id }),
  result: (r: Record<string, unknown>) => req<{ rewards: Rewards; me: MeProfile }>('POST', '/api/progress/result', r),
  friends: () => req<{ friends: FriendEntry[]; incoming: FriendEntry[]; outgoing: FriendEntry[]; blocked: FriendEntry[] }>('GET', '/api/friends'),
  search: (q: string) => req<FriendEntry[]>('GET', '/api/users/search?q=' + encodeURIComponent(q)),
  request: (userId: string) => req<{ ok: true }>('POST', '/api/friends/request', { userId }),
  respond: (userId: string, accept: boolean) => req<{ ok: true }>('POST', '/api/friends/respond', { userId, accept }),
  unfriend: (userId: string) => req<{ ok: true }>('POST', '/api/friends/remove', { userId }),
  block: (userId: string, unblock = false) => req<{ ok: true }>('POST', '/api/friends/block', { userId, unblock }),
  report: (userId: string, reason: string) => req<{ ok: true }>('POST', '/api/friends/report', { userId, reason }),
  feedback: (body: { kind: 'bug' | 'idea' | 'unhappy' | 'praise'; text: string; ctx: Record<string, string | number | boolean>; shot?: string }) => req<{ ok: true }>('POST', '/api/feedback', body),
  user: (id: string) => req<PlayerCardInfo>('GET', '/api/users/' + encodeURIComponent(id)),
};
