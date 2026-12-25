'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
global.window = global;
require('../web/data.js');
const roster = [...require('../selfplay/teams.json'), ...require('./train.json')];
const notes = { ...require('./notes-a.json'), ...require('./notes-b.json') };
const result = require('./results/league.json'),
  comparison = require('./results/reference.json');
assert.equal(result.length, 12);
assert.equal(Object.keys(notes).length, 12);
const lang = (k, v) => CHAMPIONS_DATA[k].find((s) => s.name === v)?.ko || v;
const names = (s) => lang('species', s.species);
const csv = [
  [
    '순위',
    '팀',
    '이름',
    '자동 선출 승',
    '무',
    '패',
    '승률(%)',
    '고정 기본 승',
    '고정 대체 승',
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
  ],
];
const teams = result.map(({ id, w, d, l, selection, main, alt }, index) => {
  const sets = roster.find((t) => t.id === id).sets;
  const g = notes[id];
  assert(
    g && g.title && g.summary && g.intent && g.opening && g.swap && g.warning && g.roles?.length === 6,
    id,
  );
  assert.equal(main.pick, selection.main);
  assert.equal(alt.pick, selection.alt);
  for (const r of [main, alt, { w, d, l }]) assert.equal(r.w + r.d + r.l, 96);
  const picked = (r) => [...r.pick].map((i) => names(sets[+i - 1]));
  for (const [i, s] of sets.entries()) {
    const row = [
      index + 1,
      id,
      g.title,
      w,
      d,
      l,
      ((100 * w) / 96).toFixed(2),
      main.w,
      alt.w,
      ...picked(main),
      ...picked(alt),
      i + 1,
      names(s),
      lang('abilities', s.ability),
      lang('items', s.item),
      lang('natures', s.nature),
      ...s.moves.map((m) => lang('moves', m)),
      ...['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((k) => s.points[k] || 0),
    ];
    assert.equal(row.length, csv[0].length);
    csv.push(row);
  }
  return {
    id: 'L16' + id,
    origin: id,
    title: g.title,
    sets,
    w,
    d,
    l,
    main,
    alt,
    pick: main.pick,
    guide: { ...g, pick: main.pick, tag: g.title, species: sets.map((s) => s.species) },
  };
});
const write = (file, content) => {
  const target = path.resolve(__dirname, file);
  if (process.argv.includes('--check')) assert.equal(fs.readFileSync(target, 'utf8'), content);
  else fs.writeFileSync(target, content);
};
write('../web/league-data.js', 'window.LEAGUE = ' + JSON.stringify({ teams, comparison }) + ';\n');
write(
  'results/TurnCoach-1.6.0-Parties.csv',
  '\ufeff' +
    csv.map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\r\n') +
    '\r\n',
);
