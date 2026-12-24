'use strict';
// From the project root, run with an optional directory containing the retrained model and parity.json.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const root = process.argv[2] || path.join(__dirname, 'results');
const file = path.join(root, 'TurnCoach-MD-Forecast-v1.json');
global.window = global;
for (const name of [
  'data',
  'engine.bundle',
  'prior',
  'coach',
  'rl',
  'forecast-data',
  'forecast',
  'forecast-file',
])
  require('node:vm').runInThisContext(
    fs.readFileSync(path.join(__dirname, '../web/' + name + '.js'), 'utf8'),
  );
BattleEngine.setData(CHAMPIONS_DATA);
const text = fs.readFileSync(file, 'utf8'),
  model = ForecastFile.parse(text);
assert.deepEqual(model, TURN_FORECAST);
const F = TurnForecast;
const parity = path.join(root, 'parity.json');
if (fs.existsSync(parity)) {
  const check = JSON.parse(fs.readFileSync(parity, 'utf8'));
  for (const name of ['switch', 'pivot', 'status'])
    for (const partial of [false, true]) {
      const net = partial ? model.partial[name] : model[name];
      const key = (partial ? 'partial_' : '') + name;
      const error = Math.max(...check.x.map((x, i) => Math.abs(F.predict(net, x) - check[key][i])));
      console.log('sklearn / WebView', key, check.x.length, error);
      assert(error < 1e-7);
    }
}
function invalid(edit) {
  const m = JSON.parse(text);
  edit(m);
  assert.throws(() => ForecastFile.parse(JSON.stringify(m)));
}
for (const k of Object.keys(model)) invalid((m) => delete m[k]);
for (const change of [
  (m) => m.samples++,
  (m) => (m.profile = '<bad>'),
  (m) => (m.counts[0] = -1),
  (m) => (m.extra = 1),
  (m) => (m.version = 2),
  (m) => (m.prior = 1.1),
  (m) => (m.format = 'turncoach.policy'),
  (m) => (m.regulation = 'M-C'),
  (m) => m.target.push(0),
  (m) => (m.theta[1] = 3),
  (m) => m.theta.splice(1, 1),
  (m) => (m.width = 44),
  (m) => (m.pivot.bias = '0'),
  (m) => (m.status.trees = []),
  (m) => (m.partial.switch.trees[0] = [2, 0, 0, 0]),
  (m) => (m.switch.trees[0] = [45, 0, 0, 0]),
  (m) => (m.switch.trees[0] = [1, 0, 0, {}]),
  (m) => (m.switch.trees[0] = [2, 1, 33, 0]),
  (m) => m.switch.trees.push(null),
  (m) => (m.switch.trees = Array(129).fill(0)),
  (m) => (m.partial.attack = {}),
  (m) => (m.target[0] = 1e7),
  (m) => (m.partial.status.trees[0] = Array.from({ length: 20 }).reduce((t) => [20, 0, 0, t], 1)),
])
  invalid(change);
assert.throws(() => ForecastFile.parse('{"samples":1,' + text.slice(1)));
assert.throws(() => ForecastFile.parse(text + ' '.repeat(262144)));
assert.throws(() =>
  ForecastFile.parse(text.replace('"conditional_prior":', '"conditional_prior":0,"conditional_prior":')),
);
const sets = require('../selfplay/teams.json');
const mc = TurnRL.validate(require('../selfplay/results/TurnCoach-MD-SelfPlay-v1.json'));
let total = 0,
  partial = 0,
  changes = 0;
for (const t of sets.slice(0, 12))
  for (const o of sets.slice(12)) {
    const team = t.sets.slice(0, 3).map((p) => ({ ...p, selected: true, hpPercent: 100 }));
    const preview = o.sets.map((s) => s.species);
    const ctx = {
      team,
      active: 0,
      foe: { species: preview[0], hpPercent: 100, moves: [] },
      field: {},
      seen: {},
      preview,
    };
    const base = TurnRL.apply(Coach.rank(ctx), ctx, mc);
    const off = F.apply(base, ctx, false),
      on = F.apply(base, ctx, true);
    const f = on.forecast;
    assert.deepEqual(off.actions, base.actions);
    assert.deepEqual(F.apply(base, { ...ctx, preview: preview.slice().reverse() }, true), on);
    assert(Math.abs(f.p + f.status + f.pivot + f.attack - 1) < 1e-10 && f.enabled);
    assert.equal(f.targets.length, 5);
    assert(Math.abs(f.targets.reduce((v, t) => v + t.prob, 0) - 1) < 1e-10);
    assert.deepEqual(on.actions.map((a) => a.title).sort(), base.actions.map((a) => a.title).sort());
    const noPreview = F.apply(base, { ...ctx, preview: [] }, true);
    assert(!noPreview.forecast.enabled && !noPreview.forecast.targets.length);
    assert.deepEqual(noPreview.actions, base.actions);
    const noCandidates = Object.fromEntries(
      preview.slice(1, 3).map((species) => [species, { species, hpPercent: 0 }]),
    );
    const no = F.apply(base, { ...ctx, seen: noCandidates }, true);
    assert.equal(no.forecast.p, 0);
    assert.deepEqual(no.forecast.targets, []);
    assert.deepEqual(
      F.apply(base, { ...ctx, preview: preview.slice(0, 4) }, true).forecast.p,
      noPreview.forecast.p,
    );
    partial++;
    total++;
    changes += Number(f.changed);
  }
console.log(
  'Input validation, legal options, probabilities, preview invariance and partial information',
  total,
  partial,
  changes,
);
for (const scene of require('./results/examples.json')) {
  const base = TurnRL.apply(Coach.rank(scene.ctx), scene.ctx, mc);
  const adj = F.apply(base, scene.ctx, true);
  assert.deepEqual(adj.forecast, scene.forecast);
  assert.equal(base.actions[0].title, scene.before);
  assert.equal(adj.actions[0].title, scene.after);
  console.log('Example replay OK', scene.id, scene.before, scene.after);
}
