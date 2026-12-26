'use strict';
// Collect both sides of each episode. No hidden party data in the forecast input.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
process.env.TURNCOACH_TRACKING = '1';
const { simulate, teams, observation, mon, random } = require('../selfplay/sim.cjs');
const { Dex, toID } = require(process.env.PS_ROOT || 'pokemon-showdown');
require('./state-features.js');
require('../web/forecast.js');
const forecast = TurnForecast;
const oldPolicy = TurnRL.validate(require('../selfplay/results/TurnCoach-MD-SelfPlay-v1.json'));
const oldForecast = require('../anticipation/results/TurnCoach-MD-Forecast-v1.json');
const [stage, workerArg, countArg, roundsArg] = process.argv.slice(2);
assert(['train', 'drill', 'test'].includes(stage));
const drill = stage === 'drill';
const train = stage === 'train' || drill,
  worker = +workerArg,
  count = +countArg,
  rounds = +roundsArg;
const freshPolicy = train ? null : TurnRL.validate(require('./results/TurnCoach-MD-State-MC48.json'));
const freshForecast = train ? null : require('./results/TurnCoach-MD-State-Forecast.json');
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
const lineup = (t) => t.sets.map((p) => p.species).sort().join('/');
assert.equal(new Set(allTeams.map(lineup)).size, allTeams.length);
const styles = ['base', 'rush', 'safe', 'varied'];
const command = (a, s) => {
  if (!a) return;
  if (a.kind === 'switch') return 'switch ' + (a.index + 1);
  const i = s.activeRequest.active[0].moves.findIndex(
    (m) => m.id === toID(a.name) && !m.disabled && m.pp !== 0,
  );
  if (i >= 0) return 'move ' + (i + 1);
};
function observer(g, policy, net, observations) {
  const first = g.side - 1;
  const memories = [{}, {}],
    previews = (first ? [g.t, g.o] : [g.o, g.t]).map((id) => teams[id].sets.map((p) => p.species));
  const consumed = new Set(),
    rng = random('look' + g.seed);
  let from = 0,
    states = [],
    initialized = false;
  return {
    start(sides) {
      const controls = [null, null];
      if (drill && !initialized) {
        // Deliberately condition the initial state. No extra turn or reward is created.
        initialized = true;
        const side = sides[first],
          source = side.active[0],
          field = side.battle.field;
        const effect = Dex.moves.get(g.condition);
        if (g.condition === 'trickroom') field.addPseudoWeather('trickroom', source, effect);
        else if (g.condition === 'mistyterrain') field.setTerrain('mistyterrain', source, effect);
        else side.addSideCondition(g.condition, source, effect);
        const state = observation(side).field;
        assert(
          {
            trickroom: state.isTrickRoom,
            mistyterrain: state.terrain === 'Misty',
            tailwind: state.attackerSide.isTailwind,
            reflect: state.attackerSide.isReflect,
            lightscreen: state.attackerSide.isLightScreen,
          }[g.condition],
        );
      }
      const log = sides[0].battle.log;
      for (; from < log.length; from++) {
        const [, event, actor] = log[from].split('|');
        if (event === '-enditem') consumed.add(actor);
        if (event === '-item') consumed.delete(actor);
      }
      states = [];
      for (const i of train ? [0, 1] : [first]) {
        const s = sides[i],
          other = s.foe,
          p = other.active[0];
        const mem = memories[i],
          opp = mon(p, false);
        if (consumed.has(p.toString())) {
          opp.item = 'none';
          opp.itemConsumed = true;
          opp.itemState = 'used';
        }
        for (const k of Object.keys(mem)) if (forecast.num(k) === forecast.num(opp.species)) delete mem[k];
        if (s.requestState === 'move' && other.requestState === 'move') {
          const ctx = { ...observation(s), foe: opp, seen: mem, preview: previews[i] };
          ctx.team.forEach((a, j) => {
            if (!s.pokemon[j].item && s.pokemon[j].set.item) a.itemConsumed = true;
          });
          const ranked = Coach.rank(ctx),
            f = forecast.extract(ranked, ctx);
          if (!f?.complete) throw Error('No public sample ' + [g.t, g.o, i, s.battle.turn]);
          assert.equal(f.x.length, 70);
          const use = !train || ((g.id + i) % 3 !== 0 && rng() > 0.12);
          let result;
          if (use) {
            const base = TurnRL.apply(ranked, ctx, policy, 100);
            result = forecast.adjust(base, forecast.prepare(base, ctx, f, net), net.theta);
            controls[i] = command(result.actions[0], s);
          }
          states.push({ i, f, turn: s.battle.turn, use, changed: !!result?.forecast.changed, ctx });
        }
        mem[opp.species] = { ...opp, boosts: {} };
      }
      return controls;
    },
    labels(sides) {
      for (const { i, f, turn, use, changed, ctx } of states) {
        const a = sides[1 - i].choice.actions[0];
        if (!a || !['switch', 'move'].includes(a.choice)) continue;
        const m = a.choice === 'move' ? Dex.moves.get(a.moveid) : null;
        const y = !m ? 1 : forecast.pivot.has(m.name) ? 2 : m.category === 'Status' ? 3 : 0;
        const id = y === 1 ? forecast.num(mon(a.target, false).species) : 0;
        const idx = y === 1 ? f.targets.findIndex((p) => forecast.num(p.species) === id) : -1;
        if (y === 1 && idx < 0)
          throw Error('Unobserved target ' + JSON.stringify([g.t, g.o, turn, id, ctx.seen]));
        const rec = { i, turn, y, idx, use, changed };
        if (train) Object.assign(rec, { x: f.x, z: y === 1 ? f.z : [] });
        else {
          for (const [k, b] of [
            ['old', oldForecast],
            ['fresh', freshForecast],
          ]) {
            const q = forecast.probabilities(f, b);
            rec[k] = [q.p, y === 1 && forecast.num(q.targets[0]?.species) === id ? 1 : 0];
          }
        }
        observations.push(rec);
      }
    },
  };
}
const start = Date.now();
let n = 0;
function run(base, variant) {
  const p = variant === 'fresh' ? freshPolicy : oldPolicy;
  const f = variant === 'fresh' ? freshForecast : oldForecast;
  const config = { ...base, record: train, model: p, strength: 100, eps: train ? 0.12 : 0 };
  const observations = [];
  const g = simulate({ ...config, observer: observer(config, p, f, observations) });
  if (train) for (const s of g.sides) s.history = s.history.map(({ x }) => ({ x }));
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
        seed: 1800000 + id,
        side: 1 + (i % 2),
        style: styles[i % 4],
        previewMode: 'match',
        otherMode: 'wide',
      },
      'drill',
    );
  }
} else if (train) {
  for (let round = 0; round < rounds; round++)
    for (let i = 0; i < pool.length; i++) {
      const id = round * pool.length + i;
      if (id % count !== worker) continue;
      const t = pool[i].id,
        o = pool[(i + 7 + round * 13) % pool.length].id;
      run(
        {
          id,
          t,
          o,
          seed: 1800000 + id,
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
              seed: 1900000 + id,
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
