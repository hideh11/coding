/* The written recommendations are editorial. Verify the roster, battle records and
 * named moves/items/abilities independently from the rendered guide. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
global.window = global;
require('../web/data.js');
require('../web/selfplay-data.js');
require('../web/squad-guides.js');
const source = require('../selfplay/teams.json');
const ko = (kind, en) => CHAMPIONS_DATA[kind].find((x) => x.name === en)?.ko || en;
const shortName = (set) =>
  set.species === 'Rotom-Wash' ? '워시로토무' : ko('species', set.species).split(' (')[0];
function games(file) {
  const raw = gunzipSync(
    fs.readFileSync(path.join(__dirname, '../selfplay/results', file + '.csv.gz')),
  ).toString();
  const [head, ...lines] = raw.trim().split(/\r?\n/),
    fields = head.split(',');
  return lines.map((line) => {
    const columns = line.split(',');
    assert.equal(columns.length, fields.length);
    return Object.fromEntries(fields.map((field, index) => [field, columns[index]]));
  });
}
const test = games('test').filter((r) => r.policy === 'on');
const repeat = games('repeat');
const wins = (rows) => rows.filter((r) => r.outcome === 'W').length;
const ids = source
  .filter((row) => row.id.startsWith('C'))
  .map((row) => row.id)
  .sort();
assert.equal(ids.length, 12);
assert.deepEqual(Object.keys(SQUAD_GUIDES).sort(), ids);
assert.deepEqual(SP_DATA.teams.map((r) => r.id).sort(), ids);
for (const t of SP_DATA.teams) {
  const g = SQUAD_GUIDES[t.id];
  assert.deepEqual(t.sets, source.find((row) => row.id === t.id).sets);
  assert.deepEqual(
    g.species,
    t.sets.map((s) => s.species),
  );
  assert.equal(g.pick, t.pick);
  assert.match(g.pick, /^[1-6]{3}$/);
  const selected = [...g.pick].map((n) => +n - 1);
  assert.equal(new Set(selected).size, 3);
  const named = (line, i) => line.includes(shortName(t.sets[i]));
  for (const i of selected) assert.ok(named(g.opening, i), t.id + ' opening ' + i);
  assert.ok(
    selected.some((i) => named(g.swap, i)),
    t.id + ' outgoing',
  );
  assert.ok(
    t.sets.some((_, i) => !selected.includes(i) && named(g.swap, i)),
    t.id + ' incoming',
  );
  assert.equal(g.roles.length, 6);
  g.roles.forEach((role, i) => {
    const p = t.sets[i];
    const options = [
      ko('items', p.item),
      ko('abilities', p.ability),
      ...p.moves.map((m) => ko('moves', m)),
    ];
    assert.ok(
      options.some((x) => x && role.includes(x)),
      t.id + ' role ' + i,
    );
  });
  const rows = test.filter((r) => r.team === t.id);
  assert.equal(rows.length, 640);
  assert.equal(wins(rows), t.w);
  assert.equal(rows.filter((r) => r.outcome === 'D').length, t.d);
  assert.equal(rows.filter((r) => r.outcome === 'L').length, t.l);
  const pool = t.fixed
    ? repeat.filter((r) => r.team === t.id && ['123', '213', '312'].includes(r.preview))
    : rows;
  const candidate = pool.filter((r) => r.pick === g.pick);
  assert.equal(candidate.length, t.pickGames);
  assert.equal(wins(candidate), t.pickWins);
  const counts = new Map();
  for (const r of pool) if (r.outcome === 'W') counts.set(r.pick, (counts.get(r.pick) || 0) + 1);
  assert.equal(Math.max(...counts.values()), t.pickWins);
}
console.log(
  '12 preset IDs, 72 role references, 12 default trios, alternative members and published records OK',
);
