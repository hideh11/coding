'use strict';
// node tests/device-calibration.cjs
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
global.window = global;
for (const file of ['data', 'rl', 'forecast-data', 'forecast-file', 'forecast', 'device-calibration']) {
  require('../web/' + file + '.js');
}
const builtin = ForecastFile.builtin;
const snapshot = JSON.stringify(builtin);
const { create, model } = DeviceCalibration;
const clone = (v) => JSON.parse(JSON.stringify(v));
function close(a, b) {
  assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-11, a + ' vs ' + b);
}
const switched = { p: 0.3, y: 1, probs: [0.84, 0.16], index: 1 };
const stayed = { ...switched, y: 0, index: -1 };
const impossible = { p: 0, y: 0, probs: [], index: -1 };
const held = [switched, stayed, { ...stayed, p: 0.8 }];
const training = Array(100).fill(switched);
const cal = create(null);
const initial = cal.finish();
cal.addGame(training, 'skip');
cal.addGame([impossible], 'valid');
cal.addGame([impossible], 'train');
assert.deepEqual(cal.finish(), initial);
assert.equal(initial.report.changed, false);
assert.equal(initial.report.baseBrier, null);
assert.equal(initial.report.brier, null);
cal.addGame(training, 'train');
const midway = cal.finish();
const { slope, shift, temperature } = midway.report;
assert.equal(midway.report.trainRows, 100);
assert.equal(midway.report.targetRows, 100);
assert.ok(slope < 1 && shift > 0 && temperature < 1);
assert.equal(midway.report.changed, true);
assert.equal(midway.report.brier, null);
const sigmoid = (p) => 1 / (1 + Math.exp(-slope * Math.log(p / (1 - p)) - shift));
const mean = (fn) => held.reduce((s, r) => s + fn(r), 0) / held.length;
cal.addGame(held, 'valid');
const final = cal.finish();
close(
  final.report.baseBrier,
  mean((r) => (r.y - r.p) ** 2),
);
close(
  final.report.brier,
  mean((r) => (r.y - sigmoid(r.p)) ** 2),
);
assert.equal(final.report.validRows, 3);
const resumed = create(clone(midway));
resumed.addGame(held, 'valid');
assert.deepEqual(resumed.finish(), final);
const opposite = create(midway);
opposite.addGame(Array(1000).fill(stayed), 'valid');
assert.deepEqual(model(builtin, opposite.finish()), model(builtin, final));

// The v1 file must reproduce both calibrated probabilities with no special-case loader.
const forecast = ForecastFile.parse(JSON.stringify(model(builtin, final)));
assert.ok(forecast.profile.startsWith('device_'));
for (const key of Object.keys(builtin)) {
  if (!['profile', 'switch', 'target'].includes(key)) assert.deepEqual(forecast[key], builtin[key]);
}
assert.equal(JSON.stringify(builtin), snapshot);
for (let turn = 0; turn < 30; turn++) {
  const f = {
    complete: true,
    x: Array.from({ length: 45 }, (_, k) => Math.sin(k + turn) * 40),
    z: [0, 1, 2].map((i) => Array.from({ length: 23 }, (_, k) => Math.sin(k + 2 * i + turn))),
    targets: [0, 1, 2].map((id) => ({ id })),
  };
  const base = TurnForecast.probabilities(f, builtin);
  const prediction = TurnForecast.probabilities(f, forecast);
  close(prediction.p, sigmoid(base.p));
  const total = base.targets.reduce((s, t) => s + t.prob ** temperature, 0);
  for (const t of prediction.targets)
    close(t.prob, base.targets.find((u) => u.id === t.id).prob ** temperature / total);
  f.complete = false;
  assert.deepEqual(TurnForecast.probabilities(f, forecast), TurnForecast.probabilities(f, builtin));
}
assert.throws(() => model(forecast, final));
const altered = clone(final);
altered.report.shift = 100;
assert.deepEqual(model(builtin, altered), forecast);

// Missing target label still informs binary switching. A sole target carries no ranking signal.
const special = create();
special.addGame(
  [
    { ...switched, index: -1 },
    { ...switched, probs: [1], index: 0 },
  ],
  'train',
);
assert.equal(special.finish().report.trainRows, 2);
assert.equal(special.finish().report.targetRows, 0);
assert.equal(special.finish().report.temperature, 1);
special.addGame(
  [
    { ...stayed, p: 1 },
    { ...switched, p: 0, probs: [1, 0] },
  ],
  'train',
);
assert.deepEqual(create(clone(special.finish())).finish(), special.finish());
for (const broken of [
  { p: NaN },
  { p: 1.1 },
  { y: 2 },
  { probs: [0.7, 0.5] },
  { probs: [-1, 2] },
  { index: 2 },
  { index: -2 },
  { probs: [] },
  { y: 0, index: 0 },
]) {
  assert.throws(() => cal.addGame([stayed, { ...switched, ...broken }], 'train'));
}
assert.throws(() => cal.addGame(held, 'unknown'));
assert.deepEqual(cal.finish(), final);
for (const broken of [
  { version: 2 },
  { trainRows: -1 },
  { nll: [] },
  { targetRows: 101 },
  { brier: final.brier.map(() => NaN) },
  { targetNll: final.targetNll.map(() => -1) },
]) {
  assert.throws(() => create({ ...final, ...broken }));
}
const worker = vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../web/device-calibration.js'), 'utf8'), worker);
const same = worker.DeviceCalibration.create(midway);
same.addGame(held, 'valid');
assert.deepEqual(clone(same.finish()), final);
assert.deepEqual(clone(worker.DeviceCalibration.model(builtin, final)), forecast);
console.log(
  'DeviceCalibration OK: training, held-out Brier, resume, v1 inference, worker and input safety.',
);
