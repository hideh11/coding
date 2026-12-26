'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
global.window = global;
require('../web/data.js');
const { candidates } = require('./refresh-pool.json');
const result = require('./results/refresh-110.json'),
  notes = require('./refresh-notes.json');
const ko = (k, v) => CHAMPIONS_DATA[k].find((p) => p.name === v)?.ko || v;
const names = (p) => ko('species', p.species);
const csv = [
  [
    '순위',
    '팀 번호',
    '구성',
    '자동 선출 승률(%)',
    '승',
    '무',
    '패',
    '기본 고정 승률(%)',
    '승',
    '무',
    '패',
    '대체 고정 승률(%)',
    '승',
    '무',
    '패',
    '기본 선봉',
    '기본 후속 A',
    '기본 후속 B',
    '대체 선봉',
    '대체 후속 A',
    '대체 후속 B',
    '슬롯',
    '포켓몬',
    '특성',
    '도구',
    '성격',
    '기술 1',
    '기술 2',
    '기술 3',
    '기술 4',
    'HP',
    '공격',
    '방어',
    '특수공격',
    '특수방어',
    '스피드',
    '역할',
    '구성 의도',
    '기본 선출 운영',
    '대체 선출 운영',
    '주의점',
  ],
];
const report = Object.fromEntries(
  ['auto', 'main', 'alt'].map((k) => [k, { w: 0, d: 0, l: 0, cap: 0, fallback: 0, decisions: 0 }]),
);
assert.equal(result.length, 12);
assert.deepEqual(result.map((t) => t.id).sort(), Object.keys(notes).sort());
const teams = result.map((record, index) => {
  const { id, main, alt, selection, ...stats } = record;
  const { sets } = candidates.find((c) => c.id === id);
  const note = notes[id];
  const { title, summary, intent, opening, swap, warning, roles } = note;
  assert.equal(note.main, main.pick, id);
  assert.equal(note.alt, alt.pick, id);
  assert.equal(roles.length, 6, id);
  assert(
    [title, summary, intent, opening, swap, warning, ...roles].every((s) => s?.trim().length),
    id,
  );
  const scores = [];
  for (const [key, r] of Object.entries({ auto: stats, main, alt })) {
    assert.equal(r.w + r.d + r.l, 48);
    scores.push(((100 * r.w) / 48).toFixed(2), r.w, r.d, r.l);
    for (const name of Object.keys(report[key])) report[key][name] += r[name];
  }
  const lineup = (p) => [...p].map((n) => names(sets[+n - 1]));
  for (const [i, p] of sets.entries()) {
    const row = [
      index + 1,
      id,
      title,
      ...scores,
      ...lineup(main.pick),
      ...lineup(alt.pick),
      i + 1,
      names(p),
      ko('abilities', p.ability),
      ko('items', p.item),
      ko('natures', p.nature),
      ...p.moves.map((m) => ko('moves', m)),
      ...['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((k) => p.points[k] || 0),
      roles[i],
      intent,
      opening,
      swap,
      warning,
    ];
    assert.equal(row.length, csv[0].length);
    csv.push(row);
  }
  const guide = {
    title,
    tag: title,
    summary,
    intent,
    opening,
    swap,
    warning,
    roles,
    pick: main.pick,
    species: sets.map((s) => s.species),
  };
  return { id, origin: id, title, sets, ...stats, main, alt, pick: main.pick, guide };
});
const write = (file, body) => {
  const target = path.resolve(__dirname, file);
  if (process.argv.includes('--check')) assert.equal(fs.readFileSync(target, 'utf8'), body);
  else fs.writeFileSync(target, body);
};
write('../web/league-data.js', 'window.LEAGUE = ' + JSON.stringify({ teams, report }) + ';\n');
write(
  'results/TurnCoach-1.10.0-Parties.csv',
  '\ufeff' +
    csv.map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\r\n') +
    '\r\n',
);
if (require('node:worker_threads').isMainThread) {
  console.table(report);
  console.log('Recommendations, 12 distinct lineups and 72 role descriptions verified');
}

if (process.argv.includes('--check')) {
  const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
  if (!isMainThread) {
    parentPort.postMessage(verifyLineups(workerData.start, workerData.count));
  } else {
    const count = Number(process.env.JOBS || 1);
    assert(Number.isInteger(count) && count >= 1 && count <= 12);
    const tasks = Array.from({length: count}, (_, start) => new Promise((resolve, reject) => {
      const worker = new Worker(__filename, {argv: ['--check'], workerData: {start, count}});
      worker.once('message', resolve);
      worker.once('error', reject);
      worker.once('exit', (code) => { if (code) reject(new Error('Verification process failed')); });
    }));
    Promise.all(tasks).then((reports) => {
      const verified = reports.reduce((sum, r) => sum + r.verified, 0);
      const retained = reports.reduce((sum, r) => sum + r.retained, 0);
      assert.equal(verified, 288);
      const clean = reports[0].clean;
      for (const r of reports.slice(1))
        for (const k of Object.keys(clean))
          for (const y of ['W','D','L']) clean[k][y] += r.clean[k][y];
      console.log('App preview worker matched', verified, 'team pairs across both seats. Clean pairs:', retained);
      console.table(clean);
    });
  }
}

function verifyLineups(start, count) {
  // Execute the shipped worker with its unabridged damage calculator, independent of the simulator.
  const vm = require('node:vm');
  const read = (file) =>
    vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web', file), 'utf8'), { filename: file });
  let reply;
  global.self = global;
  global.importScripts = (...files) => files.forEach(read);
  global.postMessage = (message) => { reply = message; };
  read('trio-worker.js');
  read('league-data.js');
  const { opponents } = require('./refresh-pool.json');
  const raw = require('node:zlib').gunzipSync(fs.readFileSync(path.join(__dirname, 'results/refresh-110.csv.gz')));
  const [head, ...rows] = raw.toString('utf8').trimEnd().split('\n');
  // The log contains only stage names, IDs, numbers and fixed enumeration fields.
  const fields = head.split(',');
  const by = new Map();
  for (const line of rows) {
    const values = line.split(',');
    assert.equal(values.length, fields.length);
    const row = Object.fromEntries(fields.map((k, i) => [k, values[i]]));
    if (row.stage !== 'test') continue;
    const key = row.t + '/' + row.o;
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(row);
  }
  assert.equal(by.size, 288);
  const methods = ['auto', 'main', 'alt'];
  const clean = Object.fromEntries(methods.map((key) => [key, { W: 0, D: 0, L: 0 }]));
  let verified = 0, retained = 0;
  for (const [index, t] of LEAGUE.teams.entries()) {
    if (index % count !== start) continue;
    console.log('Checking', t.id, 'against all 24 test opponents');
    for (const opponent of opponents.slice(24)) {
      const key = t.id + '/' + opponent.id;
      const group = by.get(key);
      assert.equal(group?.length, 6, key);
      const preview = opponent.sets.map((p) => p.species);
      reply = undefined;
      self.onmessage({ data: { team: t.sets, preview } });
      assert(!reply?.error && reply?.rows?.length, key + ' ' + reply?.error);
      const picks = {
        auto: reply.rows[0].pick.map((n) => n + 1).join(''),
        main: t.main.pick,
        alt: t.alt.pick,
      };
      for (const side of ['1', '2']) {
        const leg = group.filter((r) => r.side === side);
        assert.deepEqual(leg.map((r) => r.method).sort(), [...methods].sort());
        for (const r of leg) assert.equal(r.pick, picks[r.method], key + '/' + r.method);
      }
      verified++;
      // Drop the entire pair if any method in either seat required fallback or hit the turn limit.
      if (group.some((r) => Number(r.cap) || Number(r.fallback))) continue;
      retained++;
      for (const r of group) clean[r.method][r.outcome]++;
    }
  }
  return {verified, retained, clean};
}
