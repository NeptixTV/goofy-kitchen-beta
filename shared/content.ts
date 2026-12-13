// All game content: ingredients, recipes, levels, cosmetics, upgrades, achievements.
import type { Ing, L10n, LevelDef, ModifierSet, SkinConfig } from './types';

// ---------------------------------------------------------------- ingredients
export interface IngDef { name: L10n; color: string; chop?: boolean; pot?: 'soup' | 'boil'; pan?: boolean; fry?: boolean; bake?: boolean }

export const INGREDIENTS: Record<string, IngDef> = {
  tomato: { name: { de: 'Tomate', en: 'Tomato' }, color: '#e8432f', chop: true, pot: 'soup' },
  lettuce: { name: { de: 'Salat', en: 'Lettuce' }, color: '#6fbf3a', chop: true },
  onion: { name: { de: 'Zwiebel', en: 'Onion' }, color: '#c98fd6', chop: true, pot: 'soup' },
  mushroom: { name: { de: 'Pilz', en: 'Mushroom' }, color: '#c89c6d', chop: true, pot: 'soup' },
  meat: { name: { de: 'Fleisch', en: 'Meat' }, color: '#d9506a', chop: true, pan: true },
  bun: { name: { de: 'Brötchen', en: 'Bun' }, color: '#e7a34b' },
  cheese: { name: { de: 'Käse', en: 'Cheese' }, color: '#f5c93a', chop: true },
  potato: { name: { de: 'Kartoffel', en: 'Potato' }, color: '#c8a064', chop: true, fry: true },
  fish: { name: { de: 'Fisch', en: 'Fish' }, color: '#7fb3d8', chop: true, fry: true },
  rice: { name: { de: 'Reis', en: 'Rice' }, color: '#f3efe2', pot: 'boil' },
  noodles: { name: { de: 'Nudeln', en: 'Noodles' }, color: '#f0d58a', pot: 'boil' },
  dough: { name: { de: 'Teig', en: 'Dough' }, color: '#f2dcb0', bake: true },
  strawberry: { name: { de: 'Erdbeere', en: 'Strawberry' }, color: '#e8364f', chop: true },
  cream: { name: { de: 'Sahne', en: 'Cream' }, color: '#fffaf0' },
  egg: { name: { de: 'Ei', en: 'Egg' }, color: '#fff4dc', pan: true },
  soup_tomato: { name: { de: 'Tomatensuppe', en: 'Tomato soup' }, color: '#d8432c' },
  soup_onion: { name: { de: 'Zwiebelsuppe', en: 'Onion soup' }, color: '#d9b26a' },
  soup_mushroom: { name: { de: 'Pilzsuppe', en: 'Mushroom soup' }, color: '#a9825a' },
  soup_mixed: { name: { de: 'Matschsuppe', en: 'Mystery mush' }, color: '#8a7a4a' },
};

export const CRATE_CODES: Record<string, string> = {
  t: 'tomato', l: 'lettuce', o: 'onion', m: 'mushroom', k: 'meat', b: 'bun', c: 'cheese', p: 'potato',
  f: 'fish', r: 'rice', n: 'noodles', d: 'dough', y: 'strawberry', w: 'cream', e: 'egg',
};

export const STATE_NAME: Record<string, L10n> = {
  raw: { de: 'roh', en: 'raw' }, chopped: { de: 'geschnitten', en: 'chopped' },
  cooked: { de: 'gegart', en: 'cooked' }, burnt: { de: 'verbrannt', en: 'burnt' },
};

export const ingKey = (i: Ing) => `${i.t}:${i.s}`;

export function ingLabel(i: Ing, lang: 'de' | 'en'): string {
  const d = INGREDIENTS[i.t];
  if (!d) return i.t;
  if (i.s === 'burnt') return (lang === 'de' ? 'Verbrannt: ' : 'Burnt ') + d.name[lang];
  if (i.t === 'meat' && i.s === 'chopped') return lang === 'de' ? 'Patty (roh)' : 'Raw patty';
  if (i.t === 'meat' && i.s === 'cooked') return lang === 'de' ? 'Gebratenes Patty' : 'Cooked patty';
  if (i.t === 'potato' && i.s === 'cooked') return lang === 'de' ? 'Pommes' : 'Fries';
  if (i.t === 'dough' && i.s === 'cooked') return lang === 'de' ? 'Tortenboden' : 'Cake layer';
  if (i.t.startsWith('soup')) return d.name[lang];
  if (i.s === 'raw') return d.name[lang];
  return `${d.name[lang]} (${STATE_NAME[i.s][lang]})`;
}

// ---------------------------------------------------------------- recipes
export interface RecipeDef { name: L10n; parts: string[]; boss?: boolean; mini?: boolean; points?: number }

export const RECIPES: Record<string, RecipeDef> = {
  salad: { name: { de: 'Gartensalat', en: 'Garden salad' }, parts: ['lettuce:chopped', 'tomato:chopped'] },
  tomato_soup: { name: { de: 'Tomatensuppe', en: 'Tomato soup' }, parts: ['soup_tomato:cooked'] },
  onion_soup: { name: { de: 'Zwiebelsuppe', en: 'Onion soup' }, parts: ['soup_onion:cooked'] },
  mushroom_soup: { name: { de: 'Pilzsuppe', en: 'Mushroom soup' }, parts: ['soup_mushroom:cooked'] },
  burger: { name: { de: 'Klassik-Burger', en: 'Classic burger' }, parts: ['bun:raw', 'meat:cooked'] },
  cheeseburger: { name: { de: 'Cheeseburger', en: 'Cheeseburger' }, parts: ['bun:raw', 'meat:cooked', 'cheese:chopped'] },
  deluxe_burger: { name: { de: 'Deluxe-Burger', en: 'Deluxe burger' }, parts: ['bun:raw', 'meat:cooked', 'lettuce:chopped', 'tomato:chopped'] },
  fries: { name: { de: 'Pommes', en: 'Fries' }, parts: ['potato:cooked'] },
  fish_chips: { name: { de: 'Fish & Chips', en: 'Fish & chips' }, parts: ['fish:cooked', 'potato:cooked'] },
  nigiri: { name: { de: 'Nigiri', en: 'Nigiri' }, parts: ['rice:cooked', 'fish:chopped'] },
  udon: { name: { de: 'Udon-Schale', en: 'Udon bowl' }, parts: ['noodles:cooked', 'onion:chopped', 'egg:cooked'] },
  cake: { name: { de: 'Erdbeertörtchen', en: 'Strawberry cake' }, parts: ['dough:cooked', 'strawberry:chopped', 'cream:raw'] },
  mega_burger: { name: { de: 'Mega-Burger-Turm', en: 'Mega burger tower' }, boss: true, points: 260,
    parts: ['bun:raw', 'meat:cooked', 'meat:cooked', 'meat:cooked', 'cheese:chopped', 'cheese:chopped', 'lettuce:chopped', 'tomato:chopped'] },
  wedding_cake: { name: { de: 'Hochzeitstorte', en: 'Wedding cake' }, boss: true, points: 280,
    parts: ['dough:cooked', 'dough:cooked', 'dough:cooked', 'cream:raw', 'cream:raw', 'strawberry:chopped', 'strawberry:chopped'] },
  // minigame recipes
  m_tomato: { name: { de: 'Tomatenwürfel', en: 'Diced tomato' }, parts: ['tomato:chopped'], mini: true, points: 15 },
  m_lettuce: { name: { de: 'Salatstreifen', en: 'Shredded lettuce' }, parts: ['lettuce:chopped'], mini: true, points: 15 },
  m_onion: { name: { de: 'Zwiebelringe', en: 'Onion rings' }, parts: ['onion:chopped'], mini: true, points: 15 },
  m_cheese: { name: { de: 'Käsescheiben', en: 'Cheese slices' }, parts: ['cheese:chopped'], mini: true, points: 15 },
  t_tomato: { name: { de: 'Tomate!', en: 'Tomato!' }, parts: ['tomato:raw'], mini: true, points: 20 },
  t_bun: { name: { de: 'Brötchen!', en: 'Bun!' }, parts: ['bun:raw'], mini: true, points: 20 },
  t_fish: { name: { de: 'Fisch!', en: 'Fish!' }, parts: ['fish:raw'], mini: true, points: 20 },
};

export const COMPONENTS = new Set<string>(Object.values(RECIPES).flatMap((r) => r.parts));
COMPONENTS.add('soup_mixed:cooked');

export function matchRecipe(parts: string[], recipe: string): boolean {
  const r = RECIPES[recipe];
  if (!r || parts.length !== r.parts.length) return false;
  const a = [...parts].sort().join('|');
  const b = [...r.parts].sort().join('|');
  return a === b;
}

export function recipePoints(id: string): number {
  const r = RECIPES[id];
  return r.points ?? 20 + r.parts.length * 12;
}

// ---------------------------------------------------------------- levels
// Legend: # counter, C board, S stove+pot, s stove+pan, H empty stove, F fryer, O oven, W sink, P plates,
// T trash, D delivery, E extinguisher counter, R dirty-plate return, $ register, . floor, @ spawn, ' ' pit
// lowercase letters: ingredient crates (see CRATE_CODES)

export const LEVELS: LevelDef[] = [
  {
    id: 'c1l1', chapter: 1, theme: 'bistro', name: { de: 'Erster Arbeitstag', en: 'First Day' },
    desc: { de: 'Schnippeln, kochen, servieren. Salat und Tomatensuppe für die ersten Gäste.', en: 'Chop, cook, serve. Salad and tomato soup for your first guests.' },
    tip: { de: 'Drei geschnittene Tomaten in einen Topf ergeben eine Suppe.', en: 'Three chopped tomatoes in a pot make a soup.' },
    module: [
      '#C#S#S##DD##',
      '#..........#',
      '#..........#',
      '#...####...#',
      '....#E##....',
      '#..........#',
      '#....@.....#',
      '##tl#C##P#T#',
    ],
    recipes: ['salad', 'tomato_soup'], duration: 180, orderInterval: 22, patience: 80, stars: [120, 260, 400],
    rewards: { coins: 100, unlock: ['hat_cap'] },
  },
  {
    id: 'c1l2', chapter: 1, theme: 'bistro', name: { de: 'Suppenküche', en: 'Soup Kitchen' },
    desc: { de: 'Drei Suppen, drei Töpfe. Rühre im Kreis, damit nichts anbrennt!', en: 'Three soups, three pots. Stir in circles so nothing burns!' },
    tip: { de: 'Kreisbewegungen am Topf beschleunigen das Kochen und verhindern Anbrennen.', en: 'Circular motions at a pot speed up cooking and prevent burning.' },
    module: [
      '##S#S#S##DD#',
      '#..........#',
      '#.@........#',
      '#...#CC#...#',
      '....#E##....',
      '#..........#',
      '#..........#',
      '##to#m##PT##',
    ],
    recipes: ['tomato_soup', 'onion_soup', 'mushroom_soup'], duration: 200, orderInterval: 20, patience: 85, stars: [150, 320, 480],
    rewards: { coins: 120, unlock: ['recipe_mushroom_soup', 'neck_bowtie'] },
  },
  {
    id: 'c1l3', chapter: 1, theme: 'bistro', name: { de: 'Mittagsansturm', en: 'Lunch Rush' },
    desc: { de: 'Schmutzige Teller kommen zurück. Spülen nicht vergessen!', en: 'Dirty plates come back. Don\'t forget the dishes!' },
    tip: { de: 'Benutzte Teller landen an der Rückgabe. Spüle sie im Becken.', en: 'Used plates arrive at the return. Wash them in the sink.' },
    module: [
      '#C#S#S#S#DD#',
      '#..........#',
      '#.@........#',
      '#...####...#',
      '....#E#C....',
      '#..........#',
      '#..........#',
      '#tlo#P#WR#T#',
    ],
    recipes: ['salad', 'tomato_soup', 'onion_soup'], duration: 210, orderInterval: 18, patience: 80, stars: [180, 360, 540],
    dishes: true, chaos: ['rush'], chaosEvery: 60,
    rewards: { coins: 150, unlock: ['hair_curly', 'deco_plant'] },
  },
  {
    id: 'c1boss', chapter: 1, theme: 'bistro', boss: true, name: { de: 'BOSS: Der Gourmet-Kritiker', en: 'BOSS: The Gourmet Critic' },
    desc: { de: 'Der gefürchtete Kritiker Baron von Bratwurst bestellt Drei-Gänge-Menüs. Jeder Gang zählt!', en: 'The dreaded critic Baron von Bratwurst orders three-course menus. Every course counts!' },
    tip: { de: 'Menüs werden Gang für Gang geliefert. Die Reihenfolge steht auf der Karte.', en: 'Menus are delivered course by course. The order is on the card.' },
    module: [
      '##S#S#S##DD#',
      '#..........#',
      '#.@........#',
      '#..#C##C#..#',
      '............',
      '#..#E##T#..#',
      '#..........#',
      '##tlo##P####',
    ],
    recipes: ['salad', 'tomato_soup', 'onion_soup'], duration: 240, orderInterval: 20, patience: 75, stars: [300, 560, 820],
    courses: [['salad', 'onion_soup', 'tomato_soup'], ['tomato_soup', 'salad', 'onion_soup']],
    chaos: ['quake', 'rush'], chaosEvery: 45, music: 'boss',
    rewards: { coins: 400, spoons: 2, unlock: ['hat_party', 'outfit_hoodie_free', 'deco_banner'] },
  },
  {
    id: 'c2l1', chapter: 2, theme: 'diner', name: { de: 'Burger-Bahnhof', en: 'Burger Station' },
    desc: { de: 'Fleisch zu Patties schneiden, in der Pfanne braten, aufs Brötchen stapeln.', en: 'Chop meat into patties, fry them, stack them on buns.' },
    tip: { de: 'Wirf die Pfanne nach oben (Schwenken), damit nichts verbrennt.', en: 'Toss the pan so nothing burns.' },
    module: [
      '##s#s#C##DD#',
      '#..........#',
      '#.@........#',
      '#...####...#',
      '....#C#E....',
      '#..........#',
      '#..........#',
      '##bkc##P#T##',
    ],
    recipes: ['burger', 'cheeseburger'], duration: 200, orderInterval: 20, patience: 80, stars: [200, 400, 600],
    rewards: { coins: 160, unlock: ['recipe_cheeseburger', 'acc_sunglasses'] },
  },
  {
    id: 'c2l2', chapter: 2, theme: 'diner', name: { de: 'Pommes-Party', en: 'Fry Party' },
    desc: { de: 'Gäste wollen erst bestellen: Nimm Bestellungen an der Kasse auf!', en: 'Guests want to order first: take orders at the register!' },
    tip: { de: 'Wartende Gäste stehen an der Kasse ($). Nimm ihre Bestellung auf, bevor sie gehen.', en: 'Waiting guests stand at the register. Take their order before they leave.' },
    module: [
      '#s#s#F#F$DD#',
      '#..........#',
      '#.@........#',
      '#...#CC#...#',
      '....#E##....',
      '#..........#',
      '#..........#',
      '#bkpl#t##PT#',
    ],
    recipes: ['burger', 'fries', 'deluxe_burger'], duration: 210, orderInterval: 18, patience: 80, stars: [240, 480, 720],
    takeOrders: true, splitCrates: true, chaos: ['grease'], chaosEvery: 50,
    rewards: { coins: 180, unlock: ['recipe_deluxe_burger', 'outfit_overalls', 'deco_jukebox'] },
  },
  {
    id: 'c2l3', chapter: 2, theme: 'diner', name: { de: 'Die Engstelle', en: 'The Bottleneck' },
    desc: { de: 'Nur ein Schneidebrett, zwei Pfannen – und Glatteis. Teamwork oder Totalschaden!', en: 'One cutting board, two pans – and black ice. Teamwork or total chaos!' },
    tip: { de: 'Mit Shift (oder dem Sprint-Knopf) kannst du sprinten und andere wegschubsen.', en: 'Shift (or the dash button) lets you dash and shove others away.' },
    shared: [
      '###s##DDDD##s###',
      '#..............#',
      '#.@..........@.#',
      '#....##C###....#',
      '#....#E##E#....#',
      '#..............#',
      '#.@..........@.#',
      '#..............#',
      '#bkc#E#PP#E#T###',
    ],
    recipes: ['burger', 'cheeseburger'], duration: 200, orderInterval: 19, patience: 85, stars: [220, 440, 660],
    chaos: ['slippery'], chaosEvery: 40,
    rewards: { coins: 200, unlock: ['hair_mohawk', 'deco_lamp'] },
  },
  {
    id: 'c2boss', chapter: 2, theme: 'diner', boss: true, name: { de: 'BOSS: Mega-Burger-Turm', en: 'BOSS: Mega Burger Tower' },
    desc: { de: 'Der Burger-König Bulettus verlangt einen achtstöckigen Burger. Und das Licht flackert...', en: 'Burger King Bulettus demands an eight-layer burger. And the lights flicker...' },
    tip: { de: 'Lege die Zutaten einzeln auf den Teller – der Turm wächst Schicht für Schicht.', en: 'Place ingredients one by one – the tower grows layer by layer.' },
    module: [
      '#s#s#s#C#DD#',
      '#..........#',
      '#.@........#',
      '#...#CC#...#',
      '....#E##....',
      '#..........#',
      '#..........#',
      '#bkclt##P#T#',
    ],
    recipes: ['burger', 'cheeseburger', 'deluxe_burger'], bossRecipe: 'mega_burger', duration: 260, orderInterval: 19, patience: 80,
    stars: [320, 640, 950], chaos: ['blackout', 'quake', 'grease'], chaosEvery: 40, music: 'boss',
    rewards: { coins: 500, spoons: 3, unlock: ['outfit_tux', 'face_silly', 'deco_trophy'] },
  },
  {
    id: 'c3l1', chapter: 3, theme: 'dock', name: { de: 'Hafen-Sushi', en: 'Harbor Sushi' },
    desc: { de: 'Frischer Fisch vom Kutter: Nigiri und Fish & Chips.', en: 'Fresh fish off the boat: nigiri and fish & chips.' },
    tip: { de: 'Reis kocht im Topf. Fisch wird geschnitten – für die Fritteuse oder roh auf Reis.', en: 'Rice boils in a pot. Chop fish – for the fryer or raw on rice.' },
    module: [
      '##S#S#F#FDD#',
      '#..........#',
      '#.@........#',
      '#...#CC#...#',
      '....#E##....',
      '#..........#',
      '#..........#',
      '##rfp##P#T##',
    ],
    recipes: ['nigiri', 'fish_chips'], duration: 210, orderInterval: 18, patience: 85, stars: [260, 520, 780],
    chaos: ['mixup'], chaosEvery: 55,
    rewards: { coins: 220, unlock: ['outfit_kimono', 'hat_bandana', 'deco_fishtank'] },
  },
  {
    id: 'c3l2', chapter: 3, theme: 'dock', name: { de: 'Nudel-Nacht', en: 'Noodle Night' },
    desc: { de: 'Udon mit Ei und Zwiebeln, dazu Nigiri. Bestellungen aufnehmen und spülen!', en: 'Udon with egg and onions, plus nigiri. Take orders and do the dishes!' },
    tip: { de: 'Eier brätst du in der Pfanne, Nudeln kochen im Topf.', en: 'Fry eggs in the pan, boil noodles in the pot.' },
    module: [
      '#S#S#s#s$DD#',
      '#..........#',
      '#.@........#',
      '#..#C##C#..#',
      '............',
      '#..#E##W#..#',
      '#..........#',
      '#noerf#PR#T#',
    ],
    recipes: ['udon', 'nigiri'], duration: 220, orderInterval: 18, patience: 90, stars: [280, 560, 840],
    takeOrders: true, dishes: true, splitCrates: true, chaos: ['blackout', 'rush'], chaosEvery: 50,
    rewards: { coins: 240, unlock: ['recipe_udon', 'acc_headphones', 'deco_lanterns'] },
  },
  {
    id: 'c3l3', chapter: 3, theme: 'bakery', name: { de: 'Konditorei-Chaos', en: 'Bakery Bedlam' },
    desc: { de: 'Törtchen aus dem Ofen und Udon zum Mitnehmen. Das Lager spielt verrückt!', en: 'Cakes from the oven and udon to go. The storeroom is going crazy!' },
    tip: { de: 'Teig wird im Ofen zum Tortenboden. Sahne kommt direkt auf den Teller.', en: 'Dough bakes into a cake layer in the oven. Cream goes straight onto the plate.' },
    module: [
      '#O#O#S#s#DD#',
      '#..........#',
      '#.@........#',
      '#...#CC#...#',
      '....#E##....',
      '#..........#',
      '#..........#',
      '#dywnoe#P#T#',
    ],
    recipes: ['cake', 'udon'], duration: 220, orderInterval: 19, patience: 90, stars: [280, 560, 840],
    chaos: ['quake', 'mixup', 'slippery'], chaosEvery: 40,
    rewards: { coins: 260, unlock: ['recipe_cake', 'hat_beanie', 'deco_chandelier'] },
  },
  {
    id: 'c3boss', chapter: 3, theme: 'bakery', boss: true, name: { de: 'BOSS: Die Hochzeitstorte', en: 'BOSS: The Wedding Cake' },
    desc: { de: 'Die Hochzeit des Jahrhunderts! Drei Böden, doppelt Sahne, doppelt Erdbeeren – und jedes Chaos auf einmal.', en: 'The wedding of the century! Three layers, double cream, double strawberries – and every kind of chaos.' },
    tip: { de: 'Backe mehrere Böden gleichzeitig. Die Torte braucht drei!', en: 'Bake several layers at once. The cake needs three!' },
    module: [
      '#O#O#O#C#DD#',
      '#..........#',
      '#.@........#',
      '#..#C##W#..#',
      '............',
      '#..#E##R#..#',
      '#..........#',
      '##dyw##P#T##',
    ],
    recipes: ['cake'], bossRecipe: 'wedding_cake', duration: 260, orderInterval: 20, patience: 90, stars: [340, 680, 1000],
    dishes: true, chaos: ['quake', 'blackout', 'rush', 'slippery', 'grease'], chaosEvery: 35, music: 'boss',
    rewards: { coins: 800, spoons: 5, unlock: ['hat_crown', 'outfit_astronaut_free', 'deco_statue'] },
  },
];

// ---------------------------------------------------------------- fun mode
const SANDBOX = [
  '#C#S#S#s#s#F#OD#',
  '#..............#',
  '#.@............#',
  '#...#C####C#...#',
  '....#Eywe#T#....',
  '#..............#',
  '#..............#',
  '#tlomkbcpfrnd#P#',
];

export interface FunVariant { id: string; name: L10n; desc: L10n; icon: string; make: (recipes: string[], rand: () => number) => LevelDef }

const pick = <T,>(arr: T[], n: number, rand: () => number) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
};

export const FUN_VARIANTS: FunVariant[] = [
  {
    id: 'free', icon: 'pan', name: { de: 'Freies Kochen', en: 'Free Cooking' }, desc: { de: 'Kein Zeitdruck. Alle Stationen, alle freigeschalteten Rezepte.', en: 'No time pressure. Every station, every unlocked recipe.' },
    make: (recipes) => ({ id: 'fun_free', chapter: 0, theme: 'own', name: { de: 'Freies Kochen', en: 'Free Cooking' }, desc: { de: '', en: '' }, module: SANDBOX, recipes, duration: 0, orderInterval: 24, patience: 160, stars: [1e9, 1e9, 1e9], goal: 'endless', music: 'fun' }),
  },
  {
    id: 'time', icon: 'clock', name: { de: 'Zeit-Challenge', en: 'Time Challenge' }, desc: { de: '120 Sekunden. So viele Gerichte wie möglich!', en: '120 seconds. As many dishes as possible!' },
    make: (recipes, r) => ({ id: 'fun_time', chapter: 0, theme: 'own', name: { de: 'Zeit-Challenge', en: 'Time Challenge' }, desc: { de: '', en: '' }, module: SANDBOX, recipes: pick(recipes, 3, r), duration: 120, orderInterval: 9, patience: 50, maxOrders: 5, stars: [150, 320, 500], music: 'stress' }),
  },
  {
    id: 'chaos', icon: 'fire', name: { de: 'Chaos-Runde', en: 'Chaos Round' }, desc: { de: 'Alle 12 Sekunden ein neues Küchendesaster.', en: 'A new kitchen disaster every 12 seconds.' },
    make: (recipes, r) => ({ id: 'fun_chaos', chapter: 0, theme: 'own', name: { de: 'Chaos-Runde', en: 'Chaos Round' }, desc: { de: '', en: '' }, module: SANDBOX, recipes: pick(recipes, 3, r), duration: 180, orderInterval: 16, patience: 80, stars: [200, 400, 600], chaos: ['rush', 'slippery', 'blackout', 'quake', 'mixup', 'grease'], chaosEvery: 12, music: 'fun' }),
  },
  {
    id: 'random', icon: 'dice', name: { de: 'Zufallsrezepte', en: 'Random Recipes' }, desc: { de: 'Zufällige Küche, zufällige Rezepte, zufällige Bedingungen.', en: 'Random kitchen, random recipes, random conditions.' },
    make: (recipes, r) => {
      const base = LEVELS.filter((l) => !l.boss && l.module)[Math.floor(r() * 8)] ?? LEVELS[0];
      return { ...base, id: 'fun_random', chapter: 0, name: { de: 'Zufallsrezepte', en: 'Random Recipes' }, duration: 180, stars: [200, 400, 600], music: 'fun' };
    },
  },
  {
    id: 'mini_chop', icon: 'knife', name: { de: 'Mini: Schnippel-Sprint', en: 'Mini: Chop Sprint' }, desc: { de: '60 Sekunden schneiden, so schnell du kannst. Wische oder tippe!', en: '60 seconds of chopping as fast as you can. Swipe or tap!' },
    make: () => ({ id: 'mini_chop', chapter: 0, theme: 'own', name: { de: 'Schnippel-Sprint', en: 'Chop Sprint' }, desc: { de: '', en: '' },
      module: ['##DDDDDD##', '#........#', '#.@......#', '#..C##C..#', '#..C##C..#', '..........', '#tlocE#T##'],
      recipes: ['m_tomato', 'm_lettuce', 'm_onion', 'm_cheese'], duration: 60, orderInterval: 4, patience: 40, maxOrders: 6, stars: [150, 300, 450], music: 'fun' }),
  },
  {
    id: 'mini_throw', icon: 'throw', name: { de: 'Mini: Zielwurf', en: 'Mini: Target Toss' }, desc: { de: 'Wirf Zutaten über die Grube direkt ins Durchreiche-Fenster!', en: 'Throw ingredients across the pit straight into the serving hatch!' },
    make: () => ({ id: 'mini_throw', chapter: 0, theme: 'own', name: { de: 'Zielwurf', en: 'Target Toss' }, desc: { de: '', en: '' },
      module: ['##D#DD#D#D##', '#          #', '#..........#', '#.@........#', '#..........#', '............', '#..........#', '#tbft#E#tbf#'],
      recipes: ['t_tomato', 't_bun', 't_fish'], duration: 60, orderInterval: 3.5, patience: 30, maxOrders: 5, stars: [120, 260, 400], music: 'fun' }),
  },
  {
    id: 'mini_fire', icon: 'ext', name: { de: 'Mini: Feuerwehr-Training', en: 'Mini: Fire Drill' }, desc: { de: 'Überall brennt es. Lösche so viele Feuer wie möglich!', en: 'Fires everywhere. Put out as many as you can!' },
    make: () => ({ id: 'mini_fire', chapter: 0, theme: 'own', name: { de: 'Feuerwehr-Training', en: 'Fire Drill' }, desc: { de: '', en: '' },
      module: ['#S#S#s#s#F##', '#..........#', '#.@........#', '#..#C##O#..#', '#..#E##F#..#', '............', '#..........#', '##C#S#O#s#T#'],
      recipes: [], duration: 60, orderInterval: 999, patience: 10, stars: [150, 300, 450], goal: 'fires', music: 'stress' }),
  },
];

export interface CrazyMod { id: string; name: L10n; mods: Partial<ModifierSet> }
export const CRAZY_MODS: CrazyMod[] = [
  { id: 'moon', name: { de: 'Mond-Schwerkraft', en: 'Moon gravity' }, mods: { gravity: 0.35, moveMul: 0.9 } },
  { id: 'ice', name: { de: 'Spiegelglatt', en: 'Ice rink' }, mods: { friction: 0.12 } },
  { id: 'turbo', name: { de: 'Turbo-Herde', en: 'Turbo stoves' }, mods: { cookSpeed: 2, burnMul: 2 } },
  { id: 'mini', name: { de: 'Mini-Köche', en: 'Tiny chefs' }, mods: { scale: 0.65, moveMul: 1.25 } },
  { id: 'mirror', name: { de: 'Spiegelverkehrt', en: 'Mirrored controls' }, mods: { reverse: true } },
  { id: 'dark', name: { de: 'Dauer-Stromausfall', en: 'Permanent blackout' }, mods: { dark: true } },
];

export const DEFAULT_MODS: ModifierSet = {
  cookSpeed: 1, chopCount: 6, tipMul: 1, patienceMul: 1, fireSpreadMul: 1, moveMul: 1, friction: 1,
  reverse: false, burnMul: 1, gravity: 1, scale: 1, dark: false,
};

// ---------------------------------------------------------------- chaos events
export const CHAOS: Record<string, { name: L10n; desc: L10n; dur: number }> = {
  rush: { name: { de: 'RUSH HOUR!', en: 'RUSH HOUR!' }, desc: { de: 'Bestellungen im Akkord!', en: 'Orders are pouring in!' }, dur: 20 },
  slippery: { name: { de: 'GLATTEIS!', en: 'SLIPPERY FLOOR!' }, desc: { de: 'Jemand hat Öl verschüttet.', en: 'Someone spilled the oil.' }, dur: 18 },
  blackout: { name: { de: 'STROMAUSFALL!', en: 'BLACKOUT!' }, desc: { de: 'Wer hat das Licht ausgemacht?', en: 'Who turned off the lights?' }, dur: 14 },
  quake: { name: { de: 'ERDBEBEN!', en: 'EARTHQUAKE!' }, desc: { de: 'Festhalten! Alles fällt runter!', en: 'Hold on! Everything is falling!' }, dur: 3 },
  mixup: { name: { de: 'LIEFERCHAOS!', en: 'DELIVERY MIX-UP!' }, desc: { de: 'Die Kisten enthalten falsche Zutaten.', en: 'Crates contain the wrong ingredients.' }, dur: 16 },
  grease: { name: { de: 'FETTBRAND-GEFAHR!', en: 'GREASE FLARE!' }, desc: { de: 'Ein Herd wird plötzlich heiß!', en: 'A stove suddenly flares up!' }, dur: 2 },
};

// ---------------------------------------------------------------- cosmetics
export type ShopCat = 'hat' | 'hair' | 'face' | 'acc' | 'neck' | 'back' | 'outfit' | 'deco' | 'theme';
export interface ShopItem { id: string; cat: ShopCat; name: L10n; coins?: number; spoons?: number; free?: boolean; unlock?: 'level' | 'google' | 'boss' }

const item = (id: string, cat: ShopCat, de: string, en: string, price?: number | 'free' | 'boss' | 'google' | `s${number}`, unlock?: 'level'): ShopItem => {
  const it: ShopItem = { id, cat, name: { de, en } };
  if (price === 'free' || price === undefined) it.free = true;
  else if (price === 'boss' || price === 'google') it.unlock = price;
  else if (typeof price === 'string') it.spoons = Number(price.slice(1));
  else it.coins = price;
  if (unlock) it.unlock = unlock;
  return it;
};

export const SHOP: ShopItem[] = [
  // hats – the heart of the wardrobe
  item('hat_none', 'hat', 'Ohne', 'None'),
  item('hat_toque', 'hat', 'Kochmütze', 'Chef toque'),
  item('hat_tall', 'hat', 'Hohe Kochmütze', 'Tall toque'),
  item('hat_cap', 'hat', 'Basecap', 'Cap'),
  item('hat_capback', 'hat', 'Cap verkehrt', 'Backwards cap'),
  item('hat_beanie', 'hat', 'Bommelmütze', 'Bobble beanie'),
  item('hat_bandana', 'hat', 'Bandana', 'Bandana'),
  item('hat_beret', 'hat', 'Baskenmütze', 'Beret'),
  item('hat_bucket', 'hat', 'Fischerhut', 'Bucket hat'),
  item('hat_pot', 'hat', 'Kochtopf-Helm', 'Pot helmet'),
  item('hat_party', 'hat', 'Partyhut', 'Party hat'),
  item('hat_cone', 'hat', 'Leitkegel', 'Traffic cone', 120),
  item('hat_flower', 'hat', 'Blumen-Haarreif', 'Flower band', 140),
  item('hat_antenna', 'hat', 'Fühler', 'Antennae', 160),
  item('hat_fez', 'hat', 'Fes', 'Fez', 180),
  item('hat_santa', 'hat', 'Weihnachtsmütze', 'Santa hat', 200),
  item('hat_mushroom', 'hat', 'Pilzhut', 'Mushroom hat', 200),
  item('hat_tomato', 'hat', 'Tomatenhut', 'Tomato hat', 200),
  item('hat_hardhat', 'hat', 'Bauhelm', 'Hard hat', 200),
  item('hat_bunny', 'hat', 'Hasenohren', 'Bunny ears', 220),
  item('hat_cat', 'hat', 'Katzenohren', 'Cat ears', 220),
  item('hat_egg', 'hat', 'Eierschale', 'Egg shell', 240),
  item('hat_cowboy', 'hat', 'Cowboyhut', 'Cowboy hat', 250),
  item('hat_propeller', 'hat', 'Propellermütze', 'Propeller cap', 260),
  item('hat_devil', 'hat', 'Teufelshörner', 'Devil horns', 260),
  item('hat_grad', 'hat', 'Doktorhut', 'Graduation cap', 260),
  item('hat_frog', 'hat', 'Froschmütze', 'Frog hat', 280),
  item('hat_chick', 'hat', 'Küken-Mütze', 'Chick hat', 280),
  item('hat_tophat', 'hat', 'Zylinder', 'Top hat', 300),
  item('hat_sombrero', 'hat', 'Sombrero', 'Sombrero', 300),
  item('hat_burger', 'hat', 'Burgerhut', 'Burger hat', 320),
  item('hat_wizard', 'hat', 'Zauberhut', 'Wizard hat', 350),
  item('hat_pirate', 'hat', 'Piratenhut', 'Pirate hat', 350),
  item('hat_halo', 'hat', 'Heiligenschein', 'Halo', 's2'),
  item('hat_viking', 'hat', 'Wikingerhelm', 'Viking helmet', 's3'),
  item('hat_knight', 'hat', 'Ritterhelm', 'Knight helmet', 's3'),
  item('hat_astro', 'hat', 'Raumhelm', 'Space helmet', 's4'),
  item('hat_crown', 'hat', 'Krone', 'Crown', 'boss'),
  item('hat_star', 'hat', 'Sternenhaube', 'Star toque', 'google'),
  // hair
  item('hair_none', 'hair', 'Glatze', 'Bald'),
  item('hair_short', 'hair', 'Kurz', 'Short'),
  item('hair_ponytail', 'hair', 'Zopf', 'Ponytail'),
  item('hair_spiky', 'hair', 'Stachelig', 'Spiky'),
  item('hair_bun', 'hair', 'Dutt', 'Bun'),
  item('hair_pigtails', 'hair', 'Zöpfchen', 'Pigtails'),
  item('hair_curly', 'hair', 'Locken', 'Curly', 120, 'level'),
  item('hair_bob', 'hair', 'Bob', 'Bob', 140),
  item('hair_side', 'hair', 'Seitenscheitel', 'Side part', 140),
  item('hair_long', 'hair', 'Lang', 'Long', 180),
  item('hair_mohawk', 'hair', 'Irokese', 'Mohawk', 200, 'level'),
  item('hair_afro', 'hair', 'Afro', 'Afro', 220),
  // eyes
  item('face_happy', 'face', 'Fröhlich', 'Happy'),
  item('face_dots', 'face', 'Knopfaugen', 'Button eyes'),
  item('face_big', 'face', 'Kulleraugen', 'Big eyes'),
  item('face_closed', 'face', 'Lachaugen', 'Laughing eyes'),
  item('face_sleepy', 'face', 'Verschlafen', 'Sleepy', 100),
  item('face_focus', 'face', 'Entschlossen', 'Determined', 120),
  item('face_wink', 'face', 'Zwinkern', 'Wink', 150),
  item('face_heart', 'face', 'Verliebt', 'In love', 200),
  item('face_spiral', 'face', 'Schwindelig', 'Dizzy', 200),
  item('face_cyclops', 'face', 'Zyklop', 'Cyclops', 250),
  item('face_star', 'face', 'Sternenaugen', 'Star eyes', 's2'),
  item('face_silly', 'face', 'Albern', 'Silly', 'boss'),
  // face accessories
  item('acc_none', 'acc', 'Keins', 'None'),
  item('acc_glasses', 'acc', 'Brille', 'Glasses'),
  item('acc_mustache', 'acc', 'Schnurrbart', 'Mustache'),
  item('acc_clown', 'acc', 'Clownsnase', 'Clown nose', 80),
  item('acc_sunglasses', 'acc', 'Sonnenbrille', 'Sunglasses', 150, 'level'),
  item('acc_heartglasses', 'acc', 'Herzbrille', 'Heart glasses', 180),
  item('acc_eyepatch', 'acc', 'Augenklappe', 'Eye patch', 160),
  item('acc_beard', 'acc', 'Rauschebart', 'Big beard', 200),
  item('acc_goggles', 'acc', 'Taucherbrille', 'Goggles', 200),
  item('acc_mask', 'acc', 'Heldenmaske', 'Hero mask', 220),
  item('acc_headphones', 'acc', 'Kopfhörer', 'Headphones', 250, 'level'),
  item('acc_monocle', 'acc', 'Monokel', 'Monocle', 's2'),
  // neck
  item('neck_none', 'neck', 'Nichts', 'Nothing'),
  item('neck_bowtie', 'neck', 'Fliege', 'Bow tie', 100, 'level'),
  item('neck_tie', 'neck', 'Krawatte', 'Tie', 100),
  item('neck_scarf', 'neck', 'Schal', 'Scarf', 150),
  item('neck_bandana', 'neck', 'Halstuch', 'Neckerchief', 120),
  item('neck_lei', 'neck', 'Blumenkette', 'Flower lei', 180),
  item('neck_pearls', 'neck', 'Perlenkette', 'Pearl necklace', 220),
  item('neck_medal', 'neck', 'Goldmedaille', 'Gold medal', 's1'),
  // back
  item('back_none', 'back', 'Nichts', 'Nothing'),
  item('back_backpack', 'back', 'Rucksack', 'Backpack'),
  item('back_cape', 'back', 'Umhang', 'Cape', 200),
  item('back_spatula', 'back', 'Riesen-Pfannenwender', 'Giant spatula', 180),
  item('back_balloon', 'back', 'Luftballon', 'Balloon', 160),
  item('back_tail', 'back', 'Katzenschwanz', 'Cat tail', 160),
  item('back_shell', 'back', 'Schildkrötenpanzer', 'Turtle shell', 240),
  item('back_wings', 'back', 'Engelsflügel', 'Angel wings', 300),
  item('back_batwings', 'back', 'Fledermausflügel', 'Bat wings', 300),
  item('back_jetpack', 'back', 'Jetpack', 'Jetpack', 's3'),
  // outfits
  item('outfit_apron', 'outfit', 'Schürze', 'Apron'),
  item('outfit_chef', 'outfit', 'Kochjacke', 'Chef jacket'),
  item('outfit_tshirt', 'outfit', 'T-Shirt', 'T-shirt'),
  item('outfit_raincoat', 'outfit', 'Regenmantel', 'Raincoat', 180),
  item('outfit_hoodie', 'outfit', 'Hoodie', 'Hoodie', 200, 'level'),
  item('outfit_sailor', 'outfit', 'Matrosenanzug', 'Sailor suit', 220),
  item('outfit_overalls', 'outfit', 'Latzhose', 'Overalls', 250, 'level'),
  item('outfit_kimono', 'outfit', 'Kimono', 'Kimono', 300, 'level'),
  item('outfit_dino', 'outfit', 'Dino-Kostüm', 'Dino onesie', 400),
  item('outfit_hero', 'outfit', 'Superhelden-Anzug', 'Superhero suit', 's3'),
  item('outfit_astronaut', 'outfit', 'Astronaut', 'Astronaut', 's4', 'level'),
  item('outfit_tux', 'outfit', 'Smoking', 'Tuxedo', 'boss'),
  item('outfit_galaxy', 'outfit', 'Galaxie-Kittel', 'Galaxy coat', 'google'),
  // decorations
  { id: 'deco_plant', cat: 'deco', name: { de: 'Monstera', en: 'Monstera' }, coins: 120 },
  { id: 'deco_lamp', cat: 'deco', name: { de: 'Hängelampe', en: 'Pendant lamp' }, coins: 150 },
  { id: 'deco_banner', cat: 'deco', name: { de: 'Wimpelkette', en: 'Bunting' }, coins: 100 },
  { id: 'deco_jukebox', cat: 'deco', name: { de: 'Jukebox', en: 'Jukebox' }, coins: 400 },
  { id: 'deco_trophy', cat: 'deco', name: { de: 'Pokal', en: 'Trophy' }, unlock: 'boss' },
  { id: 'deco_fishtank', cat: 'deco', name: { de: 'Aquarium', en: 'Fish tank' }, coins: 350 },
  { id: 'deco_lanterns', cat: 'deco', name: { de: 'Papierlaternen', en: 'Paper lanterns' }, coins: 220 },
  { id: 'deco_chandelier', cat: 'deco', name: { de: 'Kronleuchter', en: 'Chandelier' }, coins: 600 },
  { id: 'deco_statue', cat: 'deco', name: { de: 'Goofy-Statue', en: 'Goofy statue' }, unlock: 'boss' },
  { id: 'deco_table', cat: 'deco', name: { de: 'Bistrotisch', en: 'Bistro table' }, coins: 90 },
  // kitchen themes
  { id: 'theme_bistro', cat: 'theme', name: { de: 'Bistro', en: 'Bistro' }, free: true },
  { id: 'theme_diner', cat: 'theme', name: { de: 'Diner', en: 'Diner' }, coins: 300 },
  { id: 'theme_dock', cat: 'theme', name: { de: 'Hafen', en: 'Harbor' }, coins: 350 },
  { id: 'theme_bakery', cat: 'theme', name: { de: 'Konditorei', en: 'Bakery' }, coins: 400 },
  { id: 'theme_night', cat: 'theme', name: { de: 'Mitternacht', en: 'Midnight' }, spoons: 3 },
];

export const SHOP_BY_ID: Record<string, ShopItem> = Object.fromEntries(SHOP.map((s) => [s.id, s]));

// level unlock aliases: some rewards give a free copy of a shop item
export function rewardToOwned(id: string): string | null {
  if (id.startsWith('recipe_')) return null;
  return id.replace(/_free$/, '');
}

export const PALETTE = ['#ffd2a6', '#f2b98c', '#d99a6c', '#a86b45', '#6e4529', '#ffe066', '#ff8fab', '#8ecae6', '#90e0a0', '#c3a6ff', '#ff7b54', '#ffffff', '#3d405b', '#e63946', '#2a9d8f', '#f4a261'];

export const DEFAULT_SKIN: Required<SkinConfig> = {
  body: '#ffd2a6', outfit: 'outfit_apron', outfitColor: '#e63946', hat: 'hat_toque', hair: 'hair_short', hairColor: '#6e4529', face: 'face_happy', accessory: 'acc_none',
  shape: 'chibi', size: 1, mouth: 'smile', brows: 'normal', nose: 'button', eyeColor: '#2b1d16', hatColor: '#ffffff', shoeColor: '#4a2f22',
  pattern: 'plain', neck: 'neck_none', back: 'back_none', gloves: false, cheeks: true, hatHair: 'tuck',
};

/** Free customisation options (no unlock needed). */
export const SKIN_OPTIONS = {
  shape: [
    { id: 'chibi', name: { de: 'Knuddel', en: 'Chibi' } }, { id: 'bean', name: { de: 'Bohne', en: 'Bean' } },
    { id: 'round', name: { de: 'Kugel', en: 'Ball' } }, { id: 'tall', name: { de: 'Lang', en: 'Tall' } }, { id: 'tiny', name: { de: 'Winzling', en: 'Tiny' } },
  ],
  mouth: [
    { id: 'smile', name: { de: 'Lächeln', en: 'Smile' } }, { id: 'grin', name: { de: 'Grinsen', en: 'Grin' } }, { id: 'open', name: { de: 'Offen', en: 'Open' } },
    { id: 'teeth', name: { de: 'Hasenzähne', en: 'Buck teeth' } }, { id: 'tongue', name: { de: 'Zunge', en: 'Tongue' } }, { id: 'cat', name: { de: 'Katzenmund', en: 'Cat mouth' } },
    { id: 'o', name: { de: 'Staunen', en: 'Gasp' } }, { id: 'flat', name: { de: 'Neutral', en: 'Neutral' } }, { id: 'frown', name: { de: 'Grummelig', en: 'Grumpy' } },
  ],
  brows: [
    { id: 'none', name: { de: 'Keine', en: 'None' } }, { id: 'normal', name: { de: 'Normal', en: 'Normal' } }, { id: 'thick', name: { de: 'Buschig', en: 'Bushy' } },
    { id: 'angry', name: { de: 'Böse', en: 'Angry' } }, { id: 'worried', name: { de: 'Besorgt', en: 'Worried' } }, { id: 'uni', name: { de: 'Monobraue', en: 'Unibrow' } },
  ],
  nose: [
    { id: 'none', name: { de: 'Keine', en: 'None' } }, { id: 'button', name: { de: 'Stupsnase', en: 'Button' } }, { id: 'round', name: { de: 'Knollennase', en: 'Bulb' } },
    { id: 'long', name: { de: 'Lange Nase', en: 'Long' } }, { id: 'pig', name: { de: 'Schweinchen', en: 'Piggy' } },
  ],
  pattern: [
    { id: 'plain', name: { de: 'Uni', en: 'Plain' } }, { id: 'stripes', name: { de: 'Streifen', en: 'Stripes' } }, { id: 'dots', name: { de: 'Punkte', en: 'Dots' } },
    { id: 'checker', name: { de: 'Karo', en: 'Checker' } }, { id: 'stars', name: { de: 'Sterne', en: 'Stars' } },
  ],
  hatHair: [
    { id: 'tuck', name: { de: 'Eingesteckt', en: 'Tucked in' } }, { id: 'show', name: { de: 'Schaut raus', en: 'Sticking out' } },
    { id: 'hide', name: { de: 'Versteckt', en: 'Hidden' } },
  ],
};

export function normalizeSkin(s: Partial<SkinConfig> | undefined): Required<SkinConfig> {
  return { ...DEFAULT_SKIN, ...(s ?? {}) } as Required<SkinConfig>;
}

export const PLAYER_COLORS = ['#e63946', '#2a9d8f', '#f4a261', '#7b5cff'];

// ---------------------------------------------------------------- upgrades
export interface UpgradeDef { id: string; name: L10n; desc: L10n; costs: number[] }
export const UPGRADES: UpgradeDef[] = [
  { id: 'stoves', name: { de: 'Turbo-Herde', en: 'Turbo stoves' }, desc: { de: '+10 % Kochgeschwindigkeit pro Stufe', en: '+10% cooking speed per level' }, costs: [300, 650, 1100] },
  { id: 'knives', name: { de: 'Scharfe Messer', en: 'Sharp knives' }, desc: { de: 'Ein Schnitt weniger pro Stufe', en: 'One chop fewer per level' }, costs: [250, 700] },
  { id: 'tips', name: { de: 'Trinkgeld-Glas', en: 'Tip jar' }, desc: { de: '+15 % Trinkgeld pro Stufe', en: '+15% tips per level' }, costs: [200, 500, 900] },
  { id: 'patience', name: { de: 'Gemütliche Stühle', en: 'Comfy chairs' }, desc: { de: 'Gäste warten 8 % länger pro Stufe', en: 'Guests wait 8% longer per level' }, costs: [250, 550, 950] },
  { id: 'fireproof', name: { de: 'Feuerfeste Fliesen', en: 'Fireproof tiles' }, desc: { de: 'Feuer breitet sich 25 % langsamer aus', en: 'Fire spreads 25% slower' }, costs: [300, 800] },
  { id: 'shoes', name: { de: 'Rutschfeste Schuhe', en: 'Grippy shoes' }, desc: { de: '+5 % Tempo und mehr Halt', en: '+5% speed and more grip' }, costs: [220, 600] },
];

export function upgradeMods(up: Record<string, number>): Partial<ModifierSet> {
  const l = (k: string) => up[k] ?? 0;
  return {
    cookSpeed: 1 + 0.1 * l('stoves'),
    chopCount: 6 - l('knives'),
    tipMul: 1 + 0.15 * l('tips'),
    patienceMul: 1 + 0.08 * l('patience'),
    fireSpreadMul: 1 - 0.25 * l('fireproof'),
    moveMul: 1 + 0.05 * l('shoes'),
    friction: 1 + 0.2 * l('shoes'),
  };
}

// ---------------------------------------------------------------- achievements
export interface AchievementDef { id: string; name: L10n; desc: L10n; reward: number }
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_serve', name: { de: 'Erster Gast', en: 'First Guest' }, desc: { de: 'Serviere dein erstes Gericht.', en: 'Serve your first dish.' }, reward: 50 },
  { id: 'serve_100', name: { de: 'Hundert Teller', en: 'Hundred Plates' }, desc: { de: 'Serviere 100 Gerichte.', en: 'Serve 100 dishes.' }, reward: 300 },
  { id: 'firefighter', name: { de: 'Feuerwehrkoch', en: 'Firefighter' }, desc: { de: 'Lösche 10 Feuer.', en: 'Put out 10 fires.' }, reward: 150 },
  { id: 'pyro', name: { de: 'Brandstifter', en: 'Pyromaniac' }, desc: { de: 'Lass 10 Gerichte verbrennen.', en: 'Burn 10 dishes.' }, reward: 50 },
  { id: 'three_stars', name: { de: 'Sternekoch', en: 'Star Chef' }, desc: { de: 'Hol 3 Sterne in einem Level.', en: 'Earn 3 stars in a level.' }, reward: 150 },
  { id: 'boss_1', name: { de: 'Bossbezwinger', en: 'Boss Slayer' }, desc: { de: 'Besiege einen Boss.', en: 'Defeat a boss.' }, reward: 200 },
  { id: 'boss_all', name: { de: 'Küchenlegende', en: 'Kitchen Legend' }, desc: { de: 'Besiege alle Bosse.', en: 'Defeat every boss.' }, reward: 800 },
  { id: 'combo_8', name: { de: 'Am Fließband', en: 'Assembly Line' }, desc: { de: 'Erreiche eine 8er-Combo.', en: 'Reach an 8x combo.' }, reward: 150 },
  { id: 'thrower', name: { de: 'Wurfprofi', en: 'Pitcher' }, desc: { de: 'Wirf 25 Zutaten.', en: 'Throw 25 ingredients.' }, reward: 100 },
  { id: 'chopper', name: { de: 'Schnippelkönig', en: 'Chop King' }, desc: { de: 'Schneide 300 Mal.', en: 'Chop 300 times.' }, reward: 200 },
  { id: 'social', name: { de: 'Küchenclique', en: 'Kitchen Crew' }, desc: { de: 'Füge einen Freund hinzu.', en: 'Add a friend.' }, reward: 100 },
  { id: 'mp_first', name: { de: 'Teamwork', en: 'Teamwork' }, desc: { de: 'Spiele eine Multiplayer-Runde.', en: 'Play a multiplayer round.' }, reward: 150 },
  { id: 'rich', name: { de: 'Goldene Pfanne', en: 'Golden Pan' }, desc: { de: 'Verdiene insgesamt 5000 Münzen.', en: 'Earn 5000 coins in total.' }, reward: 300 },
  { id: 'stylist', name: { de: 'Modeküche', en: 'Fashion Chef' }, desc: { de: 'Besitze 12 Kosmetik-Gegenstände.', en: 'Own 12 cosmetic items.' }, reward: 150 },
];

// ---------------------------------------------------------------- player card (profile)
/** Titles shown under the name; unlocked by level or by an achievement. */
export interface TitleDef { id: string; name: L10n; level?: number; ach?: string }
export const TITLES: TitleDef[] = [
  { id: 'rookie', name: { de: 'Küchenneuling', en: 'Kitchen Rookie' } },
  { id: 'potato', name: { de: 'Kartoffelschäler', en: 'Potato Peeler' }, level: 3 },
  { id: 'sous', name: { de: 'Sous-Chef', en: 'Sous Chef' }, level: 8 },
  { id: 'chef', name: { de: 'Chefkoch', en: 'Head Chef' }, level: 15 },
  { id: 'gourmet', name: { de: 'Gourmet-Gott', en: 'Gourmet God' }, level: 25 },
  { id: 'star', name: { de: 'Sternekoch', en: 'Star Chef' }, ach: 'three_stars' },
  { id: 'fire', name: { de: 'Feuerwehrkoch', en: 'Firefighter' }, ach: 'firefighter' },
  { id: 'pyro', name: { de: 'Brandstifter', en: 'Pyromaniac' }, ach: 'pyro' },
  { id: 'chop', name: { de: 'Schnippelkönig', en: 'Chop King' }, ach: 'chopper' },
  { id: 'pitch', name: { de: 'Wurfprofi', en: 'Pitcher' }, ach: 'thrower' },
  { id: 'team', name: { de: 'Teamplayer', en: 'Team Player' }, ach: 'mp_first' },
  { id: 'boss', name: { de: 'Bossbezwinger', en: 'Boss Slayer' }, ach: 'boss_1' },
  { id: 'legend', name: { de: 'Küchenlegende', en: 'Kitchen Legend' }, ach: 'boss_all' },
  { id: 'rich', name: { de: 'Goldene Pfanne', en: 'Golden Pan' }, ach: 'rich' },
  { id: 'style', name: { de: 'Modeküche', en: 'Fashion Chef' }, ach: 'stylist' },
];
export const titleUnlocked = (t: TitleDef, level: number, achievements: string[]) =>
  (t.level === undefined || level >= t.level) && (t.ach === undefined || achievements.includes(t.ach));
export const CARD_COLORS = ['#e8553e', '#f2a93b', '#3fae7a', '#4a90d9', '#9b5fc0', '#e86a9a', '#3d405b', '#a86b45'];
export const DEFAULT_CARD = { bio: '', title: 'rookie', role: 'all', status: 'open', badge: '', color: '#e8553e' } as const;
export const DEFAULT_PRIVACY = { invites: 'all', requests: true, showOnline: true, showStats: true } as const;
export const BIO_MAX = 90;

// ---------------------------------------------------------------- progression
export const xpForLevel = (level: number) => 250 + 150 * (level - 1);

export function addXp(level: number, xp: number, gained: number): { level: number; xp: number; ups: number } {
  let ups = 0;
  xp += gained;
  while (xp >= xpForLevel(level)) { xp -= xpForLevel(level); level++; ups++; }
  return { level, xp, ups };
}

export function starsFor(level: LevelDef, score: number, players: number): number {
  const f = 1 + 0.6 * (players - 1);
  let s = 0;
  for (const th of level.stars) if (score >= th * f) s++;
  return s;
}

export function restaurantLevel(stars: number, upgrades: Record<string, number>, deco: number): number {
  const up = Object.values(upgrades).reduce((a, b) => a + b, 0);
  return 1 + Math.floor((stars + up * 2 + deco) / 5);
}

export function levelUnlocked(levels: Record<string, { stars: number }>, idx: number): boolean {
  if (idx === 0) return true;
  const prev = LEVELS[idx - 1];
  return (levels[prev.id]?.stars ?? 0) >= 1;
}

export const DEFAULT_RECIPES = ['salad', 'tomato_soup', 'onion_soup', 'burger', 'fries', 'fish_chips', 'nigiri'];

export const STARTER_OWNED = SHOP.filter((s) => s.free).map((s) => s.id);

export const LOADING_TIPS: L10n[] = [
  { de: 'Halte die Aktionstaste am Topf gedrückt oder zeichne Kreise, um umzurühren.', en: 'Hold the action key at a pot or draw circles to stir.' },
  { de: 'Jeder Koch hat einen eigenen Feuerlöscher. Verlorene Löscher kehren nach 15 Sekunden zurück.', en: 'Every chef has their own extinguisher. Lost ones return after 15 seconds.' },
  { de: 'Mit Q wirfst du Zutaten – auch direkt in Töpfe oder auf Teller!', en: 'Press Q to throw ingredients – even straight into pots or onto plates!' },
  { de: 'Im Multiplayer hat jeder seine eigene Küche. Reicht euch Zutaten über die Theken!', en: 'In multiplayer everyone has their own kitchen. Pass ingredients over the counters!' },
  { de: 'Serviere mehrere Gerichte hintereinander, ohne eins zu verpassen, für einen Combo-Bonus.', en: 'Serve dishes back to back without missing one for a combo bonus.' },
  { de: 'Wische auf dem Touchscreen nach unten, um zu schneiden.', en: 'Swipe down on touch screens to chop.' },
  { de: 'Upgrades in deinem Restaurant machen die Story leichter.', en: 'Restaurant upgrades make story mode easier.' },
  { de: 'Gäste-Spielstände kannst du später mit einem Account verknüpfen.', en: 'You can link guest saves to an account later.' },
  { de: 'Pfannen schwenken: Schnipp nach oben oder drück die Aktionstaste an der Pfanne.', en: 'Toss pans: flick upward or press action at the pan.' },
];

export const CREDITS = [
  { what: 'Burnt Toast', author: 'charlie11459', url: 'https://sketchfab.com/3d-models/burnt-toast-aa97fb7b681c4bdab6c5ec92f6927600' },
  { what: 'Dotted Pan', author: 'KoteTheCat', url: 'https://sketchfab.com/3d-models/dotted-pan-4af5b7533cef44e599d00e7063d6de63' },
  { what: 'Frying Pan Ø28cm', author: 'Aullwen', url: 'https://sketchfab.com/3d-models/frying-pan-28cm-127e434667c54313b9a9300404f7f8bd' },
  { what: 'Kitchen props 001', author: 'stylo0', url: 'https://sketchfab.com/3d-models/kitchen-props-001-1130d0b35efc40efaf527e193e06decd' },
  { what: 'Low poly commercial deep fryer / dishwasher / oven / sink', author: 'christian (christiangadelha1)', url: 'https://sketchfab.com/christiangadelha1' },
  { what: 'Udon Meal', author: 'Wesai', url: 'https://sketchfab.com/3d-models/udon-meal-aeadafce557445df8d852109f2794f6a' },
];
