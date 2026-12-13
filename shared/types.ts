// Shared type definitions used by client, server and the simulation.

export type Lang = 'de' | 'en';
export type L10n = { de: string; en: string };

export type IngState = 'raw' | 'chopped' | 'cooked' | 'burnt';
/** f = touched the floor, o = left on the heat too long (overdone). Both lower the dish rating. */
export interface Ing { t: string; s: IngState; f?: 1; o?: 1 }

export type ItemKind = 'ing' | 'plate' | 'pot' | 'pan' | 'ext' | 'dirty';

export type ItemLoc =
  | { k: 'tile'; x: number; z: number }
  | { k: 'held'; pid: string }
  | { k: 'floor'; x: number; z: number }
  | { k: 'air'; x: number; y: number; z: number; vx: number; vy: number; vz: number; by: string };

export interface Item {
  id: number;
  k: ItemKind;
  ing?: Ing;          // for 'ing'
  c?: Ing[];          // contents for plate / pot / pan
  p: number;          // processing progress 0..1 (chop / cook)
  b: number;          // burn meter 0..1 (after done)
  n?: number;         // stack count (dirty plates)
  home?: [number, number]; // extinguisher home tile
  owner?: number;     // extinguisher owner slot
  idle?: number;      // seconds away from home (extinguisher)
  st?: number;        // pot stir meter 0..1 (stirring speeds up cooking and stops burning)
  dirt?: number[];    // dirty plate: remaining dirt per spot (sponge minigame), 0 = clean
  loc: ItemLoc;
}

export type TileType =
  | 'floor' | 'void' | 'counter' | 'board' | 'stove' | 'fryer' | 'oven' | 'sink'
  | 'plates' | 'trash' | 'deliver' | 'crate' | 'return' | 'register';

export interface Tile {
  t: TileType;
  crate?: string;   // ingredient for crates
  zone: number;     // module index (player area)
  item?: number;    // item id on tile
  fire?: number;    // fire hp (0 = none)
  plates?: number;  // plate stack count (limited plates when dishes enabled)
}

export interface SkinConfig {
  body: string;      // color hex
  outfit: string;    // outfit id
  outfitColor: string;
  hat: string;
  hair: string;
  hairColor: string;
  face: string;      // eye style
  accessory: string; // face accessory
  // extended customisation (optional for old saves; see normalizeSkin)
  shape?: string;    // body shape
  size?: number;     // 0.85 .. 1.15
  mouth?: string;
  brows?: string;
  nose?: string;
  eyeColor?: string;
  hatColor?: string;
  shoeColor?: string;
  pattern?: string;
  neck?: string;
  back?: string;
  gloves?: boolean;
  cheeks?: boolean;
  /** how hair behaves under a hat: tuck (fits under the hat), show (sticks out), hide (no hair under hats) */
  hatHair?: string;
}

export interface PlayerState {
  id: string;
  slot: number;
  name: string;
  skin: SkinConfig;
  x: number; z: number; ry: number;
  vx: number; vz: number;
  held: number | null;
  dash: number;       // remaining dash time
  dashCd: number;
  stun: number;       // knockback time
  work: string | null; // current work animation ('chop','stir','toss','wash','spray')
  workT: number;
  spraying: boolean;
  connected: boolean;
  emote: number;
}

export interface Order {
  id: number;
  recipe: string;          // recipe id
  courses?: string[];      // boss multi-course menu
  course?: number;         // current course index
  time: number;            // remaining patience seconds
  total: number;
  taken: boolean;          // order taken at register (if level requires)
  customer: number;        // customer visual seed
}

export interface ChaosState { id: string; time: number; total: number }

export interface SimStats {
  served: number; failed: number; wrong: number; burnt: number; fires: number;
  extinguished: number; chops: number; thrown: number; bumps: number; tips: number;
  combo: number; bestCombo: number;
  /** delivered dishes per rating: [1 star, 2 stars, 3 stars] */
  rated: [number, number, number];
}

export interface SimSnapshot {
  tick: number;
  time: number;          // elapsed seconds
  timeLeft: number;      // remaining (Infinity for endless => -1)
  score: number;
  coins: number;
  orders: Order[];
  players: PlayerState[];
  items: Item[];
  fires: [number, number, number][];
  plates: [number, number, number][]; // plate stacks [x,z,count]
  chaos: ChaosState | null;
  stats: SimStats;
  ended: boolean;
  paused: boolean;
  queue: number; // customers waiting at register
}

export type SimEventType =
  | 'pickup' | 'drop' | 'place' | 'chop' | 'chopdone' | 'sizzle' | 'stir' | 'toss' | 'serve' | 'wrong'
  | 'expire' | 'order' | 'fire' | 'extinguish' | 'spray' | 'throw' | 'catch' | 'land' | 'bump' | 'dash'
  | 'burn' | 'ready' | 'wash' | 'washdone' | 'trash' | 'chaos' | 'chaosEnd' | 'respawn' | 'pour'
  | 'warn' | 'end' | 'take' | 'reject' | 'course' | 'dishback';

export interface SimEvent { e: SimEventType; x?: number; z?: number; pid?: string; d?: any }

export interface LevelDef {
  id: string;
  chapter: number;
  name: L10n;
  desc: L10n;
  boss?: boolean;
  module?: string[];        // module template (repeated per player)
  shared?: string[];        // fixed shared map for any player count
  recipes: string[];
  duration: number;         // seconds, 0 = endless
  orderInterval: number;    // seconds between orders (1 player)
  patience: number;         // seconds
  maxOrders?: number;
  stars: [number, number, number];
  chaos?: string[];         // allowed chaos events
  chaosEvery?: number;      // seconds between events
  dishes?: boolean;         // dirty plates + sink
  takeOrders?: boolean;     // customers must be taken at register
  splitCrates?: boolean;    // MP: distribute crates across modules
  courses?: string[][];     // boss course menus
  bossRecipe?: string;
  goal?: 'score' | 'fires' | 'endless';
  theme: string;            // visual theme id
  music?: string;
  rewards?: { coins?: number; spoons?: number; unlock?: string[] };
  tip?: L10n;
}

export interface ModifierSet {
  cookSpeed: number;   // multiplier
  chopCount: number;   // chops needed
  tipMul: number;
  patienceMul: number;
  fireSpreadMul: number;
  moveMul: number;
  friction: number;    // 1 = normal, lower = slippery
  reverse: boolean;
  burnMul: number;
  gravity: number;
  scale: number;
  dark: boolean;
}

export interface SimConfig {
  level: LevelDef;
  players: { id: string; name: string; skin: SkinConfig }[];
  mods?: Partial<ModifierSet>;
  seed?: number;
  clientMovement?: boolean; // positions supplied by clients (multiplayer server)
  forceChaos?: boolean;
}

/** aim: optional facing angle (mouse aim); without it the chef faces the walking direction */
export interface InputState { mx: number; mz: number; dash: boolean; aim?: number }

export type WorkKind = 'chop' | 'stir' | 'toss' | 'wash';

// ---- Accounts / progress ----
export interface Progress {
  levels: Record<string, { stars: number; best: number }>;
  owned: string[];
  upgrades: Record<string, number>;
  deco: (string | null)[];
  theme: string;
  achievements: string[];
  recipes: string[];
}

export interface Stats {
  games: number; mpGames: number; served: number; failed: number; fires: number; extinguished: number;
  chops: number; thrown: number; bumps: number; coinsEarned: number; bestScore: number; bosses: number;
  stars: number; playTime: number;
}

/** What other players see on your player card. */
export type ChefRole = 'all' | 'chop' | 'cook' | 'wash' | 'serve';
export type PlayStatus = 'open' | 'chill' | 'pro' | 'busy';
export interface ProfileCard {
  bio: string; title: string; role: ChefRole; status: PlayStatus;
  /** featured achievement id ('' = none) */
  badge: string;
  /** card colour from the palette */
  color: string;
}
export interface Privacy {
  invites: 'all' | 'friends' | 'none';
  requests: boolean;
  showOnline: boolean;
  showStats: boolean;
}

export interface PublicProfile {
  id: string; username: string; level: number; skin: SkinConfig; restaurantName: string;
  online?: boolean; guest?: boolean; card?: ProfileCard;
}

/** Full player card of somebody (GET /api/users/:id). Stats only if they share them. */
export interface PlayerCardInfo extends PublicProfile {
  createdAt: number; achievements: string[]; stars: number; levelsDone: number;
  stats?: Pick<Stats, 'games' | 'mpGames' | 'served' | 'failed' | 'bestScore' | 'extinguished' | 'playTime' | 'stars'>;
  friend: boolean; pending: boolean; incoming: boolean; self: boolean;
}

export interface MeProfile extends PublicProfile {
  email?: string; google: boolean; xp: number; coins: number; spoons: number;
  progress: Progress; stats: Stats; settings: any; createdAt: number;
  card: ProfileCard; privacy: Privacy;
}

export interface LobbySettings {
  name: string; public: boolean; maxPlayers: number; mode: 'story' | 'fun'; levelId: string;
  funVariant: string; mods: string[];
}

export interface LobbyPlayer { id: string; name: string; skin: SkinConfig; level: number; ready: boolean; connected: boolean; slot: number; guest: boolean }

/** The host's restaurant, shown as the lobby's 3D background. */
export interface LobbyRestaurant { name: string; theme: string; deco: (string | null)[] }

export interface LobbyInfo {
  code: string; hostId: string; settings: LobbySettings; players: LobbyPlayer[]; state: 'lobby' | 'loading' | 'playing' | 'results';
  restaurant?: LobbyRestaurant;
}
