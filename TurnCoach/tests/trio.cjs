'use strict';
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
global.window = global;
for (const file of [
  'data.js',
  'engine.bundle.js',
  'prior.js',
  'coach.js',
  'selfplay-data.js',
  'trio.js',
]) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'web', file), 'utf8'), {
    filename: file,
  });
}
const team = (id) => SP_DATA.teams.find((t) => t.id === id).sets;
const rain = team('C06'),
  preview = team('C01').map((p) => p.species);
const species = new Map(CHAMPIONS_DATA.species.map((s) => [s.name, s]));
const kor = preview.map((name) => species.get(name).ko);
function validate(out, own, n) {
  assert.equal(out.length, n);
  assert.equal(new Set(out.map((row) => row.pick.join(','))).size, n);
  for (const [i, row] of out.entries()) {
    const { pick, score, reasons, synergy, caution, matchups } = row;
    assert.equal(new Set(pick).size, 3);
    assert.ok(pick.every((j) => Number.isInteger(j) && own[j]));
    assert.ok(pick[1] < pick[2]);
    assert.ok(Number.isFinite(score));
    if (i) assert.ok(score <= out[i - 1].score);
    assert.equal(reasons.length, 3);
    assert.equal(matchups.length, 6);
    for (const s of [...reasons, synergy, caution, ...matchups.map((x) => x.detail)]) {
      assert.match(s, /[가-힣]/);
      assert.doesNotMatch(s, /undefined|null|NaN|Infinity|승률/);
    }
    for (const r of reasons) assert.ok(kor.some((name) => r.includes('상대 ' + name)));
    assert.ok(kor.some((name) => caution.includes('상대 ' + name)));
    for (const { index, move } of matchups) {
      assert.ok(pick.includes(index));
      assert.ok(move === '' || own[index].moves.includes(move));
    }
  }
}
const before = structuredClone([rain, preview]);
const rows = Trio.rank(rain, preview);
validate(rows, rain, 60);
assert.deepEqual([rain, preview], before);
assert.ok(
  rows.some((r) => r.reasons.some((s) => s.includes('메가대짱이')) && r.synergy.includes('쓱쓱')),
);
const stale = rain.map((p) => ({
  ...p,
  selected: false,
  fainted: true,
  hpPercent: 0,
  currentHP: 0,
  disabledMoves: p.moves,
  boosts: { atk: -6 },
  status: 'brn',
  trapped: true,
  lockedMove: 'Protect',
}));
const reversed = Trio.rank(stale, [...preview].reverse());
assert.deepEqual(
  reversed,
  rows.map((r) => ({ ...r, matchups: [...r.matchups].reverse() })),
);
for (const [n, expected] of [
  [3, 3],
  [4, 12],
  [5, 30],
]) {
  const own = team('C01').slice(0, n);
  const result = Trio.rank(own, preview);
  validate(result, own, expected);
  if (n === 3) assert.deepEqual(result, Trio.rank(own, preview));
}
// The preview cannot supply moves or HP, and a different preview must affect the answer.
const alt = team('C03').map((p) => p.species);
assert.notDeepEqual(
  Trio.rank(rain.slice(0, 3), alt).map((r) => r.score),
  Trio.rank(rain.slice(0, 3), preview).map((r) => r.score),
);
const fixed = [
  { ...rain[1], species: 'Swampert-Mega', ability: 'Swift Swim' },
  { ...rain[5], species: 'Gengar-Mega', ability: 'Shadow Tag', item: 'Gengarite' },
  rain[0],
  rain[2],
];
const legal = Trio.rank(fixed, preview);
validate(legal, fixed, 6);
assert.ok(legal.every((r) => !(r.pick.includes(0) && r.pick.includes(1))));
const grass = team('C08').slice(0, 3);
assert.ok(Trio.rank(grass, preview).some((r) => r.synergy.includes('곡예')));
const support = [{ ...rain[0], moves: ['Roost', '', ''] }, ...rain.slice(1, 3)];
const noAttack = Trio.rank(support, ['Ditto', ...preview.slice(1)]);
assert.ok(noAttack.every((r) => r.matchups[0].move === '' && /변신/.test(r.matchups[0].detail)));
for (const [own, foes] of [
  [null, preview],
  [rain, null],
  [rain, preview.slice(0, 5)],
  [rain, preview.concat('Ditto')],
  [rain, preview.map(() => preview[0])],
  [rain, ['nonsense', ...preview.slice(1)]],
  [rain, [{ species: 'Garchomp', hpPercent: 10 }, ...preview.slice(1)]],
  [rain, ['Rotom-Heat', 'Rotom-Wash', ...preview.slice(2)]],
  [rain.slice(0, 2), preview],
  [rain.concat(rain[1]), preview],
  [fixed.slice(0, 3), preview],
  [[null, ...rain.slice(1)], preview],
  [[rain[1], ...rain.slice(1)], preview],
  ...[
    { moves: [] },
    { moves: ['Surf', 'Surf'] },
    { moves: ['Unknown'] },
    { ability: 'Unknown' },
    { nature: 'Unknown' },
    { item: 'Unknown' },
    { points: { atk: 33 } },
  ].map((changes) => [[{ ...rain[0], ...changes }, ...rain.slice(1)], preview]),
])
  assert.throws(() => Trio.rank(own, foes), /[가-힣]/);
console.log(
  'Trio.rank 검증 통과 · 3~6마리 조합 수, 순서·상태 독립성, 날씨·필드, 메가 제한, 설명 및 예외 처리',
);
