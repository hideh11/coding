/* A live decision is reviewed once, after learned/forecast deltas. Preserve
 * the original feature vectors, identifiers and action indices for replays. */
(function (g) {
  'use strict';
  const moves = new Map(g.CHAMPIONS_DATA.moves.map((m) => [m.name, m.ko || m.name]));
  const join = (...parts) => parts.filter(Boolean).join(' · ');
  const round = (n) => Math.round(n * 100) / 100;
  const cost = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
  // Keep the score intact for replay and show why the best tactical option
  // can outrank a higher forecast score. Never invent an unavailable move.
  const tactical = { finish: 4, chance: 3, spread: 2, counter: 1, '': 0 };
  const compare = (a, b) =>
    a.riskLevel - b.riskLevel || tactical[b.choice] - tactical[a.choice] ||
    b.reliablePriority - a.reliablePriority || b.score - a.score;
  const sacrifice = new Set(['Explosion', 'Self-Destruct', 'Misty Explosion', 'Final Gambit']);
  function choiceFor(a, d, o, me) {
    if (o?.reply) return 'counter';
    if (!o?.first || !d || sacrifice.has(a.name) || ['frz', 'slp'].includes(me.status))
      return '';
    if (!(d.koBase > 0)) {
      // Only promote a conditional finish when at least half the rolls on
      // the actual comparison build KO and its speed cannot flip the order.
      return o.priorityLead && d.alternative?.ko >= 0.5 && me.status !== 'par' ? 'spread' : '';
    }
    return d.onHitKO && d.koFloor >= 1 - 1e-8 && a.name !== 'Sucker Punch' && me.status !== 'par'
      ? 'finish'
      : 'chance';
  }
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
    const me = ctx.team[ctx.active ?? 0];
    let speedText;
    const actions = ranked.actions
      .map((a) => {
        const d = damage.get(a),
          o = order.get(a);
        const riskLevel = o?.blocked ? 2 : o?.dangerous ? 1 : 0;
        const choice = choiceFor(a, d, o, me);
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
          const estimate = !ctx.foe.nature || !(ctx.foe.points || ctx.foe.evs) || !ctx.foe.item;
          const qualifier = estimate && /동일 우선도|동속/.test(label) ? ' 추정' : '';
          reason = join('예상 피해 ' + d.reference, label + qualifier);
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
        if (choice === 'finish' || choice === 'chance') {
          const label = choice === 'finish' ? '선공 1타 예상' : '선공 1타 가능';
          reason = join(reason.replace(/ · 동일 우선도 선공( 추정)?$/, ''), label);
          detail = join(
            a.name === 'Sucker Punch' ? '상대 공격 시 선공 마무리' : '현재 상대에게 먼저 공격해 쓰러뜨릴 수 있습니다.',
            detail,
          );
        } else if (choice === 'spread') {
          const title = d.alternative.label === '공격형' ? '공격형이면 1타 가능' : '배분에 따라 1타 가능';
          reason = join(a.name === 'Sucker Punch' && '상대 공격 시', title,
            '대표 배분 ' + d.reference, '우선도 +' + o.priority);
          detail = join('대표 배분은 버티지만 다른 배분에서는 먼저 쓰러뜨릴 수 있습니다.', detail);
        } else if (choice === 'counter') {
          const { name, hp, maxHP, incoming, conditional } = o.reply;
          reason = join('행동 전 기절 대비', incoming);
          detail = join(
            '설치기와 최대 피해 반영 후 예상 HP ' + hp + '/' + maxHP,
            '다음 턴 반격 ' + name + (conditional ? ' (상대 공격 시)' : ''),
            detail.replace(/^남은 HP /, '진입 직후 HP ').replace(/ · 반격 (후보 .*|확인 필요)$/, ''),
          );
        } else if (o?.reply === null || (a.kind === 'switch' && o?.threat)) {
          detail = detail.replace(/ · 반격 후보 .*$/, ' · 다음 턴 반격 확인 필요');
        }
        if (failed.length) detail = join(failed.join('·') + ' 재검토 불가', detail);
        return {
          ...a,
          reason,
          detail,
          choice,
          reliablePriority: Number(choice === 'chance' && o.priorityLead && d.koBase >= 1 - 1e-8 &&
            a.name !== 'Sucker Punch' && me.status !== 'par'),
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
