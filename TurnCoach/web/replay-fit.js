/* Convert stored battles into confirmed examples only. This adapter runs
 * against the private journal. The worker receives numbers, never screenshots,
 * notes, journal IDs, trainer names or party data. */
'use strict';
window.ReplayFit = (() => {
  const B = BattleState;
  const vector = (x) =>
    Array.isArray(x) && x.length === 16 && x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
  const usable = (row) => !!row?.ended && ['win', 'loss'].includes(row.result);
  const baseline = () => window.STATE_MODELS?.forecast;
  const cache = new WeakMap();

  function features(result, ctx) {
    const p = ctx.team[ctx.active],
      foe = ctx.foe;
    if (!p?.selected || !foe?.species || !Number.isFinite(foe.hpPercent) || B.dead(foe)) return null;
    const actions = [];
    if (result.forcedReplacement && result.replacementMode !== 'current') return null;
    for (const a of result.actions) {
      let x = a.rlFeatures;
      if (!x && a.features)
        try {
          x = TurnRL.features(a, ctx);
        } catch {}
      if (vector(x)) actions.push({ kind: a.kind, name: a.name, x });
    }
    let prediction = null;
    if (!B.dead(p) && actions.length && baseline()) {
      // Recompute against the same prior we will recalibrate even when a
      // separately imported model was active when the match took place.
      try {
        const f = TurnForecast.extract(result, ctx);
        if (f) {
          const d = TurnForecast.probabilities(f, baseline());
          if (d.p > 0 && d.p < 1 && (!d.complete || d.targets.length))
            prediction = {
              p: d.p,
              profile: baseline().profile,
              partial: !d.complete,
              targets: d.targets.map((t) => ({ n: t.species, p: t.prob })),
            };
        }
      } catch {}
    }
    return { active: p.species, foe: foe.species, forced: B.dead(p), actions, prediction };
  }
  function capture(result) {
    if (S.example || S.source === '예시') return { example: true };
    if (!result || !mine()?.selected || !S.foe?.species) return null;
    if (!cache.has(result)) {
      try {
        cache.set(result, features(result, ForecastPanel.context()));
      } catch {
        cache.set(result, null);
      }
    }
    return cache.get(result);
  }

  // Version 1.9 saved display-only state. Only attempt this approximation
  // on an explicit opt-in, with a real pre-action snapshot and known HP.
  const aliases = (k) => new Map(CHAMPIONS_DATA[k].map((x) => [x.ko, x.name]));
  const abilities = aliases('abilities'),
    items = aliases('items'),
    moves = aliases('moves');
  function restoreMember(m, set) {
    if (!sp(m.n) || !Number.isInteger(m.hp) || m.hp < 0 || m.hp > 100) throw Error();
    const p = {
      species: m.n,
      selected: !!set,
      hpPercent: m.hp,
      boosts: {},
      item: set?.item || '',
      ability: set?.ability || '',
      moves: set?.moves || [],
    };
    for (const tag of m.state.split(' · ')) {
      const status = Object.entries(cond).find(([k, v]) => k && v === tag);
      if (status) p.status = status[0];
      if (tag === '교체 불가') p.trapped = true;
      if (tag === '도발') p.taunted = true;
      if (tag === '특성 억제') p.abilityState = 'suppressed';
      if (abilities.has(tag)) p.ability = abilities.get(tag);
      if (tag === '도구 없음') p.item = 'none';
      const item = tag.replace(/ (소모|제거|효과 정지)$/, '');
      if (items.has(item)) p.item = items.get(item);
      if (tag.endsWith(' 소모')) p.itemState = 'used';
      if (tag.endsWith(' 제거')) p.itemState = 'removed';
      if (tag.endsWith(' 고정')) p.lockedMove = moves.get(tag.slice(0, -3)) || '';
      for (const [k, v] of Object.entries(B.stats))
        if (tag.startsWith(v) && /^[+-][1-6]$/.test(tag.slice(v.length)))
          p.boosts[k] = Number(tag.slice(v.length));
    }
    return p;
  }
  function restoreField(fields) {
    const field = {};
    for (const text of fields) {
      const label = text.replace(/ (?:약 )?\d+턴$/, '');
      let known = false;
      for (const k of B.paths) {
        const options =
          k === 'weather'
            ? Object.keys(weather).filter(Boolean)
            : k === 'terrain'
              ? Object.keys(terrain).filter(Boolean)
              : k.endsWith('.spikes')
                ? [1, 2, 3]
                : k.endsWith('.toxicSpikes')
                  ? [1, 2]
                  : [true];
        const v = options.find((o) => B.fieldName(k, o) === label);
        if (v) {
          B.put(field, k, v);
          known = true;
          break;
        }
      }
      if (!known) throw Error();
    }
    return field;
  }
  function legacy(row, s) {
    if (!s || s.recent || s.left.length !== 3 || !s.foe || !s.active) return null;
    try {
      const team = s.left.map((m) => {
        const set = row.roster.find((p) => p.n === m.n);
        if (!set || !Array.isArray(set.moves) || !set.moves.length) throw Error();
        return restoreMember(m, set);
      });
      const active = team.findIndex((p) => p.species === s.active);
      const right = s.right.map((m) => restoreMember(m, null));
      const foe = right.find((p) => p.species === s.foe);
      const seen = Object.fromEntries(right.filter((p) => p !== foe).map((p) => [p.species, p]));
      if (!foe || B.dead(foe) || active < 0) return null;
      const ctx = { team, active, foe, seen, preview: s.preview, field: restoreField(s.field) };
      const out = Replacement.rank(ctx, Coach.rank);
      const f = features(out, ctx);
      // Reconstructed builds are not a suitable baseline for opponent calibration.
      if (f) f.prediction = null;
      return f;
    } catch {
      return null;
    }
  }

  function prune(row) {
    const steps = [];
    for (const s of row.steps) {
      if (s.events.some((e) => e.text === '직전 변경 취소')) {
        steps.pop();
        steps.push({ ...s, events: [] });
      } else steps.push(s);
    }
    return steps;
  }
  const classify = (row) =>
    !usable(row)
      ? 'undecided'
      : row.example || row.steps.some((s) => s.learning?.example || s.learningPrior?.example)
        ? 'example'
        : row.steps.some((s) => !Object.hasOwnProperty.call(s, 'learning'))
          ? 'legacy'
          : 'exact';
  function chosen(a, e, frame, s) {
    if (!vector(a.x) || Boolean(a.x[12]) !== frame.forced) return false;
    if (e.action === 'ownSwitch')
      return (
        frame.active !== s.active &&
        s.active === a.name &&
        a.kind === 'switch' &&
        a.x[1] === 1 &&
        e.text === '내 ' + pn(s.active) + ' 출전'
      );
    if (e.action !== 'own' || frame.forced || a.kind !== 'move' || a.x[1] !== 0 || frame.active !== s.active)
      return false;
    const text = B.describe({ kind: 'move', side: 'own', species: frame.active, value: a.name });
    return e.text === text || e.text === text + ' · 구애 고정';
  }
  function collect(row, allowLegacy = false) {
    const kind = classify(row),
      old = kind === 'legacy';
    if (kind !== 'exact' && !(allowLegacy && old)) return null;
    const steps = prune(row),
      actions = [],
      predictions = [];
    const ownUsed = new Set(),
      foeUsed = new Set();
    let prior = null,
      last = null,
      first,
      turn = -1;
    for (const s of steps) {
      if (s.turn !== turn) {
        first = undefined;
        turn = s.turn;
      }
      const events = s.events.filter((e) => e.action && e.turn === turn);
      const before = s.learningPrior || last || (old && events.length ? legacy(row, prior) : null);
      // Both sides choose before either action resolves. A missing opening
      // frame (null) must never be filled with an observation after a switch
      // or damage. Forced replacements are separate decisions after a KO.
      if (first === undefined && !before?.forced && events.length) first = before ?? null;
      for (const e of events) {
        if (!before || !['화면', '직접', '확인'].includes(e.via)) continue;
        if (e.action === 'own' || e.action === 'ownSwitch') {
          const decision = before.forced ? before : first;
          if (!decision || decision.active !== before.active) continue;
          const k = turn + (decision.forced ? '/forced/' + decision.active : '/normal');
          if (ownUsed.has(k)) continue;
          const matches = decision.actions.filter((a) => chosen(a, e, decision, s));
          if (matches.length === 1) {
            const a = matches[0];
            ownUsed.add(k);
            actions.push({
              x: a.x,
              turn,
              delay: Math.max(0, row.turns - turn),
              label: a.kind === 'switch' ? (before.forced ? '기절 후 ' : '교체 · ') + pn(a.name) : mn(a.name),
            });
          }
          continue;
        }
        if (foeUsed.has(turn) || !['foe', 'foeSwitch'].includes(e.action)) continue;
        foeUsed.add(turn);
        const d = first?.prediction;
        if (!d || first.foe !== before.foe || before.forced || d.profile !== baseline()?.profile) continue;
        const y = Number(e.action === 'foeSwitch');
        if (y) {
          if (
            !s.foe ||
            !sp(s.foe) ||
            sp(s.foe).num === sp(first.foe)?.num ||
            e.text !== '상대 ' + pn(s.foe) + ' 출전' ||
            s.right.find((m) => m.n === first.foe)?.out
          )
            continue;
        } else if (
          s.foe !== first.foe ||
          !e.text.startsWith('상대 ' + pn(first.foe) + ' ') ||
          !e.text.includes(' 사용')
        )
          continue;
        const index = y ? d.targets.findIndex((p) => sp(p.n)?.num === sp(s.foe)?.num) : -1;
        if (y && !d.partial && index < 0) continue;
        predictions.push({
          p: d.p,
          y,
          index,
          probs: d.targets.map((t) => t.p),
          partial: d.partial,
          turn,
          label: y ? pn(first.foe) + ' → ' + pn(s.foe) : e.text,
        });
      }
      const priorHP = prior?.left.find((p) => p.n === s.active)?.hp;
      const priorFoeHP = prior?.right.find((p) => p.n === s.foe)?.hp;
      prior = s;
      // Keep the last stable observation if the HUD briefly vanishes.
      const sameHP = s.left.find((p) => p.n === s.active)?.hp === priorHP;
      const sameFoe = s.right.find((p) => p.n === s.foe)?.hp === priorFoeHP;
      last =
        s.learning ||
        (s.recent && !events.length && s.foe === last?.foe && s.active === last?.active && sameHP && sameFoe
          ? last
          : null);
    }
    if (!actions.length) return null;
    return { legacy: old, reward: row.result === 'win' ? 1 : -1, actions, predictions };
  }
  function numeric(game, accepted, excludedMoves = []) {
    return {
      reward: game.reward,
      legacy: game.legacy,
      actions: game.actions.map(({ x, delay }) => ({ x, delay })),
      predictions: game.predictions
        .filter((p, i) => (p.y ? accepted.includes(i) : !excludedMoves.includes(i)))
        .map(({ p, y, index, probs, partial }) => ({ p, y, index, probs, partial })),
    };
  }
  return Object.freeze({ capture, classify, collect, numeric, usable });
})();
