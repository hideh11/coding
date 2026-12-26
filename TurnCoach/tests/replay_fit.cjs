'use strict';
// Numeric replay examples are isolated from the resumable self-play statistics.
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const assert = require('node:assert/strict');
let response;
const ctx = vm.createContext({
  postMessage: (msg) => {
    response = structuredClone(msg);
  },
  close: () => {},
  importScripts: (...files) => files.forEach(load),
});
function load(file) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', file), 'utf-8'), ctx, { filename: file });
}
ctx.self = ctx;
load('replay-worker.js');
const prior = JSON.stringify(ctx.STATE_MODELS);
const x = [1, 0, 0, 0.8, 0.4, 0, 0, 0.3, 0.95, 0.95, 0.8, 1, 0, 0, 0, 0];
const switched = { p: 0.05, y: 1, probs: [0.3, 0.7], index: 0, partial: false };
const stayed = { p: 0.05, y: 0, probs: [0.3, 0.7], index: -1, partial: false };
const game = (reward, legacy = false, delay = 0) => ({
  reward,
  legacy,
  actions: [{ x, delay }],
  predictions: [switched, switched, switched, stayed],
});
function fit(games) {
  response = null;
  ctx.onmessage({ data: { games: structuredClone(games) } });
  assert(!response.error, response.error);
  assert.equal(JSON.stringify(ctx.STATE_MODELS), prior, 'baseline should not be mutated');
  return response;
}
const data = [game(1), game(-1), game(1), game(1), game(-1)];
const one = fit(data);
assert.deepEqual(one, fit(data));
assert(one.report.groups[0].changed && one.forecast);
assert.equal(one.report.groups[0].validRows, 4);
assert.equal(one.report.trained, 4);
assert.equal(one.report.held, 1);
assert.equal(one.policy.training.samples, 4);
// Changing held-out rewards cannot affect the fitted coefficients.
const alt = data.slice();
alt[4] = game(1);
assert.deepEqual(one.policy, fit(alt).policy);
const predict = (p) =>
  vm.runInContext('TurnRL.score(' + JSON.stringify(p) + ',' + JSON.stringify(x) + ')', ctx);
const baseline = predict(ctx.STATE_MODELS.policy);
const late = predict(fit([game(1)]).policy);
const early = predict(fit([game(1, false, 2)]).policy);
const approximate = predict(fit([game(1, true)]).policy);
const negative = predict(fit([game(-1)]).policy);
assert(late > early && late > baseline && negative < baseline);
assert(approximate > baseline && approximate < late);
for (const predictions of [
  [stayed, stayed, stayed, stayed],
  [switched, switched, switched, switched],
  [switched, stayed],
]) {
  assert.equal(fit([{ ...game(1), predictions }]).forecast, undefined);
}
const partial = game(1);
partial.predictions = partial.predictions.map((t) => ({ ...t, partial: true, index: -1, probs: [] }));
const output = fit([partial]);
assert.equal(output.report.groups[0].changed, false);
assert(output.report.groups[1].changed);
assert.deepEqual(output.forecast.switch, structuredClone(ctx.STATE_MODELS.forecast.switch));
assert.notDeepEqual(
  output.forecast.partial.switch,
  structuredClone(ctx.STATE_MODELS.forecast.partial.switch),
);
for (const broken of [
  { reward: 0 },
  { actions: [] },
  { actions: [{ x: [2], delay: 1 }] },
  { actions: [{ x, delay: -1 }] },
  { predictions: [{ ...switched, p: NaN }] },
]) {
  ctx.onmessage({ data: { games: [{ ...game(1), ...broken }] } });
  assert(response.error && !response.policy);
}
console.log(
  'Numeric replay fit passed: signs, discount, legacy weight, hold-out, deduplication by refit, switch data thresholds, partial calibration and invalid samples',
);
