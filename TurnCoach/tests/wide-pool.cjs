'use strict';
// node tests/wide-pool.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const src = (file) => fs.readFileSync(path.join(__dirname, '../web', file), 'utf8');
const ctx = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
const clone = (x) => JSON.parse(JSON.stringify(x));
vm.runInContext('self=window=globalThis;', ctx);
function load(...scripts) {
  for (const filename of scripts) vm.runInContext(src(filename), ctx, { filename });
}
load(
  'data.js',
  'engine.bundle.js',
  'prior.js',
  'coach.js',
  'replacement.js',
  'rl.js',
  'base-policy.js',
  'forecast-data.js',
  'forecast.js',
  'sim-runtime.js',
  'play-local.js',
);
ctx.BattleEngine.setData(ctx.CHAMPIONS_DATA);
const { matchup, game, checkParty } = ctx.LocalPlay;
const old = ctx.LocalPS.teams;
const ids = (teams) => Array.from(teams, (t) => t.id);
const at = (position, party = null) => ({ wide: true, seed: 20261225 + position, position, party });
assert.doesNotMatch(src('index.html'), /training-pool/);
assert.throws(() => matchup(at(0)), /240팀/);
assert.throws(() => matchup(at(-1)));
for (let i = 0; i < 35; i++) {
  const spec = { seed: i, position: i };
  assert.deepEqual(ids(matchup(spec)), ids(matchup({ ...spec, wide: false })));
  assert(ids(matchup(spec)).every((id) => /^[CH]\d\d$/.test(id)));
}
load('training-pool.js');
const extra = ctx.TURN_TRAINING_POOL;
assert.deepEqual(clone(extra), require('../exploration/train.json'));
assert.equal(old.length, 22);
const all = old.concat(extra);
const allIds = new Set(ids(all));
const keys = new Set();
for (const t of all) {
  assert.match(t.id, /^(?:[CH]\d{2}|T\d{3})$/);
  assert.deepEqual(clone(checkParty(t.sets)), clone(t.sets));
  keys.add(
    t.sets
      .map((s) => ctx.TurnForecast.num(s.species))
      .sort()
      .join('/'),
  );
}
assert.equal(keys.size, 262);
assert.equal(allIds.size, 262);
for (const t of require('../exploration/evaluation.json')) {
  assert(!allIds.has(t.id));
  assert(
    !keys.has(
      t.sets
        .map((s) => ctx.TurnForecast.num(s.species))
        .sort()
        .join('/'),
    ),
  );
}
for (let cycle = 0; cycle < 2; cycle++) {
  const matches = Array.from({ length: 262 }, (_, i) => ids(matchup(at(i + cycle * 262))));
  assert.equal(new Set(matches.map((m) => m.slice().sort().join('/'))).size, 262);
  for (const [a, b] of matches) assert.notEqual(a, b);
  for (const half of [matches.slice(0, 131), matches.slice(131)])
    assert.deepEqual(new Set(half.flat()), allIds);
  for (const index of [0, 1]) assert.deepEqual(new Set(matches.map((m) => m[index])), allIds);
}
const own = clone(old[0].sets).reverse(),
  trio = own.slice(0, 3);
for (const party of [own, trio]) {
  const size = party.length === 3 ? 262 : 261;
  const opponents = new Set();
  for (let i = 0; i < size; i++) {
    const [t, o] = ids(matchup(at(i, party)));
    assert.equal(t, 'own');
    if (party.length === 6) assert.notEqual(o, old[0].id);
    opponents.add(o);
  }
  assert.equal(opponents.size, size);
}
assert.throws(() => checkParty(trio.slice(1)));
assert.throws(() => checkParty(own.slice(1)));
for (const spec of [at(0), at(1, trio), at(130, own), at(261), at(262), { seed: 0, party: trio }]) {
  const r = game(spec);
  assert.deepEqual([r.t, r.o], ids(matchup(spec)));
  if (spec.party === trio) assert.equal(r.pick, '123');
  assert(
    r.sides.every(
      (s) =>
        s.history.length &&
        s.history.every((row) => row.x.length === 16 && row.x.every(Number.isFinite)),
    ),
  );
  assert(r.turns > 0 && r.turns <= 61);
  assert(['W', 'L', 'D'].includes(r.outcome));
}
assert.deepEqual(clone(game(at(19))), clone(game(at(19))));
console.log(
  'Wide pool OK: 262 unique rosters, no evaluation teams, 2 complete schedules, 3/6-member party, deterministic continuation.',
);
