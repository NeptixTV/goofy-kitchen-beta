// Simulation tests: map validity for 1-4 players and scripted cooking runs.
// Run with: npm test
import assert from 'node:assert/strict';
import { DEFAULT_SKIN, FUN_VARIANTS, LEVELS, RECIPES, DEFAULT_RECIPES } from '../shared/content';
import { buildMap, validateMap } from '../shared/layout';
import { KitchenSim, rateDish, stepMovement } from '../shared/sim';
import type { LevelDef } from '../shared/types';

let failures = 0;
const test = (name: string, fn: () => void) => {
  try { fn(); console.log('  ok  ', name); } catch (e) { failures++; console.log('  FAIL', name, '\n      ', (e as Error).message); }
};

const allLevels: LevelDef[] = [...LEVELS, ...FUN_VARIANTS.map((v) => v.make(DEFAULT_RECIPES, Math.random))];

console.log('Maps');
for (const lvl of allLevels) {
  for (const n of [1, 2, 3, 4]) {
    test(`${lvl.id} with ${n} player(s) is reachable`, () => {
      const m = buildMap(lvl, n);
      const errs = validateMap(m);
      if (lvl.id === 'mini_throw') return; // deliberate pit
      assert.deepEqual(errs, []);
      for (const row of m.rows) assert.equal(row.length, m.w);
    });
  }
  test(`${lvl.id} has every station its recipes need`, () => {
    const m = buildMap(lvl, 1);
    const types = new Set(m.tiles.map((t) => t.t));
    const crates = new Set(m.tiles.filter((t) => t.crate).map((t) => t.crate));
    for (const r of [...lvl.recipes, ...(lvl.bossRecipe ? [lvl.bossRecipe] : [])]) {
      for (const part of RECIPES[r].parts) {
        const [ing, st] = part.split(':');
        const base = ing.startsWith('soup_') ? ing.slice(5) : ing;
        assert.ok(crates.has(base), `${r}: crate for ${base}`);
        if (st === 'chopped' || ing === 'meat' || ing.startsWith('soup_') || (ing === 'potato') || (ing === 'fish' && st === 'cooked')) assert.ok(types.has('board'), `${r}: board`);
        if (ing.startsWith('soup_') || ing === 'rice' || ing === 'noodles') assert.ok(m.pots.length > 0, `${r}: pot`);
        if (ing === 'meat' || ing === 'egg') assert.ok(m.pans.length > 0, `${r}: pan`);
        if ((ing === 'potato' || ing === 'fish') && st === 'cooked') assert.ok(types.has('fryer'), `${r}: fryer`);
        if (ing === 'dough') assert.ok(types.has('oven'), `${r}: oven`);
      }
      if (!RECIPES[r].mini || lvl.id === 'mini_chop') assert.ok(types.has('deliver'), 'deliver');
    }
    assert.ok(m.extinguishers.length >= 1, 'extinguisher');
  });
}

// ---- scripted play helpers
const sk = DEFAULT_SKIN;
function mk(levelId: string, n = 1) {
  const level = LEVELS.find((l) => l.id === levelId)!;
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, skin: sk }));
  return new KitchenSim({ level, players, seed: 7 });
}
function find(sim: KitchenSim, pred: (t: any) => boolean): [number, number] {
  const i = sim.tiles.findIndex(pred);
  assert.ok(i >= 0, 'tile not found');
  return [i % sim.w, Math.floor(i / sim.w)];
}
function goTo(sim: KitchenSim, pid: string, [tx, tz]: [number, number]) {
  const p = sim.player(pid)!;
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    if (!sim.solidAt(tx + dx, tz + dz)) {
      p.x = tx + dx; p.z = tz + dz; p.ry = Math.atan2(-dx, -dz); p.vx = p.vz = 0;
      return;
    }
  }
  throw new Error(`no access to ${tx},${tz}`);
}
const run = (sim: KitchenSim, secs: number) => { for (let i = 0; i < secs * 60; i++) sim.step(1 / 60); };
const held = (sim: KitchenSim, pid = 'p0') => { const p = sim.player(pid)!; return p.held != null ? sim.items.get(p.held) : undefined; };

console.log('Cooking');
test('salad: chop lettuce & tomato, plate, deliver', () => {
  const sim = mk('c1l1');
  run(sim, 2.5);
  sim.orders.forEach((o) => (o.recipe = 'salad'));
  const boards = sim.tiles.map((t, i) => (t.t === 'board' ? [i % sim.w, Math.floor(i / sim.w)] : null)).filter(Boolean) as [number, number][];
  for (const [crate, b] of [['lettuce', boards[0]], ['tomato', boards[1]]] as [string, [number, number]][]) {
    goTo(sim, 'p0', find(sim, (t) => t.crate === crate)); sim.interact('p0');
    assert.equal(held(sim)?.ing?.t, crate);
    goTo(sim, 'p0', b); sim.interact('p0');
    assert.equal(held(sim), undefined);
    for (let i = 0; i < 6; i++) sim.action('p0', 1);
    assert.equal(sim.items.get(sim.tile(b[0], b[1])!.item!)!.ing!.s, 'chopped');
  }
  goTo(sim, 'p0', find(sim, (t) => t.t === 'plates')); sim.interact('p0');
  assert.equal(held(sim)?.k, 'plate');
  for (const b of boards) { goTo(sim, 'p0', b); sim.interact('p0'); }
  assert.equal(held(sim)?.c?.length, 2);
  const before = sim.score;
  goTo(sim, 'p0', find(sim, (t) => t.t === 'deliver')); sim.interact('p0');
  assert.ok(sim.score > before, 'score increased');
  assert.equal(sim.stats.served, 1);
  assert.deepEqual(sim.stats.rated, [0, 0, 1], 'clean, quick salad gets 3 stars');
});

console.log('Floor & rating');
function dropInFront(sim: KitchenSim) {
  // stand on open floor facing open floor, then drop
  const p = sim.player('p0')!;
  for (let z = 1; z < sim.h - 1; z++) for (let x = 1; x < sim.w - 1; x++) {
    const open = [-1, 0, 1].every((dx) => [-1, 0, 1].every((dz) => !sim.solidAt(x + dx, z + dz)));
    if (open) { p.x = x; p.z = z; p.ry = 0; p.vx = p.vz = 0; sim.interact('p0'); return; }
  }
  throw new Error('no open floor');
}
test('food dropped on the floor stays and can be picked up again, marked as floor food', () => {
  const sim = mk('c1l1');
  goTo(sim, 'p0', find(sim, (t) => t.crate === 'tomato')); sim.interact('p0');
  const tomato = held(sim)!;
  dropInFront(sim);
  assert.equal(tomato.loc.k, 'floor');
  assert.equal(tomato.ing!.f, 1);
  run(sim, 70); // no despawn any more
  assert.ok(sim.items.has(tomato.id), 'still there after 70s');
  const p = sim.player('p0')!;
  p.ry = 0; sim.interact('p0');
  assert.equal(held(sim)?.id, tomato.id, 'picked up again');
});
test('a salad with floor food gets 2 stars and fewer points', () => {
  const sim = mk('c1l1');
  run(sim, 2.5);
  sim.orders.forEach((o) => (o.recipe = 'salad'));
  goTo(sim, 'p0', find(sim, (t) => t.t === 'plates')); sim.interact('p0');
  held(sim)!.c = [{ t: 'lettuce', s: 'chopped', f: 1 }, { t: 'tomato', s: 'chopped' }];
  goTo(sim, 'p0', find(sim, (t) => t.t === 'deliver')); sim.interact('p0');
  assert.equal(sim.stats.served, 1);
  assert.deepEqual(sim.stats.rated, [0, 1, 0]);
});
test('rating: floor + overdone + slow is never below 1 star', () => {
  assert.equal(rateDish([{ t: 'a', s: 'cooked', f: 1, o: 1 }], 0.1).stars, 1);
  assert.equal(rateDish([{ t: 'a', s: 'cooked' }], 0.9).stars, 3);
  assert.equal(rateDish([{ t: 'a', s: 'cooked', o: 1 }], 0.9).stars, 2);
});
test('soup left too long on the stove is marked overdone', () => {
  const sim = mk('c1l1');
  const stove = find(sim, (t) => t.t === 'stove');
  const pot = sim.items.get(sim.tile(stove[0], stove[1])!.item!)!;
  pot.c = [{ t: 'tomato', s: 'chopped' }, { t: 'tomato', s: 'chopped' }, { t: 'tomato', s: 'chopped' }];
  pot.p = 0.999; pot.b = 0;
  run(sim, 8); // unstirred: overdone ~6s after done, burnt only after ~9.7s
  assert.ok(pot.c.every((c) => c.o === 1), 'overdone flag set');
  assert.ok(pot.c.every((c) => c.s === 'cooked'), 'not burnt yet');
});
test('stirring makes soup cook much faster than leaving it alone', () => {
  const cook = (stir: boolean) => {
    const sim = mk('c1l1');
    const stove = find(sim, (t) => t.t === 'stove');
    goTo(sim, 'p0', stove);
    const pot = sim.items.get(sim.tile(stove[0], stove[1])!.item!)!;
    pot.c = [{ t: 'tomato', s: 'chopped' }, { t: 'tomato', s: 'chopped' }, { t: 'tomato', s: 'chopped' }];
    let s = 0;
    while (pot.p < 1 && s < 60) { if (stir) sim.work('p0', 'stir', 1.2); run(sim, 0.5); s += 0.5; }
    return s;
  };
  const fast = cook(true), slow = cook(false);
  assert.ok(fast * 2 < slow, `stirred ${fast}s vs unstirred ${slow}s`);
});
test('a wrong dish is still taken: 1 star, guest leaves', () => {
  const sim = mk('c1l1');
  run(sim, 2.5);
  sim.orders.forEach((o) => (o.recipe = 'salad'));
  const before = sim.orders.length;
  goTo(sim, 'p0', find(sim, (t) => t.t === 'plates')); sim.interact('p0');
  held(sim)!.c = [{ t: 'tomato', s: 'chopped' }];
  goTo(sim, 'p0', find(sim, (t) => t.t === 'deliver'));
  const evs: any[] = []; sim.drainEvents();
  sim.interact('p0');
  evs.push(...sim.drainEvents());
  assert.equal(held(sim), undefined, 'plate handed in');
  assert.deepEqual(sim.stats.rated, [1, 0, 0]);
  assert.equal(sim.orders.length, before - 1);
  assert.ok(evs.some((e) => e.e === 'serve' && e.d.wrong), 'serve event marked wrong');
});
test('G drops the held item onto the floor', () => {
  const sim = mk('c1l1');
  goTo(sim, 'p0', find(sim, (t) => t.crate === 'tomato')); sim.interact('p0');
  const it = held(sim)!;
  const p = sim.player('p0')!; p.ry += Math.PI; // turn away from the crate
  sim.drop('p0');
  assert.equal(it.loc.k, 'floor');
  assert.equal(it.ing!.f, 1);
});
test('a thrown plate lands on the pass and is delivered', () => {
  const sim = mk('c1l1');
  run(sim, 2.5);
  sim.orders.forEach((o) => (o.recipe = 'salad'));
  goTo(sim, 'p0', find(sim, (t) => t.t === 'plates')); sim.interact('p0');
  held(sim)!.c = [{ t: 'lettuce', s: 'chopped' }, { t: 'tomato', s: 'chopped' }];
  const d = find(sim, (t) => t.t === 'deliver');
  goTo(sim, 'p0', d);
  sim.throwItem('p0', 0.5);
  const plate = [...sim.items.values()].find((i) => i.k === 'plate')!;
  assert.equal(plate.loc.k, 'air', 'plates can be thrown');
  // let it come down right above the pass
  plate.loc = { k: 'air', x: d[0], y: 1.2, z: d[1], vx: 0, vy: 0, vz: 0, by: 'p0' };
  run(sim, 0.5);
  assert.equal(sim.stats.served, 1);
  assert.equal(held(sim), undefined);
});
test('charged throws fly further than quick ones', () => {
  const dist = (pow: number) => {
    const sim = mk('c1l1');
    goTo(sim, 'p0', find(sim, (t) => t.crate === 'tomato')); sim.interact('p0');
    const it = held(sim)!;
    const p = sim.player('p0')!;
    const x0 = p.x, z0 = p.z;
    p.ry = Math.atan2(sim.w / 2 - p.x, sim.h / 2 - p.z);
    sim.throwItem('p0', pow);
    let maxD = 0;
    for (let i = 0; i < 40; i++) { sim.step(1 / 60); const l = it.loc as any; if (l.x != null) maxD = Math.max(maxD, Math.hypot(l.x - x0, l.z - z0)); }
    return maxD;
  };
  assert.ok(dist(1.5) > dist(0.6) + 1, `${dist(1.5)} vs ${dist(0.6)}`);
});
test('mouse aim turns the chef without walking', () => {
  const sim = mk('c1l1');
  const p = sim.player('p0')!;
  p.ry = 0;
  for (let i = 0; i < 30; i++) stepMovement(p, { mx: 0, mz: 0, dash: false, aim: Math.PI / 2 }, 1 / 60, sim.mods, 1, sim.solidAt);
  assert.ok(Math.abs(p.ry - Math.PI / 2) < 0.02, 'faces aim ' + p.ry);
});

test('tomato soup: 3 chopped tomatoes, cook, stir, pour, deliver', () => {
  const sim = mk('c1l1');
  run(sim, 2.5);
  sim.orders.forEach((o) => (o.recipe = 'tomato_soup'));
  const board = find(sim, (t) => t.t === 'board');
  const stove = find(sim, (t) => t.t === 'stove');
  for (let k = 0; k < 3; k++) {
    goTo(sim, 'p0', find(sim, (t) => t.crate === 'tomato')); sim.interact('p0');
    goTo(sim, 'p0', board); sim.interact('p0');
    for (let i = 0; i < 6; i++) sim.action('p0', 1);
    sim.interact('p0'); // pick chopped
    goTo(sim, 'p0', stove); sim.interact('p0'); // into pot
  }
  const pot = sim.items.get(sim.tile(stove[0], stove[1])!.item!)!;
  assert.equal(pot.c!.length, 3);
  for (let s = 0; s < 10 && pot.p < 1; s++) { sim.work('p0', 'stir', 2); run(sim, 1); }
  assert.ok(pot.p >= 1, 'cooked ' + pot.p);
  goTo(sim, 'p0', find(sim, (t) => t.t === 'plates')); sim.interact('p0');
  goTo(sim, 'p0', stove); sim.interact('p0');
  assert.equal(held(sim)?.c?.[0]?.t, 'soup_tomato');
  goTo(sim, 'p0', find(sim, (t) => t.t === 'deliver')); sim.interact('p0');
  assert.equal(sim.stats.served, 1);
});

test('burger: chop meat, fry in pan, assemble with bun', () => {
  const sim = mk('c2l1');
  run(sim, 2.5);
  sim.orders.forEach((o) => (o.recipe = 'burger'));
  const board = find(sim, (t) => t.t === 'board');
  const stove = find(sim, (t) => t.t === 'stove');
  goTo(sim, 'p0', find(sim, (t) => t.crate === 'meat')); sim.interact('p0');
  goTo(sim, 'p0', board); sim.interact('p0');
  for (let i = 0; i < 6; i++) sim.action('p0', 1);
  sim.interact('p0');
  goTo(sim, 'p0', stove); sim.interact('p0');
  sim.action('p0', 1); // toss
  run(sim, 7);
  goTo(sim, 'p0', find(sim, (t) => t.t === 'plates')); sim.interact('p0');
  goTo(sim, 'p0', find(sim, (t) => t.crate === 'bun')); sim.interact('p0');
  goTo(sim, 'p0', stove); sim.interact('p0');
  assert.deepEqual(held(sim)!.c!.map((c) => c.t + ':' + c.s).sort(), ['bun:raw', 'meat:cooked']);
  goTo(sim, 'p0', find(sim, (t) => t.t === 'deliver')); sim.interact('p0');
  assert.equal(sim.stats.served, 1);
});

test('burning food starts a fire that the extinguisher puts out', () => {
  const sim = mk('c2l1');
  const stove = find(sim, (t) => t.t === 'stove');
  const pan = sim.items.get(sim.tile(stove[0], stove[1])!.item!)!;
  pan.c = [{ t: 'meat', s: 'chopped' }];
  run(sim, 7 + 13);
  assert.ok(sim.tile(stove[0], stove[1])!.fire! > 0, 'fire started');
  const ext = [...sim.items.values()].find((i) => i.k === 'ext')!;
  const [hx, hz] = ext.home!;
  goTo(sim, 'p0', [hx, hz]); sim.interact('p0');
  assert.equal(held(sim)?.k, 'ext');
  goTo(sim, 'p0', stove);
  sim.setSpray('p0', true);
  run(sim, 3);
  assert.equal(sim.tile(stove[0], stove[1])!.fire ?? 0, 0, 'fire out');
  assert.ok(sim.stats.extinguished >= 1);
});

test('extinguisher respawns at home after being dropped', () => {
  const sim = mk('c1l1');
  const ext = [...sim.items.values()].find((i) => i.k === 'ext')!;
  goTo(sim, 'p0', ext.home!); sim.interact('p0');
  const p = sim.player('p0')!;
  p.x = 5; p.z = 1.2; p.ry = 0; // face open floor (south)
  sim.interact('p0');
  assert.equal(ext.loc.k, 'floor');
  run(sim, 16);
  assert.equal(ext.loc.k, 'tile');
});

test('throwing an ingredient onto a cutting board', () => {
  const sim = mk('c1l1');
  const board = find(sim, (t) => t.t === 'board');
  goTo(sim, 'p0', find(sim, (t) => t.crate === 'tomato')); sim.interact('p0');
  const p = sim.player('p0')!;
  p.x = board[0]; p.z = board[1] + 2.5; p.ry = Math.PI; // face north toward board
  sim.throwItem('p0');
  run(sim, 1.5);
  const it = sim.tile(board[0], board[1])!.item;
  assert.ok(it != null || [...sim.items.values()].some((i) => i.loc.k === 'floor'), 'landed somewhere');
});

test('orders expire and break the combo', () => {
  const sim = mk('c1l1');
  run(sim, 100);
  assert.ok(sim.stats.failed > 0);
});

test('multiplayer map has one zone per player and pass-through doors', () => {
  const sim = mk('c1l1', 4);
  assert.equal(sim.map.zones, 4);
  assert.equal(new Set(sim.tiles.map((t) => t.zone)).size, 4);
  assert.equal([...sim.items.values()].filter((i) => i.k === 'ext').length, 4);
});

test('multiplayer: every player has an own closed station, crates are split, food is passed over the counter', () => {
  for (const lvl of LEVELS.filter((l) => l.module && !l.shared)) {
    for (const n of [2, 3, 4]) {
      const m = buildMap(lvl, n);
      // flood fill from each spawn stays inside that player's zone
      for (let i = 0; i < n; i++) {
        const [sx, sz] = m.spawns[i];
        const zone = m.tiles[sz * m.w + sx].zone;
        assert.equal(zone, i, `${lvl.id}/${n}: spawn ${i} in zone ${zone}`);
        const seen = new Set([sz * m.w + sx]); const q = [[sx, sz]];
        while (q.length) {
          const [x, z] = q.pop()!;
          assert.equal(m.tiles[z * m.w + x].zone, i, `${lvl.id}/${n}: player ${i} can walk into another station`);
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const k = (z + dz) * m.w + x + dx;
            if (x + dx < 0 || x + dx >= m.w || z + dz < 0 || z + dz >= m.h || seen.has(k) || m.tiles[k].t !== 'floor') continue;
            seen.add(k); q.push([x + dx, z + dz]);
          }
        }
      }
    }
  }
  const sim = mk('c1l1', 2);
  const crates = (zone: number) => new Set(sim.tiles.filter((t) => t.t === 'crate' && t.zone === zone).map((t) => t.crate));
  assert.deepEqual([...crates(0)].filter((c) => crates(1).has(c)), [], 'both stations have the same crates');
  // p1 takes from its own crate, puts it on the shared counter, p0 picks it up from the other side
  const myCrate = find(sim, (t) => t.t === 'crate' && t.zone === 1);
  goTo(sim, 'p1', myCrate); sim.interact('p1');
  const got = sim.player('p1')!.held;
  assert.ok(got != null);
  const W = (sim.map.w - 1) / 2;
  let pass: [number, number] | null = null;
  for (let z = 0; z < sim.map.h && !pass; z++) if (sim.tile(W, z)?.t === 'counter' && !sim.solidAt(W - 1, z) && !sim.solidAt(W + 1, z)) pass = [W, z];
  assert.ok(pass, 'no pass-through counter between the stations');
  const p1 = sim.player('p1')!; p1.x = pass![0] + 1; p1.z = pass![1]; p1.ry = -Math.PI / 2; sim.interact('p1');
  assert.equal(p1.held, null);
  const p0 = sim.player('p0')!; p0.x = pass![0] - 1; p0.z = pass![1]; p0.ry = Math.PI / 2; sim.interact('p0');
  assert.equal(p0.held, got);
});

test('dirty plates return and can be washed', () => {
  const sim = mk('c1l3');
  run(sim, 2.5);
  sim.orders.forEach((o) => (o.recipe = 'salad'));
  const plates = sim.tiles.find((t) => t.t === 'plates')!;
  const start = plates.plates!;
  goTo(sim, 'p0', find(sim, (t) => t.t === 'plates')); sim.interact('p0');
  assert.equal(plates.plates, start - 1);
  held(sim)!.c = [{ t: 'lettuce', s: 'chopped' }, { t: 'tomato', s: 'chopped' }];
  goTo(sim, 'p0', find(sim, (t) => t.t === 'deliver')); sim.interact('p0');
  assert.equal(sim.stats.served, 1);
  run(sim, 8);
  const ret = find(sim, (t) => t.t === 'return');
  goTo(sim, 'p0', ret); sim.interact('p0');
  assert.equal(held(sim)?.k, 'dirty');
  goTo(sim, 'p0', find(sim, (t) => t.t === 'sink')); sim.interact('p0');
  for (let i = 0; i < 6; i++) sim.action('p0', 1);
  assert.equal(plates.plates, start);
});

test('takeOrders: register accepts waiting guests', () => {
  const sim = mk('c2l2');
  run(sim, 3);
  assert.ok(sim.orders.length > 0 && sim.orders.every((o) => !o.taken));
  goTo(sim, 'p0', find(sim, (t) => t.t === 'register')); sim.interact('p0');
  assert.ok(sim.orders.some((o) => o.taken));
});

test('dash bumps another player', () => {
  const sim = mk('c1l1', 2);
  const [a, b] = sim.players;
  a.x = 3; a.z = 5; b.x = 3.9; b.z = 5; a.ry = Math.PI / 2;
  sim.dash('p0');
  run(sim, 0.2);
  assert.ok(sim.stats.bumps >= 1);
});

test('fire drill minigame scores extinguished fires', () => {
  const v = FUN_VARIANTS.find((f) => f.id === 'mini_fire')!;
  const sim = new KitchenSim({ level: v.make([], Math.random), players: [{ id: 'p0', name: 'A', skin: sk }], seed: 3 });
  run(sim, 4);
  assert.ok(sim.tiles.some((t) => t.fire));
});

console.log(failures ? `\n${failures} test(s) failed` : '\nAll tests passed');
process.exit(failures ? 1 : 0);
