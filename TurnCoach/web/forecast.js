/* Inference and self-play use the same public information adapter. */
(function (g) {
  'use strict';
  const dex = new Map(g.CHAMPIONS_DATA.species.map((s) => [s.name, s]));
  const moves = new Map(g.CHAMPIONS_DATA.moves.map((m) => [m.name, m]));
  const num = (s) => dex.get(s)?.num;
  const pivot = new Set([
    'U-turn',
    'Flip Turn',
    'Volt Switch',
    'Parting Shot',
    'Baton Pass',
    'Teleport',
    'Chilly Reception',
    'Shed Tail',
  ]);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const health = (p) => (p.fainted ? 0 : Number.isFinite(p.hpPercent) ? clamp(p.hpPercent, 0, 100) : 100);
  function roster(ctx) {
    const current = num(ctx.foe?.species),
      lineup = new Map(),
      past = new Map();
    for (const species of ctx.preview || [])
      if (num(species)) lineup.set(num(species), { species, hpPercent: 100, seen: false });
    for (const p of Object.values(ctx.seen || {})) {
      const k = num(p?.species);
      if (k && k !== current)
        past.set(k, { species: p.species, seen: true, hpPercent: health(p), status: p.status || '' });
    }
    const consistent =
      (!lineup.size ||
        lineup.size < 6 ||
        (lineup.has(current) && [...past.keys()].every((k) => lineup.has(k)))) &&
      lineup.size <= 6 &&
      past.size <= 2;
    const possible = past.size === 2 ? new Map(past) : new Map([...lineup, ...past]);
    possible.delete(current);
    const targets = [...possible.values()]
      .filter((p) => p.hpPercent > 0)
      .sort((a, b) => num(a.species) - num(b.species));
    return {
      consistent,
      complete: consistent && (lineup.size === 6 || past.size === 2),
      past: past.size,
      fainted: [...past.values()].filter((p) => !p.hpPercent).length,
      targets,
    };
  }
  function power(a, b) {
    const x = dex.get(a.species),
      y = dex.get(b.species);
    return Math.max(...x.types.map((t) => BattleEngine.effectiveness(t, y.types)));
  }
  const max = (xs, zero = 0) => (xs.length ? Math.max(...xs) : zero);
  function extract(ranked, ctx) {
    const me = ctx.team?.[ctx.active || 0],
      foe = ctx.foe;
    if (!me || !num(me.species) || !num(foe?.species) || !health(me) || !health(foe)) return null;
    const { targets, past, fainted, complete, consistent } = roster(ctx);
    if (!consistent) return null;
    const publicly = (p) => ({
      species: p.species,
      hpPercent: health(p),
      status: p.status || '',
      boosts: p.boosts || {},
    });
    const asSet = (p) => ({ ...Coach.opponent(publicly(p)).foe, selected: true });
    const field = ctx.field || {};
    // Approximate the opponent's available choices using a public prior. No bench selection labels.
    const mirrored = Coach.rank({
      team: [asSet(foe), ...targets.map(asSet)],
      // Previously unseen slots are possible until three actual participants have appeared.
      unseenReserve: !complete,
      active: 0,
      foe: publicly(me),
      field: { ...field, attackerSide: field.defenderSide || {}, defenderSide: field.attackerSide || {} },
    });
    const att = mirrored.actions.filter((a) => a.kind === 'move'),
      sw = mirrored.actions.filter((a) => a.kind === 'switch');
    const own = ranked.actions.filter((a) => a.features[0]),
      best = att[0],
      enemy = dex.get(foe.species);
    const score = (a) => a?.baseScore ?? -160;
    const av = score(best),
      bv = score(sw[0]);
    const boost = (p, k) => p.boosts?.[k] || 0;
    const hist = (p) => [
      boost(p, 'atk'),
      boost(p, 'spa'),
      boost(p, 'spe'),
      +!!p.status,
      +(p.status === 'slp' || p.status === 'frz'),
    ];
    const speed = (mirrored.speed?.attacker || 0) - (mirrored.speed?.defender || 0);
    const weak = power(me, foe),
      threat = power(foe, me);
    const stats = enemy.baseStats;
    const rocks = +!!field.defenderSide?.isSR,
      spikes = field.defenderSide?.spikes || 0;
    const z = targets.map((p, i) => {
      const alt = sw.find((a) => a.index === i + 1),
        s = score(alt);
      const def = dex.get(p.species).baseStats;
      return [
        s,
        s - av,
        s - bv,
        alt?.features[3] || 0,
        alt?.features[7] ?? 1,
        +p.seen,
        p.hpPercent,
        +!!p.status,
        power(me, p),
        power(p, me),
        def.spe,
        Math.max(def.atk, def.spa),
        def.hp,
        def.def,
        def.spd,
        weak,
        threat,
        fainted,
        past,
        health(me),
        health(foe),
        rocks,
        spikes,
      ];
    });
    const x = [
      av,
      bv,
      bv - av,
      score(sw[1]) - av,
      max(sw.filter((a) => targets[a.index - 1].seen).map(score), -160) - av,
      best?.features[3] || 0,
      best?.features[4] || 0,
      best?.features[7] || 0,
      max(att.map((a) => a.features[4])),
      max(att.map((a) => a.features[5])),
      +pivot.has(best?.name),
      +att.some((a) => pivot.has(a.name)),
      health(me),
      health(foe),
      fainted,
      past,
      weak,
      threat,
      speed,
      +!!field.isTrickRoom,
      rocks,
      spikes,
      ...hist(me),
      ...hist(foe),
      max(own.map((a) => a.features[3])),
      max(own.map((a) => a.features[4])),
      stats.hp,
      stats.atk,
      stats.def,
      stats.spa,
      stats.spd,
      stats.spe,
      +!!field.weather,
      +(field.weather === 'Rain'),
      +(field.weather === 'Sun'),
      +!!field.defenderSide?.isTailwind,
      +(me.ability === 'Shadow Tag' || (me.ability === 'Magnet Pull' && enemy.types.includes('Steel'))),
    ];
    if (!x.every(Number.isFinite) || !z.every((v) => v.every(Number.isFinite)))
      throw Error('Nonfinite predictors');
    return { x, z, targets, complete };
  }
  function predict(net, x) {
    let logit = net.bias;
    for (let tree of net.trees) {
      while (Array.isArray(tree)) tree = tree[x[tree[0]] <= tree[1] ? 2 : 3];
      logit += tree;
    }
    return 1 / (1 + Math.exp(-logit));
  }
  function probabilities(f, model) {
    const { complete, x, z } = f;
    const scores = z.map((row) => row.reduce((v, a, i) => v + model.target[i] * a, 0));
    const highest = max(scores);
    const denom = scores.reduce((s, v) => s + Math.exp(v - highest), 0);
    const targets = complete
      ? f.targets
          .map((c, i) => ({ ...c, prob: Math.exp(scores[i] - highest) / denom }))
          .sort((a, b) => b.prob - a.prob)
      : [];
    if (!complete) model = model.partial;
    const p = complete && !targets.length ? 0 : predict(model.switch, x);
    const pivot = (1 - p) * predict(model.pivot, x);
    const status = (1 - p - pivot) * predict(model.status, x);
    return { p, attack: Math.max(0, 1 - p - pivot - status), pivot, status, targets, complete };
  }
  function switchTarget(t, field) {
    const p = Coach.opponent(t).foe;
    const def = field.defenderSide || {};
    if (
      (def.isSR || def.spikes) &&
      p.ability !== 'Magic Guard' &&
      (p.item !== 'Heavy-Duty Boots' || field.isMagicRoom)
    ) {
      const st = BattleEngine.priorityContext(p, field);
      let h = 0;
      if (def.isSR)
        h += Math.max(
          1,
          Math.floor(
            (st.maxHP * BattleEngine.effectiveness('Rock', BattleEngine.getDefensiveTypes(p))) / 8,
          ),
        );
      if (st.grounded && [1, 2, 3].includes(def.spikes))
        h += Math.max(1, Math.floor(st.maxHP / [0, 8, 6, 4][def.spikes]));
      if (h >= st.currentHP) return null;
      p.currentHP = st.currentHP - h;
      p.hpPercent = (100 * p.currentHP) / st.maxHP;
    }
    return p;
  }
  function prepare(ranked, ctx, f, model) {
    const forecast = probabilities(f, model);
    const { p, targets, status } = forecast;
    const active = ctx.team[ctx.active || 0];
    const field = { ...ctx.field, beatUpParty: ctx.team.filter((v) => v && v.selected && health(v) > 0) };
    const entry = targets.map((t) => ({ foe: switchTarget(t, field), prob: t.prob }));
    const knobs = ranked.actions.map((a) => {
      const k = [0, 0, 0, 0, 0, 0];
      if (!forecast.complete) return k;
      if (a.kind === 'switch') {
        // There is no incoming attack if both players switch. Limit repeated switches.
        k[1] = p * (-24 - a.baseScore * 0.45);
        const mine = ctx.team[a.index];
        for (const { foe, prob } of entry)
          if (foe) k[5] += p * prob * clamp(power(mine, foe) - power(foe, mine), -1, 1);
      } else if (a.features[0]) {
        if (a.name === 'Sucker Punch') {
          k[3] = (p + status) * (-14 - a.baseScore);
        } else {
          let value = 0;
          for (const { foe, prob } of entry) {
            if (!foe) continue;
            const hit = Coach.attack(active, foe, a.name, field);
            if (hit && !hit.harmless) value += prob * (53 * hit.loss + 68 * hit.ko);
          }
          const stayed = 53 * a.features[3] + 68 * a.features[4];
          // Repay the risk of being hit before/after our attack without removing recoil and other costs.
          const danger = clamp(stayed - a.baseScore, 0, 95);
          k[0] = p * (value - stayed + danger * 0.74);
          if (pivot.has(a.name)) k[4] = p;
        }
      } else {
        const m = moves.get(a.name);
        if (m?.boosts && m.target === 'self') k[2] = p * (42 - a.baseScore);
        else if (['Stealth Rock', 'Spikes', 'Toxic Spikes', 'Sticky Web'].includes(a.name))
          k[2] = p * (23 - a.baseScore);
        else if (
          ['Protect', 'Detect', "King's Shield", 'Spiky Shield', 'Baneful Bunker'].includes(a.name)
        )
          k[2] = -p * 10;
      }
      return k;
    });
    return { forecast, knobs };
  }
  const round = (x) => Math.round(100 * x) / 100 || 0;
  function adjust(ranked, u, theta) {
    const enabled = !!theta && u.forecast.complete,
      top = ranked.actions[0];
    const ordered = ranked.actions
      .map((a, i) => {
        const delta = enabled
          ? round(
              clamp(
                u.knobs[i].reduce((v, b, j) => v + b * theta[j], 0),
                -115,
                115,
              ),
            )
          : 0;
        return { ...a, forecastDelta: delta, score: delta ? round(a.score + delta) : a.score };
      })
      .sort((a, b) => b.score - a.score);
    const changed = !!top && (top.index !== ordered[0].index || top.kind !== ordered[0].kind);
    return {
      ...ranked,
      actions: ordered,
      forecast: { ...u.forecast, enabled, before: top?.title || '', changed },
    };
  }
  function apply(ranked, ctx, enabled = false) {
    const model = g.TURN_FORECAST;
    if (!ranked.actions.length || !model) return { ...ranked, forecast: null };
    const f = extract(ranked, ctx);
    if (!f) return { ...ranked, forecast: null };
    if (!enabled || !f.complete)
      return {
        ...ranked,
        forecast: {
          ...probabilities(f, model),
          enabled: false,
          changed: false,
          before: ranked.actions[0].title,
        },
      };
    return adjust(ranked, prepare(ranked, ctx, f, model), model.theta);
  }
  g.TurnForecast = Object.freeze({
    roster,
    extract,
    pivot,
    num,
    apply,
    predict,
    prepare,
    adjust,
    probabilities,
  });
})(window);
