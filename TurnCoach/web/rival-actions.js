/* Forecast estimates classes, not individual move probabilities. The ordering
 * inside a class is a matchup heuristic. Never feed it back as an observation. */
(function (g) {
  'use strict';
  const C = g.Coach, B = g.BattleEngine;
  const index = xs => new Map(xs.map(x => [x.name, x]));
  const dex = index(g.CHAMPIONS_DATA.species), moves = index(g.CHAMPIONS_DATA.moves);
  const alive = p => p && dex.has(p.species) && !C.fainted(p) && (p.hpPercent > 0 || p.currentHP > 0);
  const pct = (lo, hi) => (lo === hi ? hi : lo + '~' + hi) + '%';
  const screens = {
    Reflect: ['isReflect', '물리 피해 감소'], 'Light Screen': ['isLightScreen', '특수 피해 감소'],
    'Aurora Veil': ['isAuroraVeil', '양쪽 피해 감소'], Tailwind: ['isTailwind', '스피드 상승'],
  };

  function candidates(ranked, ctx, foe) {
    const raw = ctx.foe, s = dex.get(foe.species);
    const legal = name => moves.has(name) && s.moves.includes(name);
    const fixed = C.lockedMove(raw, ctx.field || {});
    const manual = (raw.moves || []).filter(legal);
    const seen = new Set([raw.lastUsed?.name, ...(ctx.observedMoves || raw.observedMoves || [])].filter(legal));
    const prior = g.TURN_PRIOR?.[s.name] || {};
    const rates = new Map(prior.moves || []);
    const pool = new Set(fixed ? [fixed] : manual.length ? manual : [...seen].slice(0, 4));
    if (!fixed && !manual.length && pool.size < 4) {
      for (const name of ranked.candidates || foe.moves || []) pool.add(name);
      // The damage model contains only attacks. Restore plausible support
      // moves for this exact form, never the whole learnset.
      for (const [name, rate] of rates)
        if (rate >= (prior.count < 100 ? 0.2 : 0.12) && moves.get(name)?.category === 'Status')
          pool.add(name);
    }
    const result = [];
    for (const name of pool) {
      if (!legal(name) || !C.canUseMove(raw, name, ctx.field)) continue;
      const m = moves.get(name);
      const confirmed = fixed || manual.length || seen.has(name);
      if (!confirmed && (
        (s.name.startsWith('Salamence') && name === 'Hurricane') ||
        (foe.item === 'Assault Vest' && C.itemActive(foe, ctx.field) && m.category === 'Status') ||
        (s.name === 'Garchomp-Mega-Z' && (m.category === 'Physical' || m.boosts?.atk > 0))
      )) continue;
      const source = fixed ? '기술 고정' : seen.has(name) ? '이번 대전' : manual.length ? '직접 입력'
        : rates.has(name) ? '샘플' : '습득기 추정';
      // A revealed move removes uncertainty about adoption, not its use now.
      const priorWeight = confirmed ? 1 : rates.has(name) ? Math.sqrt(rates.get(name)) : 0.4;
      result.push({ name, m, source, priorWeight });
    }
    return result;
  }

  // Reuse the recommendation engine's immunities, stage caps and target
  // checks. Include possible offensive moves so setup utility is meaningful.
  function supportPlan(pool, foe, me, field) {
    const actions = new Map();
    const support = pool.filter(x => x.m.category === 'Status');
    const attacks = ['Physical','Special'].map(cat => pool.find(x => x.m.category === cat)?.name).filter(Boolean);
    for (let i = 0; i < support.length; i += 2) {
      const names = support.slice(i, i + 2).map(x => x.name);
      const active = { ...foe, moves: [...attacks, ...names], selected: true };
      // An observed status move takes precedence over an imputed vest.
      if (active.item === 'Assault Vest' && C.itemActive(active, field)) active.item = '';
      const mirror = C.rank({ team: [active], foe: me, field });
      for (const row of mirror.actions) if (names.includes(row.name)) actions.set(row.name, row);
    }
    return actions;
  }

  function utility(x, foe, me, field, reserve, planned) {
    const { name, m } = x;
    if (planned) {
      const reason = planned.reason.replace('상대 교체', '내 교체').replace('상대 기술', '내 기술')
        .replace(/^상대 /, '내 ').replace(/^기대 효과 · /, '');
      const consecutive = name === foe.lastUsed?.name && m.priority >= 4;
      return { reason, value: consecutive ? 0.22 : Math.max(0.2, Math.min(1.25, 0.72 + planned.baseScore / 65)) };
    }
    // Support moves with no direct damage score in Coach.
    if (screens[name]) {
      const [key, reason] = screens[name];
      if (field.attackerSide?.[key] || (name === 'Aurora Veil' && field.weather !== 'Snow')) return;
      return { reason, value: 0.85 };
    }
    if (name === 'Trick Room') return { reason: field.isTrickRoom ? '트릭룸 해제' : '속도 순서 뒤집기', value: 0.72 };
    if (name === 'Substitute' && foe.hpPercent > 25) return { reason: 'HP를 소모해 대타 생성', value: 0.5 };
    if (name === 'Sleep Talk' && foe.status === 'slp') return { reason: '잠든 상태에서 다른 기술 사용', value: 1 };
    if (name === 'Wish' && (foe.hpPercent < 85 || reserve)) return { reason: '다음 턴 HP 회복', value: 0.75 };
    if (name === 'Rest' && foe.hpPercent < 70 && !['Misty','Electric'].includes(field.terrain))
      return { reason: '잠들고 HP 회복', value: 0.85 };
    if (name === 'Baton Pass' && reserve) return { reason: '랭크를 이어서 교체', value: 0.62 };
    if (name === 'Shed Tail' && reserve && foe.hpPercent > 50) return { reason: '대타를 남기고 교체', value: 0.65 };
    if (name === 'Chilly Reception' && reserve) return { reason: '눈을 내리고 교체', value: 0.65 };
    if (!['Taunt', 'Encore', 'Parting Shot', 'Leech Seed'].includes(name)) return;
    const types = B.getDefensiveTypes(me);
    if (foe.ability !== 'Mold Breaker' && ['Magic Bounce', 'Good as Gold'].includes(me.ability)) return;
    if (foe.ability === 'Prankster' && (types.includes('Dark') ||
        (field.terrain === 'Psychic' && B.priorityContext(me, field).grounded))) return;
    if (name === 'Taunt' && !me.taunted && (me.moves || []).some(n => moves.get(n)?.category === 'Status'))
      return { reason: '내 변화기 견제', value: 0.7 };
    if (name === 'Encore' && moves.has(me.lastUsed?.name))
      return { reason: '내 직전 기술 고정', value: 0.75 };
    if (name === 'Parting Shot' && reserve && me.ability !== 'Soundproof')
      return { reason: '공격·특공을 낮추고 교체', value: 0.82 };
    if (name === 'Leech Seed' && !types.includes('Grass') && me.ability !== 'Magic Guard')
      return { reason: '매 턴 HP 흡수', value: 0.7 };
  }

  function order(foe, me, field, priority, reply, speed) {
    // With a switch or support recommendation, explicitly compare to
    // ordinary priority instead of suggesting Avalanche wins a speed race.
    if (!reply && priority !== 0)
      return { label: priority < 0 ? '일반 공격보다 후공' : '일반 공격보다 선공' };
    const equal = reply?.priority === priority;
    if (reply && !equal) {
      const first = priority > reply.priority;
      return { first, label: first ? '상대 우선도 우위' : '내 우선도 우위' };
    }
    if ([foe,me].some(p => p.ability === 'Quick Draw' || (p.item === 'Quick Claw' && C.itemActive(p, field))))
      return { label: '선공 효과 변수' };
    const slow = p => p.ability === 'Stall' || (['Lagging Tail','Full Incense'].includes(p.item) && C.itemActive(p,field));
    const tied = speed.attacker === speed.defender && slow(foe) === slow(me);
    const first = slow(foe) !== slow(me) ? slow(me) : speed.defender > speed.attacker !== !!field.isTrickRoom;
    return {
      first: !reply || tied ? undefined : first,
      label: (!reply ? '동일 우선도 ' : '') + (field.isTrickRoom ? '트릭룸 ' : '') +
        (tied ? '동속' : first ? '상대 선공 추정' : '상대 후공 추정'),
    };
  }

  function predict(ranked, ctx) {
    const rows = [];
    const own = ctx?.team?.[ctx.active ?? 0], raw = ctx?.foe, predicted = ranked?.opponent;
    if (!alive(own) || !alive(raw) || !alive(predicted) || ranked.forcedReplacement ||
        dex.get(raw.species).num !== dex.get(predicted.species).num) return { rows };
    const foe = C.effective(predicted), me = C.effective(own), field = ctx.field || {};
    const reverse = { ...field, attackerSide: field.defenderSide || {}, defenderSide: field.attackerSide || {}, beatUpParty: [foe] };
    const f = ranked.forecast;
    const roster = g.TurnForecast.roster(ctx);
    // Use the same hazard and knockout mask as the class probabilities.
    // Trapping only blocks a direct switch, not an attacking pivot.
    const reserve = roster.consistent && f?.reserve !== false && (!roster.complete || roster.targets.length > 0);
    const pool = candidates(ranked, ctx, foe);
    const likely = C.choiceItem(foe) && C.itemActive(foe,field) &&
      pool.some(x=>x.name===raw.liveFit?.likelyRepeat) ? raw.liveFit.likelyRepeat : '';
    const plans = supportPlan(pool, foe, me, reverse);
    const speed = B.battleSpeeds(me, foe, field);
    const top = ranked.actions?.[0];
    const reply = top?.kind === 'move' ? C.attack(me, foe, top.name, field) : null;
    const choices = [];
    let threat, danger = -1;
    for (const x of pool) {
      const { name, m, source } = x;
      const status = m.category === 'Status', pivot = g.TurnForecast.pivot.has(name) && reserve;
      const kind = pivot ? 'pivot' : status ? 'status' : 'attack';
      const row = { kind, name, source };
      let value;
      if (status) {
        const result = utility(x, foe, me, reverse, reserve, plans.get(name));
        if (!result) continue;
        row.reason = result.reason;
        value = result.value;
      } else {
        const hit = C.attack(foe, me, name, reverse);
        if (hit?.harmless && source === '기술 고정') {
          choices.push({ row: { ...row, kind: 'attack', damage: '예상 피해 0%', reason: '현재 대면에서 무효' }, score: 0.01 });
          continue;
        }
        if (!hit?.r || hit.harmless) continue;
        const d = g.DamageCheck.evaluate(foe, me, name, m, reverse);
        if (!d) continue;
        const sequence = order(foe, me, field, d.priority, reply, speed);
        const canFall = d.ko > 0, certain = d.onHitKO && hit.acc === 1;
        const risky = sequence.first === false && reply?.ko > 0;
        const reason = [sequence.label];
        if (name === 'Sucker Punch') reason.push('내가 공격할 때만');
        if (risky) reason.push('먼저 쓰러질 수 있음');
        if (d.sash) reason.push('1타 생존');
        else if (d.disguise) reason.push('탈 반영');
        else if (canFall) reason.push(certain ? '내 포켓몬 1타 위험' : '내 포켓몬 기절 가능');
        else if (pivot) reason.push('공격 후 교체');
        else if (hit.acc < 1) reason.push('명중 변수');
        else if (m.recoil) reason.push('반동');
        row.reason = reason.join(' · ');
        row.damage = '예상 피해 ' + pct(d.low, d.high);
        const severity = d.loss + d.ko;
        if (severity > danger) {
          threat = row;
          danger = severity;
        }
        value = (0.18 + 0.8*d.loss + 0.85*d.ko) * hit.acc;
        if (risky) value *= 1 - 0.8 * reply.ko;
        if (name === 'Sucker Punch') value *= reply ? 0.85 : 0.3;
        if (m.flags?.recharge || m.selfdestruct) value *= 0.6;
      }
      if (foe.status === 'slp' && !['Snore', 'Sleep Talk'].includes(name))
        row.reason = '깨어나면 · ' + row.reason;
      if (foe.status === 'frz' && !m.flags?.defrost) row.reason = '얼음이 녹으면 · ' + row.reason;
      // These scores are only for sorting. Adoption, accuracy and class
      // forecasts have distinct denominators and are never shown as move odds.
      if (likely) {
        row.reason += name===likely ? ' · 구애 도구라면 반복' : ' · 구애 고정이 아닐 때';
        if (name!==likely) value *= 0.12;
      }
      const group = f?.[kind] ?? (status ? 0.2 : 0.5);
      choices.push({ row, score: value * x.priorWeight * (0.1 + group) });
    }
    if (f?.p > 0 && reserve && roster.consistent && !C.trapped(raw, me, field)) {
      const target = f.targets?.find(t => t.prob > 0 && !C.fainted(t) && !t.pendingFaint &&
        roster.targets.some(p => p.species === t.species));
      if (target || !roster.complete) choices.push({
        row: {
          kind: 'swap', name: target?.species || '', source: '교체 예측',
          reason: !target ? '교체 대상 미확인' : target.seen ? '출전 기록이 있는 교체 후보' : '상대 선출 미확인',
        },
        score: f.p,
      });
    }
    choices.sort((a,b) => b.score - a.score);
    rows.push(...choices.slice(0,4).map(v => v.row));
    return { rows, threat, reference: reply ? top.name : '' };
  }
  g.RivalActions = Object.freeze({ predict });
})(window);
