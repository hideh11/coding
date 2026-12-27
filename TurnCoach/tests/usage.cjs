'use strict';
// Exercise the same options used for the floating threat text and the seeded
// preview worker. The supplied battle state is an observation, never a prior.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.self = global.window = global;
for (const file of [
  'rl', 'base-policy', 'state-models', 'data', 'engine.bundle', 'prior', 'coach',
  'replacement', 'forecast-data', 'state-features', 'forecast', 'sim-runtime',
  'training-pool', 'play-local', 'trio-roster',
]) {
  const name = file + '.js';
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web', name), 'utf8'), { filename: name });
}
BattleEngine.setData(CHAMPIONS_DATA);
const priors = JSON.stringify(TURN_PRIOR);
const team = [{
  species: 'Rillaboom', ability: 'Grassy Surge', item: '', selected: true, hpPercent: 100,
  moves: ['Wood Hammer', 'Grassy Glide'], nature: 'Adamant', points: { hp: 32, atk: 32, spe: 2 },
}];

function predict(info, seen = {}) {
  const foe = { species: 'Salamence', hpPercent: 100, ...info };
  const input = { team, foe, field: {}, seen };
  const before = JSON.stringify(input);
  const ctx = Coach.opponent(foe, input.field, seen);
  const result = Coach.rank(input);
  assert.equal(JSON.stringify(input), before, 'a prediction changed the observed state');
  assert(result.actions.length > 0, JSON.stringify(info) + ' ' + result.threat);
  assert.deepEqual(result.candidates, ctx.foe.moves);
  assert.deepEqual(result.candidates, ctx.opts.map(([name]) => name));
  return result;
}

for (const info of [
  {}, { ability: 'Intimidate' }, { ability: 'Intimidate', item: 'Salamencite' },
  { ability: 'Aerilate' }, { species: 'Salamence-Mega' }, { item: 'Salamencite' },
]) {
  const result = predict(info);
  assert(!result.candidates.includes('Hurricane'), JSON.stringify(info));
  assert(result.candidates.includes('Double-Edge'), JSON.stringify(info));
  assert(!result.threat.includes('폭풍'));
  assert.equal(result.opponent.item, 'Salamencite');
  if (info.ability === 'Intimidate') {
    assert.equal(result.opponent.species, 'Salamence');
    assert.equal(result.opponent.ability, info.ability);
  }
  if (info.species === 'Salamence-Mega' || info.ability === 'Aerilate') {
    assert.equal(result.opponent.species, 'Salamence-Mega');
    assert.equal(result.opponent.ability, 'Aerilate');
  }
}

// Once another Pokémon has Mega Evolved, or the item contradicts the
// projection, use the regular form. A confirmed attack always takes priority.
const otherMega = { Gengar: { species: 'Gengar-Mega', hpPercent: 0, fainted: true } };
for (const result of [predict({}, otherMega), predict({ item: 'Life Orb' }), predict({ item: 'none' })]) {
  assert.equal(result.opponent.species, 'Salamence');
  assert.notEqual(result.opponent.item, 'Salamencite');
  assert(result.candidates.includes('Hurricane'));
}
assert.equal(predict({ lastUsed: { name: 'Hurricane' } }).candidates[0], 'Hurricane');
assert.deepEqual(predict({ moves: ['Hurricane'] }).candidates, ['Hurricane']);
assert.deepEqual(predict({ species: 'Salamence-Mega', moves: ['Hurricane'] }).candidates, ['Hurricane']);
// A revealed Mega-only ability is still evidence of form even when the
// observed move was absent from both sets of usage statistics.
for (const record of [{ moves: ['Hurricane'] }, { lastUsed: { name: 'Hurricane' } }]) {
  const result = predict({ ability: 'Aerilate', ...record });
  assert.equal(result.candidates[0], 'Hurricane');
  assert.equal(result.opponent.species, 'Salamence-Mega');
  assert.equal(result.opponent.ability, 'Aerilate');
  assert.equal(result.opponent.item, 'Salamencite');
}
// A move from the recent list must not send an unknown set back to the
// ordinary form simply because it was missing in the previous month's top 10.
for (const name of ['Thrash', 'Temper Flare']) {
  const result = predict({ lastUsed: { name } });
  assert.equal(result.candidates[0], name);
  assert.equal(result.opponent.item, 'Salamencite');
  assert(!result.candidates.includes('Hurricane'));
}

// Check the current bundled profiles and the actual worker draws, including
// species for which the ordinary form is the more common one.
const updated = ['Salamence', 'Gengar', 'Metagross', 'Gyarados', 'Baxcalibur', 'Blaziken',
  'Swampert', 'Clefable', 'Staraptor', 'Golisopod', 'Dragonite'];
const slots = ['Garchomp', 'Gengar', 'Gyarados', 'Meowscarada', 'Lucario', 'Rotom-Heat'];
const trials = 512;
for (const name of updated) {
  const rows = Coach.usage(name);
  const mega = rows.find((r) => r.name === name + '-Mega');
  const base = rows.find((r) => r.name === name);
  assert(base && mega && base.share > 0 && mega.share > 0);
  assert(Math.abs(mega.share + base.share - 1) < 1e-10);
  assert.notEqual(mega.share, mega.prior.count / (base.prior.count + mega.prior.count), name);
  assert.deepEqual(Coach.usage(mega.name).map((r) => [r.name, r.share]), [[mega.name, 1]]);
  const preview = [name, ...slots.filter((n) => n !== name).slice(0, 5)];
  let hits = 0;
  for (let seed = 0; seed < trials; ++seed) {
    if (TrioRoster.opponent(preview, seed)[0].item === mega.prior.item) ++hits;
  }
  const tolerance = 4 * Math.sqrt(mega.share * base.share / trials) + 1 / trials;
  assert(Math.abs(hits / trials - mega.share) < tolerance, name + ' sampled share ' + hits / trials);
}

// No current override is available for this three-form species.
const charizard = Coach.usage('Charizard');
assert.equal(charizard.length, 3);
const total = charizard.reduce((sum, row) => sum + row.prior.count, 0);
for (const row of charizard) assert.equal(row.share, row.prior.count / total);
assert.equal(JSON.stringify(TURN_PRIOR), priors);
console.log('Usage OK: Salamence projection, revealed attacks, other Mega, unchanged observations,',
  updated.length, 'stone rates and', updated.length * trials, 'seeded draws');
