// Validate legal actions before and after personal scoring, RL and the opponent forecast.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const id of [
  'data',
  'engine.bundle',
  'prior',
  'coach',
  'rl',
  'state-features',
  'forecast-data',
  'forecast',
  'state-models',
]) {
  vm.runInThisContext(fs.readFileSync(path.resolve(__dirname, '../web/' + id + '.js'), 'utf8'), {
    filename: id + '.js',
  });
}
BattleEngine.setData(CHAMPIONS_DATA);
const mon = (species, moves, opt = {}) => ({
  species,
  moves,
  ability: CHAMPIONS_DATA.species.find((s) => s.name === species).abilities[0],
  nature: 'Serious',
  item: '',
  hpPercent: 100,
  selected: true,
  points: {},
  ...opt,
});
const lead = mon('Garchomp', ['Earthquake', 'Iron Head', 'Fire Blast', 'Swords Dance']);
const back = mon('Corviknight', ['Brave Bird', 'U-turn', 'Roost']);
const foe = mon('Pikachu', ['Thunderbolt', 'Quick Attack', 'Volt Switch', 'Protect'], { item: 'none' });
const preview = ['Pikachu', 'Charizard', 'Gengar', 'Rotom-Wash', 'Sylveon', 'Tyranitar'];
const magic = { isMagicRoom: true };
const use = (a = lead, b = foe, field = {}) => {
  const ctx = {
    team: [a, back],
    active: 0,
    foe: b,
    field,
    seen: {},
    preview,
    model: { version: 1, weights: [-2, 2, 2, 2, -2, 1, 1, 1, 1] },
  };
  const old = JSON.stringify(ctx);
  const base = Coach.rank(ctx);
  assert.equal(JSON.stringify(ctx), old);
  const rl = TurnRL.apply(base, ctx, STATE_MODELS.policy, 100);
  const original = global.TURN_FORECAST;
  for (const net of [original, STATE_MODELS.forecast]) {
    global.TURN_FORECAST = net;
    const out = TurnForecast.apply(rl, ctx, true);
    assert.deepEqual(out.actions.map((a) => a.name).sort(), base.actions.map((a) => a.name).sort());
    assert.equal(JSON.stringify(ctx), old, 'forecast must not establish or release a Choice lock');
    if (out.forecast) {
      const f = out.forecast;
      assert(Math.abs(f.p + f.attack + f.pivot + f.status - 1) < 1e-8);
    }
  }
  global.TURN_FORECAST = original;
  return TurnForecast.apply(rl, ctx, true);
};
const moves = (a, b, field) =>
  use(a, b, field)
    .actions.filter((v) => v.kind === 'move')
    .map((v) => v.name)
    .sort();
const plain = moves();
const lunge = (a, b = foe, field) => Coach.attack(a, b, 'Earthquake', field);
for (const item of ['Choice Band', 'Choice Specs', 'Choice Scarf']) {
  const a = { ...lead, item };
  assert.deepEqual(moves(a), plain);
  assert.equal(a.choiceMove, undefined, 'rank cannot establish a Choice lock');
  assert.equal(Coach.observeMove(a, 'Iron Head'), 'Iron Head');
  assert.equal(
    Coach.observeMove(a, 'Earthquake'),
    'Iron Head',
    'a second observation cannot silently change a lock',
  );
  assert.deepEqual(moves(a), ['Iron Head']);
  assert(use(a).actions.some((x) => x.kind === 'switch'));
  assert(Coach.restrictions(a).some((s) => s.includes('고정')));
  assert.deepEqual(moves(a, foe, magic), plain);
  Coach.observeMove(a, 'Earthquake', magic);
  assert.equal(a.choiceMove, 'Iron Head');
  assert.equal(Coach.lockedMove(a, magic), '');
  assert.equal(Coach.lockedMove(a), 'Iron Head');
  assert.deepEqual(moves({ ...a, disabledMoves: ['Iron Head'] }), []);
  assert.deepEqual(moves({ ...a, itemState: 'used' }), plain);
  assert.deepEqual(moves({ ...a, itemState: 'removed' }), plain);
  assert.deepEqual(moves({ ...a, item: 'none' }), plain);
  assert.equal(Coach.entry(a).p.choiceMove, '');
  assert.equal(a.choiceMove, 'Iron Head');
  const b = { ...a, item: 'Choice Scarf' };
  Coach.observeItem(b, 'acquired');
  assert.equal(b.choiceMove, undefined);
  assert.deepEqual(moves(b), plain);
}
const hidden = { ...foe, item: '' };
Coach.observeMove(hidden, 'Quick Attack');
assert.equal(Coach.lockedMove(hidden), '');
assert(use(lead, hidden).candidates.length > 1, 'unconfirmed items cannot impose a Choice lock');
assert.equal(Coach.entry(hidden).p.choiceHint, undefined);
hidden.item = 'Choice Band';
Coach.observeItem(hidden);
assert.equal(Coach.lockedMove(hidden), 'Quick Attack');
const ambiguous = { ...foe, item: '' };
Coach.observeMove(ambiguous, 'Quick Attack');
Coach.observeMove(ambiguous, 'Thunderbolt');
ambiguous.item = 'Choice Band';
assert.equal(Coach.observeItem(ambiguous), '');
const unheld = { ...foe, item: 'none' };
Coach.observeMove(unheld, 'Quick Attack');
unheld.item = 'Choice Band';
assert.equal(Coach.observeItem(unheld, 'acquired'), '');
const disabled = { ...lead, item: 'Choice Scarf' };
Coach.observeMove(disabled, 'Earthquake', magic);
assert.equal(Coach.lockedMove(disabled), '');
assert.deepEqual(moves({ ...lead, lockedMove: 'Iron Head' }, foe, magic), ['Iron Head']);
const klutz = mon('Lopunny', ['Quick Attack', 'Ice Punch', 'Protect'], {
  item: 'Choice Scarf',
  ability: 'Klutz',
  choiceMove: 'Quick Attack',
});
assert(moves(klutz).length > 1);
assert.deepEqual(moves({ ...klutz, abilityState: 'suppressed' }), ['Quick Attack']);
const scarf = { ...lead, item: 'Choice Scarf' };
assert(use(scarf).speed.attacker > use().speed.attacker);
assert.equal(use(scarf, foe, magic).speed.attacker, use().speed.attacker);
assert(lunge({ ...lead, item: 'Choice Band' }).r.max > lunge(lead).r.max);
assert(
  Coach.attack({ ...lead, item: 'Choice Specs' }, foe, 'Fire Blast').r.max >
    Coach.attack(lead, foe, 'Fire Blast').r.max,
);
const vest = { ...lead, item: 'Assault Vest' };
assert(!moves(vest).includes('Swords Dance'));
assert(moves(vest, foe, magic).includes('Swords Dance'));
assert(!moves({ ...vest, taunted: true }, foe, magic).includes('Swords Dance'));
assert(moves({ ...vest, itemState: 'removed' }).includes('Swords Dance'));
assert.deepEqual(moves({ ...lead, item: 'Choice Band', choiceMove: 'Swords Dance' }), ['Swords Dance']);
assert.deepEqual(moves({ ...lead, item: 'Choice Band', choiceMove: 'Swords Dance', taunted: true }), []);
// Confirmed opponent locks constrain only the move branch; a voluntary switch remains possible.
for (const [choiceMove, kind] of [
  ['Thunderbolt', 'attack'],
  ['Protect', 'status'],
  ['Volt Switch', 'pivot'],
]) {
  const o = { ...foe, moves: [], item: 'Choice Specs', choiceMove };
  const result = use(lead, o);
  assert.deepEqual(result.candidates, [choiceMove]);
  assert(result.forecast.p > 0 && Math.abs(result.forecast[kind] - (1 - result.forecast.p)) < 1e-8);
  assert(use(lead, o, magic).forecast.status > 0);
  assert(use(lead, { ...o, itemState: 'removed' }).forecast.pivot > 0);
}
assert.equal(use(lead, { ...foe, item: 'Assault Vest' }).forecast.status, 0);
assert.equal(use(lead, { ...foe, taunted: true }).forecast.status, 0);
assert(use(lead, { ...foe, item: 'Assault Vest' }, magic).forecast.status > 0);
assert(!use(lead, { ...foe, item: 'Assault Vest' }).candidates.includes('Protect'));
assert.equal(lunge(lead, { ...foe, item: 'Focus Band' }).ko, 0.9);
assert.equal(lunge(lead, { ...foe, item: 'Bright Powder' }).acc, 0.9);
assert.equal(lunge(lead, { ...foe, item: 'Bright Powder' }, magic).acc, 1);
const row = (a, b, f, name = 'Iron Head') => use(a, b, f).actions.find((x) => x.name === name);
assert.match(row(lead, { ...foe, item: 'Rocky Helmet' }).detail, /울퉁불퉁멧/);
assert.doesNotMatch(row(lead, { ...foe, item: 'Rocky Helmet' }, magic).detail, /울퉁불퉁멧/);
assert.match(row({ ...lead, item: 'Life Orb', hpPercent: 5 }).detail, /생명의구슬 반동.*기절/);
assert.match(row({ ...lead, item: 'Quick Claw' }).reason, /선제공격손톱/);
const burner = mon('Gengar', ['Will-O-Wisp', 'Shadow Ball']);
const berry = { ...foe, item: 'Lum Berry' };
assert.match(row(burner, berry, {}, 'Will-O-Wisp').reason, /리샘열매/);
assert.doesNotMatch(row(burner, berry, magic, 'Will-O-Wisp').reason, /리샘열매/);
assert.match(row({ ...lead, item: 'Shell Bell', hpPercent: 60 }, foe).detail, /조개껍질방울/);
const actor = mon('Snorlax', ['Body Slam']);
const max = BattleEngine.priorityContext(actor, {}).maxHP;
const tiny = Coach.entry({ ...actor, currentHP: Math.floor(max / 8) + 1 }, { attackerSide: { isSR: true } });
assert.equal(tiny.p.currentHP, 1);
assert.equal(tiny.p.hpPercent, 1);
assert.equal(BattleEngine.priorityContext(tiny.p, {}).currentHP, 1);
console.log(
  'Choice locks, suppression, delayed item reveal, legality across two forecast models, item effects and entry HP passed',
);
