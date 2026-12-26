'use strict';
// Collect both sides of each episode. No hidden party data in the forecast input.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
process.env.TURNCOACH_TRACKING = '1';
process.env.TURNCOACH_ITEMS = '1';
const { simulate, teams } = require('../selfplay/sim.cjs');

require('../retrain/state-features.js');
require('../web/forecast.js');

const oldPolicy = TurnRL.validate(require('../retrain/results/TurnCoach-MD-State-MC48.json'));
const oldForecast = require('../retrain/results/TurnCoach-MD-State-Forecast.json');
const [stage, workerArg, countArg, roundsArg] = process.argv.slice(2);
assert(['train', 'drill', 'test'].includes(stage));
const drill = stage === 'drill';
const train = stage === 'train' || drill,
  worker = +workerArg,
  count = +countArg,
  rounds = +roundsArg;
const freshPolicy = train ? null : TurnRL.validate(require('./results/TurnCoach-MD-Items-MC48.json'));
const freshForecast = train ? null : require('./results/TurnCoach-MD-Items-Forecast.json');
const folder = process.env.RUN_DIR;
assert(folder && count > 0 && worker >= 0 && worker < count);
const file = path.join(folder, stage + '.' + worker + '.jsonl');
fs.writeFileSync(file, '');
const pool = Object.values(teams)
  .concat(require('../exploration/train.json'))
  .sort((a, b) => a.id.localeCompare(b.id));
const opponents = require('../exploration/challengers.json');
for (const t of [...pool, ...opponents]) teams[t.id] = t;
assert.equal(pool.length, 262);
assert.equal(opponents.length, 96);
const allTeams = [...pool, ...opponents];
assert.equal(new Set(allTeams.map((t) => t.id)).size, allTeams.length);
const lineup = (t) =>
  t.sets
    .map((p) => p.species)
    .sort()
    .join('/');
assert.equal(new Set(allTeams.map(lineup)).size, allTeams.length);
const styles = ['base', 'rush', 'safe', 'varied'];
const { observer } = require('./observer.cjs');
const start = Date.now();
let n = 0;
function run(base, variant) {
  const p = variant === 'fresh' ? freshPolicy : oldPolicy;
  const f = variant === 'fresh' ? freshForecast : oldForecast;
  const config = { ...base, record: train, model: p, strength: 100, eps: train ? 0.12 : 0 };
  const observations = [];
  const g = simulate({ ...config, observer: observer(config, p, f, observations, train, drill, !train) });
  if (train)
    for (const s of g.sides)
      s.history = s.history.map(({ x, lock, forced, item }) => ({ x, lock, forced, item }));
  fs.appendFileSync(file, JSON.stringify({ ...base, variant, ...g, observations }) + '\n');
  if (++n % 20 === 0 || n === 1)
    console.log(
      stage,
      worker,
      n,
      Math.round((Date.now() - start) / 1000),
      Math.round(process.memoryUsage().rss / 1e6),
    );
}
if (drill) {
  for (let i = 0; i < 160; i++) {
    if (i % count !== worker) continue;
    const id = 2096 + i,
      j = (i * 73) % pool.length,
      condition = ['mistyterrain', 'trickroom', 'tailwind', 'reflect', 'lightscreen'][i % 5];
    run(
      {
        id,
        condition,
        t: pool[j].id,
        o: pool[(j + 111) % pool.length].id,
        seed: 3010000 + id,
        side: 1 + (i % 2),
        style: styles[i % 4],
        previewMode: 'match',
        otherMode: 'wide',
      },
      'drill',
    );
  }
  // Increase coverage of rare, legal item holders without modifying any set.
  // Reserve pairings used by the standard schedule and the five field drills.
  const n = pool.length,
    used = new Set(),
    pair = (x, y) => [x, y].sort((a, b) => a - b).join(':');
  for (let i = 0; i < n; i++) {
    for (let r = 0; r < 8; r++) used.add(pair(i, (i + 9 + r * 13) % n));
    used.add(pair(i, (i + 111) % n));
  }
  const gear = ['Choice Band', 'Choice Specs', 'Choice Scarf', 'Assault Vest', 'Rocky Helmet'];
  for (let i = 0; i < 320; i++) {
    const item = gear[i % gear.length];
    const holders = pool.filter((t) => t.sets.some((m) => m.item === item));
    const t = holders[Math.floor(i / gear.length) % holders.length],
      j = pool.indexOf(t);
    let k = (i * 47 + 83) % n;
    while (j === k || used.has(pair(j, k))) k = (k + 1) % n;
    used.add(pair(j, k));
    const lead = t.sets.findIndex((m) => m.item === item) + 1;
    const order = [lead, ...[1, 2, 3, 4, 5, 6].filter((v) => v !== lead).slice(0, 2)].join('');
    const id = 2256 + i;
    if (id % count === worker)
      run(
        {
          id,
          gear: item,
          t: t.id,
          o: pool[k].id,
          seed: 3010000 + id,
          side: 1 + (i % 2),
          style: styles[i % 4],
          previewMode: order,
          otherMode: 'wide',
        },
        'gear',
      );
  }
} else if (train) {
  for (let round = 0; round < rounds; round++)
    for (let i = 0; i < pool.length; i++) {
      const id = round * pool.length + i;
      if (id % count !== worker) continue;
      const t = pool[i].id,
        o = pool[(i + 9 + round * 13) % pool.length].id;
      run(
        {
          id,
          t,
          o,
          seed: 3010000 + id,
          side: 1 + ((round + i) % 2),
          style: styles[(round + i) % 4],
          previewMode: (round + i) % 3 ? 'match' : 'wide',
          otherMode: (round + i) % 2 ? 'wide' : 'match',
        },
        'train',
      );
    }
} else {
  for (let j = 0; j < opponents.length; j++) {
    if (j % count !== worker) continue;
    for (let k = 0; k < rounds; k++)
      for (const side of [1, 2])
        for (const variant of ['old', 'fresh']) {
          const id = k * opponents.length + j;
          run(
            {
              id,
              t: pool[(id * 73 + 12) % pool.length].id,
              o: opponents[j].id,
              seed: 3020000 + id,
              side,
              style: styles[j % 4],
              previewMode: 'match',
              otherMode: j % 8 < 4 ? 'match' : 'wide',
            },
            variant,
          );
        }
  }
}
console.log('done', stage, n);
