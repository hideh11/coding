/* Local battle phase detector. Only two small observations survive between
 * frames. A timeout, a vanished HP bar or an elapsed animation alone is
 * never counted as a completed turn. */
(function (g) {
  'use strict';
  const clock = (v) => (Number.isInteger(v) && v >= 0 && v <= 99 ? v : null);
  function pair(a, b) {
    if (a == null || b == null || b > a || a - b > 3) return null;
    return b;
  }
  function difference(before, after) {
    if (!before || !after) return '';
    if (before.own !== after.own || before.foe !== after.foe) return '교체';
    // A one-point fluctuation can be a slanted or animated bar.
    if (Math.abs(before.hp - after.hp) >= 2 || Math.abs(before.other - after.other) >= 2) return 'HP 변화';
    return '';
  }
  function create() {
    let prior,
      current,
      lastTime,
      turn,
      size,
      away,
      evidence,
      clockBefore,
      previousSecond,
      unseen,
      return1,
      retries;
    function reset() {
      prior = current = return1 = null;
      lastTime = turn = size = undefined;
      clockBefore = previousSecond = null;
      away = unseen = retries = 0;
      evidence = '';
    }
    reset();
    function signal(reason) {
      // In-menu edits and a move logged before the animation do not
      // constitute evidence that a whole selection cycle has elapsed.
      if (!prior || !away) return false;
      evidence = reason;
      return true;
    }
    function step(frame) {
      const { time, board, menu } = frame;
      if (frame.disabled || !Number.isFinite(time)) {
        reset();
        return null;
      }
      if (turn !== frame.turn || size !== frame.size || time < lastTime || time - lastTime > 5000) reset();
      turn = frame.turn;
      lastTime = time;
      size = frame.size;
      const seconds = clock(frame.seconds);
      if (!menu) {
        if (prior) {
          away++;
          if (!board && seconds === null) unseen++;
          // The move list may keep counting down. Retain only a corroborated
          // lower reading from the same selection, never a larger recovery.
          const end = pair(previousSecond, seconds);
          if (end !== null && (clockBefore === null || end < clockBefore)) clockBefore = end;
        }
        retries = 0;
        current = return1 = null;
        previousSecond = seconds;
        return null;
      }
      const hit = { board, seconds };
      if (prior && away > 0 && !return1) {
        return1 = hit;
        return null;
      }
      const first = return1 || current;
      current = hit;
      previousSecond = seconds;
      if (!first) return null;
      const stable = first.board && board && !difference(first.board, board) ? board : null;
      const latest = pair(first.seconds, seconds);
      let result = null;
      if (return1) {
        if (away >= 2) {
          const restart = clockBefore !== null && latest !== null && latest >= clockBefore + 3;
          const changed =
            stable && difference(prior.board, first.board) === difference(prior.board, board)
              ? difference(prior.board, board)
              : '';
          // Never infer the absolute turn from seconds, terrain counters or HP.
          const cause = evidence || changed || (restart ? '선택 시간 갱신' : '');
          if (cause) result = { next: turn + 1, cause };
          // The buttons can return a frame or two before the HP bars.
          // Keep the old board while readings settle, with a bounded wait.
          else if (
            retries < 2 &&
            ((!stable && prior.board) || (latest === null && clockBefore !== null && seconds !== null))
          ) {
            retries++;
            return1 = hit;
            return null;
          } else if ((unseen >= 3 || retries > 0) && (clockBefore === null || latest === null))
            result = { check: true };
        }
        prior = { board: stable };
        clockBefore = latest;
        away = unseen = retries = 0;
        return1 = null;
        evidence = '';
        // Keep the two verified frames as the next turn's baseline.
        if (result?.next) turn = result.next;
      } else {
        if (!prior) prior = { board: stable };
        if (stable) prior.board = stable;
        if (latest !== null) clockBefore = latest;
      }
      return result;
    }
    return { reset, step, signal };
  }
  g.TurnWatch = Object.freeze({ create });
})(window);
