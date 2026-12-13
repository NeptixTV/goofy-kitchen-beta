// Builds the playable tile map from a level definition and the number of players.
// In multiplayer every player gets their own kitchen module; modules are joined side by side
// and share their border column (pass-through counters + doorways).
import { CRATE_CODES } from './content';
import type { LevelDef, Tile, TileType } from './types';

export interface GameMap {
  w: number; h: number; tiles: Tile[]; zones: number;
  spawns: [number, number][];
  extinguishers: { x: number; z: number; slot: number }[];
  pots: [number, number][]; pans: [number, number][];
  rows: string[];
}

const CHAR_TILE: Record<string, TileType> = {
  '#': 'counter', E: 'counter', C: 'board', S: 'stove', s: 'stove', H: 'stove', F: 'fryer', O: 'oven', W: 'sink',
  P: 'plates', T: 'trash', D: 'deliver', R: 'return', $: 'register', '.': 'floor', '@': 'floor', ' ': 'void',
};

export function buildMap(level: LevelDef, nPlayers: number): GameMap {
  let rows: string[];
  let zoneOf: (x: number) => number = () => 0;
  let zones = 1;
  if (level.shared || !level.module) {
    rows = [...(level.shared ?? level.module!)];
  } else {
    const mod = level.module;
    const n = Math.max(1, nPlayers);
    zones = n;
    const W = mod[0].length;
    const H = mod.length;
    const total = n * (W - 1) + 1;
    const grid: string[][] = Array.from({ length: H }, () => Array(total).fill('#'));
    // Every player has their own station. Ingredient crates are shared out by type, so the
    // kitchens depend on each other: food is handed over the counter between them or thrown.
    const crateTypes: string[] = [];
    for (const r of mod) for (const ch of r) if (CRATE_CODES[ch] && !crateTypes.includes(ch)) crateTypes.push(ch);
    for (let i = 0; i < n; i++) {
      const src = i % 2 === 1 ? mod.map((r) => [...r].reverse().join('')) : mod;
      for (let z = 0; z < H; z++) {
        for (let x = 0; x < W; x++) {
          let ch = src[z][x];
          if (CRATE_CODES[ch] && n > 1 && crateTypes.indexOf(ch) % n !== i % Math.min(n, crateTypes.length)) ch = '#';
          const gx = i * (W - 1) + x;
          if (i > 0 && x === 0) {
            // shared column with the previous module: a closed pass-through counter (no doorway),
            // keeping any station the previous module had there
            const prev = grid[z][gx];
            grid[z][gx] = prev === '.' ? (ch === '.' ? '#' : ch) : prev;
          } else {
            grid[z][gx] = ch;
          }
        }
      }
    }
    rows = grid.map((r) => r.join(''));
    zoneOf = (x: number) => Math.min(n - 1, Math.floor(x / (W - 1)));
  }
  // close outer borders
  const h = rows.length;
  const w = rows[0].length;
  rows = rows.map((r) => {
    const a = [...r];
    if (a[0] === '.') a[0] = '#';
    if (a[w - 1] === '.') a[w - 1] = '#';
    return a.join('');
  });

  const tiles: Tile[] = [];
  const spawns: [number, number][] = [];
  const extinguishers: { x: number; z: number; slot: number }[] = [];
  const pots: [number, number][] = [];
  const pans: [number, number][] = [];
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[z][x];
      const crate = CRATE_CODES[ch];
      const t: Tile = { t: crate ? 'crate' : CHAR_TILE[ch] ?? 'counter', zone: zoneOf(x) };
      if (crate) t.crate = crate;
      if (ch === '@') spawns.push([x, z]);
      if (ch === 'E') extinguishers.push({ x, z, slot: extinguishers.length });
      if (ch === 'S') pots.push([x, z]);
      if (ch === 's') pans.push([x, z]);
      tiles.push(t);
    }
  }
  if (!level.shared) extinguishers.forEach((e) => (e.slot = zoneOf(e.x)));
  if (!spawns.length) spawns.push([Math.floor(w / 2), Math.floor(h / 2)]);
  return { w, h, tiles, zones, spawns, extinguishers, pots, pans, rows };
}

export function isSolid(t: TileType | undefined): boolean {
  return t !== 'floor';
}

// Simple reachability validator used by tests (every player's station is reachable from a spawn)
export function validateMap(map: GameMap): string[] {
  const errs: string[] = [];
  const seen = new Set<number>();
  const q: [number, number][] = [];
  for (const [sx, sz] of map.spawns) { q.push([sx, sz]); seen.add(sz * map.w + sx); }
  while (q.length) {
    const [x, z] = q.pop()!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= map.w || nz >= map.h) continue;
      const k = nz * map.w + nx;
      if (seen.has(k) || map.tiles[k].t !== 'floor') continue;
      seen.add(k); q.push([nx, nz]);
    }
  }
  map.tiles.forEach((t, i) => {
    if (t.t === 'floor' || t.t === 'void') return;
    const x = i % map.w, z = Math.floor(i / map.w);
    const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => seen.has((z + dz) * map.w + (x + dx)) && x + dx >= 0 && x + dx < map.w);
    if (!adj && t.t !== 'counter') errs.push(`${t.t}${t.crate ? ':' + t.crate : ''} at ${x},${z} unreachable`);
  });
  return errs;
}
