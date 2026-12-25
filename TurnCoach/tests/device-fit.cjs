'use strict';
// node tests/device-fit.cjs
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');
global.window = global;
require('../web/rl.js');
require('../web/selfplay-data.js');
require('../web/device-fit.js');
const base = TurnRL.validate(SP_DATA.model);
const net = base.network;
const { create } = DeviceFit;
const roundTrip = (v) => JSON.parse(JSON.stringify(v));
function close(a, b, tol = 1e-10) {
  assert.ok(Number.isFinite(a) && Math.abs(a - b) < tol, `${a} vs ${b}`);
}
function basis(x) {
  return net.hiddenWeights
    .map((w, i) => Math.tanh(w.reduce((s, a, j) => s + a * x[j], net.hiddenBias[i])))
    .concat(1);
}
const a = [1, 0, 0, 0.8, 0.7, 0, 0.05, 0.11, 0.9, 0.9, 0.8, 1, 0, 0, 0, 0];
const b = [0, 1, 0, 0.35, 0, 0, 0, 0.2, 1, 0.9, 0.8, 1, 0, 0, 0, 0];
const c = [0, 0, 1, 0, 0, 0, 0, 0.3, 0.7, 0.7, 0.6, 2 / 3, 0, 1, 1, 0];
const d = [0, 1, 0, 0.2, 0, 0, 0, 0.5, 0.2, 0, 0.2, 1 / 3, 1, 0, 0, 0];
function game(outcome = 'W', as = [a, b, c], bs = [c, d]) {
  const reward = outcome === 'W' ? 1 : outcome === 'L' ? -1 : 0;
  return {
    outcome,
    cap: 0,
    fallback: 0,
    sides: [as, bs].map((xs, j) => ({
      history: xs.map((x) => ({ x: x.slice() })),
      reward: j ? -reward : reward,
      fallback: 0,
    })),
  };
}
const positive = {
  format: 'turncoach.transition',
  version: 1,
  regulation: 'M-D',
  step: 0,
  x: a,
  reward: 1,
  done: true,
  next: [],
};
const negative = { ...positive, reward: -1 };
{
  const blank = create();
  const { policy, state, report } = blank.finish();
  assert.equal(policy, null);
  assert.deepEqual(report, {
    games: 0,
    trainGames: 0,
    validGames: 0,
    skippedGames: 0,
    trainRows: 0,
    validRows: 0,
    feedbackRows: 0,
    samples: 0,
    baseRMSE: null,
    rmse: null,
    smallSample: true,
  });
  for (const feedback of [[positive], [negative]]) {
    const learned = create({ feedback }).finish();
    const inverse = create({ feedback, state: roundTrip(learned.state) }).finish();
    assert.deepEqual(learned, inverse);
    assert.deepEqual(learned.state, state);
    assert.equal(learned.policy.training.samples, 1);
    assert.equal(learned.report.feedbackRows, 1);
    assert.equal(learned.report.rmse, null);
    // The rank-one ridge update for one weighted rating is closed form.
    const f = basis(a);
    const length2 = f.reduce((s, q) => s + q * q, 0);
    const q0 = TurnRL.score(base, a);
    const gain = (2 * length2) / (32 + 0.00055 * 2 + 2 * length2);
    close(TurnRL.score(learned.policy, a), q0 + gain * (feedback[0].reward - q0));
    assert.deepEqual(TurnRL.parse(JSON.stringify(learned.policy)), learned.policy);
    assert.deepEqual(learned.policy.network.hiddenWeights, net.hiddenWeights);
    assert.deepEqual(learned.policy.network.hiddenBias, net.hiddenBias);
    assert.equal(learned.policy.training.demo, false);
  }
}
{
  const trainer = create({ base, feedback: [positive] });
  const matches = [game('W'), game('D'), game('L', [c], [a]), game('W', [a, a, b], [c])];
  for (const m of matches) assert.equal(trainer.addGame(m), 'train');
  const before = trainer.finish();
  const held = game('L', [b, d], [a, a, a]);
  assert.equal(trainer.addGame(held), 'valid');
  const { policy, report, state } = trainer.finish();
  assert.deepEqual(before.policy, policy);
  assert.deepEqual(before.state.train, state.train);
  assert.equal(before.state.valid.n, 0);
  assert.equal(report.validRows, 5);
  assert.equal(report.validGames, 1);
  assert.equal(report.trainRows, 16);
  assert.equal(report.samples, 17);
  assert.equal(report.smallSample, true);
  const examples = (m) =>
    m.sides.flatMap((s) =>
      s.history.map(({ x }, i) => [x, s.reward * 0.95 ** (s.history.length - i - 1), 1]),
    );
  function error(p) {
    return Math.sqrt(examples(held).reduce((sum, [x, y]) => sum + (TurnRL.score(p, x) - y) ** 2, 0) / 5);
  }
  close(report.rmse, error(policy));
  close(report.baseRMSE, error(base));
  // Check the normal equations directly on all 49 coefficients. No packed
  // matrix, solver or return code from the learner is reused in this check.
  const train = matches.flatMap(examples).concat([[a, 1, 2]]);
  const prior = net.weights.concat(net.bias);
  const theta = policy.network.weights.concat(policy.network.bias);
  const mass = train.reduce((s, [, , weight]) => s + weight, 0);
  theta.forEach((v, i) => {
    const grad = train.reduce((g, [x, y, w]) => g + w * basis(x)[i] * (TurnRL.score(policy, x) - y), 0);
    close(grad + (32 + 0.00055 * mass) * (v - prior[i]), 0);
  });
  // Restoring with another feedback selection must replace ratings rather
  // than permanently mixing, accumulating or repeating the old ones.
  const changed = create({ state, feedback: [negative] }).finish();
  const fresh = create({ feedback: [negative] });
  [...matches, held].forEach((m) => fresh.addGame(m));
  assert.deepEqual(changed, fresh.finish());
  assert.deepEqual(state, changed.state);
  assert.notDeepEqual(changed.policy, policy);
  assert.equal(create({ state }).finish().policy.training.samples, 16);
  // Copies deliberately cross a worker-like JSON boundary.
  const resumed = create({ state: roundTrip(state), feedback: [positive] });
  const cap = { cap: 1 };
  const fallback = game();
  fallback.sides[1].fallback = 1;
  for (const skip of [cap, fallback, game('W', [a], []), { fallback: 2 }]) {
    assert.equal(resumed.addGame(skip), 'skip');
    assert.equal(trainer.addGame(skip), 'skip');
  }
  assert.deepEqual(resumed.finish().policy, policy);
  for (let i = 0; i < 20; i++) {
    const m = game(i % 3 === 0 ? 'W' : 'L');
    const expected = i % 5 === 4 ? 'valid' : 'train';
    assert.equal(trainer.addGame(m), expected);
    assert.equal(resumed.addGame(m), expected);
  }
  assert.deepEqual(resumed.finish(), trainer.finish());
  const r = resumed.finish().report;
  assert.equal(r.games, 29);
  assert.equal(r.skippedGames, 4);
  assert.equal(r.validGames, 5);
  assert.equal(r.trainGames, 20);
  assert.equal(r.smallSample, false);
  state.train.gram.fill(0);
  state.valid.games = 9;
  assert.deepEqual(resumed.finish(), trainer.finish());
}
{
  const trainer = create();
  trainer.addGame(game());
  const snapshot = trainer.finish();
  for (const edit of [
    (s) => (s.baseKey = 'unrelated'),
    (s) => (s.version = 2),
    (s) => s.games++,
    (s) => (s.train.n = -1),
    (s) => s.train.gram.pop(),
    (s) => (s.valid.gram[0] = 1),
    (s) => (s.train.gram[0] = NaN),
    (s) => (s.train.gram[0] = -1),
    (s) => (s.train.gram[1] = s.train.n),
    (s) => (s.valid.games = 1),
  ]) {
    const state = structuredClone(snapshot.state);
    edit(state);
    assert.throws(() => create({ state }));
  }
  for (const change of [
    (m) => (m.sides[1].reward = 1),
    (m) => (m.sides[1].reward = NaN),
    (m) => m.sides[0].history[0].x.pop(),
    (m) => (m.sides[1].history[0].x[4] = true),
    (m) => (m.sides[1].history[0].x[15] = 1.1),
    (m) => (m.sides[1].history[0].x[2] = Infinity),
    (m) => delete m.sides[1].history[0].x[2],
    (m) => (m.sides[0].history = Array(141).fill({ x: a })),
    (m) => (m.sides[1].fallback = -1),
    (m) => (m.outcome = 'D'),
    (m) => (m.cap = 2),
  ]) {
    const m = game();
    change(m);
    assert.throws(() => trainer.addGame(m));
    assert.deepEqual(trainer.finish(), snapshot);
  }
  for (const wrong of [
    { x: a, reward: 0 },
    { ...negative, done: false },
    { ...negative, regulation: 'M-C' },
    { ...positive, step: 1 },
    { ...negative, x: [] },
  ])
    assert.throws(() => create({ feedback: [wrong] }));
  assert.throws(() => create({ feedback: Array(51).fill(positive) }));
  assert.throws(() => create({ base: { ...base, training: { ...base.training, demo: true } } }));
}
{
  const f = create({ feedback: Array(50).fill(positive) });
  for (let i = 0; i < 100; i++) f.addGame(game('W', Array(140).fill(a), Array(140).fill(a)));
  const out = f.finish();
  assert.ok(Number.isFinite(out.report.rmse));
  assert.ok(JSON.stringify(out.state).length < 65536);
  assert.deepEqual(
    create({ state: roundTrip(out.state), feedback: Array(50).fill(positive) }).finish(),
    out,
  );
}
{
  // Browser classic-worker scripts expose window as an alias of self.
  const realm = vm.createContext({});
  vm.runInContext('self=globalThis;window=self;', realm);
  for (const name of ['rl', 'selfplay-data', 'device-fit'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', name + '.js'), 'utf8'), realm);
  const run = realm.DeviceFit.create({ feedback: [negative] });
  const node = create({ feedback: [negative] });
  [game(), game(), game('L'), game(), game('D')].forEach((m) => {
    run.addGame(m);
    node.addGame(m);
  });
  assert.deepEqual(roundTrip(run.finish()), roundTrip(node.finish()));
}
console.log(
  'DeviceFit OK: ridge equations, MC returns, holdout, checkpoint, feedback, worker and input safety.',
);
