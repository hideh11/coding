'use strict';
const assert = require('node:assert/strict');
global.window = global;
require('../web/turn-watch.js');
const watch = TurnWatch.create();
const board = { own: 1, foe: 2, hp: 95, other: 91 };
let turn = 1,
  time = 0,
  size = '1440/900';
function step(menu, seconds = null, b = board, override = {}) {
  time += 700;
  const out = watch.step({ time, menu, turn, size, seconds, board: b, ...override });
  if (out?.next) {
    assert.equal(out.next, turn + 1);
    turn++;
  }
  return out;
}
function start() {
  watch.reset();
  turn = 1;
  assert.equal(step(true, 27), null);
  assert.equal(step(true, 26), null);
}
function away(n = 3, b = null) {
  for (let i = 0; i < n; i++) assert.equal(step(false, null, b), null);
}
function back(b = board, seconds = null) {
  assert.equal(step(true, seconds, b), null);
  return step(true, seconds === null ? null : seconds - 1, b);
}
start();
for (let i = 0; i < 45; i++) assert.equal(step(true, 25), null);
away(1);
assert.equal(back(board, 44), null);
start();
away(4);
assert.equal(back(board, 20), null);
start();
away(4);
assert.equal(back(board, 44).cause, '선택 시간 갱신');
assert.equal(turn, 2);
for (let n = 0; n < 10; n++) assert.equal(step(true, 43 - n), null);
away(2);
assert.equal(back({ ...board, hp: 90 }).cause, 'HP 변화');
assert.equal(turn, 3);
away(2);
assert.equal(back({ ...board, hp: 90, foe: 3 }).cause, '교체');
assert.equal(turn, 4);
start();
away();
assert.equal(back({ ...board, hp: 94 }).check, true);
assert.equal(turn, 1);
start();
away();
step(true, null, { ...board, hp: 48 });
assert.equal(step(true, null, board), null);
assert.equal(step(true, null, board).check, true);
start();
away();
step(true, 45);
assert.equal(step(true, 19), null);
assert.equal(step(true, 18), null);
assert.equal(turn, 1);
start();
away(2);
step(true, null, null);
step(true, null, { ...board, hp: 65 });
assert.equal(step(true, null, { ...board, hp: 65 }).next, 2);
start();
away();
step(true, null);
step(true, 45);
assert.equal(step(true, 44).next, 2);
start();
away();
step(true, null, null);
step(true, null, null);
step(true, null, null);
assert.equal(step(true, null, null).check, true);
start();
away();
step(true, null);
watch.signal('기술 사용');
assert.equal(step(true, null).next, 2);
start();
step(false, 21);
step(false, 20);
assert.equal(back(board, 19), null);
start();
away();
watch.signal('기술 사용');
assert.equal(back().cause, '기술 사용');
assert.equal(back(), null);
start();
watch.signal('기술 사용');
away();
assert.equal(back().check, true);
start();
away(100);
assert.equal(turn, 1);
for (const action of [
  () => watch.reset(),
  () => turn++,
  () => (time += 6000),
  () => (time -= 5000),
  () => (size += 'x'),
  () => step(false, null, null, { disabled: true }),
]) {
  start();
  away(4);
  watch.signal('기술 사용');
  action();
  assert.equal(back({ ...board, other: 40 }, 44), null);
}
start();
step(false, 12);
step(false, 11);
away();
assert.equal(back(board, 25).next, 2);
start();
away();
step(true, 44);
away();
assert.equal(back(board, 41).next, 2);
start();
away();
watch.signal('턴 종료');
assert.equal(back(null).next, 2);
start();
away();
assert.equal(back(null, 45).next, 2);
start();
away();
step(true, 44);
turn++;
assert.equal(step(true, 43), null);
assert.equal(turn, 2);
// Either side can establish an independent baseline. Do not convert an
// obscured HP bar to 0%, or an obscured name to a different Pokémon.
const onlyOwn = { own: board.own, hp: board.hp, foe: null, other: null };
const onlyFoe = { own: null, hp: null, foe: board.foe, other: board.other };
start();
away();
assert.equal(back({ ...onlyOwn, hp: 69 }).cause, 'HP 변화');
away();
assert.equal(back({ ...onlyOwn, own: 3 }).cause, '교체');
start();
away();
assert.equal(back({ ...onlyFoe, other: 80 }).cause, 'HP 변화');
start();
away();
assert.equal(back(onlyFoe), null);
assert.equal(step(true, null, onlyFoe), null);
assert.equal(step(true, null, onlyFoe).check, true);
assert.equal(turn, 1);
start();
away();
assert.equal(back({ ...board, hp: null }), null);
assert.equal(step(true, null, { ...board, hp: 79 }), null);
assert.equal(step(true, null, { ...board, hp: 79 }).next, 2);
start();
// A temporarily unreadable side in a contiguous selection stays known.
assert.equal(back(onlyFoe), null);
away();
assert.equal(back({ ...onlyOwn, hp: 64 }).next, 2);
// The circular buttons can be missing throughout a move selection. A
// countdown together with a live nameplate confirms the selection phase.
watch.reset();
turn = 1;
assert.equal(step(false, 39, onlyFoe), null);
assert.equal(step(false, 38, onlyFoe), null);
away(26);
assert.equal(step(false, 45, onlyFoe), null);
assert.equal(step(false, 44, onlyFoe).cause, '선택 시간 갱신');
assert.equal(back(board, 42), null);
assert.equal(turn, 2);
// Entering and leaving the move picker or another submenu is not a turn.
start();
for (const seconds of [25, 24, 23, 22]) assert.equal(step(false, seconds, onlyOwn), null);
assert.equal(back(board, 20), null);
away();
assert.equal(step(false, 18, onlyOwn), null);
assert.equal(step(false, 17, onlyOwn), null);
assert.equal(back(board, 16), null);
assert.equal(turn, 1);
// A countdown on its own or an unidentified bar cannot confirm a menu.
start();
away();
for (const seconds of [45, 44, 43, 42])
  assert.equal(step(false, seconds, { own: null, hp: 50, foe: null, other: null }), null);
assert.equal(turn, 1);
// A single opening frame + independent evidence may rescue a fast selection.
watch.reset();
turn = 1;
assert.equal(step(true, 35), null);
away();
assert.equal(back(board, 44), null);
assert.equal(turn, 1);
watch.reset();
assert.equal(step(true, 35), null);
away();
assert.equal(back({ ...board, hp: 30 }, 44).next, 2);
start();
away(1);
assert.equal(back({ ...board, other: 32 }, 44).next, 2);
assert.equal(back({ ...board, other: 32 }, 41), null);
assert.equal(turn, 2);
start();
away(1);
assert.equal(back({ ...board, hp: 40 }), null);
assert.equal(turn, 1);
console.log(
  'Turn watch OK: command cycles, partial HUD, fast selections, switches, timers, noise, interruption, double count',
);
