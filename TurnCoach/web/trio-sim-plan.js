// Only a complete, equally sampled first group can open the remaining lineups.
(function (g) {
  'use strict';
  function run({ count, rounds, play, expand }) {
    if (!Number.isInteger(count) || count < 1 || count > 60 ||
        !Number.isInteger(rounds) || rounds < 1 || rounds > 100)
      throw Error('조합 수와 경기 수를 확인하세요.');
    const first = Math.min(count, 3);
    const wins = Array(first).fill(0);
    function sample(begin, end) {
      for (let round = 0; round < rounds; round++)
        for (let i = begin; i < end; i++) {
          const result = play(i, round);
          if (!['W', 'D', 'L'].includes(result)) throw Error('경기 결과를 확인하지 못했습니다.');
          if (i < first && result === 'W') wins[i]++;
        }
    }
    sample(0, first);
    if (count > first && wins.every((w) => 2 * w <= rounds)) {
      expand();
      sample(first, count);
    }
  }
  g.TrioSimPlan = Object.freeze({ run });
})(self);
