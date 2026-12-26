'use strict';
// node tests/order_check.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['data', 'engine.bundle', 'prior', 'coach', 'order-check']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web', file + '.js'), 'utf8'), {
    filename: file + '.js',
  });
}
BattleEngine.setData(CHAMPIONS_DATA);
const mon = (species, moves, options = {}) => ({
  species,
  moves,
  selected: true,
  hpPercent: 100,
  points: {},
  nature: 'Serious',
  item: 'none',
  ability: CHAMPIONS_DATA.species.find((s) => s.name === species).abilities[0],
  ...options,
});
let cases = 0;
function check(me, foe, field = {}, reserve = []) {
  const ctx = { team: [me, ...reserve], active: 0, foe, field };
  const ranked = Coach.rank(ctx);
  assert.ok(ranked.actions.length, ranked.threat);
  const initial = JSON.stringify({ ctx, ranked });
  const analysis = OrderCheck.assess(ctx, ranked);
  assert.equal(JSON.stringify({ ctx, ranked }), initial);
  assert.equal(analysis.size, ranked.actions.length);
  const rows = {};
  for (const action of ranked.actions) {
    const info = analysis.get(action);
    assert.ok(info && Number.isFinite(info.penalty) && info.penalty >= 0);
    assert.ok(!info.blocked || info.dangerous);
    assert.ok(!info.dangerous || (info.note && info.summary && info.penalty > 0));
    rows[action.name] = info;
  }
  cases++;
  return rows;
}

const pika = mon('Pikachu', ['Quick Attack', 'Thunderbolt', 'Thunder Wave', 'Protect'], { hpPercent: 10 });
const cat = mon('Meowscarada', ['Flower Trick']);
const slower = check(pika, cat);
assert.ok(slower.Thunderbolt.blocked);
assert.match(slower.Thunderbolt.note, /입력 트릭플라워.*110.*143.*행동 전 기절/);
assert.equal(slower['Quick Attack'].penalty, 0);
assert.equal(slower.Protect.penalty, 0);
assert.equal(check(pika, cat, { isTrickRoom: true }).Thunderbolt.penalty, 0);
assert.equal(check(pika, cat, { attackerSide: { isTailwind: true } }).Thunderbolt.penalty, 0);
assert.equal(check({ ...pika, boosts: { spe: 1 } }, cat).Thunderbolt.penalty, 0);
assert.equal(check(pika, { ...cat, status: 'par' }).Thunderbolt.penalty, 0);
const par = check(pika, { ...cat, status: 'par', boosts: { spe: 3 } }).Thunderbolt;
assert.ok(!par.blocked && par.penalty > 0);
assert.match(par.note, /상태 이상/);
const scarf = { ...pika, item: 'Choice Scarf' };
assert.equal(check(scarf, cat).Thunderbolt.penalty, 0);
assert.ok(check(scarf, cat, { isMagicRoom: true }).Thunderbolt.blocked);
assert.ok(check({ ...scarf, itemState: 'removed' }, cat).Thunderbolt.blocked);

const tie = check(pika, mon('Pikachu', ['Thunderbolt'])).Thunderbolt;
assert.match(tie.note, /동속/);
assert.ok(!tie.blocked && !tie.dangerous);
assert.equal(tie.penalty, slower.Thunderbolt.penalty / 2);
const claw = check({ ...pika, item: 'Quick Claw' }, cat).Thunderbolt;
assert.ok(!claw.blocked && claw.penalty > 0 && claw.penalty < slower.Thunderbolt.penalty);
const draw = check(pika, mon('Slowbro-Galar', ['Psychic'], { ability: 'Quick Draw' }));
assert.ok(!draw.Thunderbolt.blocked && draw.Thunderbolt.penalty > 0);
assert.equal(draw['Quick Attack'].penalty, 0);
assert.equal(
  check(
    pika,
    mon('Sableye', ['Knock Off'], {
      ability: 'Stall',
      boosts: { spe: 3 },
    }),
  ).Thunderbolt.penalty,
  0,
);

const dragon = mon('Dragonite', ['Extreme Speed']);
const priority = check(pika, dragon, { isTrickRoom: true })['Quick Attack'];
assert.ok(priority.blocked);
assert.match(priority.note, /우선도 \+2 .*\+1/);
assert.equal(check(pika, dragon, { terrain: 'Psychic' }).Thunderbolt.penalty, 0);
const gale = mon('Talonflame', ['Brave Bird'], { ability: 'Gale Wings' });
assert.ok(check(pika, gale)['Quick Attack'].blocked);
assert.equal(check(pika, { ...gale, hpPercent: 90 })['Quick Attack'].penalty, 0);
const fixed = {
  ...cat,
  moves: ['Sucker Punch', 'Flower Trick'],
  item: 'Choice Band',
  choiceMove: 'Sucker Punch',
};
const locked = check(pika, fixed, {}, [dragon]);
assert.equal(locked['Thunder Wave'].penalty, 0);
assert.equal(locked.Dragonite.penalty, 0);
assert.equal(locked.Thunderbolt.source, '고정');
assert.ok(check(pika, fixed, { isMagicRoom: true })['Thunder Wave'].blocked);
assert.equal(check(pika, { ...cat, disabledMoves: ['Flower Trick'] }).Thunderbolt.penalty, 0);

// Gengar's observed priority move is missing from the four imputed attacks.
// The faster Meowscarada still cannot use Knock Off first.
const speedy = mon('Meowscarada', ['Knock Off', 'Sucker Punch', 'Protect'], {
  hpPercent: 1,
  nature: 'Jolly',
  points: { atk: 32, spe: 32 },
});
const ghost = mon('Gengar', [], { hpPercent: 70, lastUsed: { name: 'Sucker Punch' } });
const observed = check(speedy, ghost);
assert.equal(observed['Knock Off'].source, '관측');
assert.ok(observed['Knock Off'].blocked);
assert.equal(observed['Sucker Punch'].penalty, 0);
assert.equal(check(speedy, { ...ghost, moves: ['Shadow Ball'] })['Knock Off'].penalty, 0);

// Field example. A hidden spread is a range, and Overheat can miss.
const grassy = { terrain: 'Grassy' };
const rilla = mon('Rillaboom', ['Grassy Glide', 'Wood Hammer', 'Knock Off', 'U-turn'], {
  hpPercent: 30,
  currentHP: 61,
  ability: 'Grassy Surge',
  points: { hp: 28, atk: 32, spe: 6 },
  nature: 'Adamant',
});
const heat = { species: 'Rotom-Heat', hpPercent: 70 };
const result = check(rilla, heat, grassy, [mon('Snorlax', ['Body Slam']), pika]);
const hammer = result['Wood Hammer'];
assert.match(hammer.speedText, /111.*95~151.*구애스카프.*142~226/);
assert.ok(hammer.dangerous && !hammer.blocked);
assert.equal(hammer.source, '추정');
assert.equal(hammer.threat, 'Overheat');
assert.equal(result['Grassy Glide'].priority, 1);
assert.equal(result['Grassy Glide'].penalty, 0);
assert.equal(result.Snorlax.penalty, 0);
assert.ok(result.Pikachu.dangerous);
assert.match(result.Pikachu.note, /교체 후/);
assert.ok(check(rilla, heat)['Grassy Glide'].dangerous);
assert.ok(check({ ...rilla, item: 'Air Balloon' }, heat, grassy)['Grassy Glide'].dangerous);
const specified = mon('Rotom-Heat', ['Overheat'], {
  hpPercent: 70,
  points: { spa: 32, spe: 32 },
  nature: 'Timid',
});
const fire = check(rilla, specified, grassy)['Wood Hammer'];
assert.ok(fire.dangerous && !fire.blocked);
assert.equal(fire.speedText, '스피드 내 111 · 상대 151');
assert.equal(check(rilla, { ...specified, points: {}, nature: 'Serious' }, grassy)['Wood Hammer'].penalty, 0);
const possible = check(pika, mon('Rillaboom', ['Wood Hammer'], { item: '' })).Thunderbolt;
assert.ok(possible.speculative && !possible.blocked && !possible.dangerous);
assert.match(possible.note, /구애스카프 가정/);
assert.ok(possible.penalty > 0 && possible.penalty < tie.penalty);
assert.equal(
  check(pika, mon('Rillaboom', ['Wood Hammer'], { itemState: 'removed', item: '' })).Thunderbolt.penalty,
  0,
);

// An ordinary switch takes the attack after entry hazards. A replacement
// after fainting does not take another hit on the already completed turn.
const sash = mon('Pikachu', ['Surf'], { item: 'Focus Sash' });
const shark = mon('Garchomp', ['Earthquake']);
assert.equal(check(sash, shark).Surf.penalty, 0);
assert.ok(check({ ...sash, itemState: 'used' }, shark).Surf.blocked);
assert.equal(check(dragon, shark, {}, [sash]).Pikachu.penalty, 0);
const hazard = check(dragon, shark, { attackerSide: { isSR: true } }, [sash]).Pikachu;
assert.ok(hazard.blocked);
const down = { team: [{ ...pika, hpPercent: 0 }, dragon], active: 0, foe: shark };
const forced = Coach.rank(down);
assert.ok(forced.actions.length);
assert.equal(OrderCheck.assess(down, forced).size, 0);
assert.equal(OrderCheck.assess({ ...down, active: 1 }, { ...forced, forcedReplacement: true }).size, 0);
console.log('Order checks passed ·', cases, 'live matchups + forced replacements');
