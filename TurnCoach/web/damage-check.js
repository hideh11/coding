/* Live board only. Compare legal defensive builds without editing the observed
 * match, replay features, simulation policy or forecast. These are sensitivity
 * bounds for the listed builds, not quantiles from an opponent population. */
(function (g) {
  'use strict';
  const B = g.BattleEngine,
    C = g.Coach,
    data = g.CHAMPIONS_DATA;
  const byName = (arr) => new Map(arr.map((x) => [x.name, x]));
  const dex = byName(data.species),
    moves = byName(data.moves);
  const percent = (x, max) => Math.floor((1000 * x) / max) / 10;
  const span = (a, b) => (a === b ? String(a) : a + '~' + b) + '%';
  const clamp = (x) => Math.min(1, Math.max(0, x));

  const attackKey = (m) => m.overrideOffensiveStat || (m.category === 'Physical' ? 'atk' : 'spa');
  const defenseKey = (m) => m.overrideDefensiveStat || (m.category === 'Physical' ? 'def' : 'spd');
  const fixed = new Set(['Seismic Toss', 'Night Shade', 'Super Fang', 'Final Gambit', 'Endeavor']);
  const rankNames = { atk: '공격', def: '방어', spa: '특공', spd: '특방' };
  function stageSummary(a, b, m, ref, unknown) {
    if (fixed.has(m.name)) return '';
    if (ref.category !== m.category) m = { ...m, category: ref.category };
    const borrowed = m.overrideOffensivePokemon === 'target';
    const offensive = attackKey(m),
      defensive = defenseKey(m);
    const atk = (borrowed ? b : a).boosts?.[offensive] || 0,
      def = b.boosts?.[defensive] || 0;
    const signed = (n) => (n > 0 ? '+' : '') + n;
    const parts = [];
    if (atk) {
      const ignored = !borrowed && b.ability === 'Unaware' && a.ability !== 'Mold Breaker';
      const why = ref.critical && atk < 0 ? '급소' : ignored ? (unknown ? '천진 가정 시' : '천진') : '';
      parts.push(
        (borrowed ? '상대 ' : '내 ') + rankNames[offensive] + ' ' + signed(atk) +
          (why ? ' (' + why + ' 무시)' : ''),
      );
    }
    if (def) {
      const why = m.ignoreDefensive
        ? '기술 효과'
        : a.ability === 'Unaware'
          ? '천진'
          : ref.critical && def > 0
            ? '급소'
            : '';
      parts.push('상대 ' + rankNames[defensive] + ' ' + signed(def) + (why ? ' (' + why + ' 무시)' : ''));
    }
    return parts.join(' · ');
  }

  function builds(input, inferred, a, m, field) {
    const def = defenseKey(m);
    const hpKnown = !!(input.points || input.evs);
    const statsKnown = hpKnown && !!input.nature;
    const base = C.effective(inferred);
    const out = [{ target: base, label: '' }];
    const fit = input.liveFit;
    const measured = fit?.species === base.species && fit.stats.includes(def);
    if (measured) {
      for (const sample of fit.samples) {
        const target = C.effective({ ...base, ...sample });
        if (!hpKnown && Number.isFinite(input.hpPercent)) delete target.currentHP;
        out.push({target, label:'관측에 맞는 내구 후보'});
      }
    }
    const bulk = { ...base };
    // The two changed stats cost 64 points in total. Never copy a full
    // offensive 66-point spread on top of that; never overwrite known stats.
    if (!measured && !statsKnown) {
      if (!hpKnown) bulk.points = { hp: 32, [def]: 32 };
      if (!input.nature) bulk.nature = def === 'def' ? 'Bold' : 'Calm';
      const label = [
        !hpKnown && 'HP·' + (def === 'def' ? '방어' : '특방') + ' 32',
        !input.nature && (def === 'def' ? '방어↑' : '특방↑'),
      ]
        .filter(Boolean)
        .join(' ');
      out.push({ target: bulk, label, limitOnly: true });
      // Shell Side Arm can change damage category as either side's stages
      // change. Evaluate a physical build as well and let the engine choose.
      if (m.name === 'Shell Side Arm') {
        const physical = { ...base };
        if (!hpKnown) physical.points = { hp: 32, def: 32 };
        if (!input.nature) physical.nature = 'Bold';
        out.push({ target: physical, label: '물리 내구', limitOnly: true });
      }
    }
    const unknownItem =
      !input.item &&
      !dex.get(base.species)?.requiredItem &&
      !input.itemState &&
      !input.itemLost &&
      !input.itemConsumed;
    if (unknownItem && !measured) {
      // A removable item is a prerequisite for the Knock Off boost. For
      // special attacks compare an Assault Vest only when consistent with
      // the *observed* moves. Do not use imputed moves to exclude this build.
      if (m.name === 'Knock Off' && base.item) {
        out.push({ target: { ...bulk, item: '' }, label: '도구 없음', limitOnly: true });
      } else if (
        def === 'spd' &&
        base.item !== 'Assault Vest' &&
        ![...(input.moves || []), ...(input.observedMoves || [])].some((n) => moves.get(n)?.category === 'Status')
      ) {
        const target = { ...bulk, item: 'Assault Vest' };
        if (C.itemActive(target, field)) out.push({ target, label: '돌격조끼', limitOnly: true });
      } else if (base.item === 'Assault Vest' || base.item?.endsWith(' Berry')) {
        out.push({ target: { ...base, item: '' }, label: '도구 없음' });
      }
    }
    // Don't silently assume every unrevealed Clefable or Dondozo has
    // Unaware. Compare the same legal spreads on both sides of that choice.
    const possible = dex.get(base.species)?.abilities || [];
    const modified =
      a.boosts?.accuracy ||
      (m.name === 'Shell Side Arm' && a.boosts?.atk) ||
      (!fixed.has(m.name) && m.overrideOffensivePokemon !== 'target' && a.boosts?.[attackKey(m)]);
    if (
      modified &&
      !input.ability &&
      input.abilityState !== 'suppressed' &&
      possible.includes('Unaware') &&
      possible.length > 1 &&
      a.ability !== 'Mold Breaker'
    ) {
      const ability = base.ability === 'Unaware' ? possible.find((x) => x !== 'Unaware') : 'Unaware';
      for (const { target, limitOnly } of out.slice()) {
        out.push({ target: { ...target, ability }, label: '천진 유무', limitOnly });
      }
    }
    return out;
  }

  // Use the full per-hit arrays of the engine. Each prefix keeps changes of
  // power (Triple Axel), first-hit defenses, and per-hit damage rolls.
  function weights(hit, a, field, n) {
    const { m, acc } = hit;
    const w = Array(n).fill(0);
    // On per-hit accuracy moves a selected count caps attempts. An earlier
    // hit can still KO even when the next check would have missed.
    if (a.ability === 'Skill Link' || (field.hits && !m.multiaccuracy)) w[n - 1] = acc;
    else if (Array.isArray(m.multihit) && m.multihit[0] === 2 && n === 5) {
      // Same 2/3/4/5-hit distribution as the Champions simulation.
      for (let i = 1; i < 5; i++) w[i] = acc * (i <= 2 ? 0.35 : 0.15);
    } else if (m.multiaccuracy && n > 1) {
      const p = acc ** (1 / n);
      for (let i = 1; i < n; i++) w[i - 1] = p ** i * (1 - p);
      w[n - 1] = acc;
    } else w[n - 1] = acc;
    return w;
  }
  function contactLimit(a, b, m, field, n) {
    if (n < 2 || !m.flags?.contact || ['Magic Guard', 'Long Reach'].includes(a.ability)) return n;
    const helmet = b.item === 'Rocky Helmet' && C.itemActive(b, field);
    const skin = ['Rough Skin', 'Iron Barbs'].includes(b.ability);
    if (!helmet && !skin) return n;
    const { maxHP, currentHP } = B.priorityContext(a, field);
    const cost =
      (helmet ? Math.max(1, Math.floor(maxHP / 6)) : 0) + (skin ? Math.max(1, Math.floor(maxHP / 8)) : 0);
    return Math.min(n, Math.ceil(currentHP / cost));
  }
  const add = (map, key, prob) => map.set(key, (map.get(key) || 0) + prob);
  function evaluate(a, b, name, m, field) {
    a = C.effective(a);
    b = C.effective(b);
    const random = Array.isArray(m.multihit) && !field.hits;
    const hit = C.attack(a, b, name, random ? { ...field, hits: m.multihit[1] } : field);
    if (!hit || hit.harmless || !hit.r) return null;
    const { r } = hit,
      hp = r.currentHP,
      max = r.maxHP;
    const rolls = Array.isArray(r.rolls?.[0])
      ? r.rolls
      : Array.isArray(r.rolls) && r.rolls.length === 2 && r.min === r.max && r.rolls[0] + r.rolls[1] === r.max
        ? r.rolls.map((v) => [v])
        : [Array.isArray(r.rolls) ? r.rolls : [r.rolls]];
    const n = rolls.length,
      w = weights(hit, a, field, n),
      limit = contactLimit(a, b, m, field, n);
    const pierces = a.ability === 'Mold Breaker' || ['Sunsteel Strike', 'Moongeist Beam'].includes(name);
    const disguise = b.ability === 'Disguise' && b.species === 'Mimikyu' && !pierces;
    const active = C.itemActive(b, field);
    const sash = hp === max && ((active && b.item === 'Focus Sash') || (b.ability === 'Sturdy' && !pierces));
    const band = active && b.item === 'Focus Band';
    let low = Infinity,
      high = 0,
      floorHits = n,
      ceilHits = 0;
    let rawMin = 0,
      rawMax = 0,
      rawLow = Infinity,
      rawHigh = 0,
      ko = 0,
      loss = 0;
    let states = new Map([[0, 1]]);
    for (let i = 0; i < limit; i++) {
      const row = rolls[i];
      if (!row.length || !row.every(Number.isFinite)) return null;
      const count = new Map();
      for (const x of row) add(count, x, 1 / row.length);
      rawMin += Math.min(...row);
      rawMax += Math.max(...row);
      const next = new Map();
      for (const [dealt, p] of states) {
        if (dealt === hp) {
          add(next, hp, p);
          continue;
        }
        if (!i && disguise) {
          add(next, Math.min(hp, Math.max(1, Math.floor(max / 8))), p);
          continue;
        }
        for (const [x, q] of count) {
          const damage = Math.min(dealt + x, hp);
          if (damage === hp && !i && sash) add(next, hp - 1, p * q);
          else if (damage === hp && band) {
            add(next, hp - 1, p * q * 0.1);
            add(next, hp, p * q * 0.9);
          } else add(next, damage, p * q);
        }
      }
      states = next;
      const mass = i + 1 === limit ? w.slice(i).reduce((s, v) => s + v, 0) : w[i];
      if (!(mass > 0)) continue;
      rawLow = Math.min(rawLow, rawMin);
      rawHigh = Math.max(rawHigh, rawMax);
      floorHits = Math.min(floorHits, i + 1);
      ceilHits = Math.max(ceilHits, i + 1);
      for (const [d, prob] of next) {
        low = Math.min(low, d);
        high = Math.max(high, d);
        loss += prob * mass * (d / hp);
        if (d === hp) ko += prob * mass;
      }
    }
    if (!Number.isFinite(low) || !Number.isFinite(ko + loss)) return null;
    // A KO removes the shown remaining percentage. Avoid an apparent 0.1%
    // survivor from flooring the internally reconstructed integer HP.
    const shown = (d) =>
      d === hp && !b.currentHP && Number.isFinite(b.hpPercent) ? b.hpPercent : percent(d, max);
    return {
      low: shown(low),
      high: shown(high),
      minDamage: low,
      maxDamage: high,
      rawMinDamage: rawLow,
      rawMaxDamage: rawHigh,
      currentHP: hp,
      maxHP: max,
      moveType: r.move.type,
      priority: hit.priority,
      onHitKO: low === hp,
      critical: !!r.critical?.applied,
      category: r.move.category || m.category,
      rawLow: percent(rawLow, max),
      rawHigh: percent(rawHigh, max),
      capped: rawHigh > hp,
      loss: clamp(loss),
      ko: clamp(ko),
      floorHits,
      ceilHits,
      hitsLimited: limit < n,
      disguise,
      sash: sash && !disguise && Math.max(...rolls[0]) >= hp,
      band: band && ko > 0,
    };
  }
  // A priority KO on a different, plausible build is a conditional play.
  // A best-case roll against a synthetic maximum/minimum never makes the
  // reference KO certain. Where bulk was measured, keep joint matches only.
  function fatalCost(a, input, m, field) {
    if (a.ability === 'Magic Guard') return false;
    const { currentHP, maxHP } = B.priorityContext(a, field);
    const item = C.itemActive(a,field) && a.item;
    const b = C.effective(input);
    let cost = 0;
    if (m.flags?.contact && a.ability !== 'Long Reach' && item !== 'Protective Pads') {
      if (b.item === 'Rocky Helmet' && C.itemActive(b, field)) cost += Math.max(1, Math.floor(maxHP / 6));
      if (['Iron Barbs','Rough Skin'].includes(b.ability)) cost += Math.max(1, Math.floor(maxHP / 8));
    }
    if (item === 'Life Orb' && !(a.ability === 'Sheer Force' && m.secondaries?.length))
      cost += Math.max(1, Math.floor(maxHP / 10));
    return cost >= currentHP;
  }
  function priorityWindow(input, base, a, m, field, ref) {
    if (!(ref.priority > 0) || ref.ko > 0 || input.points || input.evs ||
        Number.isFinite(input.currentHP) || field.isWonderRoom || m.overrideOffensivePokemon ||
        fixed.has(m.name) || fatalCost(a, input, m, field)) return null;
    const defense = defenseKey(m);
    const fit = input.liveFit?.species === base.species && input.liveFit;
    const observed = fit && (fit.stats.includes('hp') || fit.stats.includes(defense));
    const targets = observed
      ? (fit.closest || []).map(sample => C.effective({ ...base, ...sample }))
      : [C.offensiveAlternative(input, base, defense)];
    let lowRollOnly = null;
    for (const target of targets) {
      if (!target) continue;
      const hit = evaluate(a, target, m.name, m, field);
      if (!(hit?.ko > 0)) continue;
      const option = {
        label: observed ? '다른 관측 후보' : '공격형',
        points: 'HP ' + (target.points.hp || 0) + '·' + (defense === 'def' ? '방어 ' : '특방 ') +
          (target.points[defense] || 0),
        text: span(hit.low, hit.high),
        ko: hit.ko,
      };
      // Closest matches are ordered by fit, not by their KO chance.
      // A rare high roll must not hide a later actionable comparison.
      if (hit.ko >= 0.5) return option;
      lowRollOnly ||= option;
    }
    return lowRollOnly;
  }
  function assess(ctx, ranked) {
    const results = new Map();
    const own = ctx?.team?.[ctx.active ?? 0],
      input = ctx?.foe;
    if (
      !dex.has(own?.species) ||
      C.fainted(own) ||
      !dex.has(input?.species) ||
      C.fainted(input) ||
      !ranked?.actions?.length ||
      ranked.forcedReplacement ||
      ctx.previewOnly
    )
      return results;
    const a = C.effective(own),
      b = ranked.opponent || C.opponent(input, ctx.field).foe;
    const field = { ...ctx.field, beatUpParty: ctx.team.filter((p) => p?.selected && !C.fainted(p)) };
    for (const action of ranked.actions) {
      if (action.kind !== 'move') continue;
      const m = moves.get(action.name);
      if (!m || m.category === 'Status') continue;
      const evaluated = [],
        labels = [];
      for (const { target, label, limitOnly } of builds(input, b, a, m, field)) {
        const v = evaluate(a, target, action.name, m, field);
        if (!v) continue;
        v.limitOnly = !!limitOnly;
        if (label && evaluated.length) {
          const prior = evaluated[evaluated.length - 1];
          if (
            prior.low === v.low &&
            prior.high === v.high &&
            prior.ko === v.ko &&
            prior.rawLow === v.rawLow &&
            prior.rawHigh === v.rawHigh
          )
            continue;
          if (!labels.includes(label)) labels.push(label);
        }
        evaluated.push(v);
      }
      if (!evaluated.length) continue;
      const ref = evaluated[0];
      const alternative = priorityWindow(input, C.effective(b), a, m, field, ref);
      const low = Math.min(...evaluated.map((x) => x.low)),
        high = Math.max(...evaluated.map((x) => x.high));
      const rawLow = Math.min(...evaluated.map((x) => x.rawLow));
      const rawHigh = Math.max(...evaluated.map((x) => x.rawHigh));
      const koFloor = Math.min(...evaluated.map((x) => x.ko));
      const koCeiling = Math.max(...evaluated.map((x) => x.ko));
      const notes = ['명중 시'];
      const stages = stageSummary(a, b, m, ref, !input.ability);
      if (stages) notes.push(stages);
      if (alternative) notes.push(alternative.label + ' (' + alternative.points + ')이면 ' + alternative.text +
        ' · 해당 배분에서 1타 ' + Math.floor(100 * alternative.ko + 1e-8) + '%');
      if (labels.length) notes.push('내구에 따른 피해 ' + span(low, high) + ' (' + labels.join(' 및 ') + ' 가정 포함)');
      if (ref.disguise) notes.push('탈 첫 타 흡수');
      if (ref.sash) notes.push('첫 타 생존 반영');
      if (ref.band) notes.push('기합의머리띠 생존 가능');
      if (ref.hitsLimited) notes.push('접촉 피해로 연타 중단');
      if (evaluated.some((x) => x.capped)) notes.push('남은 HP 한도 · 이론 ' + span(rawLow, rawHigh));
      if (koFloor < 1 - 1e-8 && koCeiling > 0 && labels.length) notes.push('기절 불확실');
      // Maximum investment and a hypothetical Vest are sensitivity checks.
      // Do not assign half the decision weight to an unsupported extreme.
      const value = (r) => 53 * r.loss + 68 * r.ko;
      const limit = Math.min(...evaluated.filter(v => !v.limitOnly).map(value));
      const original =
        action.features?.[0] === 1 ? 53 * action.features[3] + 68 * action.features[4] : value(ref);
      const penalty = Math.max(0, original - (value(ref) + limit) / 2);
      const times = ref.floorHits === ref.ceilHits ? ref.ceilHits : ref.floorHits + '~' + ref.ceilHits;
      const suffix = ref.ceilHits > 1 ? ' (' + times + '회)' : '';
      results.set(action, {
        text: span(low, high) + suffix,
        reference: span(ref.low, ref.high) + suffix,
        alternative,
        note: notes.join(' · '),
        penalty: Math.round(penalty * 100) / 100,
        low,
        high,
        rawLow,
        rawHigh,
        koBase: ref.ko,
        onHitKO: evaluated.every((v) => v.onHitKO),
        koFloor,
        koCeiling,
        hits: [ref.floorHits, ref.ceilHits],
      });
    }
    return results;
  }
  g.DamageCheck = Object.freeze({ assess, evaluate });
})(window);
