/* A fainted player's forced replacement is a separate decision. The HUD may
 * disappear while choosing the next Pokémon. Never turn a speculative matchup
 * into the active opponent, a switch forecast or a labelled training example. */
(function (g) {
  'use strict';
  const B = g.BattleEngine,
    C = g.Coach,
    data = g.CHAMPIONS_DATA;
  const dex = new Map(data.species.map((s) => [s.name, s]));
  const number = (p) => dex.get(p?.species)?.num;
  const name = (p) => dex.get(p?.species)?.ko || p.species;
  const knownHP = (p) =>
    (Number.isFinite(p?.hpPercent) && p.hpPercent >= 1 && p.hpPercent <= 100) ||
    (Number.isInteger(p?.currentHP) && p.currentHP > 0);
  const pct = (a, b) => Math.max(1, Math.round((100 * a) / b));
  const status = { par: '마비', brn: '화상', psn: '독', tox: '맹독', slp: '잠듦', frz: '얼음' };

  // The damage engine accepts an exact HP value, but the ranking features
  // also expect a percentage. Never substitute full health for a reserve.
  function withHealth(p, field) {
    if (!knownHP(p) || C.fainted(p)) return null;
    if (!Number.isInteger(p.currentHP)) return p;
    const x = { ...p };
    delete x.hpPercent;
    const s = B.priorityContext(C.effective(x), field);
    x.hpPercent = pct(s.currentHP, s.maxHP);
    return x;
  }

  // This is a fresh entry even if an old manually edited slot had a Choice
  // lock. Preserve HP, status and spent items. Do not mutate the real team.
  function reserve(p) {
    return {
      ...p,
      firstTurn: true,
      choiceMove: '',
      choiceHint: undefined,
      lockedMove: '',
      trapped: false,
      taunted: false,
      disabledMoves: [],
      boosts: {},
    };
  }
  function observed(ctx) {
    const seen = new Map();
    for (const p of [...Object.values(ctx.seen || {}), ctx.lastFoe, ctx.foe]) {
      const id = number(p);
      if (!id) continue;
      const old = seen.get(id);
      if (old && C.fainted(old)) continue;
      if (!old || C.fainted(p) || knownHP(p) || !knownHP(old)) seen.set(id, p);
    }
    return seen;
  }

  function scenarios(ctx, seen) {
    const { foe, lastFoe, field = {} } = ctx;
    for (const [p, mode] of [
      [foe, 'current'],
      [lastFoe, 'recent'],
    ]) {
      if (!number(p) || !knownHP(p) || C.fainted(seen.get(number(p)))) continue;
      if (mode === 'recent' && number(foe) && number(p) !== number(foe)) continue;
      try {
        const opponent = withHealth(p, field);
        if (opponent) return { mode, targets: [opponent] };
      } catch {
        /* Invalid measurements cannot be used as an observed matchup. */
      }
    }
    // A partially read name is not a confirmed health reading.
    if (number(foe) && !C.fainted(seen.get(number(foe)))) return { mode: 'survival', targets: [] };
    const possible = new Map(seen);
    const preview = new Map(
      (ctx.preview || []).map((species) => [number({ species }), { species, hpPercent: 100 }]),
    );
    // In six-pick-three, once all three have appeared, unseen slots cannot
    // enter. Ignore a preview from a different match or an unfinished editor.
    if (
      seen.size < 3 &&
      preview.size === 6 &&
      !preview.has(undefined) &&
      [...seen.keys()].every((id) => preview.has(id))
    ) {
      for (const [id, p] of preview) if (!possible.has(id)) possible.set(id, p);
    }
    const targets = [];
    for (const p of possible.values()) {
      if (C.fainted(p) || !knownHP(p)) continue;
      try {
        const hp = withHealth(p, field);
        const projected = C.opponent(reserve(hp), field, ctx.seen).foe;
        const entered = C.entry(projected, field, field.defenderSide || {});
        if (!entered) continue;
        // Keep observed moves and items, not the engine's imputed loadout.
        const x = reserve(hp);
        x.currentHP = entered.stats.currentHP - entered.hazards;
        x.hpPercent = pct(x.currentHP, entered.stats.maxHP);
        x.status = entered.p.status;
        x.boosts = entered.p.boosts;
        targets.push(x);
      } catch {
        /* Skip unknown, outdated or malformed observed sets. */
      }
    }
    return { mode: targets.length ? 'preview' : 'survival', targets };
  }

  function row(info) {
    const { index, p, entry } = info;
    const remaining = entry.stats.currentHP - entry.hazards;
    const entryHP = pct(remaining, entry.stats.maxHP);
    const summary = ['진입 후 HP ' + entryHP + '%'];
    if (entry.hazards) summary.push('설치기 피해 ' + entry.hazards + ' HP');
    if (p.status && status[p.status]) summary.push(status[p.status]);
    summary.push(...entry.notes);
    return {
      kind: 'switch',
      name: p.species,
      index,
      title: '출전 · ' + name(p),
      entryHP,
      entrySummary: summary.join(' · '),
    };
  }

  // Blind ranking is intentionally simple and is labelled as such. In
  // particular, the score is not a probability of winning or an RL sample.
  function survival(info) {
    const a = row(info);
    const effect = info.entry.p;
    const penalty = { slp: 24, frz: 24, par: 12, brn: 10, tox: 10, psn: 8 };
    const score = a.entryHP - (penalty[effect.status] || 0) + 4 * (effect.boosts?.spe || 0);
    return {
      ...a,
      reason: '상대 미확인 · ' + a.entrySummary,
      detail: '잔여 HP와 상태 이상, 설치기를 비교했습니다. 상대가 보이면 다시 계산합니다.',
      score,
      baseScore: score,
    };
  }

  function evaluate(ctx, apply, targets, options) {
    const results = [];
    for (const foe of targets) {
      const match = { ...ctx, foe };
      // Select from the legal slots, never from the model's reported list.
      // If an entry cannot be scored, fall back to the common rule engine.
      let out, actions;
      for (const score of new Set([apply, C.rank])) {
        try {
          out = score(match);
          if (!Array.isArray(out?.actions)) continue;
          const rows = options.map(({ index, p }) =>
            out.actions.find(
              (a) =>
                a?.kind === 'switch' &&
                a.index === index &&
                a.name === p.species &&
                Number.isFinite(a.score) &&
                typeof a.reason === 'string' &&
                typeof a.detail === 'string',
            ),
          );
          if (rows.every(Boolean)) {
            actions = rows;
            break;
          }
        } catch {
          /* unavailable matchup or external policy */
        }
      }
      if (!actions) continue;
      results.push({ foe, out, actions });
    }
    return results;
  }
  // Equal weight per plausible matchup with a quarter of the score
  // reserved for the least favorable matchup. This is not a win rate.
  function multi(info, ix, results) {
    const a = row(info);
    const mean = results.reduce((acc, x) => acc + x.actions[ix].score, 0) / results.length;
    const worst = results.reduce((w, x) => (x.actions[ix].score < w.actions[ix].score ? x : w));
    const first = results.filter((x) => x.actions.every((b) => b.score <= x.actions[ix].score)).length;
    const score = Math.round((0.75 * mean + 0.25 * worst.actions[ix].score) * 100) / 100;
    const reason =
      results[0].actions.length === 1
        ? '유일한 출전 후보 · ' + a.entrySummary
        : results.length === 1
          ? name(worst.foe) + ' 출전 가정 · ' + worst.actions[ix].reason
          : '상대 후보 ' + results.length + '마리 중 ' + first + '마리 대면에서 우선 · HP ' + a.entryHP + '%';
    const detail =
      (results.length === 1 ? name(worst.foe) + ' 기준' : '가장 낮은 평가 · ' + name(worst.foe)) +
      ' · ' +
      worst.actions[ix].detail;
    return { ...a, reason, detail, score, baseScore: score };
  }
  function rank(ctx = {}, apply = C.rank) {
    const { team = [], active = 0, field = {} } = ctx;
    const me = team[active];
    if (!me?.selected || !C.fainted(me)) return apply(ctx);
    const response = (replacementMode, threat, actions = []) => ({
      forcedReplacement: true,
      replacementMode,
      threat,
      actions,
      forecast: null,
    });
    const seen = observed(ctx);
    const opponentOut = [...seen.values()].filter(C.fainted).length >= 3;
    const mineOut = team.every((p) => !p?.selected || C.fainted(p));
    if (mineOut || opponentOut) {
      return response(
        'ended',
        mineOut && opponentOut
          ? '양쪽 모두 기절 · 최종 결과를 확인하세요.'
          : mineOut
            ? '선출한 포켓몬이 모두 기절했습니다.'
            : '상대 세 마리가 모두 기절했습니다.',
      );
    }
    if (!B.dataStatus().revision) B.setData(data);
    const options = [],
      excluded = [];
    const clean = team.map((p, index) => {
      if (index === active) return { ...me, fainted: true, hpPercent: 0 };
      if (p?.selected !== true) return p;
      if (C.fainted(p)) return { ...p, fainted: true, hpPercent: 0 };
      if (!number(p) || !knownHP(p)) {
        excluded.push((p.species ? name(p) : '후속') + ' HP 확인');
        return { ...p, selected: false };
      }
      try {
        const q = withHealth(reserve(p), field);
        if (!q || !B.validatePokemon(C.effective(q)).valid) throw Error();
        const entry = C.entry(q, field);
        if (entry) {
          options.push({ index, p: q, entry });
          return q;
        }
        excluded.push(name(p) + ' 진입 시 기절 예상');
      } catch {
        excluded.push(name(p) + ' 설정 확인');
      }
      return { ...p, selected: false };
    });
    const extra = excluded.length ? ' · ' + excluded.join(' · ') : '';
    if (!options.length)
      return response('blocked', '안전하게 출전할 후속이 없습니다. 설치기와 HP를 확인하세요.' + extra);
    const { mode, targets } = scenarios(ctx, seen);
    const results = evaluate({ ...ctx, team: clean, active, field }, apply, targets, options);
    const sort = (rows) =>
      rows.sort((a, b) => b.score - a.score || b.entryHP - a.entryHP || a.index - b.index);
    const lead = name(me) + ' 기절 · ';
    if (!results.length)
      return response('survival', lead + '상대 확인 전 임시 순위' + extra, sort(options.map(survival)));
    if (mode === 'preview') {
      const rows = options.map((info, i) => multi(info, i, results));
      return response(
        mode,
        lead + '남은 상대 후보를 같은 비중으로 비교하고 불리한 대면도 고려했습니다.' + extra,
        sort(rows),
      );
    }
    const { foe, out, actions } = results[0];
    const recent = mode === 'recent';
    const label = (recent ? '직전 ' : '') + name(foe);
    const rows = actions.map((a, i) => {
      const info = row(options[i]);
      // A last-visible opponent is a hypothesis, not confirmed feedback data.
      const base = recent ? { score: a.score, baseScore: a.score } : a;
      return { ...base, ...info, reason: label + ' 기준 · ' + a.reason, detail: a.detail };
    });
    const warning = recent
      ? '직전 ' + name(foe) + ' 기준 임시 순위 · 상대가 바뀌면 다시 확인하세요.'
      : name(foe) + ' 상대 · ' + (out.threat || '다음 출전 후보').replace(/^내 포켓몬 기절 · /, '');
    return { ...response(mode, lead + warning + extra, sort(rows)), candidates: out.candidates || [] };
  }
  g.Replacement = Object.freeze({ rank });
})(window);
