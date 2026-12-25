'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
global.window = global;
require('../web/rl.js');
require('../web/device-fit.js');
const base = TurnRL.validate(require('../selfplay/results/TurnCoach-MD-SelfPlay-v1.json'));
const trainer = DeviceFit.create({ base });
const folder = process.env.RUN_DIR || path.join(__dirname, 'work');
const rows = fs
  .readdirSync(folder)
  .filter((n) => /^train\.\d+\.jsonl$/.test(n))
  .flatMap((n) =>
    fs
      .readFileSync(path.join(folder, n), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((x) => JSON.parse(x)),
  )
  .sort((a, b) => a.id - b.id);
assert.equal(rows.length, 1440);
const trainParties = new Set(),
  allParties = new Set(),
  pairs = new Set();
let csv = 'id,t,o,seed,side,style,a,b,pick,opick,outcome,turns,cap,fallback,split\n';
rows.forEach((g, i) => {
  assert.equal(g.id, i);
  assert.match(g.t, /^T\d{3}$/);
  assert.match(g.o, /^T\d{3}$/);
  assert.notEqual(g.t, g.o);
  pairs.add([g.t, g.o].sort().join('/'));
  allParties.add(g.t);
  allParties.add(g.o);
  const split = trainer.addGame(g);
  if (split === 'train') {
    trainParties.add(g.t);
    trainParties.add(g.o);
  }
  const { sides, ...summary } = g;
  csv += Object.values(summary).concat([split]).join(',') + '\n';
});
assert.equal(pairs.size, 1440);
assert.equal(allParties.size, 240);
const { policy, report } = trainer.finish();
const model = TurnRL.validate({
  ...policy,
  name: '턴코치 M-D · 확장 240팀',
  training: { ...policy.training, algorithm: '확장 자가대전 MC · MC48 출력층 회귀' },
});
assert.notDeepEqual(model.network.weights, base.network.weights);
const out = path.join(__dirname, 'results');
fs.mkdirSync(out, { recursive: true });
const meta = { ...report, trainParties: trainParties.size, allParties: allParties.size, pairs: pairs.size };
fs.writeFileSync(path.join(out, 'training.csv'), csv);
fs.writeFileSync(path.join(out, 'training.json'), JSON.stringify(meta, null, 2) + '\n');
fs.writeFileSync(path.join(out, 'TurnCoach-MD-Expanded-v1.json'), JSON.stringify(model, null, 2) + '\n');
fs.writeFileSync(
  path.join(__dirname, '../web/expanded-model.js'),
  'window.EXPANDED_MODEL = ' + JSON.stringify(model) + ';\n',
);
console.log(meta);
