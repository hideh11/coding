/* Offline self-play for training only. Runs inside the dedicated worker. */
(function (g) {
  'use strict';
  const { Battle, Dex, toID, teams, random, preview, toSet, observation, mon } = g.LocalPS;
  const formatid = 'gen9championsbssregmd';
  const F = g.TurnForecast;
  const species = new Map(CHAMPIONS_DATA.species.map((s) => [s.name, s]));
  const natures = new Set(CHAMPIONS_DATA.natures.map((n) => n.name));
  const stats = new Set(['hp', 'atk', 'def', 'spa', 'spd', 'spe']);

  // Strip the editor's transient state, notably current HP, boosts and selections.
  function checkParty(party) {
    if (!Array.isArray(party) || party.length !== 6)
      throw Error('내 파티 학습에는 포켓몬 여섯 마리가 필요합니다.');
    const numbers = new Set(),
      items = new Set();
    return party.map((p, i) => {
      function fail(why) {
        throw Error(i + 1 + '번 포켓몬 · ' + why);
      }
      const entry = species.get(p?.species);
      if (!entry?.regulationEligible) fail('M-D 등록 가능 여부를 확인하세요.');
      const form = Dex.mod('champions').species.get(entry.name);
      if (!form.exists || entry.mega || form.battleOnly)
        fail('대전 시작 시의 폼으로 등록하세요. 메가진화는 기본 폼에 메가스톤을 지니게 하세요.');
      if (numbers.has(entry.num)) fail('같은 도감 번호를 중복 등록할 수 없습니다.');
      numbers.add(entry.num);
      const { moves, item = '', ability, nature, points = {} } = p;
      if (
        !Array.isArray(moves) ||
        !moves.length ||
        moves.length > 4 ||
        moves.length !== new Set(moves).size ||
        moves.some((m) => !entry.moves.includes(m))
      )
        fail('습득 가능한 서로 다른 기술을 1~4개 등록하세요.');
      if (typeof item !== 'string' || (item && items.has(item))) fail('도구 중복을 확인하세요.');
      if (item) items.add(item);
      if (!entry.abilities.includes(ability) || !natures.has(nature)) fail('특성과 성격을 확인하세요.');
      if (
        !points ||
        typeof points !== 'object' ||
        Array.isArray(points) ||
        Object.entries(points).some(
          ([k, v]) => !stats.has(k) || !Number.isInteger(v) || v < 0 || v > 32,
        ) ||
        Object.values(points).reduce((a, b) => a + b, 0) > 66
      )
        fail('능력 포인트는 각 0~32, 합계 66 이하여야 합니다.');
      const set = {
        species: entry.name,
        moves: moves.slice(),
        item,
        ability,
        nature,
        points: { ...points },
      };
      const validation = BattleEngine.validatePokemon(set);
      if (!validation.valid) fail(validation.errors[0] || '도구와 능력치를 확인하세요.');
      return set;
    });
  }

  function player(team, opponent, salt, name, policy, forecast) {
    return {
      opts: { name, team: team.sets.map(toSet) },
      pick: preview(team, opponent, random(salt + name), 'match'),
      rng: random(salt + 'choice' + name),
      // Only species on team preview and publicly observed opponents enter the policy.
      preview: opponent.sets.map((s) => s.species),
      seen: Object.create(null),
      history: [],
      fallback: 0,
      policy,
      forecast,
    };
  }

  function decide(side, actor, epsilon) {
    const foe = mon(side.foe.active[0], false);
    for (const k of Object.keys(actor.seen)) if (F.num(k) === F.num(foe.species)) delete actor.seen[k];
    const seen = { ...actor.seen };
    actor.seen[foe.species] = { ...foe, boosts: {} };
    if (!side.requestState) return {};
    const ctx = { ...observation(side), seen, preview: actor.preview };
    const ranked = Coach.rank(ctx);
    const base = TurnRL.apply(ranked, ctx, actor.policy, 100);
    let actions = base.actions,
      prediction;
    if (side.requestState === 'move' && side.foe.requestState === 'move') {
      const f = F.extract(ranked, ctx);
      if (f && actor.forecast) {
        const updated = F.adjust(base, F.prepare(base, ctx, f, actor.forecast), actor.forecast.theta);
        actions = updated.actions;
        // Calibrate on the unmodified forecast, even while acting on a calibrated copy.
        prediction =
          actor.forecast === TURN_FORECAST ? updated.forecast : F.probabilities(f, TURN_FORECAST);
      } else if (f) {
        // Keep prediction metrics comparable when the action correction is off.
        prediction = F.probabilities(f, TURN_FORECAST);
      }
    }
    const req = side.activeRequest.active?.[0];
    const options = [];
    for (const a of actions) {
      const sw = a.kind === 'switch';
      if (sw && (!side.pokemon[a.index]?.hp || req?.trapped)) continue;
      if (!sw && side.requestState !== 'move') continue;
      const pos = sw
        ? a.index
        : req?.moves.findIndex((m) => m.id === toID(a.name) && !m.disabled && m.pp !== 0);
      if (pos === undefined || pos < 0) continue;
      const command = (sw ? 'switch ' : 'move ') + (pos + 1) + (!sw && req?.canMegaEvo ? ' mega' : '');
      options.push({ command, x: a.rlFeatures });
    }
    const index =
      options.length > 1 && epsilon && actor.rng() < epsilon
        ? Math.floor(actor.rng() * options.length)
        : 0;
    return { choice: options[index], prediction };
  }

  function submit(side, actor, choice) {
    if (!side.requestState) return;
    if (choice && side.choose(choice.command)) actor.history.push({ x: choice.x });
    else {
      // An action forced by the engine (e.g. Struggle) has no policy target.
      actor.fallback++;
      side.clearChoice();
      side.autoChoose();
      if (!side.isChoiceDone()) throw Error('자동 행동을 결정할 수 없습니다.');
    }
  }

  // The opponent's pending command is inspected only AFTER both choices are fixed.
  function label(predictions, prediction, other) {
    if (!prediction?.complete || !other || !['move', 'switch'].includes(other.choice)) return;
    const { p, targets } = prediction;
    const y = Number(other.choice === 'switch');
    // Illusion can leave a public roster inconsistent with the actual bench.
    // No target distribution can be calibrated on an apparent impossibility.
    if (y && !targets.length) return;
    const targetNum = y && F.num(mon(other.target, false).species);
    const index = y ? targets.findIndex((t) => F.num(t.species) === targetNum) : -1;
    predictions.push({ p, y, probs: targets.map((t) => t.prob), index });
  }

  function game({
    seed,
    policy = SP_DATA.model,
    otherPolicy = policy,
    forecast = TURN_FORECAST,
    otherForecast = forecast,
    party = null,
    epsilon = 0.12,
  }) {
    if (!Number.isSafeInteger(seed) || !Number.isFinite(epsilon) || epsilon < 0 || epsilon > 1)
      throw Error('시드 또는 탐색률을 확인하세요.');
    const select = random('md-' + seed);
    const i = Math.floor(select() * teams.length);
    const t = party === null ? teams[i] : { id: 'own', sets: checkParty(party) };
    const o =
      party === null
        ? teams[(i + 1 + Math.floor(select() * (teams.length - 1))) % teams.length]
        : teams[i];
    const salt = [t.id, o.id, seed].join('-');
    const rng = random(salt + 'field');
    const players = [
      player(t, o, salt, 'A', policy, forecast),
      player(o, t, salt, 'B', otherPolicy, otherForecast),
    ];
    const predictions = [];
    const b = new Battle({
      formatid,
      seed: Array.from({ length: 4 }, () => Math.floor(rng() * 65536)),
      send() {},
    });
    try {
      b.setPlayer('p1', players[0].opts);
      b.setPlayer('p2', players[1].opts);
      if (b.requestState !== 'teampreview' || b.p1.activeRequest.maxChosenTeamSize !== 3)
        throw Error('싱글 M-D 선출 규칙을 확인하세요.');
      b.makeChoices(...players.map((p) => 'team ' + p.pick));
      let steps = 0;
      while (!b.ended && b.turn <= 60 && steps++ < 140) {
        const pending = b.sides.map((s, i) => decide(s, players[i], epsilon));
        b.sides.forEach((s, i) => submit(s, players[i], pending[i].choice));
        if (!b.allChoicesDone()) throw Error('양측 행동이 확정되지 않았습니다.');
        pending.forEach((a, i) => label(predictions, a.prediction, b.sides[1 - i].choice.actions[0]));
        b.commitChoices();
      }
      const reward = b.winner === 'A' ? 1 : b.winner === 'B' ? -1 : 0;
      return {
        t: t.id,
        o: o.id,
        pick: players[0].pick,
        opick: players[1].pick,
        outcome: reward > 0 ? 'W' : reward < 0 ? 'L' : 'D',
        turns: b.turn,
        cap: Number(!b.ended),
        fallback: players[0].fallback + players[1].fallback,
        sides: players.map(({ history, fallback }, i) => ({
          history,
          fallback,
          reward: i && reward ? -reward : reward,
        })),
        predictions,
      };
    } finally {
      b.destroy();
    }
  }
  g.LocalPlay = Object.freeze({ game, checkParty });
})(self);
