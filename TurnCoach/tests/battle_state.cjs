/* State transitions, independent of the UI, engine or OCR runtime. */
'use strict';
const assert = require('node:assert/strict');
global.window = global;
for (const k of ['data', 'event-text', 'battle-state']) require('../web/' + k + '.js');
const B = BattleState;
const a = { species: 'Garchomp', selected: true, hpPercent: 100, item: 'Life Orb', ability: 'Rough Skin' };
const b = { species: 'Lucario', hpPercent: 62, item: 'Air Balloon' };
const s = { team: [a], active: 0, foe: b, field: {}, seen: {} };
B.init(s);
const apply = (text) => {
  const events = EventText.parse(text, s);
  assert.ok(events.length, text);
  for (const e of events) B.apply(s, e);
};
apply('한카리아스의 공격이 크게 올라갔다!');
assert.equal(a.boosts.atk, 2);
apply('한카리아스의 공격이 최고치까지 올라갔다!');
apply('한카리아스의 공격이 올라갔다!');
assert.equal(a.boosts.atk, 6);
for (let j = 0; j < 8; j++) apply('한카리아스의 공격이 크게 떨어졌다!');
assert.equal(a.boosts.atk, -6);
a.boosts.spe = 1;
B.apply(s, { kind: 'item', value: 'used', item: 'White Herb', species: a.species, side: 'own' });
assert.deepEqual(a.boosts, { atk: 0, spe: 1 });
assert.equal(a.baseItem, 'Life Orb');
apply('상대 루카리오의 풍선이 터졌다!');
assert.equal(b.itemState, 'used');
apply('상대 루카리오의 풍선');
assert.equal(b.itemState, 'used');
apply('상대 루카리오의 방어가 내려갔다!');
apply('상대 루카리오는 화상을 입었다!');
B.exit(b);
assert.deepEqual(b.boosts, {});
assert.equal(b.status, 'brn');
assert.equal(b.itemState, 'used');
apply('상대 루카리오는 쓰러졌다!');
assert.ok(B.dead(b));
assert.equal(b.hpPercent, 0);
assert.ok(!B.hp(b, 100));
assert.equal(b.hpPercent, 0);
assert.equal(B.hp(b, 45, true), true);
assert.equal(B.dead(b), false);
apply('비가 내리기 시작했다! 발밑에 풀이 무성해졌다!');
apply('우리 편에게 순풍이 불기 시작했다!');
apply('상대편은 리플렉터로 물리공격에 강해졌다!');
for (let i = 0; i < 5; i++) apply('상대편 발밑에 압정이 뿌려졌다!');
assert.equal(s.field.defenderSide.spikes, 3);
assert.equal(s.field.weather, 'Rain');
assert.equal(s.field.terrain, 'Grassy');
assert.equal(s.tracker.timers['attackerSide.isTailwind'].left, 4);
apply('턴 03');
assert.equal(s.tracker.timers.weather.left, 3);
apply('턴 03');
apply('턴 01');
assert.equal(s.tracker.turn, 3);
apply('턴 05');
assert.equal(s.field.attackerSide.isTailwind, false);
assert.equal(s.field.defenderSide.isReflect, true);
apply('턴 06');
assert.equal(s.field.weather, '');
assert.equal(s.field.terrain, '');
assert.equal(s.field.defenderSide.isReflect, false);
assert.equal(s.field.defenderSide.spikes, 3);
assert.deepEqual(s.tracker.timers, {});
a.currentHP = 0;
B.init(s);
assert.ok(B.dead(a));
assert.equal(a.hpPercent, 0);
B.fresh(a);
assert.equal(a.hpPercent, 100);
assert.equal(a.item, 'Life Orb');
assert.ok(!a.itemState && !B.dead(a));
for (let i = 0; i < 45; i++) B.note(s, String(i));
assert.equal(s.tracker.log.length, 40);

// The move is a proposal until a result arrives or the player confirms it.
const ice = {
  team: [{ species: 'Abomasnow', item: 'Light Clay', moves: ['Aurora Veil'], selected: true }],
  active: 0,
  foe: { species: 'Ninetales-Alola' },
  field: { weather: 'Snow' },
};
B.init(ice);
const event = (line) => EventText.parse(line, ice)[0];
const announcement = event('상대 나인테일의 오로라베일!');
const proposal = B.screenEvent(announcement);
const ally = B.screenEvent(event('눈설왕의 오로라베일!'));
const ours = 'attackerSide.isAuroraVeil';
const theirs = 'defenderSide.isAuroraVeil';
const timers = ice.tracker.timers;
const success = event('상대는 오로라베일로\n물리공격과 특수공격에 강해졌다!');
const removal = event('상대의 오로라베일이 없어졌다!');
assert.equal(proposal.side, 'foe');
assert.equal(ally.side, 'own');
assert.equal(B.screenEvent(success), null);
assert.equal(B.screenEvent({ ...announcement, side: '' }), null);
assert.equal(B.screenEvent({ ...announcement, value: 'Blizzard' }), null);
assert.equal(B.apply(ice, { ...success, side: '' }), false);
assert.deepEqual(timers, {});
assert.equal(B.apply(ice, ally), true);
assert.equal(B.apply(ice, proposal), true);
assert.deepEqual(timers[ours], { left: 8, estimate: true });
assert.equal(timers[theirs].left, 5);
assert.ok(timers[theirs].possibleClay);
B.apply(ice, event('눈이 그쳤다!'));
B.exit(ice.team[0]);
B.advance(ice, 3);
assert.equal(ice.field.weather, '');
assert.equal(timers[ours].left, 6);
assert.equal(B.apply(ice, success), false);
assert.equal(timers[theirs].left, 3);
const item = { kind: 'item', side: 'foe', species: ice.foe.species, value: 'removed', item: 'Light Clay' };
B.checkClay(ice, { species: 'Abomasnow', item: 'Light Clay' });
assert.equal(timers[theirs].left, 3);
B.apply(ice, item);
assert.deepEqual(timers[theirs], { left: 6, estimate: true });
assert.equal(B.apply(ice, removal), true);
assert.equal(timers[theirs], undefined);
assert.equal(B.get(ice.field, ours), true);
assert.equal(B.apply(ice, success), true);
assert.deepEqual(timers[theirs], { left: 5, estimate: true });
timers[theirs].left = 2;
timers[theirs].estimate = false;
assert.equal(B.apply(ice, success), false);
assert.deepEqual(timers[theirs], { left: 2, estimate: false });
B.advance(ice, 5);
assert.equal(B.get(ice.field, theirs), false);
assert.equal(timers[ours].left, 4);
B.advance(ice, 9);
assert.equal(B.get(ice.field, ours), false);
assert.deepEqual(timers, {});

for (const [value, key] of [
  ['Aurora Veil', 'isAuroraVeil'],
  ['Reflect', 'isReflect'],
  ['Light Screen', 'isLightScreen'],
  ['Tailwind', 'isTailwind'],
]) {
  const screen = B.screenEvent({ ...announcement, value });
  const path = 'defenderSide.' + key;
  assert.equal(screen.key, key);
  for (const [attributes, duration] of [
    [{}, 8],
    [{ itemLost: true }, 5],
    [{ itemConsumed: true }, 5],
    [{ itemState: 'removed' }, 5],
    [{ item: 'none' }, 5],
    [{ ability: 'Klutz' }, 5],
    [{ ability: 'Klutz', abilityState: 'suppressed' }, 8],
  ]) {
    ice.foe = { species: 'Ninetales-Alola', item: 'Light Clay', ...attributes };
    B.apply(ice, screen);
    const left = key === 'isTailwind' ? 4 : duration;
    assert.deepEqual(timers[path], { left, estimate: true });
    B.advance(ice, ice.tracker.turn + left);
    assert.equal(B.get(ice.field, path), false);
  }
}
ice.field.isMagicRoom = true;
B.apply(ice, success);
assert.deepEqual(timers[theirs], { left: 5, estimate: true });
ice.field.isMagicRoom = false;
B.apply(ice, removal);
ice.foe = { species: item.species };
B.apply(ice, success);
B.apply(ice, { ...item, value: 'acquired' });
assert.deepEqual(timers[theirs], { left: 5, estimate: true });
B.apply(ice, removal);
ice.foe = { species: item.species };
B.apply(ice, success);
timers[theirs].estimate = false;
B.apply(ice, { ...item, value: 'revealed' });
assert.deepEqual(timers[theirs], { left: 5, estimate: false });
console.log('Battle state, Korean events, chip hazards, expiration, stale HP, switches and reset OK');
