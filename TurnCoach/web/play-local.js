/* Offline battles for training and team preview, each in its own worker. */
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
    if (!Array.isArray(party) || ![3, 6].includes(party.length))
      throw Error('내 파티 학습에는 포켓몬을 세 마리 또는 여섯 마리 등록하세요.');
    return validatedSets(party);
  }
  function validatedSets(party) {
    const numbers = new Set(),
      items = new Set();
    return party.map((p, i) => {
      if (p?.battleBase) p = { ...p, ...p.battleBase };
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
      const { moves, nature, points = {} } = p;
      const item = p.baseItem ?? p.item ?? '',
        ability = p.baseAbility ?? p.ability;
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
        Object.entries(points).some(([k, v]) => !stats.has(k) || !Number.isInteger(v) || v < 0 || v > 32) ||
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

  const rosterKey = (sets) =>
    sets
      .map((s) => species.get(s.species).num)
      .sort((a, b) => a - b)
      .join('/');
  let expanded;
  function pool() {
    if (!expanded) {
      const extra = g.TURN_TRAINING_POOL;
      if (
        !Array.isArray(extra) ||
        extra.length !== 240 ||
        extra.some((t, i) => t.id !== 'T' + String(i + 1).padStart(3, '0'))
      )
        throw Error('확장 파티 240팀을 불러오지 못했습니다.');
      expanded = teams.concat(extra);
    }
    return expanded;
  }

  // Reconstruct the same cycle from a checkpoint, without persisting 262 rosters.
  // Every 131 self-play games cover both halves once. In the next 131 games
  // rotate the opposing half by one to avoid repeating the pairs in reverse.
  function matchup({ seed, position = 0, wide = false, party = null }) {
    if (!Number.isSafeInteger(seed) || !Number.isSafeInteger(position) || position < 0)
      throw Error('학습 순서를 확인하세요.');
    const own = party === null ? null : { id: 'own', sets: checkParty(party) };
    if (wide !== true) {
      const select = random('md-' + seed);
      const i = Math.floor(select() * teams.length);
      const t = own || teams[i];
      const j = own ? i : (i + 1 + Math.floor(select() * (teams.length - 1))) % teams.length;
      return [t, teams[j]];
    }
    const ownKey = own && rosterKey(own.sets);
    const order = pool().filter((t) => !ownKey || rosterKey(t.sets) !== ownKey);
    const n = order.length;
    const rng = random('wide-' + (seed - position) + '-' + Math.floor(position / n));
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const i = position % n;
    if (own) return [own, order[i]];
    const half = n / 2;
    return [order[i], order[i < half ? i + half : (i - half + 1) % half]];
  }

  function player(team, opponent, salt, name, policy, forecast, baseline, forcedPick) {
    // The shared six-slot preview averages matchup scores over six entries.
    // Repeating each public species twice gives all three equal weight.
    // The actual simulator and the forecast still see exactly three Pokémon.
    let visible = opponent;
    const n = opponent.sets.length;
    if (n === 3) visible = { sets: opponent.sets.concat(opponent.sets) };
    else if (n < 6) {
      // Only the built-in preview scorer needs six slots. Rotate the extra
      // weights over the registered members, independently of the chosen trio.
      const start = Math.floor(random(salt + 'padding')() * n);
      const sets = opponent.sets.slice();
      for (let i = 0; i < 6 - n; i++) sets.push(sets[(start + i) % n]);
      visible = { sets };
    }
    return {
      opts: { name, team: team.sets.map(toSet) },
      pick: forcedPick || (team.sets.length === 3 ? '123' : preview(team, visible, random(salt + name), 'match')),
      rng: random(salt + 'choice' + name),
      // Only species on team preview and publicly observed opponents enter the policy.
      preview: opponent.sets.map((s) => s.species),
      seen: Object.create(null),
      history: [],
      fallback: 0,
      policy,
      forecast,
      baseline,
    };
  }

  // See only protocol announcements. In a |split| pair, skip the private
  // first line. A public item reveal does not itself imply a Choice lock.
  const itemNames = new Map(CHAMPIONS_DATA.items.map((p) => [toID(p.name), p.name]));
  const moveNames = new Map(CHAMPIONS_DATA.moves.map((p) => [toID(p.name), p.name]));
  const publicId = (name) => name.replace(/^(p[12])[a-z]: /, '$1: ');
  function observeEvents(battle, events) {
    while (events.cursor < battle.log.length) {
      const [, tag, who, id, ...sources] = battle.log[events.cursor++].split('|');
      if (tag === 'split') {
        events.cursor++;
        continue;
      }
      if (tag === '-fieldstart' || tag === '-fieldend') {
        if (who === 'move: Magic Room') events.magicRoom = tag === '-fieldstart';
        continue;
      }
      if (!/^p[12][a-z]?: /.test(who || '')) continue;
      // A helmet belongs to the holder in [of], not the recipient of
      // recoil. Ignore consumed items even if an effect appears later.
      const activation = ['-activate', '-block', 'cant'].includes(tag) && id?.startsWith('item: ');
      const passive =
        ['-heal', '-damage'].includes(tag) && sources.find((s) => s.startsWith('[from] item: '));
      if (activation || passive) {
        const item = itemNames.get(
          toID(activation ? id.slice('item: '.length) : passive.slice('[from] item: '.length)),
        );
        const holder = publicId((passive && sources.find((s) => s.startsWith('[of] '))?.slice(5)) || who);
        const state = events.known.get(holder) || { item: '' };
        if (item && !state.itemConsumed && !sources.includes('[consumed]')) {
          const changed = state.item && state.item !== item;
          state.item = item;
          Coach.observeItem(state, changed ? 'acquired' : 'revealed');
          events.known.set(holder, state);
        }
        continue;
      }
      const identity = publicId(who);
      const p = events.known.get(identity) || { item: '' };
      events.known.set(identity, p);
      if (tag === 'switch' || tag === 'drag' || tag === 'replace' || tag === 'faint') {
        delete p.choiceMove;
        delete p.choiceHint;
        delete p.abilityState;
        p.species = id?.split(',')[0];
      } else if (tag === 'detailschange') {
        p.species = id?.split(',')[0];
      } else if (tag === '-enditem') {
        p.item = 'none';
        p.itemState = sources.some((s) => s.includes('Knock Off')) ? 'removed' : 'used';
        p.itemConsumed = true;
        Coach.observeItem(p, p.itemState);
      } else if (tag === '-item') {
        // Frisk reveals a previously held item. Trick or other acquisitions
        // must not pin a move used before the item came into play.
        const item = itemNames.get(toID(id));
        if (!item) continue;
        const reveal =
          !p.itemConsumed &&
          (!p.item || p.item === item) &&
          (!sources.length || sources.some((s) => s.includes('Frisk')));
        p.item = item;
        delete p.itemConsumed;
        delete p.itemState;
        Coach.observeItem(p, reveal ? 'revealed' : 'acquired');
      } else if (tag === 'move' && !sources.some((s) => s.startsWith('[from]'))) {
        const move = moveNames.get(toID(id));
        if (move && move !== 'Struggle') Coach.observeMove(p, move, { isMagicRoom: events.magicRoom });
      } else if (tag === '-endability' || (tag === '-start' && id === 'Gastro Acid')) {
        p.abilityState = 'suppressed';
      } else if (tag === '-ability' || (tag === '-end' && id === 'Gastro Acid')) {
        delete p.abilityState;
      }
    }
  }

  function decide(side, actor, epsilon, events) {
    const other = side.foe.active[0],
      foe = mon(other, false);
    const known = events.known.get(publicId(other.toString()));
    if (known) {
      for (const k of ['item', 'itemState', 'itemConsumed', 'abilityState', 'choiceMove'])
        if (known[k]) foe[k] = known[k];
    }
    for (const k of Object.keys(actor.seen)) if (F.num(k) === F.num(foe.species)) delete actor.seen[k];
    const seen = { ...actor.seen };
    actor.seen[foe.species] = { ...foe, boosts: {} };
    delete actor.seen[foe.species].abilityState;
    delete actor.seen[foe.species].choiceMove;
    if (!side.requestState) return {};
    const ctx = { ...observation(side), foe, seen, preview: actor.preview };
    ctx.team.forEach((p, j) => {
      const actual = side.pokemon[j];
      if (!actual.item && actual.set.item) p.itemConsumed = true;
      if (actual.volatiles.gastroacid) p.abilityState = 'suppressed';
      if (actual.volatiles.unburden) p.abilityOn = true;
      if (actual.volatiles.flashfire) p.fireBoost = true;
      if (!actual.hp || actual.fainted) p.fainted = true;
      const lock = actual.volatiles.choicelock?.move;
      if (lock && Coach.choiceItem(p) && !p.fainted) {
        const move = p.moves.find((m) => toID(m) === lock);
        if (move) p.choiceMove = move;
      }
    });
    const forced = Coach.fainted(ctx.team[ctx.active]);
    const ranked = forced ? null : Coach.rank(ctx);
    const base = forced
      ? Replacement.rank(ctx, (match) => TurnRL.apply(Coach.rank(match), match, actor.policy, 100))
      : TurnRL.apply(ranked, ctx, actor.policy, 100);
    let actions = base.actions,
      prediction;
    if (!forced && side.requestState === 'move' && side.foe.requestState === 'move') {
      const f = F.extract(ranked, ctx);
      if (f && actor.forecast) {
        const updated = F.adjust(base, F.prepare(base, ctx, f, actor.forecast), actor.forecast.theta);
        actions = updated.actions;
        // Calibrate on the unmodified forecast, even while acting on a calibrated copy.
        prediction =
          actor.forecast === actor.baseline ? updated.forecast : F.probabilities(f, actor.baseline);
      } else if (f) {
        // Keep prediction metrics comparable when the action correction is off.
        prediction = F.probabilities(f, actor.baseline);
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
      options.length > 1 && epsilon && actor.rng() < epsilon ? Math.floor(actor.rng() * options.length) : 0;
    return { choice: options[index], prediction };
  }

  function submit(side, actor, choice) {
    if (!side.requestState) return;
    if (choice && side.choose(choice.command)) {
      // A double knockout can be resolved by the preview score. The
      // hypothetical foe is not an observation and cannot become a target.
      if (choice.x) actor.history.push({ x: choice.x });
    } else {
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
    baseline = TURN_FORECAST,
    party = null,
    position = 0,
    wide = false,
    epsilon = 0.12,
  }) {
    if (!Number.isSafeInteger(seed) || !Number.isFinite(epsilon) || epsilon < 0 || epsilon > 1)
      throw Error('시드 또는 탐색률을 확인하세요.');
    const [t, o] = matchup({ seed, position, wide, party });
    return simulate(t, o, { seed, policy, otherPolicy, forecast, otherForecast, baseline, epsilon });
  }

  // One explicit preview matchup. No random training-pool draw, feedback,
  // policy update or persistent state. Even three-member teams can change lead.
  function previewGame({ party, opponent, pick, seed, policy, forecast }) {
    if (!Array.isArray(party) || party.length < 3 || party.length > 6)
      throw Error('내 파티에 포켓몬을 3~6마리 등록하세요.');
    if (!Array.isArray(opponent) || opponent.length !== 6)
      throw Error('상대 여섯 마리를 확인하세요.');
    if (!Number.isSafeInteger(seed) || !Array.isArray(pick) || pick.length !== 3 ||
        new Set(pick).size !== 3 || pick.some(i => !Number.isInteger(i) || i < 0 || i >= party.length))
      throw Error('모의대전 선출을 확인하세요.');
    const t = { id: 'own', sets: validatedSets(party) };
    const o = { id: 'opponent', sets: validatedSets(opponent) };
    return simulate(t, o, {
      seed, policy, otherPolicy: policy, forecast, otherForecast: forecast, baseline: forecast,
      epsilon: 0, forcedPick: pick.map(i => i + 1).join(''),
    });
  }

  function simulate(t, o, { seed, policy, otherPolicy, forecast, otherForecast, baseline, epsilon, forcedPick }) {
    const salt = [t.id, o.id, seed].join('-');
    const rng = random(salt + 'field');
    const players = [
      player(t, o, salt, 'A', policy, forecast, baseline, forcedPick),
      player(o, t, salt, 'B', otherPolicy, otherForecast, baseline),
    ];
    const predictions = [],
      events = { cursor: 0, known: new Map(), magicRoom: false };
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
        observeEvents(b, events);
        const pending = b.sides.map((s, i) => decide(s, players[i], epsilon, events));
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
  g.LocalPlay = Object.freeze({ game, checkParty, matchup, previewGame });
})(self);
