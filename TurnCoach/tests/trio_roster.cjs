'use strict';
// Offline worker inputs only. Enumerate every legal preview name, including
// temporary forms and forms that share an item with other forms.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.self = global.window = global;
for (const file of [
  'rl', 'base-policy', 'state-models', 'data', 'engine.bundle', 'prior', 'coach',
  'replacement', 'forecast-data', 'state-features', 'forecast', 'sim-runtime', 'trio',
  'training-pool', 'play-local', 'trio-roster',
]) {
  const name = file + '.js';
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web', name), 'utf8'), { filename: name });
}
BattleEngine.setData(CHAMPIONS_DATA);
const byName = (list) => new Map(list.map((x) => [x.name, x]));
const dex = LocalPS.Dex.mod('champions'),
  mons = byName(CHAMPIONS_DATA.species),
  moves = byName(CHAMPIONS_DATA.moves),
  items = byName(CHAMPIONS_DATA.items);
const { opponent } = TrioRoster;
const snapshot = () => JSON.stringify([LocalPS.teams, TURN_TRAINING_POOL, TURN_PRIOR, CHAMPIONS_DATA]);
const original = snapshot();

function validate(preview, seed) {
  Object.freeze(preview);
  const party = opponent(preview, seed);
  assert.equal(party.length, 6);
  assert.deepEqual(LocalPlay.checkParty(party), party);
  assert.deepEqual(party.map((p) => mons.get(p.species).num), preview.map((n) => mons.get(n).num));
  assert.equal(new Set(party.map((p) => p.item)).size, 6);
  for (const [i, p] of party.entries()) {
    const displayed = mons.get(preview[i]);
    assert(!dex.species.get(p.species).battleOnly);
    assert(!mons.get(p.species).mega);
    if (displayed.mega) {
      assert.equal(p.item, displayed.requiredItem);
      assert.equal(items.get(p.item).megaStone[p.species], displayed.name);
    } else if (!dex.species.get(displayed.name).battleOnly) assert.equal(p.species, displayed.name);
    const stone = items.get(p.item).megaStone;
    if (stone) assert(stone[p.species]);
    const attacks = p.moves.filter((n) => moves.get(n).category !== 'Status');
    if (p.species === 'Ditto') assert.deepEqual(p.moves, ['Transform']);
    else {
      assert.equal(p.moves.length, 4, p.species);
      assert(0 < attacks.length, p.species);
    }
    if (p.item === 'Assault Vest') assert.equal(attacks.length, p.moves.length);
  }
  return party;
}

const common = ['Garchomp', 'Gengar', 'Gyarados', 'Meowscarada', 'Lucario', 'Rotom-Heat'];
const entries = [...mons.values()].filter((m) => m.regulationEligible);
assert(entries.length >= 380);
let count = 0;
for (const m of entries) {
  for (const seed of [1, 17, 113]) {
    const preview = [m.name, ...common.filter((n) => mons.get(n).num !== m.num).slice(0, 5)];
    validate(preview, seed);
    count++;
  }
}
const transformed = ['Aegislash-Blade', 'Palafin-Hero', 'Castform-Snowy',
  'Mimikyu-Busted', 'Meowstic-F-Mega', 'Tatsugiri-Stretchy-Mega'];
assert.deepEqual(validate(transformed, 13).map((p) => p.species), [
  'Aegislash-Shield', 'Palafin', 'Castform', 'Mimikyu', 'Meowstic-F', 'Tatsugiri-Stretchy',
]);

const first = validate(common, 271);
assert.deepEqual(first, validate(common.slice().reverse(), 271).reverse());
const initial = JSON.stringify(first);
first[0].moves[0] = 'Missing';
first[0].points.hp = 999;
assert.equal(JSON.stringify(opponent(common, 271)), initial);
const variants = new Set();
for (let i = 0; i < 10; ++i) variants.add(JSON.stringify(validate(common, i)));
assert(variants.size > 1);
assert.throws(() => opponent(common.slice(0, 5), 1), /여섯/);
assert.throws(() => opponent(['Rotom-Wash', ...common.slice(1)], 1), /중복/);
assert.throws(() => opponent(['Missing', ...common.slice(1)], 1), /이름과 폼/);
assert.throws(() => opponent(common, 1.1), /설정/);
assert.equal(snapshot(), original);
console.log('Preview rosters OK:', entries.length, 'forms,', count, 'lineups,',
  'different items, seeded variation, invalid input, no mutation');
