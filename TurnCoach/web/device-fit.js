/* TurnCoach M-D: on-device Monte Carlo learning in the fixed MC48 basis.
 * Only the action value readout changes. One compact Gram matrix per split
 * suffices for continued training and exact (unclipped Q) validation error.
 * No team, observation, individual rating or trajectory enters the checkpoint.
 */
(function (g) {
  'use strict';

  const WIDTH = 48,
    INTERCEPT = WIDTH,
    TARGET = WIDTH + 1,
    SIZE = WIDTH + 2;
  const PACKED = (SIZE * (SIZE + 1)) / 2;
  const DISCOUNT = 0.95,
    FEEDBACK_WEIGHT = 2,
    MAX_ROWS = 1e9,
    MAX_STEPS = 140;
  const invalid = '학습 통계가 손상되었습니다. 새 학습을 시작해 주세요.';
  const at = (i, j) => (i * (i + 1)) / 2 + j; // lower triangle, i >= j
  const count = (n) => Number.isSafeInteger(n) && n >= 0 && n <= MAX_ROWS;
  const check = (ok, message = invalid) => {
    if (!ok) throw new Error(message);
  };

  function baseKey(network) {
    // Checkpoint compatibility only. A change to the basis requires a fresh fit.
    let id = 2166136261;
    const spec = JSON.stringify(network);
    for (let i = 0; i < spec.length; i++) id = Math.imul(id ^ spec.charCodeAt(i), 16777619);
    return 'MC48-MD-' + (id >>> 0).toString(16);
  }

  function featureVector(x) {
    const message = '행동의 입력 특성 16개가 모두 0~1 범위여야 합니다.';
    check(Array.isArray(x) && x.length === 16, message);
    for (let i = 0; i < 16; i++) check(Number.isFinite(x[i]) && x[i] >= 0 && x[i] <= 1, message);
    return x;
  }

  function example(net, x, reward) {
    featureVector(x);
    const row = new Float64Array(SIZE);
    for (let i = 0; i < WIDTH; i++) {
      const w = net.hiddenWeights[i];
      let sum = net.hiddenBias[i];
      for (let j = 0; j < 16; j++) sum += w[j] * x[j];
      row[i] = Math.tanh(sum);
    }
    row[INTERCEPT] = 1;
    row[TARGET] = reward;
    return row;
  }

  function empty() {
    return { games: 0, n: 0, gram: Array(PACKED).fill(0) };
  }

  function copy(s) {
    return { games: s.games, n: s.n, gram: s.gram.slice() };
  }

  // The target is the last coordinate. This adds X'X, X'y and y'y in one pass.
  function add(s, row, weight = 1) {
    let k = 0;
    for (let i = 0; i < SIZE; i++) {
      const value = weight * row[i];
      for (let j = 0; j <= i; j++) s.gram[k++] += value * row[j];
    }
    s.n++;
  }

  function cholesky(gram, size, ridge) {
    const L = new Float64Array((size * (size + 1)) / 2);
    for (let i = 0; i < size; i++) {
      const a = at(i, 0);
      for (let j = 0; j <= i; j++) {
        const b = at(j, 0);
        let value = gram[a + j] + (i === j ? ridge : 0);
        for (let k = 0; k < j; k++) value -= L[a + k] * L[b + k];
        if (i === j) {
          check(Number.isFinite(value) && value > 0);
          L[a + j] = Math.sqrt(value);
        } else L[a + j] = value / L[b + j];
      }
    }
    return L;
  }

  function restore(s) {
    check(count(s?.games) && count(s.n) && s.n >= 2 * s.games && s.n <= 2 * MAX_STEPS * s.games);
    check(Array.isArray(s.gram) && s.gram.length === PACKED);
    for (let k = 0; k < PACKED; k++) check(Number.isFinite(s.gram[k]) && Math.abs(s.gram[k]) <= s.n);
    check(s.gram[at(INTERCEPT, INTERCEPT)] === s.n);
    // Permit roundoff in a rank-deficient Gram matrix, but reject indefinite data.
    cholesky(s.gram, SIZE, 1e-9 * Math.max(1, s.n));
    return copy(s);
  }

  function solve(gram, prior, mass) {
    // Weighted least squares with the prior centered on the bundled MC48 model:
    // (X'WX + lambda I) delta = X'W(y - X prior). Regularize the intercept too.
    // Compute a fresh displacement from the same prior on each continuation.
    const ridge = 32 + 0.00055 * mass;
    const L = cholesky(gram, TARGET, ridge);
    const d = new Float64Array(TARGET);
    for (let i = 0; i < TARGET; i++) {
      let r = gram[at(TARGET, i)];
      for (let j = 0; j < TARGET; j++) r -= gram[i >= j ? at(i, j) : at(j, i)] * prior[j];
      for (let j = 0; j < i; j++) r -= L[at(i, j)] * d[j];
      d[i] = r / L[at(i, i)];
    }
    for (let i = TARGET - 1; i >= 0; i--) {
      let r = d[i];
      for (let j = i + 1; j < TARGET; j++) r -= L[at(j, i)] * d[j];
      d[i] = r / L[at(i, i)];
    }
    // Shrink uniformly for an exceptionally large displacement. Never flip signs
    // component by component, even for repeated or strongly correlated ratings.
    const scale = 4 / Math.max(4, Math.hypot(...d));
    return prior.map((v, i) => v + scale * d[i]);
  }

  function rmse(s, theta) {
    if (!s.n) return null;
    // [theta; -1]' * Gram * [theta; -1] is the sum of squared residuals.
    const v = [...theta, -1];
    let value = 0;
    for (let i = 0; i < SIZE; i++)
      for (let j = 0; j <= i; j++) value += (i === j ? 1 : 2) * s.gram[at(i, j)] * v[i] * v[j];
    check(Number.isFinite(value) && value >= -1e-6 * s.n);
    return Math.sqrt(Math.max(0, value) / s.n);
  }

  function ratings(rows, net) {
    check(Array.isArray(rows) && rows.length <= 50, '개인 평가는 최근 50건까지 사용할 수 있습니다.');
    return Array.from(rows, (r) => {
      check(
        r &&
          (r.reward === 1 || r.reward === -1) &&
          (r.format === undefined || r.format === 'turncoach.transition') &&
          (r.version === undefined || r.version === 1) &&
          (r.regulation === undefined || r.regulation === 'M-D') &&
          (r.done === undefined || r.done === true) &&
          (r.step === undefined || r.step === 0) &&
          (r.next === undefined || (Array.isArray(r.next) && !r.next.length)),
        '평가는 한 번의 선택에 대한 +1 또는 −1이어야 합니다.',
      );
      return example(net, r.x, r.reward);
    });
  }

  function create({ base = g.SP_DATA?.model, state = null, feedback = [] } = {}) {
    const model = g.TurnRL.validate(base);
    const net = model.network;
    check(
      net.type === 'mlp-tanh' && net.hiddenWeights.length === WIDTH && !model.training.demo,
      'M-D 자가대전 MC48 모델이 필요합니다.',
    );
    const key = baseKey(net);
    const prior = [...net.weights, net.bias];
    const rated = ratings(feedback, net);
    let train = empty(),
      valid = empty(),
      games = 0,
      skippedGames = 0;
    if (state !== null) {
      check(state?.version === 1 && state.baseKey === key && count(state.games) && count(state.skippedGames));
      train = restore(state.train);
      valid = restore(state.valid);
      games = state.games;
      skippedGames = state.skippedGames;
      check(
        train.games + valid.games + skippedGames === games &&
          Math.floor((games - skippedGames) / 5) === valid.games &&
          train.n + rated.length <= MAX_ROWS,
      );
    }

    function addGame(game) {
      const message = '완료된 한 경기의 양쪽 행동과 승패를 확인하세요.';
      check(count(games + 1));
      check(game && [0, 1, false, true, undefined].includes(game.cap), message);
      check(game.fallback === undefined || count(game.fallback), message);
      const skip = () => {
        games++;
        skippedGames++;
        return 'skip';
      };
      if (game.cap || game.fallback) return skip();
      const pair = game.sides;
      check(Array.isArray(pair) && pair.length === 2, message);
      for (const side of pair) {
        check(side && (side.fallback === undefined || count(side.fallback)), message);
        if (side.fallback) return skip();
        check(Array.isArray(side.history) && side.history.length <= MAX_STEPS, message);
        if (!side.history.length) return skip();
      }
      const first = pair[0].reward;
      check(
        [-1, 0, 1].includes(first) && first === -pair[1].reward && Number.isFinite(pair[1].reward),
        message,
      );
      check(game.outcome === undefined || game.outcome === ['L', 'D', 'W'][first + 1], message);

      // Construct both trajectories before mutating the checkpoint. An invalid
      // action in the second trajectory must leave the first one uncounted.
      const rows = [];
      for (const side of pair) {
        let target = side.reward;
        for (let i = side.history.length - 1; i >= 0; i--) {
          rows.push(example(net, side.history[i]?.x, target));
          target *= DISCOUNT;
        }
      }
      const holdOut = (games - skippedGames + 1) % 5 === 0;
      const s = holdOut ? valid : train;
      check(s.n + rows.length + (holdOut ? 0 : rated.length) <= MAX_ROWS);
      for (const row of rows) add(s, row);
      s.games++;
      games++;
      return holdOut ? 'valid' : 'train';
    }

    function finish() {
      // Rebuild the optional rating term from a snapshot. It is never saved in
      // either matrix and cannot be counted twice by pausing and resuming.
      const s = copy(train);
      for (const row of rated) add(s, row, FEEDBACK_WEIGHT);
      const theta = s.n ? solve(s.gram, prior, train.n + rated.length * FEEDBACK_WEIGHT) : prior;
      const algorithm = !train.n
        ? '개인 평가 · MC48 출력층 회귀'
        : rated.length
          ? '자가대전 MC + 개인 평가 · MC48 출력층 회귀'
          : '자가대전 MC · MC48 출력층 회귀';
      const policy = !s.n
        ? null
        : g.TurnRL.validate({
            ...model,
            name: '턴코치 M-D · 기기 학습',
            training: { algorithm, samples: s.n, demo: false },
            network: { ...net, weights: theta.slice(0, WIDTH), bias: theta[INTERCEPT] },
          });
      return {
        policy,
        state: { version: 1, baseKey: key, games, skippedGames, train: copy(train), valid: copy(valid) },
        report: {
          games,
          trainGames: train.games,
          validGames: valid.games,
          skippedGames,
          trainRows: train.n,
          validRows: valid.n,
          feedbackRows: rated.length,
          samples: s.n,
          baseRMSE: rmse(valid, prior),
          rmse: rmse(valid, theta),
          smallSample: valid.games < 5,
        },
      };
    }
    return Object.freeze({ addGame, finish });
  }
  // Real matches have a one-sided sparse decision trace. Keep it separate
  // from the resumable two-sided self-play checkpoint. Refit from the bundled
  // prior each time so rerunning the same selection never multiplies it.
  function replay(base, games) {
    const policy = g.TurnRL.validate(base),
      net = policy.network;
    check(net.type === 'mlp-tanh' && net.hiddenWeights.length === WIDTH && !policy.training.demo);
    const prior = [...net.weights, net.bias],
      train = empty(),
      valid = empty();
    let mass = 0,
      forced = 0;
    for (const game of games) {
      check((game.reward === 1 || game.reward === -1) && Array.isArray(game.actions));
      if (!game.actions.length) continue;
      const dst = game.validation ? valid : train;
      dst.games++;
      for (const event of game.actions) {
        check(Number.isSafeInteger(event.delay) && event.delay >= 0 && event.delay < 1000);
        const weight = game.validation ? 1 : game.legacy ? 0.25 : 1;
        const sample = example(net, event.x, game.reward * DISCOUNT ** event.delay);
        if (event.x[12] === 1) forced++;
        add(dst, sample, weight);
        if (!game.validation) mass += weight;
      }
    }
    const fit = train.n ? solve(train.gram, prior, mass) : prior;
    return {
      policy: train.n
        ? g.TurnRL.validate({
            ...policy,
            name: '턴코치 M-D · 실전 복기',
            training: { algorithm: '실전 승패 · MC48 출력층 회귀', samples: train.n, demo: false },
            network: { ...net, weights: fit.slice(0, WIDTH), bias: fit[INTERCEPT] },
          })
        : null,
      report: {
        trained: train.games,
        held: valid.games,
        rows: train.n,
        heldRows: valid.n,
        forced,
        baseRMSE: rmse(valid, prior),
        rmse: rmse(valid, fit),
      },
    };
  }
  g.DeviceFit = Object.freeze({ create, replay });
})(typeof window !== 'undefined' ? window : globalThis);
