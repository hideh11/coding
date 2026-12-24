'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

global.window = global;
for (const file of ['data.js', 'engine.bundle.js', 'prior.js', 'coach.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'web', file), 'utf8'), {
    filename: file,
  });
}
const make = (species, moves = [], hpPercent = 100, opts = {}) => ({
  species,
  moves,
  hpPercent,
  selected: true,
  ability: CHAMPIONS_DATA.species.find((x) => x.name === species).abilities[0],
  item: '',
  points: {},
  nature: 'Serious',
  ...opts,
});
const target = (...args) => ({ ...make(...args), item: 'none' });
const garchomp = make('Garchomp', ['Earthquake', 'Dragon Claw', 'Swords Dance', 'Fire Blast']);
const ice = make('Mamoswine', ['Earthquake', 'Ice Shard'], 10);
const bird = make('Corviknight', ['Brave Bird', 'U-turn', 'Roost']);
const iceBeam = target('Primarina', ['Ice Beam']);
const urgent = target('Garchomp', ['Earthquake'], 20);
const rank = (team, foe, opts = {}) => Coach.rank({ team, foe, active: 0, ...opts });
const names = (...args) => rank(...args).actions.map((x) => x.name);
let passed = 0;
function check(label, instruction) {
  try {
    instruction();
    passed++;
  } catch (error) {
    console.error('FAILED:', label);
    throw error;
  }
}
check('no HP or no live foe', () => {
  for (const hpPercent of [0, null, NaN, 101, -1, undefined])
    assert.deepEqual(names([ice], { ...urgent, hpPercent }), []);
  assert.deepEqual(names([ice], { ...urgent, fainted: true }), []);
});
check('invalid selection cannot produce advice', () => {
  assert.deepEqual(names([{ ...ice, selected: false }, bird], urgent), []);
  assert.deepEqual(names([ice], urgent, { active: 8 }), []);
  assert.deepEqual(names([ice], { species: 'Undefined', hpPercent: 80 }), []);
  assert.deepEqual(names([ice], null), []);
});
check('no bench recommendation for fainted or unselected members', () => {
  const t = [
    garchomp,
    { ...ice, selected: false },
    { ...bird, hpPercent: 0 },
    { ...bird, fainted: true },
  ];
  assert(rank(t, iceBeam).actions.every((x) => x.kind === 'move'));
});
check('free switch when active fainted', () => {
  const r = rank([{ ...ice, hpPercent: 0 }, bird, { ...garchomp, selected: false }], urgent);
  assert.deepEqual(
    r.actions.map((a) => [a.kind, a.index]),
    [['switch', 1]],
  );
  assert(!r.actions[0].reason.includes('교체 시'));
});
check('priority can win despite low speed', () => {
  const r = rank([ice, bird], urgent);
  assert.equal(r.actions[0].name, 'Ice Shard');
  assert.equal(r.actions[0].index, 1);
  assert(r.actions[0].reason.includes('+1'));
  assert(r.speed.attacker < r.speed.defender);
  assert.equal(r.source, '입력');
  assert.deepEqual(r.candidates, ['Earthquake']);
});
check('priority blocked by Psychic Terrain', () => {
  const r = rank([ice, bird], urgent, { field: { terrain: 'Psychic' } });
  assert.equal(r.actions[0].name, 'Corviknight');
  assert(!r.actions.some((a) => a.name === 'Ice Shard'));
  assert.match(r.actions[0].reason, /0%/);
});
check('hazards that would KO prevent switch scoring', () => {
  const r = names([ice, { ...bird, hpPercent: 3 }], urgent, { field: { attackerSide: { isSR: true } } });
  assert(!r.includes('Corviknight'));
});
check('switch to resist likely KO', () => {
  const r = rank([garchomp, bird], iceBeam);
  assert.equal(r.actions[0].name, 'Corviknight');
  assert.match(r.actions[0].reason, /냉동빔/);
  assert.match(r.actions[0].detail, /반격/);
  assert.match(r.threat, /냉동빔/);
});
check('trapping and free replacement', () => {
  const foe = target('Gengar-Mega', ['Shadow Ball']);
  assert(!names([garchomp, bird], foe).includes('Corviknight'));
  assert(names([{ ...garchomp, hpPercent: 0 }, bird], foe).includes('Corviknight'));
});
check('Ground immunity, Levitate and Gravity', () => {
  for (const name of ['Charizard', 'Rotom-Wash']) {
    const foe = target(name, ['Protect']);
    assert(!names([garchomp], foe).includes('Earthquake'));
    assert(names([garchomp], foe, { field: { isGravity: true } }).includes('Earthquake'));
  }
  assert(!names([garchomp], iceBeam).includes('Dragon Claw'));
});
check('Sash prevents scoring guaranteed knockout at full HP', () => {
  const sash = make('Pikachu', ['Thunderbolt'], 100, { item: 'Focus Sash' });
  const a = rank([garchomp], sash).actions.find((x) => x.name === 'Earthquake');
  assert.equal(a.features[4], 0);
  assert.match(a.detail, /생존/);
  const b = rank([garchomp], { ...sash, hpPercent: 99 }).actions.find((x) => x.name === 'Earthquake');
  assert.equal(b.features[4], 1);
});
check('no repeated unsupported condition or inaccessible move', () => {
  const pikachu = make('Pikachu', ['Fake Out', 'Thunder Wave', 'Earthquake', 'Quick Attack']);
  assert.deepEqual(names([pikachu], urgent), ['Quick Attack']);
  assert(names([{ ...pikachu, firstTurn: true }], urgent).includes('Fake Out'));
  assert.deepEqual(names([{ ...pikachu, lockedMove: 'Quick Attack' }], iceBeam), ['Quick Attack']);
  assert.deepEqual(names([{ ...pikachu, disabledMoves: ['Quick Attack'] }], urgent), []);
  assert(!names([make('Meowscarada', ['Sucker Punch'])], target('Charizard', ['Roost'])).length);
});
check('Assault Vest and recovery eligibility', () => {
  assert(!names([bird], urgent).includes('Roost'));
  assert(names([{ ...bird, hpPercent: 30 }], urgent).includes('Roost'));
  assert(!names([{ ...bird, hpPercent: 30, item: 'Assault Vest' }], urgent).includes('Roost'));
});
check('status immunity and prevention', () => {
  const pikachu = make('Pikachu', ['Thunder Wave']);
  assert(!names([pikachu], urgent).length);
  assert(!names([pikachu], target('Pikachu', ['Quick Attack'])).length);
  assert(names([pikachu], iceBeam).includes('Thunder Wave'));
  assert(!names([pikachu], iceBeam, { field: { terrain: 'Misty' } }).length);
});
check('Gale Wings checks actual HP', () => {
  const talonflame = make('Talonflame', ['Brave Bird'], 100, { ability: 'Gale Wings' });
  assert.match(rank([talonflame], iceBeam).actions[0].reason, /우선도 \+1/);
  assert(!rank([{ ...talonflame, hpPercent: 99 }], iceBeam).actions[0].reason.includes('+1'));
});
check('Trick Room reverses same-priority ordering', () => {
  const opts = { field: { isTrickRoom: true } };
  const find = (o) => rank([ice], urgent, o).actions.find((x) => x.name === 'Earthquake');
  assert.match(find().reason, /후공/);
  assert.match(find(opts).reason, /선공/);
});
check('conditional advice for status, direct and support', () => {
  for (const [status, pattern] of [
    ['par', /마비/],
    ['slp', /잠에서/],
    ['frz', /얼음/],
  ]) {
    const r = rank([{ ...bird, status, hpPercent: 35 }], iceBeam);
    assert(r.actions.length >= 2);
    assert(r.actions.every((x) => pattern.test(x.detail)));
  }
});
check('prior, fallback and explicit override', () => {
  const hidden = rank([ice], { species: 'Garchomp', hpPercent: 70 });
  assert.equal(hidden.source, 'M-C 추정');
  assert.equal(hidden.opponent.nature, TURN_PRIOR.Garchomp.nature);
  assert.equal(hidden.opponent.ability, TURN_PRIOR.Garchomp.ability);
  assert.deepEqual(hidden.opponent.points, TURN_PRIOR.Garchomp.points);
  assert(hidden.candidates.includes('Earthquake'));
  const known = rank([ice], urgent);
  assert.equal(known.opponent.item, '');
  assert.equal(known.opponent.ability, urgent.ability);
  assert.deepEqual(known.opponent.points, {});
  const noPrior = rank([ice], { species: 'Heatran', hpPercent: 40 });
  assert.equal(noPrior.source, '습득기 추정');
  assert(noPrior.candidates.length > 0);
  const mega = rank([ice], { species: 'Heatran-Mega', hpPercent: 40, item: 'Choice Scarf' });
  assert.equal(
    mega.opponent.item,
    CHAMPIONS_DATA.species.find((x) => x.name === 'Heatran-Mega').requiredItem,
  );
});
check('online learning is directional, bounded and reversible by reset', () => {
  const t = [ice, bird],
    orig = rank(t, urgent).actions[0];
  const after = (model) => rank(t, urgent, { model }).actions.find((x) => x.name === orig.name);
  const good = Coach.learn(null, orig, true),
    bad = Coach.learn(null, orig, false);
  assert(after(good).score > orig.score);
  assert(after(bad).score < orig.score);
  assert.equal(good.count, 1);
  let model = good;
  for (let i = 1; i < 500; i++) model = Coach.learn(model, orig, true);
  assert.equal(model.count, 500);
  assert.equal(good.count, 1);
  assert(model.weights.every((x) => Number.isFinite(x) && Math.abs(x) <= 2));
  assert(Math.abs(after(model).score - orig.score) <= 9.001);
  assert.equal(after(null).score, orig.score);
  assert.equal(Coach.learn(model, { features: [] }, true), model);
  assert(!names(t, urgent, { model, field: { terrain: 'Psychic' } }).includes('Ice Shard'));
});
check('inputs and snapshot unchanged; finite deterministic rankings', () => {
  const arg = {
    team: [garchomp, ice, bird],
    active: 0,
    foe: { species: 'Meowscarada', hpPercent: 80 },
    field: { weather: 'Rain' },
  };
  const saved = JSON.stringify(arg),
    before = JSON.stringify(TURN_PRIOR.Meowscarada);
  const a = Coach.rank(arg),
    b = Coach.rank(arg);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(arg), saved);
  assert.equal(JSON.stringify(TURN_PRIOR.Meowscarada), before);
  assert(
    a.actions.every((x, i) => Number.isFinite(x.score) && (!i || a.actions[i - 1].score >= x.score)),
  );
});
if (process.argv.includes('--all'))
  check('all forms, hidden and fully selected', () => {
    let count = 0,
      priors = 0;
    for (const s of CHAMPIONS_DATA.species) {
      const r = rank([garchomp, ice, bird], { species: s.name, hpPercent: 100 });
      assert(r.actions.length > 0, s.name + ' ' + r.threat);
      assert(
        r.actions.every((x) => Number.isFinite(x.score) && x.features.every((n) => n >= 0 && n <= 1)),
        s.name,
      );
      assert(
        r.candidates.every((n) => s.moves.includes(n)),
        s.name,
      );
      count++;
      priors += Number(r.source === 'M-C 추정');
    }
    console.log('Catalog sweep:', count, 'forms,', priors, 'with weighted attack candidates.');
  });
console.log('TurnCoach ranking checks passed:', passed);
