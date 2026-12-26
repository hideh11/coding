'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib'),
  assert = require('node:assert/strict');
global.window = global;
require('../web/rl.js');
require('../web/device-fit.js');
require('./state-features.js');
const base = TurnRL.validate(require('../selfplay/results/TurnCoach-MD-SelfPlay-v1.json'));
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
assert.equal(episodes.length, 2256);
const pairs = new Set(),
  coverage = new Set();
const forecast = fs.openSync(path.join(work, 'observations.jsonl'), 'w');
let csv =
  'id,t,o,condition,seed,side,style,previewMode,otherMode,pick,opick,outcome,turns,cap,fallback,split\n';
let applied = 0,
  changed = 0,
  seen = 0;
episodes.forEach((e, i) => {
  assert.equal(e.id, i);
  const key = [e.t, e.o].sort().join('/');
  assert(!pairs.has(key) && e.t !== e.o);
  pairs.add(key);
  const split = fit.addGame(e);
  csv +=
    [
      e.id,
      e.t,
      e.o,
      e.condition || 'standard',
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
    ].join(',') + '\n';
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
  name: '턴코치 M-D · 상태 추적 262팀',
  training: { ...policy.training, algorithm: '상태 추적 및 교체 예측 자가대전 MC · MC48 출력층 회귀' },
});
assert.notDeepEqual(fresh.network.weights, base.network.weights);
const record = {
  ...report,
  distinctPairs: pairs.size,
  trainingTeams: coverage.size,
  observations: seen,
  forecastApplied: applied,
  forecastChanges: changed,
};
fs.mkdirSync(out, { recursive: true });
const save = (n, v) => fs.writeFileSync(path.join(out, n), JSON.stringify(v, null, 2) + '\n');
save('training.json', record);
save('TurnCoach-MD-State-MC48.json', fresh);
fs.writeFileSync(path.join(out, 'training.csv.gz'), zlib.gzipSync(csv, { level: 9 }));
console.log(record);
