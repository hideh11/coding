'use strict';
// Export a spreadsheet-friendly UTF-8 CSV with Korean names and one row per strategy.
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
global.window = global;
require('../web/data.js');
require('../web/selfplay-data.js');
require('../web/pick-results.js');
const stats = require('./results/statistics.json');
const data = require('./plans.json');
const ko = new Map(CHAMPIONS_DATA.species.map((s) => [s.name, s.ko]));
const strategies = {
  base: '고정 기본',
  alt: '가이드 대체',
  trio: '자동 1순위',
  second: '자동 대안 1',
  third: '자동 대안 2',
  expanded: '고정 기본 · 확장 모델',
};
const rows = [
  [
    '파티 ID',
    '파티명',
    '조건',
    '상대 팀 수',
    '방식',
    '선봉',
    '후속 1',
    '후속 2',
    '전체 경기',
    '승',
    '무',
    '패',
    '승률(%)',
    '기본 대비 차이(%p)',
    '차이 하한 95%(%p)',
    '차이 상한 95%(%p)',
    '추가 승',
    '잃은 승',
    '상한 중단 경기',
    '기본 행동 사용 경기',
    '양쪽 예외 제외 후 쌍 수',
    '양쪽 예외 제외 후 차이(%p)',
  ],
];
for (const [id, [alt, condition]] of Object.entries(data)) {
  const { title, pick, sets } = SP_DATA.teams.find((t) => t.id === id);
  for (const [g, values] of Object.entries(stats[id])) {
    for (const [k, r] of Object.entries(values)) {
      const selection = k === 'alt' ? alt : ['base', 'expanded'].includes(k) ? pick : null;
      const names = selection
        ? [...selection].map((n) => ko.get(sets[n - 1].species))
        : ['상대별로 다름', '', ''];
      if (k === 'base' || k === 'alt') assert.equal(PICK_RESULTS[id][g][k], r.w);
      assert.equal(r.w + r.d + r.l, r.n);
      rows.push([
        id,
        title,
        g === 'general' ? '일반' : condition,
        g === 'general' ? 32 : 8,
        strategies[k],
        ...names,
        r.n,
        r.w,
        r.d,
        r.l,
        ((100 * r.w) / r.n).toFixed(3),
        r.diff,
        ...r.ci95,
        r.winsAdded,
        r.winsLost,
        r.cap,
        r.fallbackGames,
        r.cleanN,
        r.cleanDiff,
      ]);
    }
  }
}
assert.equal(rows.length, 133);
const csv =
  '\ufeff' +
  rows.map((r) => r.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(',')).join('\r\n') +
  '\r\n';
const target = path.join(__dirname, 'results', 'TurnCoach-1.5.0-Lineups.csv');
if (process.argv.includes('--check')) assert.equal(fs.readFileSync(target, 'utf8'), csv);
else fs.writeFileSync(target, csv);
