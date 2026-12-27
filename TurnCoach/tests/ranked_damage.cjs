'use strict';
// Independent level-50 checks. These two examples use STAB and neutral
// type effectiveness so every roll can be checked without another library.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
global.window = global;
for (const moduleName of ['data', 'engine.bundle', 'prior', 'coach', 'damage-check', 'battle-state']) {
  const file = path.join(__dirname, '../web', moduleName + '.js');
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
}
BattleEngine.setData(CHAMPIONS_DATA);
const mon = (species, move, opts = {}) => ({
  species,
  moves: move ? [move] : [],
  hpPercent: 100,
  selected: true,
  nature: 'Serious',
  points: {},
  ability: CHAMPIONS_DATA.species.find((s) => s.name === species).abilities[0],
  item: 'none',
  ...opts,
});
const hit = (a, b, field) => Coach.attack(a, b, a.moves[0], field);
const rolls = (a, b, field) => hit(a, b, field).r.rolls;
function displayed(a, b, field) {
  const ctx = { team: [a], active: 0, foe: b, field };
  const before = JSON.stringify(ctx);
  const ranked = Coach.rank(ctx);
  const action = ranked.actions.find((x) => x.name === a.moves[0]);
  const x = DamageCheck.assess(ctx, ranked).get(action);
  assert(x, a.moves[0]);
  assert.equal(JSON.stringify(ctx), before, 'evaluating a recommendation must not change the board');
  return x;
}
const chomp = mon('Garchomp', 'Earthquake');
const raichu = mon('Raichu-Alola', 'Psychic');
const withRanks = (p, boosts) => ({ ...p, boosts });
const stat = (base, stage) =>
  Math.floor((base * (2 + Math.max(stage, 0))) / (2 + Math.max(-stage, 0)));
function expected(power, offense, defense) {
  const base = Math.floor((22 * power * offense) / (50 * defense)) + 2;
  return Array.from({ length: 16 }, (_, i) => Math.floor((3 * Math.floor((base * (85 + i)) / 100)) / 2));
}
let checked = 0;
for (let up = -6; up <= 6; up++) {
  for (let guard = -6; guard <= 6; guard++) {
    const def = withRanks(chomp, { def: guard, spd: -guard, spe: guard });
    const phys = withRanks(chomp, { atk: up, spa: -up, spe: up });
    const spec = withRanks(raichu, { spa: up, atk: -up, spe: up });
    assert.deepEqual(rolls(phys, def), expected(100, stat(150, up), stat(115, guard)));
    assert.deepEqual(rolls(spec, def), expected(90, stat(115, up), stat(105, -guard)));
    assert.deepEqual(BattleEngine.battleSpeeds(Coach.effective(spec), Coach.effective(def), { defenderSide: { isTailwind: true } }),
      { attacker: stat(130, up), defender: stat(122, guard) * 2,
        faster: stat(130, up) === stat(122, guard) * 2 ? null :
          stat(130, up) > stat(122, guard) * 2 ? 'attacker' : 'defender' });
    checked += 2;
  }
}
assert.equal(checked, 338);
console.log(checked, 'physical/special stage pairs with all 16 rolls and 169 speed pairs passed');

const up2 = withRanks(chomp, { atk: 2 });
const down = withRanks(chomp, { atk: -1 });
const guard = withRanks(chomp, { def: 2 });
const original = rolls(chomp, chomp);
assert.deepEqual(rolls(up2, guard), original);
assert.deepEqual(rolls(down, guard, { critical: true }), rolls(chomp, chomp, { critical: true }));
assert.match(displayed(down, guard, { critical: true }).note, /급소/);
assert.match(displayed(up2, guard).note, /내 공격 \+2.*상대 방어 \+2/);
const blade = mon('Gallade', 'Sacred Sword');
const evasive = withRanks(chomp, { def: 4, evasion: 6 });
assert.deepEqual(rolls(blade, evasive), rolls(blade, chomp));
assert.equal(hit(blade, evasive).acc, 1);
assert.equal(hit(chomp, evasive).acc, 1 / 3);
const press = mon('Blastoise', 'Body Press');
assert.deepEqual(rolls(withRanks(press, { atk: 6 }), chomp), rolls(press, chomp));
assert(rolls(withRanks(press, { def: 2 }), chomp)[0] > rolls(press, chomp)[0]);
assert.match(displayed(withRanks(press, { def: 2 }), guard).note, /내 방어 \+2.*상대 방어 \+2/);
const shock = mon('Raichu-Alola', 'Psyshock', { boosts: { spa: 1 } });
assert.deepEqual(rolls(shock, withRanks(chomp, { spd: 6 })), rolls(shock, chomp));
assert(rolls(shock, guard)[0] < rolls(shock, chomp)[0]);
assert.match(displayed(shock, guard).note, /내 특공 \+1.*상대 방어 \+2/);
const shell = mon('Slowbro-Galar', 'Shell Side Arm', { boosts: { atk: 1, spa: -1 } });
assert.match(displayed(shell, withRanks(chomp, { spd: 4, def: -2 })).note, /내 공격 \+1.*상대 방어 -2/);
assert.match(displayed(shell, withRanks(chomp, { spd: -1, def: 2 })).note, /내 특공 -1.*상대 특방 -1/);
const toss = mon('Machamp', 'Seismic Toss', { boosts: { atk: 4 } });
assert.equal(displayed(toss, guard).rawLow, 27.3);
assert.doesNotMatch(displayed(toss, guard).note, /공격|방어/);

const dozo = mon('Dondozo', 'Earthquake', { ability: 'Unaware' });
const other = { ...dozo, ability: 'Oblivious' };
assert.deepEqual(rolls(up2, dozo), rolls(chomp, dozo));
assert.deepEqual(rolls(dozo, guard), rolls(dozo, chomp));
assert.deepEqual(rolls(withRanks(press, { def: 4 }), dozo), rolls(press, dozo));
const foul = mon('Umbreon', 'Foul Play', { boosts: { atk: -2 } });
const byTarget = rolls(foul, withRanks(dozo, { atk: 2 }));
assert.deepEqual(byTarget, rolls(foul, withRanks(other, { atk: 2 })));
assert(byTarget[0] > rolls(foul, dozo)[0]);
assert.deepEqual(rolls(foul, dozo), rolls(withRanks(foul, { atk: 5 }), dozo));
assert.match(displayed(foul, withRanks(dozo, { atk: 2 })).note, /상대 공격 \+2/);
const breaker = mon('Excadrill', 'Earthquake', {
  ability: 'Mold Breaker', boosts: { atk: 2, accuracy: -3 },
});
assert.deepEqual(rolls(breaker, dozo), rolls(breaker, other));
assert.equal(hit(breaker, dozo).acc, 0.5);
assert.equal(hit(withRanks(chomp, { accuracy: -3 }), dozo).acc, 1);
const unknown = { ...dozo, ability: '' };
const uncertain = displayed(up2, unknown);
assert.equal(uncertain.low, displayed(up2, dozo).low);
assert.equal(uncertain.high, displayed(up2, other).high);
assert(uncertain.high > uncertain.low);
assert.match(uncertain.note, /천진 유무/);
assert.doesNotMatch(displayed(up2, other).note, /천진/);
assert.doesNotMatch(displayed(up2, { ...unknown, abilityState: 'suppressed' }).note, /천진/);
assert.equal(displayed(up2, { ...dozo, hpPercent: 40 }).koCeiling, 0);
const maybe = displayed(up2, { ...unknown, hpPercent: 40 });
assert.equal(maybe.koBase, 0);
assert.equal(maybe.koCeiling, 1);
assert(!maybe.onHitKO);
const certain = displayed(up2, { ...other, hpPercent: 40 });
assert(certain.onHitKO);
assert.equal(certain.koFloor, 1);
assert.equal(certain.high, 40);
assert(certain.rawLow > 40);
const scarf = { ...up2, item: 'Choice Scarf', boosts: { spe: 1 } };
assert.equal(BattleEngine.battleSpeeds(scarf, Coach.effective(dozo)).attacker, 274);
const bulky = { ...chomp, points: { hp: 32, def: 32 }, boosts: { def: 1 } };
assert.equal(displayed(up2, bulky).low, displayed(up2, { ...bulky, points: undefined, evs: bulky.points }).low);
console.log('Critical, Unaware, Mold Breaker, evasion, derived stats, HP limits and supplied spreads passed');

for (const [species, move] of [['Raichu-Alola', 'Stored Power'], ['Zangoose', 'Power Trip']]) {
  const user = mon(species, move);
  const stage = move === 'Stored Power' ? { spa: 1 } : { atk: 1 };
  const increased = withRanks(user, { ...stage, accuracy: 1, evasion: 2, spd: -3 });
  assert.deepEqual(rolls(increased, chomp), rolls(withRanks(user, { ...stage, spe: 3 }), chomp));
  assert.match(hit(increased, chomp).r.description, /100 BP/);
  assert.match(hit(increased, dozo).r.description, /100 BP/);
  assert.match(hit(withRanks(user, { accuracy: -4, evasion: -3 }), chomp).r.description, /20 BP/);
  const max = Object.fromEntries(Object.keys(BattleState.stats).map((k) => [k, 6]));
  assert.match(hit(withRanks(user, max), chomp).r.description, /860 BP/);
}
const stages = { Grassy: 'def', Electric: 'def', Misty: 'spd', Psychic: 'spd' };
for (const [terrain, key] of Object.entries(stages)) {
  const a = key === 'def' ? mon('Garchomp', 'Dragon Claw') : mon('Raichu-Alola', 'Surf');
  const b = { ...chomp, item: terrain + ' Seed' };
  const field = { terrain };
  const tracked = withRanks(b, { [key]: 1 });
  const boosted = rolls(a, withRanks(chomp, { [key]: 1 }), field);
  assert.deepEqual(rolls(a, b, field), boosted, 'new seed before any stage observation');
  assert.deepEqual(rolls(a, tracked, field), boosted, 'do not reapply an observed stage');
  assert.deepEqual(rolls(a, withRanks(b, { [key]: 0 }), field), rolls(a, chomp, field));
  assert.deepEqual(rolls(a, { ...tracked, itemState: 'used' }, field), boosted);
  assert.equal(displayed(a, tracked, field).high, displayed(a, { ...tracked, item: 'none' }, field).high);
}
const boostedPress = withRanks(press, { def: 1 });
assert.deepEqual(rolls({ ...boostedPress, item: 'Grassy Seed' }, chomp, { terrain: 'Grassy' }),
  rolls(boostedPress, chomp, { terrain: 'Grassy' }));
const intimidate = mon('Gyarados', 'Surf', { ability: 'Intimidate', abilityOn: true });
const dragon = mon('Garchomp', 'Dragon Claw');
assert.deepEqual(rolls(dragon, intimidate), rolls(withRanks(dragon, { atk: -1 }), intimidate));
const special = mon('Tatsugiri-Curly-Mega', 'Surf', { abilityOn: true });
assert.deepEqual(rolls(special, chomp), rolls(withRanks(special, { spa: 1 }), chomp));
const battle = { team: [structuredClone(chomp)], active: 0, foe: structuredClone(chomp), field: {} };
BattleState.init(battle);
for (const [side, key] of [['own', 'atk'], ['foe', 'def']]) {
  assert(BattleState.apply(battle, { kind: 'boost', side, species: 'Garchomp', key, value: 2 }, '화면'));
}
assert.deepEqual(rolls(battle.team[0], battle.foe), original);
BattleState.exit(battle.team[0]);
assert.deepEqual(rolls(battle.team[0], battle.foe), rolls(chomp, guard));
const reserve = mon('Primarina', 'Moonblast');
const stale = withRanks(reserve, { atk: 6, def: 6, spa: 6, spd: 6, spe: 6 });
const opponent = mon('Lucario', 'Close Combat');
const switchTo = (p) => Coach.rank({ team: [chomp, p], foe: opponent }).actions.find((x) => x.kind === 'switch');
assert.match(switchTo(stale).reason, /30\.3~36\.1%/);
assert.deepEqual(switchTo(stale), switchTo(reserve));
assert.deepEqual(Coach.entry(stale, { attackerSide: { isStickyWeb: true } }).p.boosts, { spe: -1 });
assert.equal(stale.boosts.def, 6);
console.log('Seven-stat moves, terrain seeds, entry effects, tracked changes and switch reset passed');
