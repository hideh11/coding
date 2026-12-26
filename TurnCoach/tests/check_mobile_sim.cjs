'use strict';
// node tests/check_mobile_sim.cjs
// Optional PS_ROOT=/tmp/ps compares unadjusted games to the original CLI simulator.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = (file) => fs.readFileSync(path.join(__dirname, '../web', file), 'utf8');
const ctx = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
vm.runInContext('self=window=globalThis;', ctx);
for (const name of [
  'data',
  'engine.bundle',
  'prior',
  'coach',
  'replacement',
  'rl',
  'base-policy',
  'forecast-data',
  'forecast',
  'device-fit',
  'sim-runtime',
  'play-local',
  'licenses',
])
  vm.runInContext(read(name + '.js'), ctx, { filename: name + '.js' });
ctx.BattleEngine.setData(ctx.CHAMPIONS_DATA);
const clone = (value) => JSON.parse(JSON.stringify(value));
const { teams, mon, Dex } = ctx.LocalPS;
const { game, checkParty } = ctx.LocalPlay;
const policy = ctx.TurnRL.validate(ctx.SP_DATA.model);
const runtime = read('sim-runtime.js');
const license = runtime.split('*/')[0].split('\n').slice(1).join('\n').trim();
assert.match(license, /Guangcong Luo/);
assert.ok(ctx.NOTICES.includes(license), 'The app must display the simulator license');
assert.doesNotMatch(runtime, /Dynamic require|\brequire\(|\bfetch\(|\beval\(|__dirname/);
assert.equal(teams.length, 22);
assert.deepEqual(clone(teams), require('../selfplay/teams.json'));
for (const t of teams) assert.deepEqual(clone(checkParty(t.sets)), clone(t.sets));
assert.deepEqual(
  Array.from(Dex.formats.all(), (x) => x.id),
  ['gen9championsbssregmd'],
);
assert.throws(() => game({ seed: -1.5 }));
assert.throws(() => game({ seed: 1, epsilon: 1.01 }));
assert.throws(() => checkParty([]));
for (const change of [
  (t) => {
    t[1] = t[0];
  },
  (t) => {
    t[0].item = t[1].item;
  },
  (t) => {
    t[0].item = 'invalid';
  },
  (t) => {
    t[0].ability = 'invalid';
  },
  (t) => {
    t[0].species = 'Venusaur-Mega';
  },
  (t) => {
    t[0].species = 'Aegislash-Blade';
  },
  (t) => {
    t[0].moves = ['invalid'];
  },
  (t) => {
    t[0].moves.pop();
    t[0].moves.push(t[0].moves[0]);
  },
  (t) => {
    t[0].points = { atk: 33 };
  },
  (t) => {
    t[0].points = { spe: 32, hp: 32, atk: 3 };
  },
  (t) => {
    t[0].points = { unknown: 1 };
  },
]) {
  const t = clone(teams[0].sets);
  change(t);
  assert.throws(() => checkParty(t));
}
// Illusion hides the user's real species as well as item, ability and moves.
const displayed = mon(
  {
    species: { id: 'zoroark' },
    set: { species: 'Zoroark' },
    hp: 37,
    maxhp: 73,
    boosts: { atk: 2 },
    status: 'par',
    moves: ['trick'],
    item: 'sitrusberry',
    ability: 'illusion',
    illusion: { species: { id: 'garchomp' }, set: { species: 'Garchomp' } },
  },
  false,
);
assert.deepEqual(clone(displayed), {
  species: 'Garchomp',
  hpPercent: 51,
  boosts: { atk: 2 },
  status: 'par',
  moves: [],
  item: '',
  ability: '',
});

function verify(r) {
  assert.ok(['W', 'L', 'D'].includes(r.outcome));
  assert.ok(r.turns >= 1 && r.turns <= 61);
  assert.ok([0, 1].includes(r.cap));
  assert.equal(r.sides.length, 2);
  assert.equal(r.sides[0].reward + r.sides[1].reward, 0);
  assert.equal(r.sides[0].reward, { W: 1, L: -1, D: 0 }[r.outcome]);
  assert.equal(r.fallback, r.sides[0].fallback + r.sides[1].fallback);
  for (const s of r.sides) {
    assert.ok(s.history.length > 0);
    for (const a of s.history) {
      assert.equal(a.x.length, 16);
      assert.ok(a.x.every((x) => Number.isFinite(x) && x >= 0 && x <= 1));
    }
  }
  assert.ok(r.predictions.length > 0 && r.predictions.length <= r.turns * 2);
  for (const { p, y, index, probs } of r.predictions) {
    assert.ok(p >= 0 && p <= 1 && (y === 0 || y === 1));
    if (!probs.length) {
      assert.equal(p, 0);
      assert.equal(y, 0);
    } else {
      assert.ok(probs.every((x) => x >= 0 && x <= 1));
      assert.ok(Math.abs(probs.reduce((a, b) => a + b, 0) - 1) < 1e-9);
    }
    assert.ok(y ? index >= 0 && index < probs.length : index === -1);
  }
  return r;
}
const first = verify(game({ seed: 0, policy }));
assert.equal(first.predictions.length, first.turns * 2); // Forced replacement prompts are excluded.
assert.ok(first.predictions.some((r) => r.y));
assert.deepEqual(clone(game({ seed: 0, policy })), clone(first));
const party = clone(teams[0].sets);
party[0].hpPercent = 0;
party[2].selected = false;
party[3].boosts = { atk: 4 };
assert.deepEqual(clone(checkParty(party)), clone(teams[0].sets));
const own = verify(game({ seed: 0, policy, party }));
assert.equal(own.t, 'own');
assert.ok(own.predictions.some((p) => !p.probs.length));
assert.ok(own.predictions.some((p) => p.y === 0 && p.probs.length));
const altered = clone(ctx.TURN_FORECAST);
altered.switch.bias += 2;
altered.target = altered.target.map(() => 0);
const calibrated = verify(game({ seed: 0, policy, forecast: altered }));
for (let i = 0; i < 2; ++i) {
  assert.equal(calibrated.predictions[i].p, first.predictions[i].p);
  assert.deepEqual(calibrated.predictions[i].probs, first.predictions[i].probs);
}
const greedy = verify(game({ seed: 4, policy, forecast: false, otherPolicy: policy, epsilon: 0 }));
if (process.env.PS_ROOT) {
  process.env.FULL_CALC = '1';
  const { simulate } = require('../selfplay/sim.cjs');
  const old = simulate({
    t: greedy.t,
    o: greedy.o,
    seed: 4,
    model: policy,
    strength: 100,
    record: true,
  });
  for (const k of ['pick', 'opick', 'outcome', 'turns', 'cap', 'fallback'])
    assert.equal(greedy[k], old[k], k);
  for (const i of [0, 1])
    assert.deepEqual(
      clone(greedy.sides[i].history),
      old.sides[i].history.map(({ x }) => ({ x })),
    );
  console.log('PS_ROOT CLI parity OK');
}
console.log(
  'LocalPlay OK · 22 parties, public state, seeded worker, personal party, switch probabilities',
);
