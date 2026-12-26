'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
process.env.TURNCOACH_TRACKING = '1';
process.env.TURNCOACH_ITEMS = '1';
const { simulate, teams } = require('../selfplay/sim.cjs');
const { observer } = require('../renew/observer.cjs');
require('../web/trio.js');
const { candidates, opponents } = require('./refresh-pool.json');
for (const team of [...candidates, ...opponents]) teams[team.id] = team;
const [stage, workerArg, countArg] = process.argv.slice(2);
const worker = +workerArg,
  count = +countArg,
  dir = process.env.RUN_DIR,
  final = stage === 'test';
assert(count > 0 && worker >= 0 && worker < count && dir);
const model = TurnRL.validate(
  final
    ? require('../renew/results/TurnCoach-MD-Items-MC48.json')
    : require('../retrain/results/TurnCoach-MD-State-MC48.json'),
);
const net = final
  ? require('../renew/results/TurnCoach-MD-Items-Forecast.json')
  : require('../retrain/results/TurnCoach-MD-State-Forecast.json');
const [start, end] = { screen: [0, 8], select: [8, 24], test: [24, 48] }[stage];
const prior =
  stage === 'screen'
    ? candidates
    : JSON.parse(fs.readFileSync(path.join(dir, (stage === 'select' ? 'screen' : 'select') + '.json')));
const dest = path.join(dir, stage + '.' + worker + '.csv');
fs.writeFileSync(dest, '');
const started = Date.now();
let n = 0;
for (let j = start; j < end; j++)
  for (const [k, { id: t, main, alt }] of prior.entries()) {
    if (process.env.RETEST_ID) {
      if (t !== process.env.RETEST_ID || j % count !== worker) continue;
    } else if ((j * prior.length + k) % count !== worker) continue;
    const { id: o, sets } = opponents[j];
    const automatic =
      stage === 'screen'
        ? 'match'
        : Trio.rank(
            teams[t].sets,
            sets.map((s) => s.species),
          )[0]
            .pick.map((i) => i + 1)
            .join('');
    const style = ['base', 'rush', 'safe', 'varied'][j % 4],
      otherMode = j % 8 < 4 ? 'match' : 'wide';
    const variants = final
      ? { auto: automatic, main, alt }
      : { [stage === 'screen' ? 'match' : 'auto']: automatic };
    for (const side of final ? [1, 2] : [1 + ((Math.floor(j / 2) + j) % 2)]) {
      const seed = 2100000 + j;
      let rival;
      for (const [method, previewMode] of Object.entries(variants)) {
        const config = {
          id: j * 1024 + k,
          t,
          o,
          seed,
          side,
          model,
          strength: 100,
          style,
          otherMode,
          previewMode,
        };
        const obs = [];
        const r = simulate({ ...config, observer: observer(config, model, net, obs, false, false) });
        if (rival) assert.equal(r.opick, rival);
        rival = r.opick;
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
            obs.length,
          ].join(',') + '\n',
        );
        n++;
        if (n === 1 || n % 20 === 0)
          console.log(
            stage,
            worker,
            n,
            Math.round((Date.now() - started) / 1000),
            Math.round(process.memoryUsage().rss / 1e6),
          );
      }
    }
  }
console.log('done', stage, n);
