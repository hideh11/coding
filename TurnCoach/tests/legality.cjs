// Reusable regression checks for the same state used by advice and the forecast.
// No private battle records or screenshots are required.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
global.window = global;
for (const name of [
  'data',
  'engine.bundle',
  'prior',
  'coach',
  'forecast-data',
  'state-features',
  'forecast',
]) {
  const file = path.resolve(__dirname, '../web/' + name + '.js');
  if (name === 'state-features' && !fs.existsSync(file)) continue;
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
}
BattleEngine.setData(CHAMPIONS_DATA);
const mon = (species, moves, opt = {}) => ({
  species,
  moves,
  selected: true,
  hpPercent: 100,
  points: {},
  nature: 'Serious',
  item: '',
  ability: CHAMPIONS_DATA.species.find((s) => s.name === species).abilities[0],
  ...opt,
});
const own = mon('Garchomp', ['Earthquake', 'Dragon Claw', 'Stone Edge', 'Swords Dance']);
const steel = mon('Corviknight', ['Brave Bird', 'U-turn', 'Roost']);
const opp = mon('Pikachu', ['Thunderbolt'], { item: 'none' });
const foe = mon('Primarina', ['Ice Beam'], { item: 'none' });
const wash = mon('Rotom-Wash', ['Hydro Pump'], { item: 'none' });
const preview = ['Pikachu', 'Charizard', 'Rotom-Wash', 'Gengar', 'Tyranitar', 'Hippowdon'];
const attack = (a, b = opp, name = 'Earthquake', field = {}) => Coach.attack(a, b, name, field);
const rank = (team, foe = opp, field = {}) => Coach.rank({ team, foe, field, active: 0 });
const switches = (...args) => rank(...args).actions.filter((a) => a.kind === 'switch');
const names = (...args) => rank(...args).actions.map((a) => a.name);
const frozen = JSON.stringify({ own, steel, opp, foe, wash, preview });

// Even if the public percentage and internal health disagree, a faint record wins.
for (const mark of [{ hpPercent: 0 }, { currentHP: 0 }, { fainted: true }, { status: 'fnt' }]) {
  assert.deepEqual(switches([own, { ...steel, ...mark }]), []);
  assert.deepEqual(rank([own], { ...opp, ...mark }).actions, []);
  assert.deepEqual(
    rank([{ ...own, ...mark }, steel]).actions.map((a) => a.kind),
    ['switch'],
  );
  assert.deepEqual(
    rank([
      { ...own, ...mark },
      { ...steel, selected: false },
    ]).actions,
    [],
  );
}
assert.deepEqual(switches([{ ...own, trapped: true }, steel]), []);
assert.deepEqual(switches([own, { ...steel, hpPercent: 2 }], foe, { attackerSide: { isSR: true } }), []);
assert.equal(switches([own, steel], foe, { defenderSide: { isSR: true } }).length, 1);
const shadow = mon('Gengar-Mega', ['Shadow Ball'], { ability: 'Shadow Tag' });
assert.equal(switches([own, steel], shadow).length, 0);
assert.equal(switches([own, steel], { ...shadow, abilityState: 'suppressed' }).length, 1);
assert.equal(switches([{ ...own, item: 'Shed Shell' }, steel], shadow).length, 1);
assert.equal(switches([{ ...own, item: 'Shed Shell', itemState: 'removed' }, steel], shadow).length, 0);
assert.equal(switches([{ ...own, item: 'Shed Shell' }, steel], shadow, { isMagicRoom: true }).length, 0);
assert.equal(switches([{ ...own, trapped: true, fainted: true }, steel], shadow).length, 1);

const held = { ...opp, item: 'Air Balloon' };
assert(!names([own], held).includes('Earthquake'));
assert(names([own], held, { isMagicRoom: true }).includes('Earthquake'));
assert(names([own], held, { isGravity: true }).includes('Earthquake'));
assert(!names([own], wash).includes('Earthquake'));
assert(names([own], { ...wash, abilityState: 'suppressed' }).includes('Earthquake'));
assert.equal(attack(own, { ...opp, item: 'Focus Sash' }).ko, 0);
for (const change of [{ itemState: 'used' }, { itemState: 'removed' }, { itemConsumed: true }]) {
  assert(names([own], { ...held, ...change }).includes('Earthquake'));
  assert.equal(attack(own, { ...opp, item: 'Focus Sash', ...change }).ko, 1);
  assert.equal(Coach.opponent({ species: 'Pikachu', ...change }).foe.item, '');
  const bird = { ...steel, hpPercent: 40, item: 'Assault Vest' };
  assert(!names([bird], opp).includes('Roost'));
  assert(names([{ ...bird, ...change }], opp).includes('Roost'));
}
assert.equal(attack(own, foe, 'Stone Edge').acc, 0.8);
assert(attack({ ...own, boosts: { accuracy: -1 } }, foe, 'Stone Edge').acc < 0.8);
assert(attack(own, { ...foe, boosts: { evasion: 1 } }, 'Stone Edge').acc < 0.8);
assert(attack({ ...own, boosts: { atk: 2 } }).r.max > attack(own).r.max);
assert(attack(own, { ...opp, boosts: { def: 2 } }).r.max < attack(own).r.max);
assert(attack({ ...own, status: 'brn' }).r.max < attack(own).r.max);
assert(attack(own, opp, 'Earthquake', { defenderSide: { isReflect: true } }).r.max < attack(own).r.max);
assert(attack(own, opp, 'Earthquake', { defenderSide: { isAuroraVeil: true } }).r.max < attack(own).r.max);
assert(attack(own, opp, 'Earthquake', { terrain: 'Grassy' }).r.max < attack(own).r.max);
assert(
  attack(wash, opp, 'Hydro Pump', { weather: 'Rain' }).r.max >
    attack(wash, opp, 'Hydro Pump', { weather: 'Sun' }).r.max,
);
assert(
  rank([own], opp, { attackerSide: { isTailwind: true } }).speed.attacker > rank([own], opp).speed.attacker,
);
assert.equal(attack({ ...own, item: 'Choice Band', itemState: 'used' }).r.max, attack(own).r.max);
assert(attack({ ...own, item: 'Choice Band' }).r.max > attack(own).r.max);
const traps = { attackerSide: { isStickyWeb: true, toxicSpikes: 2, isSR: true, spikes: 2 } };
const incoming = Coach.entry(own, traps);
assert(incoming.hazards > 0 && incoming.p.hpPercent < 100);
assert.equal(incoming.p.status, 'tox');
assert.equal(incoming.p.boosts.spe, -1);
assert(!Coach.entry(steel, traps).p.status);
assert(!Coach.entry(wash, traps).p.status);
assert(!Coach.entry(own, { ...traps, terrain: 'Misty' }).p.status);
assert.equal(Coach.entry({ ...wash, abilityState: 'suppressed' }, traps).p.status, 'tox');
assert.equal(Coach.entry(wash, { ...traps, isGravity: true }).p.status, 'tox');

// The side mirrored for opponent forecasts must use the opponent's hazards.
// The shown probabilities must remain normalized even if no switch is legal.
function forecast(opt = {}) {
  const ctx = { team: [own, steel], active: 0, foe: opp, preview, seen: {}, field: {}, ...opt };
  const snap = JSON.stringify(ctx),
    base = Coach.rank(ctx),
    out = TurnForecast.apply(base, ctx, true);
  assert.equal(JSON.stringify(ctx), snap);
  const f = out.forecast;
  assert(f, 'No prediction available for healthy active combatants');
  assert(Math.abs(f.p + f.attack + f.status + f.pivot - 1) < 1e-9);
  assert(f.targets.every((p) => p.hpPercent > 0 && Number.isFinite(p.prob)));
  if (f.targets.length) assert(Math.abs(f.targets.reduce((v, t) => v + t.prob, 0) - 1) < 1e-9);
  return f;
}
const char = { species: 'Charizard', hpPercent: 4 };
const past = { species: 'Rotom-Wash', hpPercent: 55 };
for (const mark of [{ hpPercent: 0 }, { currentHP: 0 }, { fainted: true }, { status: 'fnt' }]) {
  const f = forecast({ seen: { char: { ...char, ...mark }, past } });
  assert.deepEqual(
    f.targets.map((t) => t.species),
    ['Rotom-Wash'],
  );
  const last = forecast({ seen: { char: { ...char, ...mark }, past: { ...past, ...mark } } });
  assert.equal(last.targets.length, 0);
  assert.equal(last.p, 0);
  assert.equal(last.pivot, 0);
}
const seen = { char, past };
assert.equal(forecast({ seen }).targets.length, 2);
assert.equal(forecast({ seen, field: { attackerSide: { isSR: true } } }).targets.length, 2);
assert.deepEqual(
  forecast({ seen, field: { defenderSide: { isSR: true } } }).targets.map((t) => t.species),
  ['Rotom-Wash'],
);
assert.equal(forecast({ foe: { ...opp, trapped: true } }).p, 0);
assert.equal(forecast({ foe: { ...opp, trapped: true }, preview: [] }).p, 0);
assert.equal(forecast({ team: [shadow, steel] }).p, 0);
assert.equal(forecast({ team: [{ ...shadow, abilityState: 'suppressed' }, steel] }).targets.length, 5);
assert.equal(forecast({ team: [shadow, steel], foe: { ...opp, item: 'Shed Shell' } }).targets.length, 5);
const duplicate = TurnForecast.roster({
  foe: opp,
  seen: { a: { species: 'Gengar', hpPercent: 0 }, b: { species: 'Gengar-Mega', hpPercent: 100 }, past },
  preview,
});
assert.deepEqual(
  duplicate.targets.map((t) => t.species),
  ['Rotom-Wash'],
);
assert.equal(JSON.stringify({ own, steel, opp, foe, wash, preview }), frozen);
console.log(
  'Faints, legal switches, suppressed abilities, consumed items, stage changes, weather/terrain, entry hazards, screen effects and forecast masking passed.',
);
