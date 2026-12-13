// Shared runtime objects (3D engine, menu scene) and pending game requests.
import type { LevelDef, ModifierSet, SimSnapshot, SkinConfig } from '../../../shared/types';
import type { Engine } from '../three/engine';
import type { MenuScene } from '../three/menuScene';
import { go, store } from '../store';

export const runtime: { engine: Engine | null; menu: MenuScene | null; overlay: HTMLElement | null } = { engine: null, menu: null, overlay: null };

export type GameRequest =
  | { kind: 'local'; level: LevelDef; mods: Partial<ModifierSet>; modIds: string[]; mode: 'story' | 'fun'; variant?: string }
  | { kind: 'online'; level: LevelDef; mods: Partial<ModifierSet>; seed: number; resume: boolean; players: { id: string; name: string; skin: SkinConfig; slot: number }[]; snapshot: SimSnapshot };

let pending: GameRequest | null = null;
let lastLocal: GameRequest | null = null;
export function startGame(r: GameRequest) {
  pending = r;
  if (r.kind === 'local') lastLocal = r;
  store.set((s) => ({ gameId: s.gameId + 1 }));
  go('game');
}
export function takeGame(): GameRequest | null { const p = pending; pending = null; return p; }
export function retryLocal() {
  if (!lastLocal || lastLocal.kind !== 'local') return false;
  pending = { ...lastLocal, level: { ...lastLocal.level } };
  return true;
}
export function peekLast() { return lastLocal; }
