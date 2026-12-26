'use strict';
// Exercise the built-in offline simulator with a deterministic, synthetic match.
// Only expose the worker-private helpers to this test harness.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
global.self = global.window = global;
for (const name of [
  'data',
  'engine.bundle',
  'prior',
  'coach',
  'replacement',
  'rl',
  'base-policy',
  'state-models',
  'forecast-data',
  'state-features',
  'forecast',
  'sim-runtime',
  'play-local',
]) {
  let src = fs.readFileSync(path.join(__dirname, '../web', name + '.js'), 'utf8');
  if (name === 'play-local')
    src = src.replace(
      'g.LocalPlay = Object.freeze({',
      'g.LocalPlay = Object.freeze({observeEvents, decide, submit,',
    );
  vm.runInThisContext(src, { filename: name + '.js' });
}
const { Battle, toSet } = LocalPS;
const { observeEvents, decide, submit } = LocalPlay;
BattleEngine.setData(CHAMPIONS_DATA);
assert.equal(STATE_MODELS.forecast.width, 70);
assert.equal(STATE_MODELS.policy.network.weights.length, 48);
const makeEvents = () => ({ cursor: 0, known: new Map(), magicRoom: false });
{
  const state = makeEvents(),
    log = [];
  const add = (...lines) => {
    log.push(...lines);
    observeEvents({ log }, state);
    return state.known.get('p2: Garchomp');
  };
  const identity = 'p2a: Garchomp';
  const entry = '|switch|' + identity + '|Garchomp, L50, M|100/100';
  const move = '|move|' + identity + '|Earthquake|p1a: Gengar';
  const frisk = '|-item|' + identity + '|Choice Band|[from] ability: Frisk|[of] p1a: Gengar';
  const m = add(entry, '|split|p2', frisk, move);
  assert(!m.item && !m.choiceMove, 'a private item announcement or a move alone cannot establish a lock');
  assert.equal(add(frisk).choiceMove, 'Earthquake');
  assert(!add(entry).choiceMove);
  assert(!add('|-fieldstart|move: Magic Room', move, '|-fieldend|move: Magic Room').choiceMove);
  assert(!add(move + '|[from]move: Sleep Talk').choiceMove);
  assert.equal(add(move).choiceMove, 'Earthquake');
  assert.equal(add('|-enditem|' + identity + '|Choice Band|[from] move: Knock Off').itemState, 'removed');
  assert(!m.choiceMove && m.itemConsumed);
  add(move, '|-item|' + identity + '|Choice Specs|[from] move: Trick');
  assert(!m.choiceMove && !m.itemConsumed);
  assert.equal(add(move).choiceMove, 'Earthquake');
  assert(!add('|faint|' + identity).choiceMove);
  add(
    '|switch|p2a: Skarmory|Skarmory, L50|100/100',
    '|-damage|p1a: Pikachu|85/100|[from] item: Rocky Helmet|[of] p2a: Skarmory',
    '|-activate|p1a: Pikachu|item: Quick Claw',
  );
  assert.equal(state.known.get('p2: Skarmory').item, 'Rocky Helmet');
  assert.equal(state.known.get('p1: Pikachu').item, 'Quick Claw');
  add('|-enditem|p1a: Pikachu|Sitrus Berry|[eat]', '|-heal|p1a: Pikachu|90/100|[from] item: Sitrus Berry');
  assert.equal(state.known.get('p1: Pikachu').item, 'none');
}
const roster = [
  {
    species: 'Garchomp',
    moves: ['Swords Dance', 'Dragon Claw', 'Earthquake', 'Rock Slide'],
    item: 'Choice Band',
    ability: 'Rough Skin',
    nature: 'Impish',
    points: { hp: 32, def: 32, spe: 2 },
  },
  {
    species: 'Primarina',
    moves: ['Moonblast', 'Ice Beam', 'Energy Ball', 'Sparkling Aria'],
    item: 'Assault Vest',
    ability: 'Torrent',
    nature: 'Modest',
    points: { hp: 32, spa: 32, def: 2 },
  },
  {
    species: 'Meowscarada',
    moves: ['Flower Trick', 'Knock Off', 'U-turn', 'Sucker Punch'],
    item: 'Focus Sash',
    ability: 'Protean',
    nature: 'Jolly',
    points: { atk: 32, spe: 32, hp: 2 },
  },
];
const b = new Battle({ formatid: 'gen9championsbssregmd', seed: [1, 2, 3, 4], send() {} });
const known = makeEvents();
const actor = {
  policy: TurnRL.validate(STATE_MODELS.policy),
  forecast: STATE_MODELS.forecast,
  baseline: STATE_MODELS.forecast,
  preview: roster.map((p) => p.species),
  seen: {},
  history: [],
  fallback: 0,
};
try {
  b.setPlayer('p1', { name: 'A', team: roster.map(toSet) });
  b.setPlayer('p2', { name: 'B', team: roster.map((p, i) => toSet(i ? p : { ...p, item: 'Choice Scarf' })) });
  b.makeChoices('team 123', 'team 123');
  b.makeChoices('move 1', 'move 2');
  const self = b.p1.active[0];
  assert.equal(self.volatiles.choicelock.move, 'swordsdance');
  assert.equal(b.p2.active[0].volatiles.choicelock.move, 'dragonclaw');
  observeEvents(b, known);
  const original = Coach.rank;
  let ownChecks = 0;
  Coach.rank = (ctx) => {
    const ranked = original(ctx);
    const me = ctx.team[0];
    if (me.choiceMove) {
      ownChecks++;
      assert.equal(me.choiceMove, 'Swords Dance');
      assert(!ctx.foe.choiceMove && !ctx.foe.item);
      assert(ranked.actions.every((a) => a.kind === 'switch' || a.name === 'Swords Dance'));
    }
    return ranked;
  };
  const normal = decide(b.p1, actor, 0, known);
  Coach.rank = original;
  assert.equal(ownChecks, 1);
  assert(normal.prediction && normal.choice.x.length === 16);
  self.hp = 1;
  b.makeChoices('move 1', 'move 2');
  assert.equal(b.p1.requestState, 'switch');
  observeEvents(b, known);
  const forced = decide(b.p1, actor, 0, known);
  assert(!forced.prediction && /^switch [23]$/.test(forced.choice.command));
  assert.equal(forced.choice.x.length, 16);
  assert.equal(forced.choice.x[12], 1);
  // Simulate an unresolved double knockout at the same replacement prompt.
  const other = b.p2.active[0];
  other.hp = 0;
  other.fainted = true;
  const blind = decide(b.p1, actor, 0, known);
  assert(!blind.prediction && /^switch [23]$/.test(blind.choice.command));
  assert.equal(blind.choice.x, undefined);
  submit(b.p1, actor, blind.choice);
  assert.equal(actor.history.length, 0);
  assert.equal(actor.fallback, 0);
} finally {
  b.destroy();
}
console.log(
  'Device battle: public item visibility, Choice move, forced action x[12], hidden replacement and no switch-label leakage passed.',
);
