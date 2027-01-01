'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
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
  species, moves, hpPercent: 100, selected: true, nature: 'Serious', points: {}, item: 'none',
  ability: CHAMPIONS_DATA.species.find((s) => s.name === species).abilities[0],
  ...opts,
});
const physical = mon('Gyarados', ['Waterfall']);
const special = mon('Gyarados', ['Surf']);
const floette = mon('Floette-Mega', ['Moonblast', 'Calm Mind'], {
  ability: 'Fairy Aura', item: 'Floettite', nature: 'Timid', points: { hp: 22, spa: 2, spe: 32 },
});
const action = (p, boosts, name, foe = physical, field = {}) => {
  const ctx = { team: [{ ...p, boosts }], foe, field };
  const input = JSON.stringify(ctx);
  const ranked = Coach.rank(ctx);
  assert.equal(JSON.stringify(ctx), input);
  assert.ok(ranked.actions.length, ranked.threat);
  return ranked.actions.find((a) => a.name === name);
};

// One synthetic allocation with the reported 171 HP and unboosted range.
// The observed HP alone does not identify the actual training points.
assert.equal(BattleEngine.priorityContext(floette, {}).maxHP, 171);
for (const [stage, min, max, rawLow, rawHigh, text] of [
  [0, 105, 124, 52.2, 61.6, '52.2~61.6%'],
  [1, 157, 186, 78.1, 92.5, '78.1~92.5%'],
  [6, 418, 493, 207.9, 245.2, '100%'],
]) {
  const me = { ...floette, boosts: { atk: -2, spa: stage, spd: stage } };
  const ctx = { team: [me], foe: { species: 'Gyarados', hpPercent: 100 } };
  const ranked = Coach.rank(ctx);
  const moon = ranked.actions.find((a) => a.name === 'Moonblast');
  const hit = BattleEngine.calculate(me, ranked.opponent, moon.name, {});
  const shown = DamageCheck.assess(ctx, ranked).get(moon);
  assert.deepEqual([hit.min, hit.max, hit.maxHP], [min, max, 201]);
  assert.deepEqual([shown.rawLow, shown.rawHigh, shown.text], [rawLow, rawHigh, text]);
  if (stage === 6) {
    assert.deepEqual(ranked.actions.map((a) => a.name), ['Moonblast']);
    assert.match(shown.note, /내 특공 \+6/);
  }
}
const calm = (spa, spd, foe = special) => action(floette, { spa, spd }, 'Calm Mind', foe);
assert.equal(calm(6, 6), undefined);
assert.equal(calm(6, 5, physical), undefined);
assert.equal(calm(6, 5, mon('Alakazam', ['Psyshock'])), undefined);
const both = calm(5, 5), remaining = calm(6, 5);
assert.ok(remaining.baseScore < both.baseScore);
assert.match(remaining.reason, /특방 \+1/);
assert.doesNotMatch(remaining.reason, /특공/);
assert.match(calm(5, 6).reason, /특공 \+1/);
assert.equal(calm(5, 5, mon('Clefable', ['Moonblast'], { ability: 'Unaware' })), undefined);

const chomp = mon('Garchomp', ['Dragon Claw', 'Swords Dance']);
const dance = (atk) => action(chomp, { atk }, 'Swords Dance');
assert.equal(dance(6), undefined);
assert.ok(dance(5).baseScore < dance(4).baseScore);
assert.match(dance(5).reason, /공격 \+1/);
assert.match(dance(-6).reason, /공격 \+2/);
const blastoise = mon('Blastoise', ['Surf', 'Shell Smash', 'Iron Defense', 'Body Press']);
assert.equal(action(blastoise, { spa: 6, spe: 6 }, 'Shell Smash'), undefined);
assert.equal(action(blastoise, { atk: 6, spa: 6, spe: 6 }, 'Shell Smash'), undefined);
assert.match(action(blastoise, { def: -6 }, 'Shell Smash').detail, /^사용 시 특방 -1$/);
assert.match(action(blastoise, { def: 5 }, 'Iron Defense', special).reason, /방어 \+1/);
const venusaur = mon('Venusaur', ['Energy Ball', 'Growth']);
assert.match(action(venusaur, {}, 'Growth', physical, { weather: 'Sun' }).reason, /특공 \+2/);
assert.match(action(venusaur, { spa: 5 }, 'Growth', physical, { weather: 'Sun' }).reason, /특공 \+1/);
const contrary = mon('Serperior', ['Energy Ball', 'Calm Mind'], { ability: 'Contrary' });
assert.equal(action(contrary, {}, 'Calm Mind'), undefined);
assert.ok(action({ ...contrary, abilityState: 'suppressed' }, {}, 'Calm Mind'));

// Exercise each setup move as a legal choice. Keep Protect as a positive
// control so a validation failure cannot pass as successful suppression.
const setups = CHAMPIONS_DATA.moves.filter((m) => m.target === 'self' && m.boosts);
for (const m of setups) {
  const s = CHAMPIONS_DATA.species.find((x) => x.moves.includes(m.name) && x.moves.includes('Protect'));
  const capped = Object.fromEntries(Object.entries(m.boosts).filter(([, n]) => n > 0).map(([k]) => [k, 6]));
  const me = mon(s.name, [m.name, 'Protect'], { boosts: capped });
  const ranked = Coach.rank({ team: [me], foe: special });
  assert.deepEqual(ranked.actions.map((a) => a.name), ['Protect'], m.name);
}
console.log('Boost caps OK ·', setups.length, 'setup moves, Moonblast, partial stages, overrides and abilities');
