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
    const fit = raw.liveFit;
    if (fit?.species === foe.species && fit.stats.includes('spe')) {
      const scenarios = [{foe,speed:base,tag:'',main:true}];
      for (const sample of fit.samples) {
        const alternative = C.effective({ ...foe, ...sample });
        const speed = B.battleSpeeds(me, alternative, field);
        scenarios.push({foe:alternative,speed,tag:'관측 일치 후보',main:false});
      }
      const speeds = scenarios.map(x=>x.speed.defender);
      return { scenarios, text:'스피드 내 ' + base.attacker + ' · 상대 ' +
        fmt(Math.min(...speeds),Math.max(...speeds)) + ' 추정 · 행동 순서 반영' + (field.isTrickRoom ? ' · 트릭룸' : '') };
    }
    const hidden = !raw.nature || !(raw.points || raw.evs);
    const allowScarf = !species.get(foe.species)?.requiredItem && !knownItem(raw) && !field.isMagicRoom && foe.ability !== 'Klutz';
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
        if (!(raw.points || raw.evs)) {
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
        if (!(raw.points || raw.evs) && foe.currentHP != null) {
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

  // Retain non-lethal hits too: the next turn starts at the HP left after
  // entry and the opponent's attack, not at the reserve's original HP.
  function incomingHits(foe, target, attacks, field) {
    const reverse = {
      ...field,
      attackerSide: field.defenderSide || {},
      defenderSide: field.attackerSide || {},
      beatUpParty: [foe],
    };
    const hits = [];
    for (const name of attacks) {
      const hit = C.attack(foe, target, name, reverse);
      if (!hit?.r || hit.harmless) continue;
      const { r, m } = hit;
      // First-hit protection, contact interruption and variable hit counts
      // need the same per-hit rolls as the active-mon damage display.
      const special = hit.note || m.multihit || m.multiaccuracy || r.move.hits > 1;
      const exact = special && g.DamageCheck?.evaluate?.(foe, target, name, m, reverse);
      hits.push({
        ...hit,
        ko: exact?.ko ?? hit.ko,
        maximum: exact?.maxDamage ?? Math.min(r.max, r.currentHP - Number(!hit.ko)),
        lethal: exact?.onHitKO ?? (!special && r.min >= r.currentHP),
      });
    }
    return hits;
  }

  function nextField(ctx) {
    const { field = {} } = ctx;
    const next = { ...field, attackerSide: { ...field.attackerSide }, defenderSide: { ...field.defenderSide } };
    if (ctx.hudTerrain?.value === next.terrain) delete next.terrain;
    for (const [path, timer] of Object.entries(ctx.timers || {})) {
      if (timer?.left !== 1) continue;
      const [side, key] = path.split('.');
      if (!key) delete next[side];
      else if (side === 'attackerSide' || side === 'defenderSide') delete next[side][key];
    }
    return next;
  }

  const sacrifice = new Set(['Explosion', 'Self-Destruct', 'Misty Explosion', 'Final Gambit']);
  // Only promote a voluntary switch if a real attacking reply remains
  // available, even after the largest predicted hit. This is a conservative
  // two-turn check on the candidate moves, not a prediction of the next play.
  function counter(ctx, entry, foe, attacks, hits) {
    const p = entry.p;
    if (['slp', 'frz'].includes(p.status)) return null;
    const { maxHP } = entry.stats;
    const possible = hits.filter((h) => h.m.name !== 'Sucker Punch');
    if (possible.some((h) => h.ko > 0)) return null;
    const worst = possible.reduce((w, h) => (!w || h.maximum > w.maximum ? h : w), null);
    const loss = worst?.maximum || 0;
    let hp = entry.stats.currentHP - entry.hazards - loss;
    if (p.ability !== 'Magic Guard') {
      if (p.status === 'brn') hp -= Math.max(1, Math.floor(maxHP / 16));
      if (['psn', 'tox'].includes(p.status) && p.ability !== 'Poison Heal')
        hp -= Math.max(1, Math.floor(maxHP / (p.status === 'psn' ? 8 : 16)));
      if (
        ctx.field?.weather === 'Sand' &&
        !B.getDefensiveTypes(p).some((type) => ['Rock', 'Steel', 'Ground'].includes(type)) &&
        !['Sand Force', 'Sand Rush', 'Sand Veil', 'Overcoat'].includes(p.ability) &&
        !(p.item === 'Safety Goggles' && C.itemActive(p, ctx.field))
      )
        hp -= Math.max(1, Math.floor(maxHP / 16));
    }
    if (hp < 1) return null;
    const me = { ...p, currentHP: hp, hpPercent: Math.max(1, (100 * hp) / maxHP), firstTurn: false };
    if (loss && p.species === 'Mimikyu' && p.ability === 'Disguise') me.species = 'Mimikyu-Busted';
    if (loss && (p.item === 'Air Balloon' || possible.some((h) => h.m.name === 'Knock Off')))
      me.item = '';
    const field = nextField(ctx);
    const enemy = { ...foe, firstTurn: false };
    const speed = B.battleSpeeds(me, enemy, field);
    const retaliation = incomingHits(enemy, me, attacks, field).filter((h) => h.ko > 0);
    const party = ctx.team.filter((q) => q?.selected && !C.fainted(q));
    let best;
    for (const name of me.moves || []) {
      if (
        sacrifice.has(name) ||
        !species.get(me.species)?.moves.includes(name) ||
        !C.canUseMove(me, name, field)
      )
        continue;
      const reply = C.attack(me, enemy, name, { ...field, beatUpParty: party });
      if (!reply?.r || !reply.loss) continue;
      if (retaliation.some((h) => order(reply.priority, h.priority, speed, me, enemy, field, true).before))
        continue;
      const value = 53 * reply.loss + 68 * reply.ko;
      if (!best || best.value < value)
        best = { name: reply.m.ko || name, value, hp, maxHP, conditional: name === 'Sucker Punch' };
    }
    if (!best) return null;
    return {
      ...best,
      incoming: worst ? (worst.m.ko || worst.m.name) + ' 최대 ' + loss + ' HP' : '예상 피격 0 HP',
    };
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
    const fixed = C.lockedMove(raw, field);
    const legal = (name) => moves.has(name) && species.get(raw.species).moves.includes(name);
    const supplied = [...new Set((raw.moves || []).filter(legal))].slice(0, 4);
    const confirmed = new Set(fixed ? [fixed] : supplied.length ? supplied : [raw.lastUsed?.name, ...ctx.observedMoves || []]);
    const candidates = fixed
      ? [fixed]
      : supplied.length
        ? supplied
        : [...new Set([raw.lastUsed?.name, ...(ranked.candidates || foe.moves)])];
    const attacks = candidates.filter(
      (name) => legal(name) && C.canUseMove(raw, name, field) && moves.get(name)?.category !== 'Status',
    );
    const complete = knownItem(raw) && knownAbility(raw) && !!raw.nature && !!(raw.points || raw.evs);
    const cache = new Map();
    function incoming(plan, target) {
      let targets = cache.get(plan);
      if (!targets) cache.set(plan, (targets = new Map()));
      if (!targets.has(target)) targets.set(target, incomingHits(plan.foe, target, attacks, field));
      return targets.get(target);
    }

    const reserves = new Map();
    for (const action of ranked.actions) {
      const switching = action.kind === 'switch';
      const move = moves.get(action.name);
      if (!switching && !move) continue;
      const reserve = switching && ctx.team[action.index];
      if (switching && (!reserve?.selected || C.fainted(reserve) || action.index === (ctx.active ?? 0))) continue;
      const entry = switching && C.entry(reserve, field);
      const target = switching ? entry?.p : me;
      if (!target) continue;
      if (switching) reserves.set(action, entry);
      const damaging = !switching && move.category !== 'Status';
      const mine = switching ? null : priority(move, me, field);
      const mainHits = incoming(scenarios[0], target);
      const first = damaging && (mainHits.length ? mainHits.map((h) => h.priority) : [0]).every(
        (theirs) => !order(mine, theirs, scenarios[0].speed, me, foe, field, true).before,
      );
      // A different investment can also change the opponent's speed.
      // Only a strictly higher bracket preserves order across those builds.
      const priorityLead = damaging && mine > 0 && mainHits.every(h => h.priority < mine);
      let canFallFirst = false;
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
          if (!hit.ko) continue;
          if (!plan.main && hit.priority !== mine) continue;
          if (hit.m.name === 'Sucker Punch' && !damaging) continue;
          const { before, why } = switching
            ? { before: 1, why: '교체 후 피격' }
            : order(mine, hit.priority, plan.speed, me, plan.foe, field, damaging);
          if (!before) continue;
          const lethal = hit.lethal;
          const hindered = ['frz', 'slp', 'par'].includes(foe.status);
          if (!switching && plan.main && before === 1 && !['frz', 'slp'].includes(foe.status))
            canFallFirst = true;
          const seen = confirmed.has(hit.m.name);
          const blocked =
            seen && complete && plan.main && !hindered && before === 1 && lethal && hit.ko >= 1 - 1e-8;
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
          first,
          priorityLead,
          canFallFirst,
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
        first,
        priorityLead,
        canFallFirst,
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
    if ([...result.values()].some((o) => o.canFallFirst)) {
      for (const [action, entry] of reserves) {
        const row = result.get(action);
        if (!row || row.threat) continue;
        row.reply = counter(ctx, entry, foe, attacks, incoming(scenarios[0], entry.p));
      }
    }
    return result;
  }
  g.OrderCheck = Object.freeze({ assess });
})(window);
