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
  const sides = [['own', 'hp'], ['foe', 'other']];
  const healthy = (n) => Number.isFinite(n) && n > 0 && n <= 100;
  const visible = (board) => sides.some(([id, hp]) => board?.[id] && healthy(board[hp]));
  // A name or HP bar obscured by an animation on one side does not make
  // the independent observation on the other side unusable. Never coerce
  // a missing HP reading to zero or infer a switch from a missing name.
  function stableBoard(a, b) {
    if (!a || !b) return null;
    const out = {};
    for (const [id, hp] of sides) {
      if (!a[id] || a[id] !== b[id]) continue;
      out[id] = b[id];
      if (healthy(a[hp]) && healthy(b[hp]) && Math.abs(a[hp] - b[hp]) <= 1)
        out[hp] = b[hp];
    }
    return out.own || out.foe ? out : null;
  }
  function difference(before, first, after) {
    if (!before || !after) return '';
    for (const [id] of sides)
      if (before[id] && after[id] && before[id] !== after[id]) return '교체';
    for (const [id, hp] of sides)
      if (before[id] && before[id] === after[id] && healthy(before[hp]) && healthy(after[hp]) &&
          Math.abs(before[hp] - first[hp]) >= 2 && Math.abs(before[hp] - after[hp]) >= 2)
        return 'HP 변화';
    return '';
  }
  function incomplete(before, after) {
    return before && sides.some(([id, hp]) =>
      (before[id] && !after?.[id]) || (healthy(before[hp]) && !healthy(after?.[hp])));
  }
  function update(before, stable) {
    if (!before || !stable) return stable || before;
    const next = { ...before };
    for (const [id, hp] of sides) {
      if (!stable[id]) continue;
      if (before[id] !== stable[id]) delete next[hp];
      next[id] = stable[id];
      if (healthy(stable[hp])) next[hp] = stable[hp];
    }
    return next;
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
      // A quick tap can leave the two circular buttons visible for less
      // than a capture interval. The move picker also belongs to selection:
      // require both the COMMAND timer and a live, identified HP bar.
      const alternate = !menu && seconds !== null && visible(board);
      if (!menu && !alternate) {
        if (!prior && current?.menu && current.seconds !== null && visible(current.board)) {
          // A single initial menu frame is provisional. An action or two
          // independent changes must corroborate the return.
          prior = { board: current.board, provisional: true };
          clockBefore = current.seconds;
        }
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
      const hit = { board, seconds, menu };
      if (prior && away > 0 && !return1) {
        return1 = hit;
        return null;
      }
      const first = return1 || current;
      current = hit;
      previousSecond = seconds;
      if (!first) return null;
      const stable = stableBoard(first.board, board);
      const latest = pair(first.seconds, seconds);
      if (!first.menu && !menu && (latest === null || !visible(stable))) {
        if (return1) return1 = hit;
        return null;
      }
      let result = null;
      if (return1) {
        const restart = clockBefore !== null && latest !== null && latest >= clockBefore + 3;
        const changed = difference(prior.board, first.board, stable);
        // For just one missing frame or an unpaired opening frame, do
        // not rely solely on the HP/clock reading of that frame.
        const corroborated = (changed && restart) || (evidence && (changed || restart));
        if ((away >= 2 && (!prior.provisional || evidence)) || corroborated) {
          // Never infer the absolute turn from seconds, terrain counters or HP.
          const cause = evidence || changed || (restart ? '선택 시간 갱신' : '');
          if (cause) result = { next: turn + 1, cause };
          // The buttons can return a frame or two before the HP bars.
          // Keep the old board while readings settle, with a bounded wait.
          else if (
            retries < 2 &&
            (incomplete(prior.board, stable) || (latest === null && clockBefore !== null && seconds !== null))
          ) {
            retries++;
            return1 = hit;
            return null;
          } else if ((unseen >= 3 || retries > 0) && (clockBefore === null || latest === null))
            result = { check: true };
        }
        prior = { board: away < 2 && !result ? update(prior.board, stable) : stable };
        if (away >= 2 || result || latest !== null) clockBefore = latest;
        away = unseen = retries = 0;
        return1 = null;
        evidence = '';
        // Keep the two verified frames as the next turn's baseline.
        if (result?.next) turn = result.next;
      } else {
        if (!prior) prior = { board: stable };
        prior.board = update(prior.board, stable);
        if (latest !== null) clockBefore = latest;
      }
      return result;
    }
    return { reset, step, signal };
  }
  g.TurnWatch = Object.freeze({ create });
})(window);
