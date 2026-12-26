/* Compare each legal action against concrete ways to be knocked out before
 * acting. This is a final, read-only live-battle check. Move usage rates are
 * not probabilities of a player choosing a move on the current turn. */
(function (g) {
  'use strict';
  const B = g.BattleEngine,
    C = g.Coach;
  const moves = new Map(g.CHAMPIONS_DATA.moves.map((m) => [m.name, m]));
  const species = new Map(g.CHAMPIONS_DATA.species.map((s) => [s.name, s]));
  const fmt = (a, b) => (a === b ? '' + a : a + '~' + b);
  const mod = (n) => (n > 0 ? '+' : '') + n;
  const knownItem = (p) =>
    !!(p.item || p.itemState || p.itemConsumed || p.itemLost || species.get(p.species)?.requiredItem);
  const knownAbility = (p) =>
    !!(p.ability || p.abilityState === 'suppressed' || species.get(p.species)?.abilities.length === 1);

  function speedPlans(me, raw, foe, field) {
    const base = B.battleSpeeds(me, foe, field);
    const hidden = !raw.nature || !raw.points;
    const allowScarf = !knownItem(raw) && !field.isMagicRoom && foe.ability !== 'Klutz';
    const items = [allowScarf && foe.item === 'Choice Scarf' ? '' : foe.item];
    if (allowScarf) items.push('Choice Scarf');
    const scenarios = [{ foe, speed: base, tag: '', main: true }];
    const ranges = [];
    for (const item of items) {
      const ends = [];
      for (const fast of hidden ? [false, true] : [true]) {
        // Retain the baseline attacking investment if it still fits. On a
        // speculative spread, never spend more than 66 points in total.
        const points = { ...foe.points };
        if (!raw.points) {
          points.spe = fast ? 32 : 0;
          let excess = Object.values(points).reduce((n, x) => n + x, 0) - 66;
          for (const k of ['hp', 'def', 'spd', 'atk', 'spa']) {
            if (excess <= 0) break;
            const take = Math.min(excess, points[k] || 0);
            points[k] = (points[k] || 0) - take;
            excess -= take;
          }
        }
        const physical = (points.atk || 0) > (points.spa || 0);
        const nature = raw.nature || (fast ? (physical ? 'Jolly' : 'Timid') : physical ? 'Brave' : 'Quiet');
        const alternative = { ...foe, points, nature, item };
        if (!raw.points && foe.currentHP != null) {
          // An assumed spread changes maximum HP. Preserve the known fraction.
          if (!Number.isFinite(foe.hpPercent)) continue;
          delete alternative.currentHP;
        }
        // Invalid speculative forms must not suppress the real matchup.
        if (!B.validatePokemon(alternative).valid) continue;
        const speed = B.battleSpeeds(me, alternative, field);
        ends.push(speed.defender);
        if ((!hidden || fast === !field.isTrickRoom) && (hidden || item !== foe.item)) {
          const tag =
            item === 'Choice Scarf' && allowScarf
              ? '구애스카프 가정'
              : item !== foe.item
                ? '스카프 미착용 가정'
                : fast
                  ? '고속 배분 가정'
                  : '저속 배분 가정';
          scenarios.push({ foe: alternative, speed, tag, main: false });
        }
      }
      if (ends.length) ranges.push(fmt(Math.min(...ends), Math.max(...ends)));
    }
    let text = '스피드 내 ' + base.attacker + ' · 상대 ' + (ranges[0] || base.defender);
    if (hidden || !knownAbility(raw) || !knownItem(raw)) text += ' 추정';
    if (ranges[1] && ranges[1] !== ranges[0]) text += ' · 구애스카프 시 ' + ranges[1];
    if (field.isTrickRoom) text += ' · 트릭룸';
    return { scenarios, text };
  }

  function priority(m, p, field) {
    // The catalogue has numeric priorities, including +2, +3 and -6.
    // The engine's attack() also checks grounded priority immunities.
    let value = m.priority || 0;
    if (m.name === 'Grassy Glide' && field.terrain === 'Grassy' && B.priorityContext(p, field).grounded)
      value++;
    if (m.category === 'Status' && p.ability === 'Prankster') value++;
    if (m.type === 'Flying' && p.ability === 'Gale Wings') {
      const v = B.priorityContext(p, field);
      if (v.currentHP === v.maxHP) value++;
    }
    return value;
  }
  function quick(p, field, damaging) {
    const draw = damaging && p.ability === 'Quick Draw' ? 0.3 : 0;
    const claw = p.item === 'Quick Claw' && C.itemActive(p, field) ? 0.2 : 0;
    return draw + (1 - draw) * claw;
  }
  function order(mine, theirs, speed, me, foe, field, damaging) {
    if (mine !== theirs)
      return { before: Number(theirs > mine), why: '상대 우선도 ' + mod(theirs) + ' / 내 ' + mod(mine) };
    const a = quick(me, field, damaging),
      b = quick(foe, field, true);
    const equal = speed.attacker === speed.defender;
    const faster = equal ? 0.5 : Number(speed.defender > speed.attacker !== !!field.isTrickRoom);
    const stall = (me.ability === 'Stall') !== (foe.ability === 'Stall');
    const normal = stall ? Number(me.ability === 'Stall') : faster;
    const before = (1 - a) * b + a * b * faster + (1 - a) * (1 - b) * normal;
    const why =
      a || b
        ? '선공 효과 변수'
        : stall
          ? '시간벌기'
          : equal
            ? '동속'
            : (field.isTrickRoom ? '트릭룸 · ' : '') +
              '스피드 내 ' +
              speed.attacker +
              ' / 상대 ' +
              speed.defender;
    return { before, why };
  }

  function assess(ctx, ranked) {
    const result = new Map();
    const raw = ctx?.foe,
      own = ctx?.team?.[ctx.active ?? 0];
    if (
      !own?.selected ||
      !raw?.species ||
      !ranked?.actions?.length ||
      ranked.forcedReplacement ||
      C.fainted(own) ||
      C.fainted(raw) ||
      !species.has(raw.species)
    )
      return result;
    const field = ctx.field || {},
      me = C.effective(own);
    const foe = C.effective(ranked.opponent || C.opponent(raw, field).foe);
    const { scenarios, text } = speedPlans(me, raw, foe, field);
    const reverse = {
      ...field,
      attackerSide: field.defenderSide || {},
      defenderSide: field.attackerSide || {},
    };
    const fixed = C.lockedMove(raw, field);
    const legal = (name) => moves.has(name) && species.get(raw.species).moves.includes(name);
    const supplied = [...new Set((raw.moves || []).filter(legal))].slice(0, 4);
    const confirmed = new Set(fixed ? [fixed] : supplied.length ? supplied : [raw.lastUsed?.name]);
    const candidates = fixed
      ? [fixed]
      : supplied.length
        ? supplied
        : [...new Set([raw.lastUsed?.name, ...(ranked.candidates || foe.moves)])];
    const attacks = candidates.filter(
      (name) => legal(name) && C.canUseMove(raw, name, field) && moves.get(name)?.category !== 'Status',
    );
    const complete = knownItem(raw) && knownAbility(raw) && !!raw.nature && !!raw.points;
    const cache = new Map();
    function incoming(plan, target) {
      let targets = cache.get(plan);
      if (!targets) cache.set(plan, (targets = new Map()));
      if (!targets.has(target)) {
        const hits = [];
        for (const name of attacks) {
          const hit = C.attack(plan.foe, target, name, { ...reverse, beatUpParty: [plan.foe] });
          if (!hit?.r || !hit.ko || hit.harmless) continue;
          hits.push(hit);
        }
        targets.set(target, hits);
      }
      return targets.get(target);
    }

    for (const action of ranked.actions) {
      const switching = action.kind === 'switch';
      const move = moves.get(action.name);
      if (!switching && !move) continue;
      const target = switching ? C.entry(ctx.team[action.index], field)?.p : me;
      if (!target) continue;
      const damaging = !switching && move.category !== 'Status';
      const mine = switching ? null : priority(move, me, field);
      let worst;
      for (const plan of scenarios) {
        // Speculative speed changes cannot make an earlier attack precede
        // a voluntary switch. Limit these checks to equal-priority speed races.
        if (
          !plan.main &&
          (switching ||
            worst?.dangerous ||
            !order(mine, mine, plan.speed, me, plan.foe, field, damaging).before)
        )
          continue;
        for (const hit of incoming(plan, target)) {
          if (!plan.main && hit.priority !== mine) continue;
          if (hit.m.name === 'Sucker Punch' && !damaging) continue;
          const { before, why } = switching
            ? { before: 1, why: '교체 후 피격' }
            : order(mine, hit.priority, plan.speed, me, plan.foe, field, damaging);
          if (!before) continue;
          const variable = Array.isArray(hit.m.multihit) || hit.m.multiaccuracy || hit.m.name === 'Beat Up';
          const lethal = !variable && hit.r.min >= hit.r.currentHP;
          const hindered = ['frz', 'slp', 'par'].includes(foe.status);
          const seen = confirmed.has(hit.m.name);
          const blocked =
            seen && complete && plan.main && !hindered && before === 1 && lethal && hit.ko === 1;
          const dangerous = blocked || (plan.main && !hindered && before === 1 && lethal);
          // Use the conditional KO chance only for score attenuation. Never
          // present it as the likelihood of the opponent selecting this move.
          const risk = before * hit.ko;
          const level = blocked ? 4 : dangerous ? 3 : plan.main ? 2 : 1;
          // Coach already orders inferred moves by usage. At the same
          // danger level, prefer the more common explanation over a fringe
          // coverage move. Never demote observed moves on that basis.
          const key = [
            level,
            Number(seen),
            seen ? 0 : -attacks.indexOf(hit.m.name),
            risk,
            hit.r.min / hit.r.maxHP,
          ];
          if (worst) {
            const i = key.findIndex((v, j) => v !== worst.key[j]);
            if (i < 0 || key[i] < worst.key[i]) continue;
          }
          worst = { hit, seen, why, risk, key, plan, blocked, dangerous, hindered, before };
        }
      }
      if (!worst) {
        result.set(action, {
          note: '',
          summary: '',
          speedText: text,
          priority: mine,
          penalty: 0,
          blocked: false,
          dangerous: false,
        });
        continue;
      }
      const { hit, seen, why, risk, plan, blocked, dangerous, hindered } = worst;
      const source = seen ? (fixed ? '고정' : supplied.length ? '입력' : '관측') : '추정';
      const assumed = plan.tag || (!complete && seen ? '상대 세팅 추정' : '');
      const summary =
        (blocked ? '피격 시 ' : '') +
        (switching ? '교체 후 기절' : '행동 전 기절') +
        (blocked ? '' : ' 위험');
      const note = [
        source + ' ' + (hit.m.ko || hit.m.name),
        assumed,
        why,
        (blocked ? '사용 시 ' : '명중 시 ') +
          (switching ? '교체 후' : '행동 전') +
          ' 기절' +
          (blocked ? '' : ' 가능'),
        hindered ? '상대 상태 이상' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      // 55 is Coach.plan's pre-action KO cost, and 64 is Coach.switchIn's
      // entry KO cost. Hidden speed alternatives only affect close choices.
      const cost = switching ? 64 : 55;
      const penalty = Math.round(100 * risk * (plan.main ? cost : 9)) / 100;
      result.set(action, {
        note,
        summary,
        speedText: text,
        penalty,
        blocked,
        dangerous,
        source,
        threat: hit.m.name,
        priority: mine,
        foePriority: hit.priority,
        speculative: !plan.main,
      });
    }
    return result;
  }
  g.OrderCheck = Object.freeze({ assess });
})(window);
