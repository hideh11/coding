'use strict';
// Replay every distinct preview with the unmodified calculator shipped in the app.
// Do not import selfplay/sim.cjs here. It deliberately optimizes the damage path.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const { gunzipSync } = require('node:zlib');
const { availableParallelism } = require('node:os');
const { isMainThread, Worker, parentPort, workerData } = require('node:worker_threads');

function readRows() {
  const file = path.join(__dirname, '../exploration/results/evaluation.csv.gz');
  const [header, ...lines] = gunzipSync(fs.readFileSync(file)).toString('utf8').trim().split(/\r?\n/);
  const columns = 't,o,seed,side,style,otherMode,group,variant,pick,opick,outcome,turns,cap,fallback';
  assert.equal(header, columns);
  // This export contains only unquoted IDs, numbers and fixed category codes.
  return lines
    .map((line) => {
      const fields = line.split(',');
      assert.equal(fields.length, 14);
      const [t, o, seed, side, , , group, variant, pick] = fields;
      return { t, o, seed, side, group, variant, pick };
    })
    .filter((row) => ['trio', 'second', 'third'].includes(row.variant));
}

function groupRows(rows) {
  const plans = Object.keys(require('../exploration/plans.json'));
  const opponents = require('../exploration/evaluation.json');
  assert.equal(plans.length, 12);
  assert.equal(opponents.length, 128);
  const pairs = new Map();
  for (const [i, t] of plans.entries()) {
    for (const [j, { id: o }] of opponents.entries()) {
      const target = j < 96;
      if (target && Math.floor(j / 8) !== i) continue;
      const seeds = new Set();
      for (let k = 0; k < (target ? 4 : 1); ++k)
        for (const side of [1, 2]) seeds.add(1520000 + (i * 128 + j) * 4 + k + '/' + side);
      pairs.set(t + '/' + o, {
        t,
        o,
        group: target ? 'target' : 'general',
        seeds,
        expect: null,
        n: seeds.size,
      });
    }
  }
  assert.equal(pairs.size, 480);
  assert.equal(rows.length, 1536);
  for (const { t, o, seed, side, group, pick } of rows) {
    const id = t + '/' + o,
      p = pairs.get(id);
    assert.ok(p, '예정에 없는 조합 ' + id);
    assert.equal(group, p.group, id);
    assert.ok(p.seeds.delete(seed + '/' + side), '중복 또는 예상 밖의 경기 ' + id + ' ' + seed + '/' + side);
    assert.match(pick, /^[1-6]{3}$/);
    if (p.expect !== null) assert.equal(pick, p.expect, '시드나 진영에 따라 선출이 달라짐 ' + id);
    p.expect = pick;
  }
  for (const [id, p] of pairs) assert.equal(p.seeds.size, 0, '누락된 경기 ' + id);
  return [...pairs.values()];
}

function replay(batch) {
  global.window = global;
  for (const file of ['data', 'engine.bundle', 'prior', 'coach', 'selfplay-data', 'trio']) {
    const filename = path.join(__dirname, '../web/' + file + '.js');
    vm.runInThisContext(fs.readFileSync(filename, 'utf8'), { filename });
  }
  const teams = new Map(SP_DATA.teams.map(({ id, sets }) => [id, sets]));
  const previews = new Map(
    require('../exploration/evaluation.json').map(({ id, sets }) => [id, sets.map((p) => p.species)]),
  );
  return batch.map(({ t, o, expect, n }) => {
    const candidates = Trio.rank(teams.get(t), previews.get(o));
    assert.equal(candidates.length, 60, t + '/' + o);
    const actual = candidates
      .slice(0, 3)
      .map((r) => r.pick.map((i) => i + 1).join(''))
      .join('/');
    return { t, o, n, expect, actual };
  });
}

function runBatch(batch) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: batch });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (code) reject(new Error('선출 검증 작업이 종료되었습니다. 코드 ' + code));
    });
  });
}

async function main() {
  const rows = readRows();
  const lists = ['trio', 'second', 'third'].map((v) => groupRows(rows.filter((r) => r.variant === v)));
  const groups = lists[0].map((g, i) => ({
    ...g,
    expect: lists.map((list) => list[i].expect).join('/'),
    n: g.n * 3,
  }));
  const workers = Math.min(6, availableParallelism?.() || 1);
  const batches = Array.from({ length: workers }, () => []);
  groups.forEach((g, i) => batches[i % workers].push(g));
  const results = (await Promise.all(batches.map(runBatch))).flat();
  const missed = results.filter((p) => p.expect !== p.actual);
  const games = results.reduce((sum, p) => sum + p.n, 0);
  const affected = missed.reduce((sum, p) => sum + p.n, 0);
  assert.equal(results.length, 480);
  assert.equal(games, 4608);
  console.log(
    '앱 원본 선출 재현 · 조합 ' +
      (results.length - missed.length) +
      '/' +
      results.length +
      ' 일치 · 경기 ' +
      (games - affected) +
      '/' +
      games +
      ' 일치',
  );
  if (missed.length) console.table(missed);
  assert.equal(missed.length, 0, '실험용 계산기와 앱의 상위 세 선출 불일치');
}
if (isMainThread)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
else parentPort.postMessage(replay(workerData));
