'use strict';
// PS_ROOT=/path/to/pokemon-showdown node anticipation/check-public.cjs [forecast.json [train.jsonl]]
// Run this with and without FULL_CALC=1 to exercise the cached and uncached paths.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { teams, observation, fmt, toSet } = require('../selfplay/sim.cjs');
const { Battle } = require(process.env.PS_ROOT || 'pokemon-showdown');
require('../web/forecast.js');
const F = TurnForecast;
const model = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : null;
const mc = TurnRL.validate(require('../selfplay/results/TurnCoach-MD-SelfPlay-v1.json'));
const own = teams.C06,
  other = teams.C01;
const preview = other.sets.map((s) => s.species);
if (model) {
  assert(Array.isArray(model.theta) && model.theta.length === 6, 'Supply the selected forecast model');
  global.TURN_FORECAST = model;
}

function inspect(ctx) {
  const ranked = Coach.rank(ctx);
  const f = F.extract(ranked, ctx);
  assert(f && f.complete && ranked.actions.length > 0);
  assert(f.x.every(Number.isFinite) && f.z.every((v) => v.every(Number.isFinite)));
  const base = TurnRL.apply(ranked, ctx, mc, 100);
  const adjusted = model ? F.adjust(base, F.prepare(base, ctx, f, model), model.theta) : null;
  if (model) {
    const { p, pivot, attack, status, targets } = adjusted.forecast;
    assert([p, pivot, attack, status].every((x) => x >= 0 && x <= 1));
    assert(Math.abs(p + pivot + attack + status - 1) < 1e-12);
    if (targets.length) {
      assert(targets.every((t) => t.prob >= 0 && t.prob <= 1));
      assert(Math.abs(targets.reduce((n, t) => n + t.prob, 0) - 1) < 1e-12);
    } else assert.equal(p, 0);
    assert.deepEqual(F.apply(base, ctx, false).actions, base.actions);
    assert.deepEqual(F.apply(base, ctx, true), adjusted, 'Simulator and application disagree');
  }
  // Snapshot even when an implementation reuses a mutable cache entry.
  return structuredClone({ f, base, adjusted });
}

// Force the simulator to select each pair of reserves while holding the lead,
// public team preview, and perceptible events fixed. Both sides are checked.
let actual = 0,
  extras = 0;
let reference = null;
for (const pos of [0, 1])
  for (let j = 2; j <= 5; j++)
    for (let k = j + 1; k <= 6; k++) {
      const b = new Battle({ formatid: fmt, seed: [195, 85, 224, 999], send: () => {} });
      try {
        const p = [pos ? other : own, pos ? own : other];
        p.forEach((t, i) =>
          b.setPlayer(i === 0 ? 'p1' : 'p2', { name: 'side' + i, team: t.sets.map(toSet) }),
        );
        const pick = 'team 1' + j + k;
        b.makeChoices(...(pos ? [pick, 'team 123'] : ['team 123', pick]));
        const s = b.sides[pos],
          enemy = s.foe;
        assert.equal(s.requestState, 'move');
        assert.deepEqual(
          enemy.pokemon.map((e) => e.species.name),
          [preview[0], preview[j - 1], preview[k - 1]],
        );
        const state = () => ({ ...observation(s), preview, seen: {} });
        const before = inspect(state());
        reference ??= before;
        assert.deepEqual(before, reference);
        assert.equal(before.f.targets.length, 5);
        assert.equal(before.f.z.length, 5);
        assert.deepEqual(inspect({ ...state(), preview: preview.slice().reverse() }), before);

        if (!actual) {
          for (const hidden of other.sets.slice(1)) {
            const heard = { species: hidden.species, hpPercent: 33 };
            const seen = (mon) => ({ [mon.species]: mon });
            const first = inspect({ ...state(), seen: seen(heard) });
            assert.deepEqual(inspect({ ...state(), seen: seen({ ...hidden, ...heard }) }), first);
            // Verify that the public observation is actually used.
            assert.notDeepEqual(first.f.z, before.f.z);
            extras++;
          }
          assert.notDeepEqual(
            inspect({ ...state(), foe: { ...state().foe, hpPercent: 5 } }).f.x,
            before.f.x,
          );
          if (model) {
            const partial = F.apply(before.base, { ...state(), preview: [] }, true);
            assert(!partial.forecast.enabled);
            assert.deepEqual(partial.actions, before.base.actions);
            const seen = Object.fromEntries(
              preview.slice(1, 3).map((species) => [species, { species, hpPercent: 0 }]),
            );
            const last = inspect({ ...state(), seen });
            assert.equal(last.adjusted.forecast.p, 0);
            assert.equal(last.adjusted.forecast.targets.length, 0);
          }
        }

        for (const command of ['move 1', 'switch 2', 'switch 3']) {
          assert(enemy.choose(command));
          assert.equal(enemy.choice.actions[0].choice, command.split(' ')[0]);
          assert.deepEqual(inspect(state()), before);
          enemy.clearChoice();
        }
        // Change private fields only, without advancing the turn or triggering
        // messages. Never use these deliberately altered states for simulated play.
        const active = enemy.active[0];
        active.item = 'leftovers';
        active.ability = 'sandveil';
        active.set.item = 'Leftovers';
        active.set.ability = 'Sand Veil';
        active.set.moves = ['rocktomb'];
        active.set.evs = { atk: 1, hp: 4 };
        active.set.nature = 'Calm';
        active.trapped = true;
        enemy.pokemon[1].hp = 0;
        enemy.pokemon[2].hp = 4;
        assert.deepEqual(inspect(state()), before);
        actual++;
      } finally {
        b.destroy();
      }
    }

function roster(current, seen, preview = []) {
  return F.roster({
    foe: { species: current },
    preview,
    seen: Object.fromEntries(seen.map(([species, hpPercent]) => [species, { species, hpPercent }])),
  });
}
const cases = [
  [
    'Garchomp',
    [
      ['Swampert', 80],
      ['Swampert-Mega', 55],
    ],
    1,
    ['Swampert-Mega'],
  ],
  ['Swampert-Mega', [['Swampert', 90]], 0, []],
  ['Aegislash-Shield', [['Aegislash-Blade', 40]], 0, []],
  [
    'Aegislash-Shield',
    [
      ['Aegislash-Blade', 60],
      ['Swampert', 50],
      ['Pelipper', 15],
    ],
    2,
    ['Pelipper', 'Swampert'],
  ],
  [
    'Pelipper',
    [
      ['Garchomp', 0],
      ['Swampert', 80],
    ],
    2,
    ['Swampert'],
  ],
  [
    'Pelipper',
    [
      ['Garchomp', 0],
      ['Swampert', 0],
    ],
    2,
    [],
  ],
];
for (const [current, seen, count, want] of cases) {
  const r = roster(current, seen);
  assert(r.consistent);
  assert.equal(r.past, count);
  assert.equal(r.complete, count === 2);
  assert.deepEqual(r.targets.map((k) => k.species).sort(), want);
}
assert(!roster('Pelipper', [], preview).consistent);
assert(!roster('Garchomp', [['Pelipper', 80]], preview).consistent);
assert(
  !roster(
    'Garchomp',
    preview.slice(1, 4).map((n) => [n, 90]),
    preview,
  ).consistent,
);
assert(!roster('Garchomp', [], preview.slice(0, 5)).complete);
const last = roster(
  'Garchomp',
  [
    [preview[1], 0],
    [preview[2], 64],
  ],
  preview,
);
assert(last.complete && last.fainted === 1);
assert.deepEqual(
  last.targets.map((t) => t.species),
  [preview[2]],
);
// Check Showdown's action labels *before* resolution. A U-turn and the
// follow-up replacement belong to one move, not a voluntary trainer switch.
const game = new Battle({ formatid: fmt, seed: [195, 85, 224, 999], send: () => {} });
try {
  game.setPlayer('p1', { name: 'A', team: own.sets.map(toSet) });
  game.setPlayer('p2', { name: 'B', team: other.sets.map(toSet) });
  game.makeChoices('team 123', 'team 123');
  assert(game.p1.choose('move 3') && game.p2.choose('move 4'));
  const attack = game.p1.choice.actions[0];
  assert.equal(attack.choice, 'move');
  assert.equal(attack.moveid, 'uturn');
  assert(F.pivot.has('U-turn'));
  game.commitChoices();
  assert.equal(game.p1.requestState, 'switch');
  assert.equal(game.p2.requestState, '');
  assert(game.p1.active[0].hp > 0 && game.p1.choose('switch 2'));
  assert.equal(game.p1.choice.actions[0].choice, 'instaswitch');
  game.commitChoices();
  assert(game.sides.every((s) => s.requestState === 'move'));
  assert(game.p1.choose('switch 3') && game.p2.choose('switch 2'));
  assert(game.sides.every((s) => s.choice.actions[0].choice === 'switch'));
  assert.deepEqual(
    game.sides.map((s) => s.choice.actions[0].target.species.name),
    [own.sets[2].species, other.sets[1].species],
  );
} finally {
  game.destroy();
}
console.log(
  'Public inputs OK:',
  actual,
  'lineups,',
  extras,
  'bench sets,',
  cases.length + 5,
  'roster checks,',
  model ? 'features and final ranking' : 'features and MC48',
);

// The two observations from a simultaneous turn have reversed public HP
// and typing. Their bench and remaining-HP estimates need not coincide.
if (process.argv[3]) {
  const turns = new Map(),
    games = new Set();
  const labels = [0, 0, 0, 0];
  let unseen = 0;
  for (const line of fs.readFileSync(process.argv[3], 'utf8').trim().split('\n')) {
    const r = JSON.parse(line);
    assert.deepEqual(Object.keys(r).sort(), ['id', 'idx', 'x', 'y', 'z']);
    const { id, x, y, z, idx } = r;
    const [t, o, seed, side, turn] = id;
    assert(id.length === 5 && t !== o && [t, o].every((k) => k.startsWith('C') && teams[k]));
    assert(Number.isInteger(seed) && seed >= 120000 && seed < 121000);
    assert((side === 0 || side === 1) && Number.isInteger(turn) && turn >= 1 && turn <= 60);
    const game = [t, o, seed].join('/');
    games.add(game);
    const key = game + '/' + turn;
    assert(x.length === model.width && x.every(Number.isFinite));
    const hp = [x[12], x[13], x[16], x[17]];
    if (!turns.has(key)) turns.set(key, { side, hp });
    else {
      assert.deepEqual(turns.get(key), { side: 1 - side, hp: [x[13], x[12], x[17], x[16]] });
      turns.set(key, null);
    }
    const fainted = x[14],
      past = x[15];
    assert([0, 1, 2].includes(fainted) && [0, 1, 2].includes(past) && fainted <= past);
    assert([0, 1, 2, 3].includes(y));
    labels[y]++;
    if (y !== 1) {
      assert(idx === -1 && z.length === 0);
      continue;
    }
    // With fewer than three species revealed, every unseen preview member
    // remains possible. After all three appear, only live reserves remain.
    assert.equal(z.length, (past === 2 ? 2 : 5) - fainted);
    assert(Number.isInteger(idx) && idx >= 0 && idx < z.length);
    assert.equal(z.filter((v) => v[5] === 1).length, past - fainted);
    for (const v of z) {
      assert(v.length === model.target.length && v.every(Number.isFinite));
      assert((v[5] === 1 || v[5] === 0) && v[6] > 0 && v[6] <= 100);
      if (v[5] === 0) assert(v[6] === 100 && v[7] === 0);
    }
    if (z[idx][5] === 0) unseen++;
  }
  assert([...turns.values()].every((v) => v === null));
  assert.equal(turns.size * 2, model.samples);
  assert.deepEqual(labels, model.counts);
  console.log(
    'Training data OK:',
    games.size,
    'games,',
    turns.size,
    'paired turns,',
    labels[1],
    'direct switches,',
    unseen,
    'previously unseen destinations.',
  );
}
