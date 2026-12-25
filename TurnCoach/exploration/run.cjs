'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { simulate, teams } = require('../selfplay/sim.cjs');
const plans = require('./plans.json');
require('../web/selfplay-data.js');
const [mode, index = '0', n = '1'] = process.argv.slice(2);
assert(['pairs', 'train', 'trios', 'options', 'policy'].includes(mode));
assert(Number.isInteger(+n) && Number.isInteger(+index) && +index >= 0 && +index < +n);
const train = require('./train.json'),
  test = require('./evaluation.json');
for (const t of [...train, ...test]) teams[t.id] = t;
const base = TurnRL.validate(require('../selfplay/results/TurnCoach-MD-SelfPlay-v1.json'));
if (mode === 'trios' || mode === 'options') require('../web/trio.js');
const expanded = mode === 'policy' && TurnRL.validate(require('./results/TurnCoach-MD-Expanded-v1.json'));
const folder = process.env.RUN_DIR || path.join(__dirname, 'work');
fs.mkdirSync(folder, { recursive: true });
const file = path.join(folder, mode + '.' + index + '.jsonl');
fs.writeFileSync(file, '');
let count = 0;
function save(row) {
  fs.appendFileSync(file, JSON.stringify(row) + '\n');
  if (++count % 48 === 0) console.log(mode, index, count, Math.round(process.memoryUsage().rss / 1e6));
}
const styles = ['base', 'rush', 'safe', 'varied'];
if (mode === 'train') {
  const offsets = [1, 29, 73, 101, 53, 17];
  // Each team plays once per role and round. All pairings are distinct.
  for (const [r, off] of offsets.entries())
    for (let i = 0; i < train.length; i++) {
      const id = r * train.length + i;
      if (id % n !== +index) continue;
      const t = train[i].id,
        o = train[(i + off) % train.length].id;
      const seed = 1510000 + id,
        side = 1 + ((i + r) % 2),
        style = styles[(i + r) % 4];
      const a = (i + 2 * r) % 3 === 0 ? 'wide' : 'match',
        b = (i + r) % 3 === 1 ? 'wide' : 'match';
      const out = simulate({
        t,
        o,
        seed,
        side,
        style,
        record: true,
        model: base,
        strength: 100,
        eps: 0.12,
        previewMode: a,
        otherMode: b,
      });
      for (const player of out.sides) player.history = player.history.map(({ x }) => ({ x }));
      save({ id, t, o, seed, side, style, a, b, ...out });
    }
} else {
  let group = 0;
  for (const [i, t] of Object.keys(plans).entries()) {
    const def = SP_DATA.teams.find((x) => x.id === t);
    assert.deepEqual(def.sets, teams[t].sets);
    const alt = plans[t][0];
    for (const [j, { id: o, sets }] of test.entries()) {
      const cond = j < 96;
      if ((cond && Math.floor(j / 8) !== i) || (mode === 'policy' && cond)) continue;
      if (group++ % n !== +index) continue;
      const picks =
        mode === 'trios' || mode === 'options'
          ? Trio.rank(
              def.sets,
              sets.map((x) => x.species),
            )
              .slice(...(mode === 'trios' ? [0, 1] : [1, 3]))
              .map((r) => r.pick.map((k) => k + 1).join(''))
          : mode === 'policy'
            ? [def.pick]
            : [def.pick, alt];
      for (let k = 0; k < (cond ? 4 : 1); k++)
        for (const side of [1, 2]) {
          const seed = 1520000 + (i * 128 + j) * 4 + k;
          const style = styles[(j + i + k) % 4],
            otherMode = (Math.floor(j / 2) + k + i) % 2 ? 'match' : 'wide';
          const config = { t, o, seed, side, style, otherMode, model: expanded || base, strength: 100 };
          const games = picks.map((previewMode) => simulate({ ...config, previewMode }));
          for (const [p, g] of games.entries()) {
            assert.equal(g.pick, picks[p]);
            assert.equal(g.opick, games[0].opick);
          }
          save({ t, o, seed, side, style, otherMode, group: cond ? 'target' : 'general', games });
        }
    }
  }
}
console.log('finished', mode, index, count);
