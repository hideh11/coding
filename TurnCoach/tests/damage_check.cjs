'use strict';
// Live display and risk correction only. Use the bundled damage engine and
// the same roster/field as the application, never any personal battle logs.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const file of ['data', 'engine.bundle', 'prior', 'coach', 'damage-check']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web/' + file + '.js'), 'utf8'), {
    filename: file + '.js',
  });
}
BattleEngine.setData(CHAMPIONS_DATA);
const mon = (species, moves, opts = {}) => ({
  species,
  moves,
  selected: true,
  hpPercent: 100,
  points: {},
  nature: 'Serious',
  item: '',
  ability: CHAMPIONS_DATA.species.find((s) => s.name === species).abilities[0],
  ...opts,
});
const target = (species, opts = {}) => mon(species, [], { item: 'none', ...opts });
const compared = (ctx) => {
  const input = JSON.stringify(ctx);
  const ranked = Coach.rank(ctx),
    state = JSON.stringify(ranked);
  const out = DamageCheck.assess(ctx, ranked);
  assert.equal(input, JSON.stringify(ctx));
  assert.equal(state, JSON.stringify(ranked));
  const rows = {};
  for (const action of ranked.actions) {
    const m = CHAMPIONS_DATA.moves.find((v) => v.name === action.name);
    if (action.kind !== 'move' || m.category === 'Status') {
      assert(!out.has(action));
      continue;
    }
    const d = out.get(action);
    assert(d, action.name);
    assert(d.low >= 0 && d.high >= d.low && d.high <= ctx.foe.hpPercent, JSON.stringify(d));
    assert(d.koFloor >= 0 && d.koFloor <= d.koCeiling && d.koCeiling <= 1);
    assert(Number.isFinite(d.penalty) && d.penalty >= 0);
    assert(!/NaN|undefined|Infinity/.test(d.text + d.note));
    rows[action.name] = d;
  }
  return rows;
};
const run = (a, foe, field = {}) => compared({ team: [a], active: 0, foe, field });
const grass = { terrain: 'Grassy' };
const rilla = mon('Rillaboom', ['Grassy Glide', 'Wood Hammer', 'Knock Off', 'High Horsepower'], {
  hpPercent: 30,
  points: { hp: 28, atk: 32, spe: 6 },
  nature: 'Adamant',
  item: 'Choice Band',
  ability: 'Grassy Surge',
});
const rotom = { species: 'Rotom-Heat', hpPercent: 70 };
const scenario = run(rilla, rotom, grass);
assert(!scenario['High Horsepower'], 'Levitate');
assert.equal(scenario['Grassy Glide'].text, '36.2~43.3%');
assert.equal(scenario['Wood Hammer'].text, '70%');
assert.equal(scenario['Wood Hammer'].koFloor, 1);
assert.equal(scenario['Wood Hammer'].koCeiling, 1);
assert.equal(scenario['Wood Hammer'].reference, '70%');
assert.equal(scenario['Wood Hammer'].penalty, 0, 'Use the top spread for damage and KO');
assert.equal(scenario['Grassy Glide'].reference, '36.2~43.3%');
assert.match(scenario['Wood Hammer'].note, /이론 79.5~93.7%/);
assert.match(scenario['Knock Off'].note, /도구 없음/);
const bulky = target(rotom.species, {
  hpPercent: 70,
  points: { hp: 32, def: 32 },
  nature: 'Bold',
  item: 'Leftovers',
});
const low = run(rilla, bulky, grass);
assert.equal(low['Grassy Glide'].text, '21~25.4%');
assert.equal(low['Wood Hammer'].text, '46.4~55.4%');
assert.doesNotMatch(low['Wood Hammer'].note, /가정/);
const naked = run(rilla, { ...bulky, item: 'none' }, grass);
for (const extra of [
  { itemState: 'used' },
  { itemState: 'removed' },
  { itemLost: true },
  { itemConsumed: true },
]) {
  const v = run(rilla, { ...bulky, ...extra }, grass);
  assert.equal(v['Knock Off'].text, naked['Knock Off'].text);
}
assert(low['Knock Off'].low > naked['Knock Off'].low);
assert(run({ ...rilla, itemState: 'removed' }, bulky, grass)['Grassy Glide'].high < low['Grassy Glide'].high);
assert(run(rilla, { ...bulky, boosts: { def: 1 } }, grass)['Grassy Glide'].high < low['Grassy Glide'].high);
assert(
  run(rilla, bulky, { ...grass, defenderSide: { isReflect: true } })['Grassy Glide'].high <
    low['Grassy Glide'].high,
);
assert(run(rilla, { ...bulky, abilityState: 'suppressed' }, grass)['High Horsepower']);
assert(run(rilla, { ...rotom, points: {} }, grass)['Grassy Glide'].low > scenario['Grassy Glide'].low);
assert.equal(run(rilla, { ...rotom, nature: 'Timid' }, grass)['Grassy Glide'].low, scenario['Grassy Glide'].low);
console.log(
  'Rotom-Heat: hit ranges, current HP ceiling, defensive investment, item removal, boosts and screens passed',
);

const gengar = mon('Gengar', ['Shadow Ball', 'Will-O-Wisp']);
const ghost = (foe, f) => run(gengar, foe, f)['Shadow Ball'];
assert.match(ghost(rotom).note, /사용률 1위 배분/);
assert.doesNotMatch(ghost(rotom).note, /돌격조끼/);
assert.equal(ghost(rotom).text, ghost({...rotom,...TURN_PRIOR['Rotom-Heat'],moves:[]}).text);
assert.doesNotMatch(ghost({ ...rotom, moves: ['Will-O-Wisp'] }).note, /돌격조끼/);
assert.doesNotMatch(ghost(rotom, { isMagicRoom: true }).note, /돌격조끼/);
assert.doesNotMatch(ghost({ ...rotom, item: 'none' }).note, /돌격조끼/);
assert.doesNotMatch(ghost({ ...rotom, item: 'Leftovers', itemState: 'removed' }).note, /돌격조끼/);
assert(ghost({ ...bulky, item: 'Assault Vest' }).high < ghost(bulky).high);
const psyshock = run(mon('Raichu-Alola', ['Psyshock']), rotom).Psyshock;
assert.equal(psyshock.text,run(mon('Raichu-Alola',['Psyshock']),{...rotom,points:TURN_PRIOR[rotom.species].points}).Psyshock.text);
assert.doesNotMatch(psyshock.note, /특방|돌격조끼/);
const chomp = mon('Garchomp', ['Earthquake', 'Swords Dance']);
const vs = (name, opts) => run(chomp, target(name, opts)).Earthquake;
assert.equal(vs('Pikachu').text, '100%');
const sash = vs('Pikachu', { item: 'Focus Sash' });
assert(sash.high < 100 && sash.koCeiling === 0);
assert.match(sash.note, /첫 타 생존/);
assert.equal(vs('Pikachu', { item: 'Focus Sash', hpPercent: 30 }).high, 30);
assert.equal(vs('Pikachu', { item: 'Focus Sash', hpPercent: 30 }).koFloor, 1);
assert(Math.abs(vs('Pikachu', { item: 'Focus Band' }).koFloor - 0.9) < 1e-9);
assert.equal(vs('Mimikyu').text, '12.3%');
assert(vs('Mimikyu-Busted').low > 12.3);
assert.equal(run(mon('Machamp', ['Seismic Toss']), target('Pikachu'))['Seismic Toss'].text, '45.4%');
console.log(
  'Special and physical categories, inferred/known Vest, single-hit protection, Disguise and fixed damage passed',
);

const fox = mon('Ninetales-Alola', ['Icicle Spear', 'Triple Axel']);
const plain = target('Rotom-Heat');
const ice = run(fox, plain);
assert.deepEqual(ice['Icicle Spear'].hits, [2, 5]);
assert.deepEqual(ice['Triple Axel'].hits, [1, 3]);
for (const name of fox.moves) {
  const v = ice[name];
  assert.equal(v.low, Coach.attack(fox, plain, name, { hits: v.hits[0] }).r.minPercent);
  assert.equal(v.high, Coach.attack(fox, plain, name, { hits: v.hits[1] }).r.maxPercent);
}
const weak = { ...plain, hpPercent: 18 };
let expectedKO = 0;
for (const [idx, p] of [0.35, 0.35, 0.15, 0.15].entries()) {
  expectedKO += p * Coach.attack(fox, weak, 'Icicle Spear', { hits: idx + 2 }).ko;
}
assert(expectedKO > 0 && expectedKO < 1);
assert(Math.abs(run(fox, weak)['Icicle Spear'].koFloor - expectedKO) < 1e-9);
const skill = run(mon('Toucannon', ['Bullet Seed'], { ability: 'Skill Link' }), plain)['Bullet Seed'];
assert.deepEqual(skill.hits, [5, 5]);
const maushold = mon('Maushold', ['Population Bomb'], { ability: 'Technician' });
const bomb = (a, t) => run(a, t)['Population Bomb'];
assert.deepEqual(bomb(maushold, plain).hits, [1, 10]);
assert(Math.abs(bomb(maushold, { ...plain, hpPercent: 1 }).koFloor - 0.9) < 1e-9);
for (const hits of [1, 2, 5, 10]) {
  const hit = run(maushold, { ...plain, hpPercent: 1 }, { hits })['Population Bomb'];
  assert(Math.abs(hit.koFloor - 0.9) < 1e-9);
}
const bad = target('Garchomp', { item: 'Rocky Helmet', ability: 'Rough Skin' });
assert.deepEqual(bomb(maushold, bad).hits, [1, 4]);
const last = bomb({ ...maushold, hpPercent: 5 }, bad);
assert.deepEqual(last.hits, [1, 1]);
assert.match(last.note, /연타 중단/);
assert.equal(DamageCheck.assess({}, {}).size, 0);
assert.equal(DamageCheck.assess({ team: [rilla], foe: { species: 'unknown' } }, { actions: [{}] }).size, 0);
assert.equal(
  DamageCheck.assess({ team: [rilla], foe: rotom }, { actions: [{}], forcedReplacement: true }).size,
  0,
);
assert.equal(
  DamageCheck.assess({ team: [rilla], foe: { ...rotom, hpPercent: 0 } }, { actions: [{}] }).size,
  0,
);
console.log('Variable hits, per-hit accuracy, Skill Link, contact interruption and empty/KO cases passed');

if (process.argv.includes('--benchmark')) {
  const ctx = { team: [rilla], foe: rotom, field: grass };
  const rank = Coach.rank(ctx);
  for (let i = 0; i < 10; i++) DamageCheck.assess(ctx, rank);
  const times = [];
  for (let i = 0; i < 100; i++) {
    const t = performance.now();
    DamageCheck.assess(ctx, rank);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  console.log(
    '100 evaluations, three attacks, desktop ms (median/p95)',
    times[49].toFixed(2),
    times[94].toFixed(2),
  );
}
