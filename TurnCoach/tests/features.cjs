'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { candidates } = require('../rl/features.cjs');
const sample = require('../rl/context-example.json');
const root = path.resolve(__dirname, '..');
assert.equal(global.window, undefined);
global.window = global;
for (const file of ['data.js', 'engine.bundle.js', 'prior.js', 'coach.js', 'rl.js'])
  vm.runInThisContext(fs.readFileSync(path.join(root, 'web', file), 'utf8'), { filename: file });
let count = 0;
function compare(ctx) {
  const before = structuredClone(ctx);
  const actual = candidates(ctx);
  const expected = TurnRL.apply(Coach.rank(ctx), ctx, null).actions.map((a) => ({
    kind: a.kind,
    index: a.index,
    name: a.name,
    x: a.rlFeatures,
  }));
  assert.deepEqual(actual, expected);
  assert.deepEqual(before, ctx);
  assert(actual.every((a) => a.x.length === 16 && a.x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)));
  count++;
  return actual;
}
const first = compare(sample);
assert.equal(first.length, 6);
assert.equal(first[0].name, 'Earthquake');
first[0].x[0] = 99;
assert.equal(compare(sample)[0].x[0], 1);
const ctx = structuredClone(sample);
ctx.team[0].hpPercent = 0;
ctx.team[2].selected = false;
const forced = compare(ctx);
assert.deepEqual(
  forced.map((a) => a.name),
  ['Primarina'],
);
assert.equal(forced[0].x[12], 1);
ctx.active = 1;
ctx.team[1].status = 'par';
ctx.foe.status = 'brn';
ctx.foe.moves = ['Close Combat'];
ctx.field = { isTrickRoom: true, weather: 'Rain' };
assert.deepEqual(compare(ctx)[0].x.slice(13), [1, 1, 1]);
ctx.foe.hpPercent = 0;
assert.deepEqual(compare(ctx), []);
const cli = spawnSync(
  process.execPath,
  [path.join(root, 'rl', 'features.cjs'), path.join(root, 'rl', 'context-example.json')],
  { cwd: __dirname, encoding: 'utf8' },
);
assert.equal(cli.status, 0, cli.stderr);
assert.deepEqual(JSON.parse(cli.stdout), candidates(sample));
let called = false;
for (const bad of [
  null,
  {},
  { ...sample, active: -1 },
  { ...sample, extra: NaN },
  {
    ...sample,
    get extra() {
      called = true;
      return 0;
    },
  },
  {
    ...sample,
    toJSON() {
      called = true;
      return sample;
    },
  },
  { ...sample, extra: JSON.parse('{"__proto__":{"unsafe":true}}') },
  new Proxy(sample, {
    ownKeys() {
      called = true;
      return [];
    },
  }),
])
  assert.throws(() => candidates(bad));
assert.equal(called, false);
assert.equal({}.unsafe, undefined);
const text = { ...sample, extra: '"; globalThis.__untrusted = true; //' };
assert.deepEqual(candidates(text), candidates(sample));
assert.equal(global.__untrusted, undefined);
console.log('TurnCoach features:', count, 'app comparisons, CLI parity and JSON-only input checks passed.');
