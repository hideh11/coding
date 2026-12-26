'use strict';
// Run the full, final live review on real Coach rankings.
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
function review(team, foe, field = {}, prepare) {
  const ctx = { team, active: 0, foe, field };
  const ranked = Coach.rank(ctx);
  assert.ok(ranked.actions.length, ranked.threat);
  if (prepare) prepare(ranked);
  const snapshot = JSON.stringify({ ctx, ranked });
  const result = BattleReview.refine(ctx, ranked);
  assert.ok(result.reviewed);
  assert.equal(JSON.stringify({ ctx, ranked }), snapshot);
  assert.deepEqual(result.actions.map(id).sort(), ranked.actions.map(id).sort());
  for (const action of result.actions) {
    const original = ranked.actions.find((a) => id(a) === id(action));
    for (const key of ['features', 'baseScore', 'name', 'title', 'forecastDelta'])
      assert.deepEqual(action[key], original[key], key);
    assert.ok(Number.isFinite(action.checkPenalty) && action.checkPenalty >= 0);
    assert.ok(Math.abs(action.score - (original.score - action.checkPenalty)) < 0.006);
    assert.doesNotMatch(action.detail + action.reason, /재검토 불가|NaN|undefined/);
  }
  const reviewed = JSON.stringify(result);
  assert.strictEqual(BattleReview.refine(ctx, result), result);
  assert.equal(JSON.stringify(result), reviewed);
  return { top: result.actions[0], rows: Object.fromEntries(result.actions.map((a) => [a.name, a])), result };
}

// The observed priority move is absent from Gengar's imputed attacks.
// The faster cat's own priority move must outrun it even after a model bonus.
const cat = mon('Meowscarada', ['Knock Off', 'Sucker Punch', 'Protect'], {
  hpPercent: 1,
  nature: 'Jolly',
  points: { atk: 32, spe: 32 },
});
const ghost = mon('Gengar', [], { hpPercent: 70, lastUsed: { name: 'Sucker Punch' } });
const observed = review([cat], ghost, {}, (ranked) => {
  const boosted = ranked.actions.find((a) => a.name === 'Knock Off');
  boosted.forecastDelta = 150;
  boosted.score += boosted.forecastDelta;
  ranked.forecast = { enabled: true, changed: true, before: boosted.title };
});
assert.equal(observed.top.name, 'Sucker Punch');
assert.equal(observed.top.riskLevel, 0);
assert.equal(observed.result.forecast.before, observed.top.title);
assert.equal(observed.result.forecast.changed, false);
const blocked = observed.rows['Knock Off'];
assert.equal(blocked.riskLevel, 2);
assert.match(blocked.reason, /기습 사용 시 행동 불가.*피해 0%/);
assert.match(blocked.detail, /관측 기습.*행동할 경우.*예상 피해 70%/);
assert.ok(blocked.score > observed.top.score, 'risk tier must take precedence over deltas');

// Hidden Rotom-Heat spread and imperfect accuracy cannot imply a definite zero.
const rilla = mon('Rillaboom', ['Grassy Glide', 'Wood Hammer', 'Knock Off'], {
  currentHP: 61,
  hpPercent: 30,
  ability: 'Grassy Surge',
  nature: 'Adamant',
  points: { hp: 28, atk: 32, spe: 6 },
});
const heat = { species: 'Rotom-Heat', hpPercent: 70 };
const grassy = { terrain: 'Grassy' };
const low = mon('Pikachu', ['Thunderbolt'], { hpPercent: 20 });
const bench = mon('Snorlax', ['Body Slam']);
const terrain = review([rilla, low, bench], heat, grassy);
assert.equal(terrain.top.name, 'Snorlax');
assert.equal(terrain.rows['Grassy Glide'].riskLevel, 0);
assert.equal(terrain.rows.Pikachu.riskLevel, 1);
assert.match(terrain.rows.Pikachu.detail, /교체 후 기절/);
assert.equal(terrain.rows['Wood Hammer'].riskLevel, 1);
assert.match(terrain.rows['Wood Hammer'].detail, /추정 오버히트.*행동 전 기절 가능/);
assert.doesNotMatch(terrain.rows['Wood Hammer'].reason, /행동 불가|피해 0%/);
assert.match(terrain.result.speedText, /111.*95~151/);
assert.equal(review([rilla, low], heat, grassy).top.name, 'Grassy Glide');

// Disguise belongs to the intact form, independently of full HP. Exercise
// both the outgoing damage display and incoming knockout protection.
const shark = mon('Garchomp', ['Earthquake']);
const fresh = mon('Mimikyu', ['Play Rough'], { hpPercent: 70 });
const busted = { ...fresh, species: 'Mimikyu-Busted' };
const absorbed = review([shark], fresh).top;
assert.match(absorbed.reason, /피해 12\.3%/);
assert.match(absorbed.detail, /탈 첫 타 흡수/);
const exposed = review([shark], busted).top;
assert.doesNotMatch(exposed.reason + exposed.detail, /12\.3%|탈 첫 타 흡수|탈 유지/);
const strong = { ...shark, nature: 'Adamant', points: { atk: 32 } };
assert.equal(review([fresh], strong).top.riskLevel, 0);
const lethal = review([busted], strong);
assert.equal(lethal.top.riskLevel, 2);
assert.match(lethal.top.reason, /지진 사용 시 행동 불가.*피해 0%/);
assert.match(lethal.result.warning, /모든 후보/);

// Per-hit accuracy is a chance of landing every strike, not a single hit.
const foe = mon('Rotom-Heat', ['Overheat']);
const fox = review([mon('Ninetales-Alola', ['Triple Axel', 'Icicle Spear'])], foe);
assert.match(fox.rows['Triple Axel'].detail, /전타 명중 추정 73%/);
assert.match(fox.rows['Triple Axel'].reason, /1~3회/);
assert.doesNotMatch(fox.rows['Icicle Spear'].detail, /전타 명중/);
const mice = mon('Maushold', ['Population Bomb'], { ability: 'Technician' });
assert.match(review([mice], foe).top.detail, /전타 명중 추정 35%/);

const forced = { team: [{ ...cat, hpPercent: 0 }, bench], active: 0, foe };
const next = Coach.rank(forced);
assert.ok(next.actions.length);
assert.strictEqual(BattleReview.refine(forced, next), next);
console.log(
  'Live review passed: priority, conditional zero, switches, Disguise, accuracy, replay data and idempotence',
);
