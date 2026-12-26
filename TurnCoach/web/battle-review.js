/* A live decision is reviewed once, after learned/forecast deltas. Preserve
 * the original feature vectors, identifiers and action indices for replays. */
(function (g) {
  'use strict';
  const moves = new Map(g.CHAMPIONS_DATA.moves.map((m) => [m.name, m.ko || m.name]));
  const join = (...parts) => parts.filter(Boolean).join(' · ');
  const round = (n) => Math.round(n * 100) / 100;
  const cost = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
  const compare = (a, b) => a.riskLevel - b.riskLevel || b.score - a.score;
  function refine(ctx, ranked) {
    if (
      !ranked?.actions?.length ||
      ranked.reviewed ||
      ranked.forcedReplacement ||
      !ctx.foe?.species ||
      g.Coach.fainted(ctx.team[ctx.active ?? 0])
    )
      return ranked;
    let damage = new Map(),
      order = new Map();
    const failed = [];
    try {
      damage = g.DamageCheck.assess(ctx, ranked);
    } catch {
      failed.push('피해 범위');
    }
    try {
      order = g.OrderCheck.assess(ctx, ranked);
    } catch {
      failed.push('행동 순서');
    }
    let speedText;
    const actions = ranked.actions
      .map((a) => {
        const d = damage.get(a),
          o = order.get(a);
        const riskLevel = o?.blocked ? 2 : o?.dangerous ? 1 : 0;
        // The core already subtracts the average KO cost. Add only the
        // excess for the specific threat and discount unrealized damage.
        const survive = Number.isFinite(a.survive) ? Math.max(0, Math.min(1, a.survive)) : 1;
        const previous = (1 - survive) * (a.kind === 'switch' ? 64 : 55);
        const penalty = round(Math.max(0, cost(o?.penalty) - previous) + survive * cost(d?.penalty));
        speedText ||= o?.speedText;
        let reason = a.reason,
          detail = a.detail;
        if (d) {
          const [, ...orderParts] = a.reason.split(' · ');
          const label = orderParts.join(' · ');
          const estimate = !ctx.foe.nature || !ctx.foe.points || !ctx.foe.item;
          const qualifier = estimate && /동일 우선도|동속/.test(label) ? ' 추정' : '';
          reason = join('예상 피해 ' + d.text, label + qualifier);
          detail = join(
            d.note.replace(/^명중 시/, '명중 시 최대 HP 기준'),
            detail.replace(/^명중 시 최대 HP 기준( · )?/, ''),
          );
        }
        if (o?.note) {
          detail = join(o.note, detail.replace(/ · 행동 전 기절 주의/, ''));
          if (o.blocked && a.kind === 'move') {
            detail = join(detail, '행동할 경우 · ' + reason);
            reason =
              '상대가 ' + (moves.get(o.threat) || o.threat) + ' 사용 시 행동 불가' + (d ? ' · 피해 0%' : '');
          }
        }
        if (failed.length) detail = join(failed.join('·') + ' 재검토 불가', detail);
        return {
          ...a,
          reason,
          detail,
          riskLevel,
          riskSummary: o?.summary || '',
          checkPenalty: penalty,
          score: round(a.score - penalty),
        };
      })
      .sort(compare);
    let forecast = ranked.forecast;
    if (forecast?.enabled) {
      // Isolate the forecast's effect from the new damage and speed checks.
      const before = actions
        .map((a) => ({ ...a, score: round(a.score - (a.forecastDelta || 0)) }))
        .sort(compare)[0];
      forecast = {
        ...forecast,
        before: before.title,
        changed: before.kind !== actions[0].kind || before.index !== actions[0].index,
      };
    }
    const danger = actions.some((a) => a.riskLevel);
    const warning = actions[0].riskLevel
      ? '모든 후보에 기절 위험이 있습니다.'
      : danger
        ? '먼저 쓰러질 위험이 큰 선택지는 후순위로 표시합니다.'
        : '';
    return { ...ranked, actions, forecast, speedText, warning, reviewed: true };
  }
  g.BattleReview = Object.freeze({ refine });
})(window);
