'use strict';
// Follow-up to the 12-team ranking. No tuning of model weights on these games.
const fs = require('node:fs'),
  path = require('node:path'),
  { fork } = require('node:child_process');
const folder = process.argv[2];
const run = process.argv[3] === 'repeat' ? 'repeat' : 'lead';
const dest = (i) => path.join(folder, run + '-' + i + '.csv');
if (!process.env.LEAD_PART) {
  let finished = 0;
  for (let j = 1; j <= 5; j++) {
    fork(__filename, [folder, run], { env: { ...process.env, LEAD_PART: String(j) } }).on('exit', (c) => {
      if (c !== 0) {
        process.exitCode = 1;
        return;
      }
      if (++finished === 5) {
        const body = Array.from({ length: 5 }, (_, i) => fs.readFileSync(dest(i + 1), 'utf8')).join('');
        fs.writeFileSync(
          path.join(folder, run + '.csv'),
          'team,opp,preview,other,seed,side,pick,opick,outcome,turns,cap,fallback\n' + body,
        );
      }
    });
  }
} else {
  const { simulate } = require('./sim.cjs');
  const model = TurnRL.parse(fs.readFileSync(path.join(folder, 'TurnCoach-MD-SelfPlay-v1.json'), 'utf8'));
  const j = Number(process.env.LEAD_PART);
  const results = [];
  for (let k of [j, j + 5]) {
    const o = 'H' + String(k).padStart(2, '0');
    for (let i = 0; i < (run === 'repeat' ? 64 : 16); i++)
      for (let side of [1, 2])
        for (let mode of ['123', '213', '312', 'match']) {
          const seed = (run === 'repeat' ? 120000 : 110000) + i,
            style = ['base', 'rush', 'safe', 'varied'][i % 4];
          const r = simulate({
            t: 'C06',
            o,
            seed,
            side,
            previewMode: mode,
            otherMode: ['match', 'core', 'wide', 'match'][i % 4],
            style,
            model,
            strength: 100,
          });
          results.push(
            [
              'C06',
              o,
              mode,
              style,
              seed,
              side,
              r.pick,
              r.opick,
              r.outcome,
              r.turns,
              r.cap,
              r.fallback,
            ].join(','),
          );
        }
  }
  fs.writeFileSync(dest(j), results.join('\n') + '\n');
}
