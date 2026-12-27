'use strict';
// node tests/choice.cjs — use the live decision path and real damage engine.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const file of [
  'data',
  'engine.bundle',
  'prior',
  'coach',
  'damage-check',
  'order-check',
  'battle-review',
]) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web', file + '.js'), 'utf8'), {
    filename: file + '.js',
  });
}
BattleEngine.setData(CHAMPIONS_DATA);
const mon = (species, moves, options = {}) => ({
  species,
  moves,
  selected: true,
  points: {},
  nature: 'Serious',
  item: 'none',
  hpPercent: 100,
  ability: CHAMPIONS_DATA.species.find((s) => s.name === species).abilities[0],
  ...options,
});
const id = (a) => a.kind + '/' + a.index;
let scenarios = 0;
function review(team, foe, { field = {}, timers = {}, favor = '', active = 0 } = {}) {
  const ctx = { team, active, foe, field, timers };
  const ranked = Coach.rank(ctx);
  assert(ranked.actions.length, ranked.threat);
  if (favor) {
    const candidate = ranked.actions.find((a) => a.name === favor);
    assert(candidate, favor);
    candidate.forecastDelta = 500;
    candidate.score += candidate.forecastDelta;
    ranked.forecast = { enabled: true, before: candidate.title };
  }
  const before = JSON.stringify({ ctx, ranked });
  const result = BattleReview.refine(ctx, ranked);
  assert(result.reviewed);
  assert.equal(JSON.stringify({ ctx, ranked }), before);
  assert.deepEqual(result.actions.map(id).sort(), ranked.actions.map(id).sort());
  for (const a of result.actions)
    assert.doesNotMatch(a.detail + a.reason, /재검토 불가|NaN|undefined|Infinity/);
  scenarios++;
  return {
    top: result.actions[0],
    rows: Object.fromEntries(result.actions.map((a) => [a.name, a])),
    forecast: result.forecast,
  };
}
const cat = mon('Meowscarada', ['Flower Trick', 'Knock Off'], { hpPercent: 40 });
const rotom = mon('Rotom-Heat', ['Overheat'], { hpPercent: 30 });
const shark = mon('Garchomp', ['Earthquake', 'Rock Slide'], { hpPercent: 43 });
const ghost = mon('Gengar', ['Shadow Ball'], { hpPercent: 40 });
const snore = mon('Snorlax', ['Body Slam']);
const dragon = mon('Dragonite', ['Extreme Speed', 'Ice Spinner'], { ability: 'Multiscale' });
const pika = mon('Pikachu', ['Thunderbolt', 'Quick Attack', 'Protect'], { hpPercent: 20 });

// The known 31.2~36.8% roll spans the target's 35% HP. The former review
// switched to Snorlax. Keep a favorable roll distinct from a secure finish.
const roll = review([cat, dragon, snore], { ...rotom, hpPercent: 35 });
assert.equal(roll.top.name, 'Knock Off');
assert.equal(roll.top.choice, 'chance');
assert.match(roll.top.reason, /선공 1타 가능/);
assert(roll.top.score < roll.rows.Snorlax.score);
const finish = review([cat, dragon, snore], rotom, { favor: 'Dragonite' });
assert.equal(finish.top.name, 'Knock Off');
assert.equal(finish.top.choice, 'finish');
assert.match(finish.top.reason, /선공 1타 예상/);
assert.equal(finish.forecast.changed, false);
assert.equal(review([cat, dragon], { ...rotom, hpPercent: 40 }).rows['Knock Off'].choice, '');
assert.equal(review([{ ...cat, status: 'slp' }, dragon], rotom).rows['Knock Off'].choice, '');

// Earthquake had a higher score than Dragonite, despite the opposing
// Shadow Ball reaching 43% first on a high roll. Snorlax is immune but
// cannot hit this Ghost with its sole Normal-type move.
const response = review([shark, dragon, snore], ghost);
assert.equal(response.top.name, 'Dragonite');
assert.equal(response.top.choice, 'counter');
assert(response.rows.Earthquake.score > response.top.score);
assert.match(response.top.reason, /행동 전 기절 대비.*섀도볼/);
assert.match(response.top.detail, /132\/166.*아이스스피너/);
assert.equal(response.rows.Snorlax.choice, '');
assert.equal(review([shark, dragon, snore], ghost, { favor: 'Snorlax' }).top.name, 'Dragonite');
assert.equal(review([shark, dragon, snore], ghost, { favor: 'Earthquake' }).top.name, 'Dragonite');
assert.equal(review([{ ...shark, hpPercent: 44 }, dragon], ghost).top.name, 'Earthquake');
assert.equal(review([dragon, shark], ghost, { active: 1 }).top.index, 0);

// Check effective speed, turn order and protection before assigning a tier.
for (const given of [
  { team: [{ ...shark, boosts: { spe: 1 } }, dragon] },
  { team: [shark, dragon], field: { attackerSide: { isTailwind: true } } },
  { team: [shark, dragon], field: { isTrickRoom: true } },
  { team: [{ ...shark, item: 'Choice Scarf' }, dragon] },
]) {
  const { top } = review(given.team, ghost, { field: given.field, favor: 'Dragonite' });
  assert.equal(top.choice, 'finish');
  assert.equal(top.name, 'Earthquake');
}
const scarf = review([cat, dragon], { ...rotom, item: 'Choice Scarf' });
assert.equal(scarf.top.choice, 'counter');
assert.equal(scarf.rows['Knock Off'].choice, '');
assert.equal(review([ghost, dragon], { ...ghost, hpPercent: 5 }).rows['Shadow Ball'].choice, '');
const fullPika = mon('Pikachu', ['Thunderbolt']);
assert.equal(review([shark, dragon], fullPika).top.choice, 'finish');
assert.equal(review([shark, dragon], { ...fullPika, item: 'Focus Sash' }).rows.Earthquake.choice, '');
assert.equal(review([shark, dragon], mon('Mimikyu', ['Play Rough'])).rows.Earthquake.choice, '');
const priority = review([pika, dragon], { ...cat, hpPercent: 8 }, { favor: 'Dragonite' });
assert.equal(priority.top.choice, 'finish');
assert.equal(priority.top.name, 'Quick Attack');
assert.equal(review([pika, dragon], cat, { favor: 'Protect' }).top.choice, 'counter');
const sucker = review([pika, dragon], { ...cat, hpPercent: 8, moves: ['Sucker Punch', 'Flower Trick'] });
assert.equal(sucker.rows['Quick Attack'].choice, '');
assert.equal(sucker.top.choice, 'counter');
assert.doesNotMatch(sucker.top.reason, /기습/);

// Never promote a reserve unable to reply after entry, including first-turn
// only moves and conditions that expire before the follow-up.
for (const reserve of [
  { ...dragon, hpPercent: 60 },
  { ...dragon, status: 'slp' },
  { ...dragon, moves: ['Protect'] },
  mon('Pikachu', ['Fake Out'], { item: 'Focus Sash' }),
]) {
  const { rows } = review([shark, reserve], ghost);
  assert.equal(rows[reserve.species].choice, '');
}
const fragile = { ...dragon, hpPercent: 33, moves: ['Ice Spinner'] };
function withReflect(left) {
  return review([pika, fragile], cat, {
    field: { attackerSide: { isReflect: true } },
    timers: { 'attackerSide.isReflect': { left } },
  }).rows.Dragonite.choice;
}
assert.equal(withReflect(1), '');
assert.equal(withReflect(2), 'counter');
assert.equal(review([pika, { ...fragile, moves: ['Extreme Speed'] }], cat).top.choice, 'counter');
for (const banned of [{ selected: false }, { hpPercent: 0 }, { fainted: true }])
  assert(!review([shark, { ...dragon, ...banned }], ghost).rows.Dragonite);
assert(!review([{ ...shark, trapped: true }, dragon], ghost).rows.Dragonite);
const hazard = review([shark, { ...dragon, hpPercent: 20 }], ghost, {
  field: { attackerSide: { isSR: true } },
});
assert(!hazard.rows.Dragonite);
const nearKO = { ...fragile, moves: ['Extreme Speed'] };
assert.equal(review([pika, nearKO], cat, { field: { weather: 'Sand' } }).rows.Dragonite.choice, '');
assert.equal(review([pika, { ...nearKO, status: 'brn' }], cat).rows.Dragonite.choice, '');
assert.equal(review([pika, { ...nearKO, status: 'psn' }], cat).rows.Dragonite.choice, '');
assert.equal(review([shark, dragon], { ...ghost, points: null, evs: {} }).top.name, 'Dragonite');
assert.equal(review([cat, dragon], { ...rotom, item: 'Quick Claw' }).rows['Knock Off'].choice, '');
const surprise = review([shark, dragon], { ...fullPika, moves: ['Quick Attack', 'Thunderbolt'] });
assert.equal(surprise.rows.Earthquake.choice, '');
assert.equal(surprise.rows.Dragonite.choice, '');
const conditional = review([pika, dragon], { ...cat, hpPercent: 8, moves: ['Sucker Punch'] });
assert.equal(conditional.top.choice, 'counter');
assert.match(conditional.top.reason, /예상 피격 0 HP/);
console.log('Live action priorities passed ·', scenarios, 'matchups, counter windows, hazards and model overrides');
