/* Recalibrate the built-in M-D forecast from fully observed self-play only.
 * Checkpoints contain grid totals, never individual turns or target identities.
 */
(function (g) {
  'use strict';
  // The identity comes first in each grid so ties preserve the default.
  const slopes = [1, 0.9, 1.1, 0.8, 1.2, 0.65, 1.35];
  const shifts = [0, -0.125, 0.125, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75];
  const grid = slopes.flatMap((slope) => shifts.map((shift) => ({ slope, shift })));
  // In this file temperature denotes the multiplier of the destination logits.
  const scales = [1, 0.9, 1.1, 0.8, 1.2, 0.65, 1.4, 0.5, 1.6];
  const validCount = (x) => Number.isInteger(x) && x >= 0 && x <= 1e9;
  const prob = (p) => Number.isFinite(p) && p >= 0 && p <= 1;
  const loss = (p) => -Math.log(Math.max(1e-15, p));
  function check(ok, message = '교체 확률 보정 기록이 올바르지 않습니다. 새 학습을 시작해 주세요.') {
    if (!ok) throw Error(message);
  }

  function checkRow(row) {
    const error = '상대 교체 확률, 실제 행동 또는 후보 분포가 올바르지 않습니다.';
    check(row && prob(row.p) && (row.y === 0 || row.y === 1), error);
    const { p, y, probs, index } = row;
    check(Array.isArray(probs) && probs.length <= 5, error);
    check(y ? Number.isInteger(index) && index >= -1 && index < probs.length : index === -1, error);
    if (row.partial === true) return check(!probs.length && index === -1 && p > 0 && p < 1, error);
    if (!probs.length) return check(!p && !y, error);
    let total = 0;
    for (const q of probs) {
      check(prob(q), error);
      total += q;
    }
    check(Math.abs(total - 1) < 1e-6, error);
  }

  function totals(values, grid, max) {
    check(Array.isArray(values) && values.length === grid.length);
    return Array.from(values, (v) => {
      check(Number.isFinite(v) && v >= 0 && v <= max);
      return v;
    });
  }
  function best(scores, penalty) {
    let min = Infinity,
      index = 0;
    for (let i = 0; i < scores.length; i++) {
      const score = scores[i] + penalty(i);
      if (score < min) {
        min = score;
        index = i;
      }
    }
    return index;
  }

  function create(previous = null) {
    let trainRows = 0,
      validRows = 0,
      targetRows = 0;
    let nll = grid.map(() => 0),
      brier = grid.map(() => 0),
      targetNll = scales.map(() => 0);
    if (previous !== null) {
      check(previous?.version === 1);
      ({ trainRows, validRows, targetRows } = previous);
      check([trainRows, validRows, targetRows].every(validCount) && targetRows <= trainRows);
      nll = totals(previous.nll, grid, 35 * trainRows);
      brier = totals(previous.brier, grid, validRows);
      targetNll = totals(previous.targetNll, scales, 35 * targetRows);
    }
    function addGame(predictions, split) {
      if (split === 'skip') return;
      check((split === 'train' || split === 'valid') && Array.isArray(predictions));
      const training = split === 'train';
      check(validCount((training ? trainRows : validRows) + predictions.length));
      for (const row of predictions) checkRow(row);
      for (const { p, y, probs, index, partial } of predictions) {
        // With no available switch, forecast.js sets p=0 deterministically.
        if (!probs.length && !partial) continue;
        const logit = Math.log(p) - Math.log1p(-p);
        if (training) trainRows++;
        else validRows++;
        for (let i = 0; i < grid.length; i++) {
          const { slope, shift } = grid[i];
          const q = i ? 1 / (1 + Math.exp(-(slope * logit + shift))) : p;
          if (training) nll[i] += loss(y ? q : 1 - q);
          else brier[i] += (y - q) ** 2;
        }
        if (!training || !y || index < 0 || probs.length < 2) continue;
        // softmax(t * logits) == normalized softmax(logits)^t
        targetRows++;
        for (let i = 0; i < scales.length; i++) {
          const t = scales[i];
          const sum = probs.reduce((s, q) => s + q ** t, 0);
          targetNll[i] += loss(probs[index] ** t / sum);
        }
      }
    }

    function finish() {
      // Only training log losses select the parameters. Penalize departures
      // from the original calibration to avoid large changes on short runs.
      const k = best(nll, (i) => 12 * (grid[i].slope - 1) ** 2 + 6 * grid[i].shift ** 2);
      const { slope, shift } = grid[k];
      const j = best(targetNll, (i) => 5 * (scales[i] - 1) ** 2);
      return {
        version: 1,
        trainRows,
        validRows,
        targetRows,
        nll: nll.slice(),
        brier: brier.slice(),
        targetNll: targetNll.slice(),
        report: {
          trainRows,
          validRows,
          targetRows,
          baseBrier: validRows ? brier[0] / validRows : null,
          brier: validRows ? brier[k] / validRows : null,
          slope,
          shift,
          temperature: scales[j],
          changed: k !== 0 || j !== 0,
        },
      };
    }
    return Object.freeze({ addGame, finish });
  }

  function model(builtin, calibration, partialCalibration = null) {
    check(
      builtin?.format === 'turncoach.forecast' &&
        builtin.version === 1 &&
        builtin.regulation === 'M-D' &&
        !builtin.profile.startsWith('device_'),
      '내장 M-D 예측 모델이 필요합니다.',
    );
    // Regenerate the report from validated statistics, ignoring untrusted UI fields.
    const { slope, shift, temperature } = create(calibration).finish().report;
    const m = JSON.parse(JSON.stringify(builtin));
    function adjust(net, slope, shift) {
      function transform(node) {
        if (!Array.isArray(node)) return node * slope;
        return [node[0], node[1], transform(node[2]), transform(node[3])];
      }
      net.trees = net.trees.map(transform);
      net.bias = slope * net.bias + shift;
    }
    adjust(m.switch, slope, shift);
    if (partialCalibration) {
      const partial = create(partialCalibration).finish().report;
      adjust(m.partial.switch, partial.slope, partial.shift);
    }
    m.target = m.target.map((v) => v * temperature);
    m.profile = ('device_' + builtin.profile).slice(0, 24);
    return m;
  }
  g.DeviceCalibration = Object.freeze({ create, model });
})(typeof window !== 'undefined' ? window : globalThis);
