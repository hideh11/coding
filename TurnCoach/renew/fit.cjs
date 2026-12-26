'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib'),
  assert = require('node:assert/strict');
global.window = global;
require('../web/rl.js');
require('../web/device-fit.js');
require('../retrain/state-features.js');
const base = TurnRL.validate(require('../retrain/results/TurnCoach-MD-State-MC48.json'));
const fit = DeviceFit.create({ base });
const work = process.env.RUN_DIR;
const out = path.join(__dirname, 'results');
const episodes = fs
  .readdirSync(work)
  .filter((n) => /^(train|drill)\.\d+\.jsonl$/.test(n))
  .flatMap((n) =>
    fs
      .readFileSync(path.join(work, n), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line)),
  )
  .sort((a, b) => a.id - b.id);
assert.equal(episodes.length, 2576);
const pairs = new Set(),
  coverage = new Set();
const events = { forced: 0, locked: 0, byItem: {}, lockedByItem: {}, forcedChoices: 0 };
const heldOut = [];
const forecast = fs.openSync(path.join(work, 'observations.jsonl'), 'w');
let csv =
  'id,t,o,condition,seed,side,style,previewMode,otherMode,pick,opick,outcome,turns,cap,fallback,split,forced,locked\n';
let applied = 0,
  changed = 0,
  seen = 0;
episodes.forEach((e, i) => {
  assert.equal(e.id, i);
  const key = [e.t, e.o].sort().join('/');
  assert(!pairs.has(key) && e.t !== e.o);
  pairs.add(key);
  const split = fit.addGame(e);
  const actions = e.sides.flatMap((s) => s.history);
  const forced = actions.filter((a) => a.forced);
  for (const a of forced) assert(a.x[1] === 1 && a.x[12] === 1 && a.x[9] === 0);
  for (const a of actions) if (a.lock) assert(a.item.startsWith('Choice '));
  if (e.gear) assert(e.sides[0].history[0]?.item === e.gear || !!e.fallback);
  if (split === 'train') {
    events.forced += forced.length;
    events.forcedChoices += forced.filter((a) => a.x[11] > 0.5).length;
    for (const a of actions) {
      const k = a.item || 'none';
      events.byItem[k] = (events.byItem[k] || 0) + 1;
      if (a.lock) {
        events.locked++;
        events.lockedByItem[k] = (events.lockedByItem[k] || 0) + 1;
      }
    }
  }
  csv +=
    [
      e.id,
      e.t,
      e.o,
      e.condition || e.gear || 'standard',
      e.seed,
      e.side,
      e.style,
      e.previewMode,
      e.otherMode,
      e.pick,
      e.opick,
      e.outcome,
      e.turns,
      e.cap,
      e.fallback,
      split,
      forced.length,
      actions.filter((a) => a.lock).length,
    ].join(',') + '\n';
  if (split === 'valid') heldOut.push(e);
  if (split !== 'train') return;
  coverage.add(e.t);
  coverage.add(e.o);
  const idset = new Set();
  for (const row of e.observations) {
    const id = row.i + '.' + row.turn;
    assert(!idset.has(id));
    idset.add(id);
    assert.equal(row.x.length, 45 + StateFeatures.names.length);
    assert(row.x.every(Number.isFinite));
    if (row.y === 1) {
      assert(row.idx >= 0 && row.idx < row.z.length);
      assert(row.z.every((v) => v.length === 23 && v.every(Number.isFinite)));
    }
    applied += +row.use;
    changed += +row.changed;
    seen++;
    fs.writeSync(forecast, JSON.stringify([row.x, row.y, row.z, row.idx]) + '\n');
  }
});
fs.closeSync(forecast);
assert.equal(coverage.size, 262);
const { policy, report } = fit.finish();
const fresh = TurnRL.validate({
  ...policy,
  name: '턴코치 M-D · 도구와 후속 262팀',
  training: {
    ...policy.training,
    algorithm: '도구·기절 후 교체·상대 교체 예측 자가대전 MC · MC48 출력층 회귀',
  },
});
assert.notDeepEqual(fresh.network.weights, base.network.weights);
// Measure error on entire held-out matches, never on the rows used to fit.
const slices = {};
for (const game of heldOut)
  for (const side of game.sides) {
    let y = side.reward;
    for (const a of [...side.history].reverse()) {
      const prior = (TurnRL.score(base, a.x) - y) ** 2;
      const fitted = (TurnRL.score(fresh, a.x) - y) ** 2;
      for (const k of [
        'all',
        a.forced ? 'replacement' : null,
        a.forced && a.x[11] > 0.5 ? 'twoLiving' : null,
        a.lock ? 'choiceLocked' : null,
      ]) {
        if (!k) continue;
        const m = (slices[k] ??= { n: 0, before: 0, after: 0 });
        m.n++;
        m.before += prior;
        m.after += fitted;
      }
      y *= 0.95;
    }
  }
for (const m of Object.values(slices)) {
  m.before = Math.sqrt(m.before / m.n);
  m.after = Math.sqrt(m.after / m.n);
}
assert.equal(slices.all.n, report.validRows);
assert(Math.abs(slices.all.after - report.rmse) < 1e-5);
const record = {
  validationRMSE: slices,
  ...report,
  events,
  distinctPairs: pairs.size,
  trainingTeams: coverage.size,
  observations: seen,
  forecastApplied: applied,
  forecastChanges: changed,
};
fs.mkdirSync(out, { recursive: true });
const save = (n, v) => fs.writeFileSync(path.join(out, n), JSON.stringify(v, null, 2) + '\n');
save('training.json', record);
save('TurnCoach-MD-Items-MC48.json', fresh);
fs.writeFileSync(path.join(out, 'training.csv.gz'), zlib.gzipSync(csv, { level: 9 }));
console.log(record);
