// Regression coverage for the overlay and replay decision path. No screen captures required.
'use strict';
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
global.window = global;
for (const file of [
  'data',
  'engine.bundle',
  'prior',
  'coach',
  'rl',
  'forecast-data',
  'state-features',
  'forecast',
  'state-models',
  'replacement',
]) {
  const src = path.resolve(__dirname, '../web', file + '.js');
  vm.runInThisContext(fs.readFileSync(src, 'utf8'), { filename: src });
}
const apply = (ctx) => TurnForecast.apply(TurnRL.apply(Coach.rank(ctx), ctx, STATE_MODELS.policy), ctx, true);
const lucario = { species: 'Lucario', hpPercent: 0, selected: true, moves: ['Close Combat'], trapped: true };
const chomp = {
  species: 'Garchomp',
  hpPercent: 75,
  selected: true,
  moves: ['Earthquake', 'Dragon Claw'],
  ability: 'Rough Skin',
};
const queen = {
  species: 'Primarina',
  hpPercent: 100,
  selected: true,
  moves: ['Moonblast', 'Sparkling Aria', 'Ice Beam'],
};
const team = [lucario, chomp, queen];
const opp = { species: 'Pikachu', hpPercent: 100, moves: ['Thunderbolt'] };
const preview = ['Pikachu', 'Garchomp', 'Primarina', 'Dragonite', 'Charizard', 'Gengar'];
const blank = { species: '', hpPercent: null };
const end = { ...opp, hpPercent: 0 };
const ko = { ...chomp, selected: false, hpPercent: 0 };
const known = { team, active: 0, foe: opp };
const masked = { team, active: 0, foe: blank };
function run(extra, mode, fn = apply) {
  const ctx = { ...known, ...extra },
    orig = JSON.stringify(ctx);
  const res = Replacement.rank(ctx, fn);
  assert.equal(JSON.stringify(ctx), orig, 'did not mutate battle');
  assert.equal(res.forcedReplacement, true);
  assert.equal(res.replacementMode, mode, res.threat);
  assert.equal(res.forecast, null, 'forced switches have no competing enemy action');
  assert.equal(new Set(res.actions.map((a) => a.index)).size, res.actions.length);
  for (const a of res.actions) {
    assert(a.index !== ctx.active);
    const p = ctx.team[a.index];
    assert.equal(a.kind, 'switch');
    assert(p.selected && !Coach.fainted(p));
    assert.equal(p.species, a.name);
    assert(a.title && a.reason && a.detail);
    assert(Number.isFinite(a.score) && a.entryHP > 0 && a.entryHP <= 100);
    if (mode !== 'current')
      assert(!a.rlFeatures && !a.features && !a.q, 'only observed matchups are trainable');
  }
  return res;
}
// Normal play and the active policy remain unchanged.
const live = { ...known, team: [{ ...lucario, trapped: false, hpPercent: 100 }, chomp, queen] };
assert.deepEqual(Replacement.rank(live, apply), apply(live));
assert.deepEqual(Replacement.rank(live), Coach.rank(live));
const current = run(known, 'current');
assert.equal(current.actions[0].name, 'Garchomp');
assert(current.actions[0].reason.includes('피카츄'));
assert.deepEqual(
  current.actions.map((a) => a.score),
  apply(known).actions.map((a) => a.score),
);
assert(current.actions.every((a) => Number.isFinite(a.q) && a.rlFeatures.length === 16));
const recent = run({ ...masked, lastFoe: opp }, 'recent');
assert(recent.actions[0].reason.includes('직전'));
assert.deepEqual(
  recent.actions.map((a) => a.score),
  current.actions.map((a) => a.score),
);
assert.equal(run(masked, 'survival').actions[0].name, 'Primarina');
assert.equal(
  run({ ...masked, foe: { species: 'Gengar', hpPercent: null }, lastFoe: opp }, 'survival').actions.length,
  2,
);
assert.equal(
  run({ ...masked, foe: { ...opp, hpPercent: null }, lastFoe: opp }, 'recent').actions[0].name,
  'Garchomp',
);
assert.equal(run({ ...masked, lastFoe: end }, 'survival').actions.length, 2);
assert.equal(run({ ...masked, foe: end, lastFoe: opp }, 'survival').actions.length, 2);
// Do not rank against the lost opponent, or against unseen slots once three entered.
const targets = [];
const inspect = (ctx) => {
  targets.push(ctx.foe.species);
  return apply(ctx);
};
const simultaneous = run({ foe: end, preview }, 'preview', inspect);
assert.equal(simultaneous.actions.length, 2);
assert.deepEqual(targets, preview.slice(1));
targets.length = 0;
const seen = { ko, live: { species: 'Charizard-Mega-X', hpPercent: 74 } };
run({ foe: end, preview, seen }, 'preview', inspect);
assert.deepEqual(targets, ['Charizard-Mega-X']);
run({ foe: end, preview, seen: { ...seen, live: { ...seen.live, hpPercent: 0 } } }, 'ended');
assert.deepEqual(targets, ['Charizard-Mega-X']);
assert.deepEqual(
  run({ foe: end, preview, seen: { ...seen, live: { ...seen.live, hpPercent: 0 } } }, 'ended').actions,
  [],
);
assert.equal(run({ ...masked, lastFoe: end, seen: { ko, chomp }, preview }, 'preview').actions.length, 2);
run({ foe: end, preview: preview.slice(1), seen: {} }, 'survival');
run({ foe: end, preview: [...preview.slice(1), 'Rotom-Wash'], seen: {} }, 'survival');
// Enemy entry damage can invalidate a projected opposing replacement.
run(
  {
    foe: end,
    seen: { ko, live: { species: 'Charizard', hpPercent: 8 } },
    field: { defenderSide: { isSR: true } },
  },
  'survival',
);
// A stale choice lock, a marked trap or an opposing trapping ability cannot
// prevent post-KO replacement. Unselected slots and all kinds of KO stay out.
const trap = { species: 'Gengar-Mega', ability: 'Shadow Tag', hpPercent: 80 };
for (const mark of [{ fainted: true }, { hpPercent: 0 }, { currentHP: 0 }, { status: 'fnt' }]) {
  const marked = [
    { ...queen, ...mark },
    { ...chomp, choiceMove: 'Dragon Claw', lockedMove: 'Dragon Claw', trapped: true },
    { ...lucario, hpPercent: 100, ...mark },
    { ...queen, selected: false },
  ];
  const active = 2;
  let incoming;
  const out = run({ team: marked, active, foe: trap }, 'current', (ctx) => {
    incoming = ctx.team[1];
    return apply(ctx);
  });
  // Keep assertions outside the scorer: a failed scorer uses the rules fallback.
  assert(incoming?.firstTurn && !incoming.choiceMove && !incoming.lockedMove && !incoming.trapped);
  assert.deepEqual(
    out.actions.map((a) => a.index),
    [1],
  );
  assert.equal(run({ team: marked, active, foe: blank }, 'survival').actions[0].index, 1);
}
const gone = [lucario, { ...chomp, fainted: true }, { ...queen, currentHP: 0 }];
assert.equal(run({ team: gone }, 'ended').actions.length, 0);
const tied = run({ team: gone, foe: end, seen: { ko, dead: { species: 'Gengar', hpPercent: 0 } } }, 'ended');
assert(!tied.actions.length && tied.threat.includes('결과'));
const low = { ...chomp, hpPercent: 1 },
  field = { attackerSide: { isSR: true } };
assert.equal(run({ team: [lucario, low, queen], field }, 'current').actions[0].name, 'Primarina');
assert.equal(run({ ...masked, team: [lucario, low, queen], field }, 'survival').actions.length, 1);
assert(!run({ ...masked, team: [lucario, low], field }, 'blocked').actions.length);
const partial = run({ ...masked, team: [lucario, { ...chomp, hpPercent: null }, queen] }, 'survival');
assert.equal(partial.actions.length, 1);
assert(partial.threat.includes('HP 확인'));
const precise = { ...chomp, hpPercent: null, currentHP: 1 };
assert.equal(run({ ...masked, team: [lucario, precise] }, 'survival').actions[0].entryHP, 1);
const after = run(
  { ...masked, team: [lucario, queen], field: { attackerSide: { spikes: 1, toxicSpikes: 2 } } },
  'survival',
);
assert(after.actions[0].entryHP < 100 && after.actions[0].reason.includes('맹독'));
assert.equal(
  run({ ...masked, team: [lucario, queen], field: { defenderSide: { spikes: 3 } } }, 'survival').actions[0]
    .entryHP,
  100,
);
// A bad policy cannot authorize a move, a duplicate, a KO or a wrong slot.
const inject = (ctx) => {
  const ok = apply(ctx),
    a = ok.actions[0];
  return {
    ...ok,
    actions: [{ ...a, kind: 'move' }, { ...a, index: 0 }, { ...a, name: 'Magikarp' }, ...ok.actions, a],
  };
};
assert.equal(run(known, 'current', inject).actions.length, 2);
assert.equal(
  run(known, 'current', () => {
    throw Error('bad policy');
  }).actions.length,
  2,
);
assert.equal(run(known, 'current', () => ({ actions: [] })).actions.length, 2);
console.log(
  'Forced replacements passed: model parity, HUD loss, simultaneous KO, legal reserves, entry damage, missing HP, game end, malformed policy and immutability.',
);

// Optional whole-catalog sweep. Every training roster enters three test
// states. It is deliberately separate from the timed overlay UI test.
if (process.argv.includes('--pool')) {
  const pool = [...require('../selfplay/teams.json'), ...require('../exploration/train.json')];
  assert.equal(pool.length, 262);
  let cases = 0;
  for (const [i, set] of pool.entries()) {
    const party = set.sets.map((p, j) => ({
      ...p,
      selected: j < 3,
      hpPercent: j === 0 ? 0 : j === 1 ? 56 : 100,
    }));
    const foe = { ...pool[(i + 19) % pool.length].sets[i % 6], hpPercent: 76 };
    const field = { attackerSide: { isSR: i % 3 === 0, isStickyWeb: i % 5 === 0 }, isTrickRoom: i % 7 === 0 };
    const options = { team: party, active: 0, foe, field };
    for (const [scenario, mode] of [
      [options, 'current'],
      [{ ...options, foe: blank, lastFoe: foe }, 'recent'],
      [{ ...options, foe: blank }, 'survival'],
    ]) {
      const r = run(scenario, mode);
      assert.deepEqual(r.actions.map((a) => a.index).sort(), [1, 2], set.id + ' ' + mode);
      cases++;
    }
  }
  console.log('Replacement roster sweep passed:', cases, 'states across', pool.length, 'teams');
}
