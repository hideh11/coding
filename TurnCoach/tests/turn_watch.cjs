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
// Sharing started between the first command and move animation. A confirmed
// move, but not a send-out, weather, Intimidate or time alone, anchors it.
for (const [event, action, expect] of [
  ['기술 사용', undefined, 2], ['턴 종료 문구', undefined, 2], ['장막 설치', true, 2],
  ['대전 상태 변화', undefined, 1], ['장막·필드 변화', undefined, 1], ['', undefined, 1],
]) {
  watch.reset();
  turn = 1;
  away(6);
  if (event) assert.equal(watch.signal(event, action), expect === 2);
  away(10);
  back(board, 44);
  assert.equal(turn, expect);
  assert.equal(back(board, 42), null);
}
// The first return can arrive while a real action is being decoded.
watch.reset();
turn = 1;
away(5);
step(true, 45);
assert.equal(watch.signal('기술 사용'), true);
assert.equal(step(true, 44).next, 2);
assert.equal(back(board, 43), null);
// A switch timer at the point of a KO must not use up the old command.
start();
away(5);
watch.signal('기술 사용');
for (let n=0; n<6; n++)
  assert.equal(step(true, 45-n, onlyFoe, {down:true}), null);
away(8);
assert.equal(back({ ...board, own:3 }, 45).next, 2);
assert.equal(back({ ...board, own:3 }, 43), null);
// Ended a selection at 43 seconds. The next two read 45 then 44. The old
// '+3 at second frame' rule missed a full non-damaging turn.
watch.reset();
turn = 1;
back(board, 44);
away(8);
assert.equal(back(board, 45).cause, '선택 시간 갱신');
away(7);
assert.equal(back(board, 45), null);
assert.equal(turn, 2);
// Two old bars on return, followed by a late stable change.
start();
away(4);
assert.equal(back().check, true);
assert.equal(back({ ...board, hp:57 }).next, 2);
assert.equal(back({ ...board, hp:57 }), null);
start();
away(4);
assert.equal(back().check, true);
for (let j=0;j<6;j++) assert.equal(step(true), null);
assert.equal(back({ ...board, hp:57 }), null);
assert.equal(turn,1);
// One real command frame between animations. Its own HP and the previous
// action corroborate a fast tap even when the timer did not reset by +3.
start();
away(4);
assert.equal(watch.signal('기술 사용'), true);
assert.equal(step(true, 21, { ...board, hp:53 }), null);
assert.equal(step(false, null, null).next, 2);
assert.equal(watch.signal('기술 사용'), true);
away(5);
assert.equal(back({ ...board, hp:30 }, 43).next, 3);
assert.equal(back({ ...board, hp:30 }, 41), null);
start();
away(4);
watch.signal('기술 사용');
step(true, 25);
away(5);
assert.equal(turn,1);
assert.equal(back(board, 43).next, 2);
// Only the most recent *uncredited* return may use a late OCR result.
// If the first menu was missed, startup abilities still cannot count.
for (const [cause, strong] of [
  ['기술 사용', true], ['장막·순풍 시작', true], ['턴 종료 문구', true],
  ['대전 상태 변화', false], ['진영·필드 변화', false],
]) {
  start();
  away(5);
  assert.equal(back(board, 19), null);
  assert.equal(watch.signal(cause, strong), true);
  assert.equal(step(true, 17).cause, cause);
  assert.equal(watch.signal(cause, strong), false);
  assert.equal(back(board, 16), null);
  assert.equal(turn, 2);
  watch.reset();
  turn = 1;
  away(5);
  assert.equal(back(board, 44), null);
  assert.equal(watch.signal(cause, strong), strong);
  assert.equal(step(true, 42)?.next, strong ? 2 : undefined);
  assert.equal(back(board, 41), null);
}
start();
away();
assert.equal(back().check, true);
assert.equal(watch.signal('기술 사용'), true);
time += 2500;
assert.equal(step(true, 20), null);
assert.equal(turn, 1);
start();
away();
assert.equal(back(board, 44).next, 2);
assert.equal(watch.signal('기술 사용'), false);
assert.equal(back(board, 42), null);
// The animation was missed altogether. A stable clock jump *and* two
// matching readings of a switch or substantial HP change are mandatory.
const damaged = { ...board, other: 67 };
// If an action already advanced this exact menu transition, a late
// pair of updated bars and countdown cannot count it a second time.
for (const late of [false, true]) {
  start();
  away();
  if (!late) watch.signal('기술 사용');
  back(board, 21);
  if (late) watch.signal('기술 사용');
  step(true, 45, damaged);
  assert.equal(step(true, 44, damaged), null);
  assert.equal(turn, 2);
}
for (const visibleMenu of [true, false]) {
  for (const nextBoard of [damaged, { ...board, own: 4 }]) {
    start();
    assert.equal(step(visibleMenu, 45, nextBoard), null);
    assert.equal(step(visibleMenu, 44, nextBoard).next, 2);
    assert.equal(back(nextBoard, 43), null);
  }
}
for (const [a, b, hp1, hp2] of [
  [45, 44, 91, 91], [45, 44, 90, 90], [45, 44, 73, 91], [45, 24, 66, 66], [25, 24, 63, 63],
]) {
  start();
  assert.equal(step(true, a, { ...board, other: hp1 }), null);
  assert.equal(step(true, b, { ...board, other: hp2 }), null);
  assert.equal(turn, 1);
}
// A full incoming move and a single absent menu frame can be enough.
// An opening field condition or a menu flicker by itself cannot.
start();
away(1);
watch.signal('기술 사용');
assert.equal(back(board, 23).next, 2);
start();
away(1);
watch.signal('진영·필드 변화');
assert.equal(back(board, 23), null);
start();
away();
assert.equal(back(board, 22), null);
watch.signal('기술 사용');
assert.equal(step(false, null, null).next, 2);
away();
watch.signal('기술 사용');
assert.equal(back(board, 44).next, 3);
// Single move picker frame at the start, a real command fleetingly
// between animations, or an incomplete HP strip after a KO.
watch.reset();
turn = 1;
step(false, 28);
away(5);
step(false, 45, damaged);
assert.equal(step(false, 44, damaged).next, 2);
start();
away();
step(true, 45, damaged);
assert.equal(step(false, null, null).next, 2);
away();
watch.signal('기술 사용');
assert.equal(back(damaged, 44).next, 3);
start();
away(4);
for (let i = 0; i < 4; i++)
  assert.equal(step(true, 45 - i, onlyFoe, { down: true }), null);
assert.equal(back(onlyFoe, 21).cause, '기절 후 복귀');
assert.equal(back({ ...board, own: 4 }, 18), null);
assert.equal(turn, 2);
// A single uncertain KO frame must not stand in for a confirmed KO.
start();
away();
step(true, 45, onlyFoe, { down: true });
assert.equal(back(board, 23), null);
assert.equal(turn, 1);
console.log(
  'Turn watch OK: command cycles, missed opener, partial HUD, fast selections, KO, delayed bars and OCR, dropped frames, timers and interruptions',
);
