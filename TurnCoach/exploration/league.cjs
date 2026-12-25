'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { simulate, teams } = require('../selfplay/sim.cjs');
require('../web/trio.js');
const [stage, worker = '0', count = '1'] = process.argv.slice(2);
const folder = process.env.RUN_DIR || path.join(__dirname, 'work');
fs.mkdirSync(folder, { recursive: true });
const rivals = require('./challengers.json'),
  pool = [...Object.values(teams), ...require('./train.json')];
const ids = pool.map((t) => t.id).sort();
for (const t of [...pool, ...rivals]) teams[t.id] = t;
const model = TurnRL.validate(require('../selfplay/results/TurnCoach-MD-SelfPlay-v1.json'));
const summaryFile = (s) => path.join(folder, s + '.json');
let prior =
  stage === 'screen'
    ? ids.map((id) => ({ id }))
    : JSON.parse(fs.readFileSync(summaryFile(stage === 'select' ? 'screen' : 'select'), 'utf8'));
if (stage === 'reference')
  prior = ids.filter((id) => id.startsWith('C') && !prior.some((t) => t.id === id)).map((id) => ({ id }));
const [start, end] = { screen: [0, 16], select: [16, 48], test: [48, 96], reference: [48, 96] }[stage];
const dest = path.join(folder, stage + '.' + worker + '.csv');
fs.writeFileSync(dest, '');
for (const [k, { id: t, main, alt }] of prior.entries()) {
  if (k % count !== +worker) continue;
  for (let j = start; j < end; j++) {
    const { id: o, sets } = rivals[j];
    const dynamic =
      stage === 'screen'
        ? 'match'
        : Trio.rank(
            teams[t].sets,
            sets.map((s) => s.species),
          )[0]
            .pick.map((i) => i + 1)
            .join('');
    const picks =
      stage === 'test' ? { trio: dynamic, main, alt } : { [stage === 'screen' ? 'match' : 'trio']: dynamic };
    const style = ['base', 'rush', 'safe', 'varied'][j % 4],
      otherMode = j % 8 < 4 ? 'match' : 'wide';
    for (const side of stage === 'screen' ? [1 + ((Math.floor(j / 2) + j) % 2)] : [1, 2]) {
      const seed = 1610000 + j;
      let opick;
      for (const [method, previewMode] of Object.entries(picks)) {
        const r = simulate({ t, o, seed, side, model, strength: 100, style, otherMode, previewMode });
        if (opick) assert.equal(r.opick, opick);
        opick = r.opick;
        fs.appendFileSync(
          dest,
          [
            stage,
            t,
            o,
            seed,
            side,
            style,
            otherMode,
            method,
            r.pick,
            r.opick,
            r.outcome,
            r.turns,
            r.cap,
            r.fallback,
          ].join(',') + '\n',
        );
      }
    }
  }
  console.log(stage, t, Math.round(process.memoryUsage().rss / 1e6));
}
console.log('done', stage, worker);
