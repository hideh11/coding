'use strict';
// Compare full trajectories and per-choice features against the unmodified app.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
if (process.argv[2] === 'child') {
  const { simulate } = require('./sim.cjs');
  const model = TurnRL.parse(fs.readFileSync(process.argv[3], 'utf8'));
  const games = [];
  for (let i = 0; i < 12; i++) {
    const t = 'C' + String(i + 1).padStart(2, '0'),
      o = 'C' + String(((i + 4) % 12) + 1).padStart(2, '0');
    games.push(
      simulate({ t, o, seed: 201 + i, record: true, model, strength: 100, eps: 0.14, trace: true }),
    );
  }
  process.stdout.write(JSON.stringify(games));
} else {
  const get = (full) => {
    const res = spawnSync(process.execPath, [__filename, 'child', process.argv[2]], {
      env: { ...process.env, FULL_CALC: full },
      encoding: 'utf8',
      maxBuffer: 16e6,
    });
    if (res.status !== 0) throw Error(res.stderr);
    return JSON.parse(res.stdout);
  };
  const a = get(''),
    b = get('1');
  assert.deepStrictEqual(a, b);
  const plays = a.flatMap((x) => x.sides).flatMap((h) => h.history);
  console.log(
    'Full calculator / optimized path identical:',
    a.length,
    'games,',
    plays.length,
    'decisions,',
    plays.reduce((n, p) => n + p.options.length, 0),
    'action vectors.',
  );
}
