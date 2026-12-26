'use strict';
process.env.TURNCOACH_TRACKING = '1';
process.env.TURNCOACH_ITEMS = '1';
const { teams, observation, mon, random } = require('../selfplay/sim.cjs');
const { Dex, toID } = require(process.env.PS_ROOT || 'pokemon-showdown');
const assert = require('node:assert/strict');
require('../retrain/state-features.js');
require('../web/forecast.js');
const forecast = TurnForecast;
const oldForecast = require('../retrain/results/TurnCoach-MD-State-Forecast.json');
const gear = new Map(CHAMPIONS_DATA.items.map((m) => [toID(m.name), m.name]));
const command = (a, s) => {
  if (!a) return;
  if (a.kind === 'switch') return 'switch ' + (a.index + 1);
  const i = s.activeRequest.active[0].moves.findIndex(
    (m) => m.id === toID(a.name) && !m.disabled && m.pp !== 0,
  );
  if (i >= 0) return 'move ' + (i + 1);
};
function observer(g, policy, net, observations = [], train = false, drill = false, compare = false) {
  const known = new Map();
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
      if (drill && g.condition && !initialized) {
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
        const [, event, actor, detail, ...tail] = log[from].split('|');
        if (event === '-enditem') known.delete(actor);
        if (event === '-item' && gear.has(toID(detail))) known.set(actor, gear.get(toID(detail)));
        if (['-heal', '-damage', '-activate'].includes(event)) {
          const why = [detail, ...tail].find((v) => v?.startsWith('[from] item: '));
          const item = why && gear.get(toID(why.slice(13)));
          const source = tail.find((v) => v.startsWith('[of] '))?.slice(5) || actor;
          if (item && !consumed.has(source)) known.set(source, item);
        }
        if (event === '-enditem') consumed.add(actor);
        if (event === '-item') consumed.delete(actor);
      }
      states = [];
      for (const i of [0, 1]) {
        const s = sides[i],
          other = s.foe,
          p = other.active[0];
        const mem = memories[i],
          opp = mon(p, false);
        if (known.has(p.toString())) opp.item = known.get(p.toString());
        if (consumed.has(p.toString())) {
          opp.item = 'none';
          opp.itemConsumed = true;
          opp.itemState = 'used';
        }
        for (const k of Object.keys(mem)) if (forecast.num(k) === forecast.num(opp.species)) delete mem[k];
        const ctx = s.requestState
          ? { ...observation(s), foe: opp, seen: { ...mem }, preview: previews[i] }
          : null;
        if (ctx) controls[i] = { ctx };
        if ((train || i === first) && s.requestState === 'move' && other.requestState === 'move') {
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
            controls[i].override = command(result.actions[0], s);
          }
          controls[i].ranked = ranked;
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
        else if (compare) {
          for (const [k, b] of [
            ['old', oldForecast],
            ['fresh', require('./results/TurnCoach-MD-Items-Forecast.json')],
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
module.exports = { observer };
