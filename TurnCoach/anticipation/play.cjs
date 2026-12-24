'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { fork } = require('node:child_process');
const [stage, dir, countArg, workersArg, file] = process.argv.slice(2);
const offset = { train: 120000, search: 130000, valid: 140000, test: 160000, example: 170000 }[stage];
const count = Number(countArg),
  workers = Number(workersArg);
if (!offset || !(count >= 1 && count <= 1000) || !(workers >= 1 && workers <= 24))
  throw Error('stage dir count workers [model]');
const train = stage === 'train',
  test = stage === 'test',
  example = stage === 'example';
const names = train
  ? ['train.jsonl', 'train.csv']
  : test
    ? ['test.csv', 'predictions.csv', 'partial.csv']
    : example
      ? ['example.jsonl']
      : [stage + '.csv'];
const headers = [
  'stage,team,opp,policy,other,seed,side,pick,opick,outcome,turns,cap,fallback',
  'team,opp,seed,side,other,policy,turn,y,p,hit,uniform,prob,changed,candidates,kind,pivot,status',
  'team,opp,seed,side,turn,y,p',
];
const chunk = (name, i) => path.join(dir, name + '.part' + i);
if (!process.env.TC_SHARD) {
  fs.mkdirSync(dir, { recursive: true });
  let done = 0;
  for (let i = 0; i < workers; i++) {
    const proc = fork(__filename, process.argv.slice(2), {
      env: { ...process.env, TC_SHARD: String(i + 1) },
    });
    proc.on('exit', (code) => {
      if (code !== 0) {
        process.exitCode = 1;
        return;
      }
      if (++done !== workers) return;
      for (const name of names) {
        const rows = Array.from({ length: workers }, (_, i) => fs.readFileSync(chunk(name, i), 'utf8'))
          .join('')
          .trim()
          .split('\n')
          .sort();
        fs.writeFileSync(
          path.join(dir, name),
          (name.endsWith('.csv')
            ? headers[name === 'partial.csv' ? 2 : +(name === 'predictions.csv')] + '\n'
            : '') +
            rows.join('\n') +
            '\n',
        );
        console.log(name, rows.length);
      }
    });
  }
} else {
  const { simulate, teams, observation, mon } = require('../selfplay/sim.cjs');
  const { Dex, toID } = require(process.env.PS_ROOT || 'pokemon-showdown');
  require('../web/forecast.js');
  const F = TurnForecast;
  const mc = TurnRL.validate(require('../selfplay/results/TurnCoach-MD-SelfPlay-v1.json'));
  const network = train ? null : JSON.parse(fs.readFileSync(file, 'utf8'));
  const cs = Object.keys(teams).filter((id) => id.startsWith('C')),
    hs = Object.keys(teams).filter((id) => id.startsWith('H'));
  const styles = ['base', 'rush', 'safe', 'varied'],
    modes = ['match', 'core', 'wide', 'match'];
  const worker = Number(process.env.TC_SHARD) - 1;
  for (const name of names) fs.writeFileSync(chunk(name, worker), '');
  const cache = new Map();
  const command = (act, side) => {
    if (!act) return null;
    if (act.kind === 'switch') return 'switch ' + (act.index + 1);
    const slot = side.activeRequest.active[0].moves.findIndex(
      (m) => m.id === toID(act.name) && !m.disabled && m.pp !== 0,
    );
    return slot < 0 ? null : 'move ' + (slot + 1);
  };
  function state(s, seen, preview) {
    const ctx = { ...observation(s), seen, preview };
    const key = JSON.stringify(ctx);
    if (!process.env.FULL_CALC && cache.has(key)) return { ...cache.get(key), ctx };
    const ranked = Coach.rank(ctx);
    const f = F.extract(ranked, ctx);
    if (!f?.complete) throw Error('Invalid public state: ' + JSON.stringify(ctx));
    const val = { f };
    if (!train) {
      val.base = TurnRL.apply(ranked, ctx, mc, 100);
      val.u = F.prepare(val.base, ctx, f, network);
    }
    if (cache.size > 5000) cache.clear();
    if (!process.env.FULL_CALC) cache.set(key, val);
    return { ...val, ctx };
  }
  function observer(g, policy, theta, buffer) {
    const { t, o, seed, side, style } = g,
      me = side - 1;
    const memories = [{}, {}];
    const previews = (side === 1 ? [o, t] : [t, o]).map((id) => teams[id].sets.map((p) => p.species));
    let records = [];
    return {
      start(sides) {
        const controls = [null, null];
        records = [];
        for (const i of train ? [0, 1] : [me]) {
          const s = sides[i],
            other = s.foe;
          const publicMon = mon(other.active[0], false);
          const mem = memories[i];
          for (const k of Object.keys(mem)) if (F.num(k) === F.num(publicMon.species)) delete mem[k];
          if (s.requestState === 'move' && other.requestState === 'move') {
            if (train || theta || test) {
              const { f, base, u, ctx } = state(s, mem, previews[i]);
              const result = train ? null : F.adjust(base, u, theta || network.theta);
              if (theta) controls[i] = command(result.actions[0], s);
              records.push({
                i,
                turn: s.battle.turn,
                f,
                base,
                result,
                ctx: { ...ctx, seen: { ...mem } },
              });
            }
          }
          mem[publicMon.species] = { ...publicMon, boosts: {} };
        }
        return controls;
      },
      labels(sides) {
        if (!train && !test && !example) return;
        for (const r of records) {
          const { i, turn, f, base, result, ctx } = r;
          const a = sides[1 - i].choice.actions[0];
          if (!a || !['switch', 'move'].includes(a.choice)) continue;
          const m = a.choice === 'move' ? Dex.moves.get(a.moveid) : null;
          const y = !m ? 1 : F.pivot.has(m.name) ? 2 : m.category === 'Status' ? 3 : 0;
          const num = y === 1 ? F.num(mon(a.target, false).species) : 0;
          const idx = y === 1 ? f.targets.findIndex((p) => F.num(p.species) === num) : -1;
          if (y === 1 && idx === -1)
            throw Error(
              'Switch not in public candidates ' +
                JSON.stringify([g, i, ctx, num, a.target.species.name]),
            );
          if (train) {
            buffer[0] +=
              JSON.stringify({ id: [t, o, seed, i, turn], x: f.x, z: y === 1 ? f.z : [], y, idx }) + '\n';
          } else if (example) {
            if (result.forecast.changed)
              buffer[0] +=
                JSON.stringify({
                  id: [t, o, seed, side, turn],
                  ctx,
                  before: base.actions[0].title,
                  after: result.actions[0].title,
                  forecast: result.forecast,
                  y,
                  target: f.targets[idx]?.species,
                }) + '\n';
          } else {
            const { p, targets, changed } = result.forecast;
            if (policy === 'off' && f.x[15] < 2) {
              const partial = F.predict(network.partial.switch, f.x);
              buffer[2] += [t, o, seed, side, turn, +(y === 1), partial].join(',') + '\n';
            }
            const actual = targets.findIndex((k) => F.num(k.species) === num);
            buffer[1] +=
              [
                t,
                o,
                seed,
                side,
                style,
                policy,
                turn,
                +(y === 1),
                p,
                y === 1 ? +(actual === 0) : '',
                y === 1 ? 1 / targets.length : '',
                y === 1 ? targets[actual].prob : '',
                +changed,
                targets.length,
                y,
                result.forecast.pivot,
                result.forecast.status,
              ].join(',') + '\n';
          }
        }
      },
    };
  }
  const cases = train
    ? [['train', null]]
    : test
      ? [
          ['off', null],
          ['on', network.theta],
        ]
      : example
        ? [['on', network.theta]]
        : Object.entries(network.cases);
  let groups = 0,
    n = 0,
    started = Date.now();
  for (const t of cs)
    for (const o of test || example ? hs : cs) {
      if (o === t || groups++ % workers !== worker) continue;
      const buffer = names.map(() => '');
      for (let j = 0; j < count; j++) {
        const seed = offset + j;
        for (const side of train || example ? [1] : [1, 2])
          for (const [policy, theta] of cases) {
            const config = {
              t,
              o,
              seed,
              side,
              style: styles[j % 4],
              model: mc,
              strength: 100,
              previewMode: train ? ['match', 'wide', 'core', 'match'][j % 4] : 'match',
              otherMode: modes[j % 4],
              record: train && j % 3 === 0,
              eps: train && j % 5 === 0 ? 0.15 : 0,
            };
            const r = simulate({ ...config, observer: observer(config, policy, theta, buffer) });
            if (!example)
              buffer[+train] +=
                [
                  stage,
                  t,
                  o,
                  policy,
                  config.style,
                  seed,
                  side,
                  r.pick,
                  r.opick,
                  r.outcome,
                  r.turns,
                  r.cap,
                  r.fallback,
                ].join(',') + '\n';
            n++;
          }
      }
      names.forEach((name, i) => fs.appendFileSync(chunk(name, worker), buffer[i]));
      console.log(
        stage,
        worker,
        n,
        Math.round((Date.now() - started) / 1000) + 's',
        Math.round(process.memoryUsage().rss / 1e6),
      );
    }
}
