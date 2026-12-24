'use strict';
// node run.cjs train1 outputFolder 8 8 [model.json] [strength]
const fs = require('node:fs'),
  path = require('node:path');
const { fork } = require('node:child_process');
const [stage, dir, total, shards, file, str] = process.argv.slice(2);
const count = +total,
  n = +shards;
const offsets = { train1: 60000, train2: 70000, valid: 80000, test: 90000, confirm: 100000 };
if (!offsets[stage] || !(count > 0 && count < 1000) || !Number.isInteger(n) || n < 1)
  throw Error('stage dir count workers [model] [strength]');
const training = stage.startsWith('train');
const header = 'stage,team,opp,policy,other,seed,side,pick,opick,outcome,turns,cap,fallback';
const target = path.join(dir, stage);
const piece = (i) => target + '-' + i;
if (!process.env.TC_CHILD) {
  fs.mkdirSync(dir, { recursive: true });
  let done = 0;
  for (let i = 0; i < n; i++) {
    const p = fork(__filename, process.argv.slice(2), {
      env: { ...process.env, TC_CHILD: String(i + 1) },
    });
    p.on('exit', (code) => {
      if (code !== 0) {
        console.error('FAILED', i, code);
        process.exitCode = 1;
        return;
      }
      if (++done === n) {
        for (const ext of training ? ['csv', 'jsonl'] : ['csv']) {
          let lines = Array.from({ length: n }, (_, i) => fs.readFileSync(piece(i) + '.' + ext, 'utf8'))
            .join('')
            .trim()
            .split('\n');
          if (ext === 'csv') lines.sort();
          // Episodes were written as whole blocks per worker. Sort by episode and step for reproducibility.
          if (ext === 'jsonl')
            lines = lines
              .map((s) => JSON.parse(s))
              .sort((a, b) => (a.episode < b.episode ? -1 : a.episode > b.episode ? 1 : a.step - b.step))
              .map((v) => JSON.stringify(v));
          fs.writeFileSync(
            target + '.' + ext,
            (ext === 'csv' ? header + '\n' : '') + lines.join('\n') + '\n',
          );
          console.log(stage, ext, lines.length);
        }
      }
    });
  }
} else {
  const worker = Number(process.env.TC_CHILD) - 1;
  const { simulate, teams } = require('./sim.cjs');
  const cs = Object.keys(teams).filter((k) => k[0] === 'C'),
    hs = Object.keys(teams).filter((k) => k[0] === 'H');
  const testing = stage === 'test' || stage === 'confirm';
  const model = file ? TurnRL.parse(fs.readFileSync(file, 'utf8')) : null;
  const strength = Number(str || 50);
  const pool =
    stage === 'valid'
      ? ['FQIL', 'FQI48', 'MCL', 'MC48'].map((id) => [
          id,
          TurnRL.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8')),
        ])
      : [];
  const validation = [
    ['off', 0],
    ...pool.flatMap(([id, p]) => [50, 100].map((level) => [id + '_' + level, level, p])),
  ];
  if (stage !== 'train1' && stage !== 'valid' && !model) throw Error('Need frozen model');
  let groups = 0,
    games = 0,
    done = 0,
    skips = 0,
    turns = 0,
    seen = 0;
  const started = Date.now(),
    out = piece(worker);
  fs.writeFileSync(out + '.csv', '');
  if (training) fs.writeFileSync(out + '.jsonl', '');
  for (const t of cs)
    for (const o of testing ? hs : cs) {
      if (t === o) continue;
      if (groups++ % n !== worker) continue;
      let csv = '',
        jsonl = '';
      for (let i = 0; i < count; i++) {
        const seed = offsets[stage] + i;
        const style = training ? 'base' : ['base', 'rush', 'safe', 'varied'][i % 4];
        const previewMode = training ? ['wide', 'match', 'core', 'wide'][i % 4] : 'match';
        const otherMode = ['match', 'core', 'wide', 'match'][i % 4];
        for (const side of training ? [1] : [1, 2]) {
          const cases = training
            ? [[stage, strength]]
            : stage === 'valid'
              ? validation
              : [
                  ['off', 0],
                  ['on', strength],
                ];
          for (const [policy, level, fitted] of cases) {
            const r = simulate({
              t,
              o,
              seed,
              side,
              model: fitted || model,
              strength: level,
              style,
              record: training,
              previewMode,
              otherMode,
              eps: stage === 'train1' ? 0.3 : stage === 'train2' ? 0.2 : 0,
            });
            games++;
            turns += r.turns;
            csv +=
              [
                stage,
                t,
                o,
                policy,
                style,
                seed,
                side,
                r.pick,
                r.opick,
                r.outcome,
                r.turns,
                r.cap,
                r.fallback,
              ].join(',') + '\n';
            if (training)
              for (const [j, p] of r.sides.entries()) {
                if (p.fallback || r.cap || !p.history.length) {
                  skips++;
                  continue;
                }
                const episode = [stage, t, o, seed, j].join('.');
                for (let step = 0; step < p.history.length; step++) {
                  const a = p.history[step],
                    last = step + 1 === p.history.length;
                  const row = {
                    format: 'turncoach.transition',
                    version: 1,
                    regulation: 'M-D',
                    episode,
                    step,
                    x: a.x,
                    reward: last ? p.reward : 0,
                    done: last,
                    next: last ? [] : p.history[step + 1].options,
                  };
                  jsonl += JSON.stringify(row) + '\n';
                  seen++;
                }
              }
          }
        }
      }
      fs.appendFileSync(out + '.csv', csv);
      if (training) fs.appendFileSync(out + '.jsonl', jsonl);
      if (++done % 4 === 0 || done === 1)
        console.log(
          stage,
          worker,
          games,
          turns,
          seen,
          skips,
          Math.round((Date.now() - started) / 1000) + 's',
        );
    }
}
