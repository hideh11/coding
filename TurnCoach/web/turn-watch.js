/* Local battle phase detector. Keep only transient HUD observations.
 * A timeout, a vanished HP bar or an elapsed animation alone is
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
  function difference(before, first, after, minHP = 2) {
    if (!before || !after) return '';
    for (const [id] of sides)
      if (before[id] && after[id] && before[id] !== after[id]) return '교체';
    for (const [id, hp] of sides)
      if (before[id] && before[id] === after[id] && healthy(before[hp]) && healthy(after[hp]) &&
          Math.abs(before[hp] - first[hp]) >= minHP && Math.abs(before[hp] - after[hp]) >= minHP)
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
      lastAdvance,
      turn,
      size,
      away,
      evidence,
      actionSeen,
      replacementFrames,
      clockBefore,
      previousSecond,
      unseen,
      return1,
      retries,
      late,
      idle;
    function reset() {
      prior = current = return1 = late = null;
      lastTime = turn = size = undefined;
      lastAdvance = -Infinity;
      clockBefore = previousSecond = null;
      away = unseen = retries = idle = replacementFrames = 0;
      evidence = '';
      actionSeen = false;
    }
    reset();
    function signal(reason, action = reason === '기술 사용' || reason === '턴 종료 문구') {
      // Sharing may start during the animation. Only an observed action
      // (never an opening ability, a manual edit or time alone) can supply
      // the missing selection. It still needs a confirmed menu afterwards.
      if (!prior && idle && action) {
        prior = { board: null, missed: true };
        away = idle;
        idle = 0;
        return1 = current;
      }
      if (!prior || !away) {
        // A recognition result may arrive just after the second menu
        // frame. Match it only to an uncredited return, never a settled
        // menu, an already counted turn, or a new battle's opening effect.
        if (!late || (late.actionOnly && !action)) return false;
        late.evidence = reason;
        return true;
      }
      evidence = reason;
      actionSeen = actionSeen || action;
      return true;
    }
    function step(frame) {
      const result = detect(frame);
      if (result?.next) lastAdvance = frame.time;
      return result;
    }
    function detect(frame) {
      const { time, board, menu } = frame;
      if (frame.disabled || !Number.isFinite(time)) {
        reset();
        return null;
      }
      if (turn !== frame.turn || size !== frame.size || time < lastTime || time - lastTime > 5000) reset();
      turn = frame.turn;
      lastTime = time;
      size = frame.size;
      // A replacement prompt can have a fresh timer while a fainted
      // Pokémon is still active. Do not consume the previous turn there.
      const seconds = frame.down ? null : clock(frame.seconds);
      // A quick tap can leave the two circular buttons visible for less
      // than a capture interval. The move picker also belongs to selection:
      // require both the COMMAND timer and a live, identified HP bar.
      const alternate = !menu && seconds !== null && visible(board);
      if (late && time - late.at > 2400) late = null;
      if (late?.evidence && !frame.down) {
        const cause = late.evidence;
        late = null;
        // The two previous frames already confirmed the return. A very
        // quick next tap may have started a different animation by now.
        if (!menu && !alternate) {
          away = 1;
          unseen = !board && seconds === null ? 1 : 0;
          current = null;
        } else current = { board, seconds, menu };
        previousSecond = seconds;
        return { next: ++turn, cause };
      }
      if (frame.down || (!menu && !alternate)) {
        late = null;
        if (!prior && current && visible(current.board)) {
          // A single initial menu frame is provisional. An action or two
          // independent changes must corroborate the return.
          prior = { board: current.board, provisional: true };
          clockBefore = current.seconds;
        }
        if (!prior) idle++;
        // At a short capture cadence only one real command frame can
        // separate two animations. Require the actual circular buttons,
        // and two independent signals among action, HP change and reset.
        // Commit on departure so a normal second frame can still verify it.
        if (!frame.down && return1?.menu && away >= 2 && !prior.missed &&
            visible(return1.board) && !prior.provisional) {
          const changed = difference(prior.board, return1.board, return1.board, 5);
          const restart = clockBefore !== null && return1.seconds !== null &&
            return1.seconds >= clockBefore + 3;
          if ((evidence && ((changed && return1.seconds !== null) || restart)) || (changed && restart)) {
            const cause = evidence || changed;
            prior = { board: return1.board, provisional: true };
            clockBefore = return1.seconds;
            current = return1 = null;
            evidence = '';
            actionSeen = false;
            replacementFrames = 0;
            away = 1;
            unseen = !board && seconds === null ? 1 : 0;
            retries = 0;
            previousSecond = seconds;
            turn++;
            return { next: turn, cause };
          }
        }
        if (prior) {
          away++;
          if (frame.down) replacementFrames++;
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
        // A fast selection can end only two seconds below the next
        // countdown. Compare both readings, not just the second one.
        const restart = clockBefore !== null && latest !== null &&
          (latest >= clockBefore + 3 ||
           (unseen >= 3 && first.seconds >= clockBefore + 2 && latest > clockBefore));
        const changed = difference(prior.board, first.board, stable);
        // For just one missing frame or an unpaired opening frame, do
        // not rely solely on the HP/clock reading of that frame.
        const corroborated = (changed && restart) || (evidence && (changed || restart)) ||
          (actionSeen && !prior.provisional && first.menu && menu && visible(stable));
        if ((away >= 2 && (!prior.provisional || evidence)) || corroborated) {
          // Never infer the absolute turn from seconds, terrain counters or HP.
          // The pair after a KO can show only the surviving side. A
          // replacement countdown itself never qualifies as that return.
          const replaced = replacementFrames >= 2 && first.menu && menu && visible(stable);
          const cause = evidence || changed || (restart ? '선택 시간 갱신' : replaced ? '기절 후 복귀' : '');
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
          // Buttons sometimes appear with the old names and health for
          // several frames. Keep a short grace period for a confirmed
          // delayed change without incrementing on menu duration.
          if (!result?.next && away >= 2 && !prior.provisional && !prior.missed)
            late = { board: prior.board, seconds: clockBefore, left: 3, at: time, compare: unseen >= 3 };
        }
        prior = { board: away < 2 && !result ? update(prior.board, stable) : stable };
        if (away >= 2 || result || latest !== null) clockBefore = latest;
        away = unseen = retries = replacementFrames = 0;
        return1 = null;
        evidence = '';
        actionSeen = false;
        // Keep the two verified frames as the next turn's baseline.
        if (result?.next) turn = result.next;
      } else {
        if (late) {
          const changed = late.compare && difference(late.board, first.board, stable, 3);
          const restart = late.compare && late.seconds !== null && latest !== null && latest >= late.seconds + 3;
          if (changed || restart) {
            result = { next: ++turn, cause: changed || '선택 시간 갱신' };
            late = null;
          } else if (--late.left === 0) late = null;
        }
        // If all intervening animation frames were dropped, the first
        // observed pair can be the new command. Require a corroborated
        // clock jump AND a stable switch or material HP change. Neither
        // cue alone can increment a continuously visible menu. Allow
        // numbers to settle after a credited return so the same change
        // can't be credited once by OCR and again by the incoming bars.
        if (!result && prior && time - lastAdvance >= 3200 && latest !== null &&
            clockBefore !== null && latest >= clockBefore + 3) {
          const changed = difference(prior.board, first.board, stable, 5);
          if (changed) {
            result = { next: ++turn, cause: changed + ' · 선택 시간 갱신' };
            late = null;
          }
        }
        if (!prior && idle >= 2 && (visible(stable) || latest !== null))
          late = { at: time, left: 3, actionOnly: true };
        idle = 0;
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
