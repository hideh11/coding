/* TurnCoach. The simulator is the single source of damage rolls and speed.
 * Unseen sets, action ordering and preferences are estimates, not game state. */
(function (g) {
  'use strict';
  const B = g.BattleEngine,
    data = g.CHAMPIONS_DATA;
  const byName = (list) => new Map(list.map((x) => [x.name, x]));
  const species = byName(data.species),
    moves = byName(data.moves);
  const items = byName(data.items),
    abilities = byName(data.abilities),
    natures = byName(data.natures);
  const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
  const percent = (x) => Math.round(x * 100) + '%';
  const span = (r) => r.minPercent + '~' + r.maxPercent + '%';
  const blocked = new Set([
    'Counter',
    'Mirror Coat',
    'Metal Burst',
    'Comeuppance',
    'Spit Up',
    'Guillotine',
    'Fissure',
    'Sheer Cold',
    'Horn Drill',
    'Upper Hand',
    'Last Resort',
    'Dream Eater',
    'Focus Punch',
    'Fling',
  ]);
  const selfKO = new Set(['Explosion', 'Self-Destruct', 'Misty Explosion', 'Final Gambit']);
  const heal = new Set([
    'Recover',
    'Soft-Boiled',
    'Milk Drink',
    'Morning Sun',
    'Synthesis',
    'Moonlight',
    'Slack Off',
    'Roost',
  ]);
  const protect = new Set(['Protect', 'Detect', "King's Shield", 'Spiky Shield', 'Baneful Bunker']);
  const pivot = new Set(['U-turn', 'Flip Turn', 'Volt Switch']);
  const noAction = (threat) => ({ actions: [], threat });
  const fainted = (p) => !!p.fainted || p.hpPercent === 0 || p.currentHP === 0 || p.status === 'fnt';
  const spent = (p) => p.itemState === 'used' || p.itemState === 'removed' || p.itemConsumed || p.itemLost;
  const noAbility = (p) => p.abilityState === 'suppressed';
  function effective(p) {
    if (!spent(p) && !noAbility(p) && p.item !== 'none') return p;
    return {
      ...p,
      ...(spent(p) || p.item === 'none' ? { item: '' } : {}),
      ...(noAbility(p) ? { ability: '', abilityOn: false, fireBoost: false } : {}),
    };
  }
  function itemOn(p, field = {}) {
    return (
      !!p?.item &&
      p.item !== 'none' &&
      !spent(p) &&
      !field.isMagicRoom &&
      (noAbility(p) || p.ability !== 'Klutz')
    );
  }
  const choices = new Map([
    ['Choice Band', '공격'],
    ['Choice Specs', '특공'],
    ['Choice Scarf', '스피드'],
  ]);
  const choiceItem = (p) => (p && !spent(p) && choices.has(p.item) ? p.item : '');
  // A manual lock may be unrelated to the item (e.g. Encore). Choice locks
  // remain dormant during Magic Room or Klutz, and end on item loss/switch.
  const choiceLock = (p, field) => (choiceItem(p) && itemOn(p, field) ? p.choiceMove || '' : '');
  const lockedMove = (p, field = {}) => p?.lockedMove || choiceLock(p, field);
  function canUseMove(p, name, field = {}) {
    const m = moves.get(name);
    if (!p || !m || fainted(p) || p.disabledMoves?.includes(name)) return false;
    if (p.lockedMove && p.lockedMove !== name) return false;
    const fixed = choiceLock(p, field);
    if (fixed && fixed !== name) return false;
    return m.category !== 'Status' || (!p.taunted && !(p.item === 'Assault Vest' && itemOn(p, field)));
  }
  // Only call for an observed move. Rendering a prediction must never lock a move.
  function observeMove(p, name, field = {}) {
    if (
      !p ||
      fainted(p) ||
      !moves.has(name) ||
      !species.get(p.species)?.moves.includes(name) ||
      field.isMagicRoom ||
      (p.ability === 'Klutz' && !noAbility(p))
    )
      return choiceLock(p, field);
    if (choiceItem(p)) {
      if (!p.choiceMove) p.choiceMove = name;
      delete p.choiceHint;
    } else if (!p.item && !spent(p)) {
      // An unrevealed opposing item is not evidence of a lock. Retain only
      // an unambiguous history for a subsequent, explicit item reveal.
      if (p.choiceHint === undefined) p.choiceHint = name;
      else if (p.choiceHint !== name) p.choiceHint = null;
    }
    return choiceLock(p, field);
  }
  function observeItem(p, event = 'revealed') {
    if (!p) return '';
    if (event !== 'revealed' || !choiceItem(p) || fainted(p)) delete p.choiceMove;
    else if (!p.choiceMove && p.choiceHint && moves.has(p.choiceHint)) p.choiceMove = p.choiceHint;
    delete p.choiceHint;
    return p.choiceMove || '';
  }
  function restrictions(p, field = {}) {
    if (!p || fainted(p)) return [];
    const out = [],
      label = items.get(p.item)?.ko || p.item,
      fixed = lockedMove(p, field);
    if (p.item && p.item !== 'none' && !spent(p)) {
      if (!itemOn(p, field))
        out.push(label + ' · ' + (field.isMagicRoom ? '매직룸' : '서투름') + '으로 효과 정지');
      else if (choiceItem(p))
        out.push(
          label +
            ' · ' +
            choices.get(p.item) +
            ' 1.5배 · ' +
            (p.choiceMove
              ? (moves.get(p.choiceMove)?.ko || p.choiceMove) + ' 고정'
              : '처음 사용한 기술에 고정'),
        );
      else if (p.item === 'Assault Vest') out.push('돌격조끼 · 특방 1.5배 · 변화기 선택 불가');
    }
    if (p.lockedMove && p.lockedMove !== choiceLock(p, field))
      out.push((moves.get(p.lockedMove)?.ko || p.lockedMove) + ' 고정');
    if (p.taunted) out.push('도발 · 변화기 선택 불가');
    if (fixed && !canUseMove(p, fixed, field)) out.push('고정된 기술을 사용할 수 없습니다.');
    return out;
  }
  function trapped(p, by, field = {}) {
    if (fainted(p)) return false;
    if (B.getDefensiveTypes(p).includes('Ghost') || (p.item === 'Shed Shell' && itemOn(p, field)))
      return false;
    if (p.trapped) return true;
    if (noAbility(by)) return false;
    const ability =
      by.ability ||
      (species.get(by.species)?.abilities.length === 1 ? species.get(by.species).abilities[0] : '');
    return (
      (ability === 'Shadow Tag' && (noAbility(p) || p.ability !== 'Shadow Tag')) ||
      (ability === 'Magnet Pull' && B.getDefensiveTypes(p).includes('Steel')) ||
      (ability === 'Arena Trap' && B.priorityContext(effective(p), field).grounded)
    );
  }
  const usable = (p) => p && species.has(p.species) && p.selected === true;
  const validHP = (p) =>
    (Number.isFinite(p.hpPercent) && p.hpPercent > 0 && p.hpPercent <= 100) ||
    (Number.isInteger(p.currentHP) && p.currentHP > 0);
  const moveList = (p) =>
    [
      ...new Set((p.moves || []).filter((x) => moves.has(x) && species.get(p.species).moves.includes(x))),
    ].slice(0, 4);

  // Logistic feedback on bounded, contextual features. A preference can change
  // a close ranking but cannot create actions the rules filtered out.
  const dimensions = 9;
  function weights(model) {
    return Array.from({ length: dimensions }, (_, i) => {
      const w = model?.version === 1 ? model.weights?.[i] : 0;
      return Number.isFinite(w) ? clamp(w, -2, 2) : 0;
    });
  }
  function dot(w, x) {
    return w.reduce((s, v, i) => s + v * x[i], 0);
  }
  function learn(model, action, good) {
    const x = action?.features;
    if (
      typeof good !== 'boolean' ||
      !Array.isArray(x) ||
      x.length !== dimensions ||
      !x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
    )
      return model;
    const w = weights(model),
      count = model?.version === 1 && Number.isSafeInteger(model.count) ? clamp(model.count, 0, 1e8) : 0;
    const predicted = 1 / (1 + Math.exp(-dot(w, x)));
    const rate = 0.42 / Math.sqrt(1 + count / 160);
    return {
      version: 1,
      count: count + 1,
      weights: w.map((v, i) => clamp(v + rate * ((Number(good) - predicted) * x[i] - 0.025 * v), -2, 2)),
    };
  }

  // Fallback for species not represented in the previous regulation.
  function plausibleMoves(s) {
    const best = new Map();
    for (const name of s.moves) {
      const m = moves.get(name);
      if (
        !m ||
        m.category === 'Status' ||
        !m.basePower ||
        m.flags?.charge ||
        m.flags?.recharge ||
        selfKO.has(name) ||
        blocked.has(name) ||
        ['First Impression', 'Fake Out', 'Snore'].includes(name)
      )
        continue;
      const hits = Array.isArray(m.multihit) ? 3 : m.multihit || 1;
      const power =
        Math.min(m.basePower * hits, 130) *
        (m.accuracy === true ? 1 : m.accuracy / 100) *
        s.baseStats[m.category === 'Physical' ? 'atk' : 'spa'] *
        (s.types.includes(m.type) ? 1.6 : 1);
      if (power > (best.get(m.type)?.power || 0)) best.set(m.type, { name, power });
    }
    return [...best.values()]
      .sort((a, b) => b.power - a.power)
      .slice(0, 4)
      .map((x) => [x.name, x.power]);
  }

  // Stone usage is a prior for the build, never evidence that evolution occurred.
  // M-D singles, 2026-12-27. Sources, limitations and fallback in docs/prior.md.
  const stoneRate = {
    Salamence: 0.964, Gengar: 0.847, Metagross: 0.961, Gyarados: 0.413,
    Baxcalibur: 0.387, Blaziken: 0.659, Swampert: 0.446, Clefable: 0.837,
    Staraptor: 0.884, Golisopod: 0.985, Dragonite: 0.269,
  };
  const menceMoves = [
    ['Earthquake', 0.791], ['Dragon Dance', 0.763], ['Double-Edge', 0.752],
    ['Roost', 0.431], ['Fire Blast', 0.313], ['Draco Meteor', 0.258],
    ['Thrash', 0.128], ['Flamethrower', 0.118], ['Temper Flare', 0.088], ['Substitute', 0.082],
  ];
  const forms = new Map();
  for (const i of items.values()) {
    for (const [base, to] of Object.entries(i.megaStone || {})) {
      const target = species.get(to);
      if (!target?.regulationEligible || !target.mega || target.num !== species.get(base)?.num ||
          target.requiredItem !== i.name) continue;
      if (!forms.has(base)) forms.set(base, new Set());
      forms.get(base).add(to);
    }
  }
  function usage(name) {
    const rows = [];
    let total = 0;
    for (const form of [name, ...(forms.get(name) || [])]) {
      const prior = g.TURN_PRIOR?.[form === 'Aegislash-Blade' ? 'Aegislash-Shield' : form];
      if (!(prior?.count > 0)) continue;
      rows.push({ name: form, prior, share: prior.count });
      total += prior.count;
    }
    for (const row of rows) {
      row.share = rows.length === 2 && rows[0].name === name && stoneRate[name] != null
        ? row.name === name ? 1 - stoneRate[name] : stoneRate[name]
        : row.share / total;
    }
    return rows.sort((a, b) => b.share - a.share);
  }

  function opponent(input, field = {}, seen = {}) {
    const base = species.get(input.species);
    const options = usage(base.name);
    const lead = options[0];
    const otherMega = Object.values(seen || {}).some((p) => {
      const other = species.get(p?.species);
      return other?.mega && other.num !== base.num;
    });
    const forced = items.get(input.item)?.megaStone?.[base.name];
    const knownMoves = moveList(input);
    const observed = input.lastUsed?.name;
    const unconstrained = !input.item && !spent(input) && !noAbility(input) &&
      !knownMoves.length && !input.lockedMove && !otherMega;
    // Only project a specific transformation if the evidence strongly favours it.
    // An observed out-of-profile attack takes precedence over a projected build.
    const revealed = !input.item && !spent(input) && input.ability && !noAbility(input) &&
      !base.abilities.includes(input.ability) && [...(forms.get(base.name) || [])]
        .find((n) => species.get(n).abilities.includes(input.ability));
    const project = unconstrained && lead?.share >= 0.8 && lead.name !== base.name &&
      (!observed || lead.prior.moves.some(([n]) => n === observed) ||
        (lead.name === 'Salamence-Mega' && menceMoves.some(([n]) => n === observed)));
    // The shared name can outlast the icon. Only project a specialty
    // from a revealed move when it is strongly supported by that form
    // and absent from the other observed profiles for this species.
    const zProfile = base.name === 'Garchomp' && unconstrained && observed &&
      moves.get(observed)?.category === 'Special' &&
      options.find((x) => x.name === 'Garchomp-Mega-Z' &&
        x.prior.moves.some(([n, rate]) => n === observed && rate >= 0.3)) &&
      !options.some((x) => x.name !== 'Garchomp-Mega-Z' &&
        x.prior.moves.some(([n, rate]) => n === observed && rate >= 0.2));
    // A fit is bound to its actual observed form. Never carry a speed or
    // bulk estimate across a speculative mega evolution.
    const live = input.liveFit?.species === base.name ? input.liveFit : null;
    const chosen = revealed || (!spent(input) && !otherMega && forced
      ? forced : live ? base.name : zProfile ? 'Garchomp-Mega-Z' : project ? lead.name : base.name);
    const build = species.get(chosen) || base;
    // A pre-evolution ability (e.g. Intimidate) is compatible with holding
    // the stone. Retain the observed form and ability in that case.
    const s = input.ability && !build.abilities.includes(input.ability) ? base : build;
    const prior = options.find((x) => x.name === build.name)?.prior;
    const inferredMega = build !== base;
    const recent = build.name === 'Salamence-Mega';
    const ability = noAbility(input) ? '' : input.ability || prior?.ability || s.abilities[0];
    const item = spent(input)
      ? ''
      : s.requiredItem || (input.item === 'none' ? '' : input.item || prior?.item || '');
    const fixed = lockedMove(input, field);
    const known = fixed && s.moves.includes(fixed) && moves.has(fixed) ? [fixed] : knownMoves;
    let opts = known.map((name) => [name, 1]),
      source = '입력';
    if (!opts.length) {
      opts = (recent ? menceMoves : prior?.moves || [])
        .filter(
          ([name, rate]) =>
            rate >= (prior?.count < 100 ? 0.1 : 0.05) &&
            s.moves.includes(name) &&
            moves.has(name) &&
            moves.get(name).category !== 'Status' &&
            (build.name !== 'Garchomp-Mega-Z' || moves.get(name).category === 'Special') &&
            !blocked.has(name) &&
            !['Fake Out', 'First Impression', 'Snore'].includes(name),
        )
        .slice(0, 4);
      source = recent ? 'M-D 추정' : 'M-C 추정';
      if (!opts.length) {
        opts = plausibleMoves(s);
        source = '습득기 추정';
      }
    }
    if (!known.length && observed && s.moves.includes(observed) && moves.has(observed) &&
        moves.get(observed).category !== 'Status' && !blocked.has(observed)) {
      opts = [[observed, 1], ...opts.filter(([n]) => n !== observed)].slice(0, 4);
      source = '관측 포함';
    }
    if (!known.length && input.observedMoves?.length) {
      const used = [...new Set(input.observedMoves)].filter(n => s.moves.includes(n) && moves.has(n));
      const hits = used.filter(n => moves.get(n).category !== 'Status' && !blocked.has(n));
      opts = [...hits.map(n=>[n,1]), ...opts.filter(([n])=>!used.includes(n)).slice(0,Math.max(0,4-used.length))];
      if (used.length) source = '관측 포함';
    }
    // Never infer an item lock from the usage prior. Only the player's
    // observations can establish which move the opponent already used.
    opts = opts.filter(([name]) => canUseMove(input, name, field));
    const foe = {
      ...input,
      species: s.name,
      ability,
      item,
      moves: opts.map((x) => x[0]),
      nature: input.nature || prior?.nature || 'Serious',
      points: input.points || input.evs || prior?.points || {},
    };
    const applied = live?.best && s.name === live.species;
    delete foe.liveFit;
    delete foe.observedMoves;
    if (applied) {
      if (!input.points && !input.evs) foe.points = live.best.points;
      if (!input.nature) foe.nature = live.best.nature;
      if (!input.item && !spent(input) && !s.requiredItem) foe.item = live.best.item === 'none' ? '' : live.best.item;
    }
    const inferred = inferredMega ? [(build.ko || build.name) + (s === base ? ' 기술군' : '')] : [];
    if (!input.ability && !noAbility(input)) inferred.push(abilities.get(ability)?.ko || ability);
    if (!spent(input) && (!input.item || (input.item !== item && s.requiredItem)))
      inferred.push(items.get(foe.item)?.ko || '도구 없음');
    if (applied) inferred.push('관측 ' + live.used + '건 반영');
    else if (!(input.points || input.evs) || !input.nature) inferred.push(prior ? 'M-C 배분' : '기본 배분');
    if (fixed) source = '상대 ' + (moves.get(fixed)?.ko || fixed) + ' 고정';
    return { foe, opts, source, inferred: inferred.length ? ' · 가정 ' + inferred.join('/') : '' };
  }

  // The single prior can be a bulky set even for an attacker. For an
  // unmeasured target, test one legal offensive spread as a conditional
  // alternative. Do not change the opponent used for the main calculation.
  function offensiveAlternative(raw, inferred, defense) {
    if (raw.points || raw.evs || Number.isFinite(raw.currentHP)) return null;
    const fit = raw.liveFit?.species === inferred.species ? raw.liveFit : null;
    const measured = new Set(fit?.stats || []);
    if (measured.has('hp') || measured.has(defense)) return null;
    const points = { ...inferred.points };
    if (!(points.hp > 2 || points[defense] > 0)) return null;
    const nature = natures.get(inferred.nature);
    const offense = ['atk','spa'].includes(nature?.plus) ? nature.plus :
      (points.atk || 0) >= (points.spa || 0) ? 'atk' : 'spa';
    const offensiveItem = ['Choice Band','Choice Specs','Choice Scarf','Life Orb'].includes(inferred.item);
    // Avoid treating a defensive/support set as a speed attacker just
    // because the theoretical 0/0 damage maximum would get a KO.
    if (!offensiveItem && (!(points[offense] > 0) ||
        ![offense,'spe'].includes(nature?.plus) || nature?.minus === 'spe')) return null;
    points.hp = Math.min(2, points.hp || 0);
    points[defense] = 0;
    for (const k of [offense, 'spe']) {
      if (measured.has(k)) continue;
      const left = 66 - Object.values(points).reduce((sum, v) => sum + v, 0);
      points[k] = Math.min(32, (points[k] || 0) + left);
    }
    const target = { ...inferred, points };
    return B.validatePokemon(target).valid ? target : null;
  }
  function accuracy(m, a, b, field, hits) {
    if (m.accuracy === true || [a.ability, b.ability].includes('No Guard')) return 1;
    if (
      (field.weather === 'Rain' && ['Hurricane', 'Thunder'].includes(m.name)) ||
      (field.weather === 'Snow' && m.name === 'Blizzard')
    )
      return 1;
    let acc = m.accuracy / 100;
    if (field.weather === 'Sun' && ['Hurricane', 'Thunder'].includes(m.name)) acc = 0.5;
    if (a.ability === 'Compound Eyes') acc *= 1.3;
    if (a.ability === 'Hustle' && m.category === 'Physical') acc *= 0.8;
    if (field.isGravity) acc *= 5 / 3;
    if (a.item === 'Wide Lens' && itemOn(a, field)) acc *= 1.1;
    if (!field.previewOnly && b.item === 'Bright Powder' && itemOn(b, field)) acc *= 0.9;
    const aim = b.ability === 'Unaware' && a.ability !== 'Mold Breaker' ? 0 : a.boosts?.accuracy || 0;
    const ignoreEvasion =
      ['Sacred Sword', 'Darkest Lariat'].includes(m.name) ||
      ['Unaware', 'Keen Eye', 'Illuminate'].includes(a.ability);
    const dodge = ignoreEvasion ? 0 : b.boosts?.evasion || 0;
    const stage = clamp(aim - dodge, -6, 6);
    acc *= stage >= 0 ? (3 + stage) / 3 : 3 / (3 - stage);
    return clamp(acc) ** (m.multiaccuracy && a.ability !== 'Skill Link' ? hits : 1);
  }

  // Without turn counters, sleep/freeze discounts express uncertainty only.
  function actionPenalty(p, m) {
    if (p.status === 'slp' && !['Snore', 'Sleep Talk'].includes(m.name)) return [35, '잠에서 깰 때만 가능'];
    if (p.status === 'frz' && !m.flags?.defrost) return [45, '얼음이 녹을 때만 가능'];
    if (p.status === 'par') return [9, '마비로 행동 실패 가능'];
    return [0, ''];
  }

  // The calculator can simulate entry effects on a fresh matchup. An observed
  // stage is already the total after those events, even when it returned to 0.
  // Apply this to both sides of the hypothetical hit without editing the party.
  function observedRanks(p, other, field) {
    if (field.terrain && p.item === field.terrain + ' Seed' && itemOn(p, field)) {
      const key = ['Grassy', 'Electric'].includes(field.terrain) ? 'def' : 'spd';
      if (Number.isInteger(p.boosts?.[key])) p = { ...p, item: '' };
    }
    // The manual calculator imports the observed total once. Its explicit
    // entry switch then means "add this effect to the staged value".
    if (p.abilityOn && !field.manualEntry) {
      const intimidated = p.ability === 'Intimidate' && Number.isInteger(other.boosts?.atk);
      const special = p.ability === 'Special Order' && Number.isInteger(p.boosts?.spa);
      if (intimidated || special) p = { ...p, abilityOn: false };
    }
    return p;
  }
  function attack(a, b, name, field = {}) {
    a = effective(a);
    b = effective(b);
    const m = moves.get(name);
    if (!m || m.category === 'Status' || blocked.has(name)) return null;
    if (['Fake Out', 'First Impression'].includes(name) && !a.firstTurn) return null;
    if (name === 'Snore' && a.status !== 'slp') return null;
    if (
      m.flags?.charge &&
      !(name === 'Electro Shot' && field.weather === 'Rain') &&
      !(['Solar Beam', 'Solar Blade'].includes(name) && field.weather === 'Sun') &&
      !(a.item === 'Power Herb' && itemOn(a, field))
    )
      return null;
    let r;
    try {
      r = B.calculate(observedRanks(a, b, field), observedRanks(b, a, field), name, field);
    } catch (_) {
      return null;
    }
    const priority = r.move.priority || 0;
    const pierces = a.ability === 'Mold Breaker' || ['Sunsteel Strike', 'Moongeist Beam'].includes(name);
    const nullified =
      priority > 0 &&
      ((!pierces && ['Queenly Majesty', 'Armor Tail', 'Dazzling'].includes(b.ability)) ||
        (field.terrain === 'Psychic' && B.priorityContext(b, field).grounded));
    if (nullified || r.max === 0) return { m, priority, loss: 0, ko: 0, text: '0%', harmless: true };
    const full = r.currentHP === r.maxHP,
      single = r.move.hits === 1;
    const disguise = b.species === 'Mimikyu' && b.ability === 'Disguise' && !pierces;
    const disguiseCost = Math.max(1, Math.floor(r.maxHP / 8));
    const sash =
      full &&
      single &&
      ((b.item === 'Focus Sash' && !field.isMagicRoom && b.ability !== 'Klutz') ||
        (b.ability === 'Sturdy' && !pierces));
    const acc = accuracy(m, a, b, field, r.move.hits);
    const absorbed = disguise && single;
    const band = !field.previewOnly && single && b.item === 'Focus Band' && itemOn(b, field);
    const ko = disguise
      ? r.currentHP <= disguiseCost
        ? acc
        : 0
      : sash
        ? 0
        : clamp(r.immediateKOChance) * acc * (band ? 0.9 : 1);
    const loss = absorbed
      ? clamp(disguiseCost / r.currentHP) * acc
      : clamp((r.min + r.max) / (2 * r.currentHP)) * acc;
    const note = disguise
      ? ' · 탈 유지 가정'
      : sash
        ? ' · 1타 생존 보정'
        : band && ko
          ? ' · 기합의머리띠 생존 가능'
          : '';
    const text = absorbed ? '탈 소모' : span(r) + (r.move.hits > 1 ? ' (' + r.move.hits + '회)' : '');
    return { m, r, priority, acc, ko, loss, text, note };
  }

  // Incoming HP loss is limited by remaining HP and known one-hit survival.
  function received(hit, target) {
    if (!hit.r || hit.text === '탈 소모') return hit.text;
    const r = hit.r;
    const limit = r.currentHP - Number(hit.note.includes('1타 생존'));
    if (r.max <= limit) return hit.text;
    const shown = (amount) =>
      amount >= r.currentHP && !target.currentHP && Number.isFinite(target.hpPercent)
        ? target.hpPercent
        : Math.floor((1000 * amount) / r.maxHP) / 10;
    const low = shown(Math.min(r.min, limit)),
      high = shown(limit);
    return (
      (low === high ? high : low + '~' + high) + '%' + (r.move.hits > 1 ? ' (' + r.move.hits + '회)' : '')
    );
  }

  // The same possible enemy attacks are compared for every switch-in.
  function risk(p, ctx, current) {
    const { foe, opts, reverse, field } = ctx;
    const speed = B.battleSpeeds(p, foe, field);
    const attacks = [];
    for (const [name, weight] of opts) {
      const hit = attack(foe, p, name, reverse);
      if (!hit) continue;
      // Adoption alone gives equal credit to attacks that cannot affect the
      // target. Discount these using the *current* target, not a future switch.
      const reference = current?.attacks.find((x) => x.m.name === name) || hit;
      const bias = 0.2 + 0.8 * reference.loss + 1.25 * reference.ko;
      attacks.push({ ...hit, weight: weight * bias });
    }
    const total = attacks.reduce((t, x) => t + x.weight, 0);
    let ko = 0,
      loss = 0,
      worst = null;
    for (const x of attacks) {
      x.p = x.weight / total;
      ko += x.p * x.ko;
      loss += x.p * x.loss;
      if (!worst || x.loss + x.ko > worst.loss + worst.ko) worst = x;
    }
    const order =
      speed.attacker === speed.defender
        ? 0.5
        : speed.attacker > speed.defender !== !!field.isTrickRoom
          ? 1
          : 0;
    // Quick Claw only changes ordering within a priority bracket. If both
    // activate or neither activates, normal speed/tie/Trick Room order applies.
    const quick = !field.previewOnly && p.item === 'Quick Claw' && itemOn(p, field) ? 0.2 : 0;
    const rival = !field.previewOnly && foe.item === 'Quick Claw' && itemOn(foe, field) ? 0.2 : 0;
    const first = quick * (1 - rival) + (quick * rival + (1 - quick) * (1 - rival)) * order;
    return { speed, attacks, first, ko, loss, worst, quick: !!(quick || rival) };
  }

  function turn(risk, priority) {
    let before = 0,
      beforeLoss = 0;
    for (const x of risk.attacks) {
      const faster = priority === x.priority ? risk.first : Number(priority > x.priority);
      before += x.p * x.ko * (1 - faster);
      beforeLoss += x.p * x.loss * (1 - faster);
    }
    return { before, beforeLoss };
  }

  const cureBerry = {
    brn: 'Rawst Berry',
    par: 'Cheri Berry',
    psn: 'Pecha Berry',
    tox: 'Pecha Berry',
    slp: 'Chesto Berry',
    frz: 'Aspear Berry',
  };
  const canEat = (attacker) =>
    !['Unnerve', 'As One (Glastrier)', 'As One (Spectrier)'].includes(attacker?.ability);
  const cures = (p, effect, field) =>
    itemOn(p, field) && (p.item === 'Lum Berry' || p.item === cureBerry[effect]);
  const stageNames = {
    atk: '공격', def: '방어', spa: '특공', spd: '특방', spe: '스피드', accuracy: '명중', evasion: '회피',
  };
  const fixedDamage = new Set(['Seismic Toss', 'Night Shade', 'Super Fang', 'Final Gambit', 'Endeavor']);
  // Score only the stages still obtainable and usable in this matchup.
  // A capped boost or a self-inflicted drop never qualifies a move for advice.
  function setup(m, p, foe, field, danger) {
    if (p.ability === 'Contrary') return null;
    const useful = new Set(['spe']);
    if (foe.ability !== 'Unaware' || p.ability === 'Mold Breaker') {
      useful.add('accuracy');
      for (const name of moveList(p)) {
        const move = moves.get(name);
        if (move.category === 'Status' || fixedDamage.has(name) || move.overrideOffensivePokemon === 'target')
          continue;
        useful.add(move.overrideOffensiveStat || (move.category === 'Physical' ? 'atk' : 'spa'));
      }
    }
    if (foe.ability !== 'Unaware') {
      useful.add('evasion');
      for (const hit of danger.attacks) {
        if (hit.harmless || hit.m.ignoreDefensive || hit.m.willCrit || fixedDamage.has(hit.m.name)) continue;
        const category = hit.r?.move?.category || hit.m.category;
        useful.add(hit.m.overrideDefensiveStat || (category === 'Physical' ? 'def' : 'spd'));
      }
    }
    const factor = (p.ability === 'Simple' ? 2 : 1) * (m.name === 'Growth' && field.weather === 'Sun' ? 2 : 1);
    let possible = 0, gain = 0, cost = 0;
    const changes = [], drops = [];
    for (const [key, value] of Object.entries(m.boosts)) {
      const current = p.boosts?.[key] || 0;
      const delta = clamp(current + value * factor, -6, 6) - current;
      possible += Math.max(0, value * factor);
      if (delta < 0) {
        cost -= delta;
        drops.push(stageNames[key] + ' ' + delta);
      }
      if (delta > 0 && useful.has(key)) {
        gain += delta;
        changes.push(stageNames[key] + ' +' + delta);
      }
    }
    if (!gain) return null;
    return {
      score: (32 * gain) / (possible + cost) - 58 * danger.loss - 63 * danger.ko - 24 * (danger.worst?.ko || 0),
      reason: '기대 효과 · ' + changes.join(' · '),
      detail: drops.length ? '사용 시 ' + drops.join(' · ') : '상대가 능력치 변화를 초기화할 수 있습니다.',
    };
  }
  function status(m, p, foe, field, danger) {
    if ((p.item === 'Assault Vest' && itemOn(p, field)) || p.taunted) return null;
    const priority = m.priority + Number(p.ability === 'Prankster');
    const { before } = turn(danger, priority);
    if (heal.has(m.name) && p.hpPercent < 80) {
      return {
        score: 80 * Math.min(0.5, 1 - p.hpPercent / 100) - 75 * before - 25 * danger.loss,
        reason: '체력 회복을 시도합니다.',
        detail: '선공에 쓰러지거나 날씨로 회복량이 줄 수 있습니다.',
      };
    }
    if (protect.has(m.name))
      return {
        score: 3 + 5 * danger.ko,
        reason: '상대 기술을 확인합니다.',
        detail: '연속 사용 시 실패하거나 상대가 능력치를 올릴 수 있습니다.',
      };
    if (m.target === 'self' && m.boosts) return setup(m, p, foe, field, danger);
    const effect = m.name === 'Yawn' ? 'slp' : m.status;
    if (effect) {
      const types = B.getDefensiveTypes(foe);
      const grounded = B.priorityContext(foe, field).grounded;
      const ab = p.ability === 'Mold Breaker' ? '' : foe.ability;
      if (
        foe.status ||
        ['Good as Gold', 'Magic Bounce', 'Purifying Salt'].includes(ab) ||
        (grounded && (field.terrain === 'Misty' || (field.terrain === 'Psychic' && priority > 0))) ||
        (priority > 0 && ['Queenly Majesty', 'Armor Tail'].includes(ab)) ||
        (p.ability === 'Prankster' && types.includes('Dark')) ||
        (m.flags?.powder && (types.includes('Grass') || ab === 'Overcoat')) ||
        (m.flags?.sound && ab === 'Soundproof') ||
        (ab === 'Leaf Guard' && field.weather === 'Sun')
      )
        return null;
      if (
        effect === 'par' &&
        (types.includes('Electric') ||
          ab === 'Limber' ||
          (m.type === 'Electric' &&
            (types.includes('Ground') || ['Volt Absorb', 'Motor Drive', 'Lightning Rod'].includes(ab))))
      )
        return null;
      if (
        effect === 'slp' &&
        ((grounded && field.terrain === 'Electric') ||
          ['Vital Spirit', 'Insomnia', 'Sweet Veil'].includes(ab))
      )
        return null;
      if (
        effect === 'brn' &&
        (types.includes('Fire') ||
          ['Water Veil', 'Water Bubble', 'Thermal Exchange', 'Flash Fire', 'Guts'].includes(ab))
      )
        return null;
      if (
        ['psn', 'tox'].includes(effect) &&
        (['Immunity', 'Magic Guard', 'Poison Heal', 'Toxic Boost'].includes(ab) ||
          (p.ability !== 'Corrosion' && (types.includes('Steel') || types.includes('Poison'))))
      )
        return null;
      const label = { brn: '화상', slp: '잠듦', par: '마비', psn: '독', tox: '맹독' }[effect];
      if (!label) return null;
      if (!field.previewOnly && canEat(p) && cures(foe, effect, field))
        return {
          score: 5 * accuracy(m, p, foe, field, 1) - 43 * danger.loss - 70 * before,
          reason: '상대 ' + items.get(foe.item).ko + ' 소모를 노립니다.',
          detail: label + ' 상태가 열매로 회복될 수 있습니다.',
        };
      const value = effect === 'slp' && m.name !== 'Yawn' ? 50 : 26;
      return {
        score: value * accuracy(m, p, foe, field, 1) - 43 * danger.loss - 70 * before,
        reason: label + ' 상태를 노립니다.',
        detail: '상대의 교체와 상태 회복 도구를 주의하세요.',
      };
    }
    if (['Stealth Rock', 'Spikes', 'Toxic Spikes', 'Sticky Web'].includes(m.name)) {
      if (foe.ability === 'Magic Bounce' && p.ability !== 'Mold Breaker') return null;
      if (m.name === 'Stealth Rock' && field.defenderSide?.isSR) return null;
      if (m.name === 'Spikes' && field.defenderSide?.spikes >= 3) return null;
      if (m.name === 'Toxic Spikes' && field.defenderSide?.toxicSpikes >= 2) return null;
      if (m.name === 'Sticky Web' && field.defenderSide?.isStickyWeb) return null;
      return {
        score: 21 - 45 * danger.loss - 40 * danger.ko,
        reason: '이후 상대 교체를 견제합니다.',
        detail: '남은 상대가 적으면 효율이 낮습니다.',
      };
    }
    return null;
  }

  // Estimate post-hit HP costs in the same units as the survival term.
  // Never change HP, consume an item or establish a lock in a hypothetical turn.
  function afterHit(a, b, hit, field) {
    if (field.previewOnly) return { delta: 0, note: '' };
    const active = itemOn(a, field),
      helmet = b.item === 'Rocky Helmet' && itemOn(b, field);
    const m = hit.m;
    const notes = [];
    let cost = 0,
      recovery = 0;
    if (!helmet && !(active && (a.item === 'Life Orb' || a.item === 'Shell Bell')))
      return { delta: 0, note: '' };
    // The lightweight simulator omits display-only attackerStats.
    const { maxHP, currentHP: hp } = B.priorityContext(a, field);
    if (a.ability !== 'Magic Guard') {
      if (helmet && m.flags?.contact && a.ability !== 'Long Reach') {
        const contacts = hit.r.move.hits || 1;
        cost += Math.max(1, Math.floor(maxHP / 6)) * contacts;
        notes.push('울퉁불퉁멧 접촉 피해' + (contacts > 1 ? ' 최대 ' + contacts + '회' : ''));
      }
      if (active && a.item === 'Life Orb' && !(a.ability === 'Sheer Force' && m.secondaries?.length)) {
        cost += Math.max(1, Math.floor(maxHP / 10));
        notes.push('생명의구슬 반동');
      }
    }
    if (active && a.item === 'Shell Bell' && hp < maxHP && cost < hp && hit.text !== '탈 소모') {
      const dealt = Math.min(hit.r.currentHP, (hit.r.min + hit.r.max) / 2);
      recovery = Math.min(maxHP - hp + cost, Math.max(1, Math.floor(dealt / 8)));
      notes.push('조개껍질방울 회복 예상');
    }
    if (cost >= hp) notes.push('공격 후 기절 주의');
    return {
      delta: hit.acc * ((40 * (recovery - cost)) / maxHP - (cost >= hp ? 55 : 0)),
      note: notes.length ? ' · ' + notes.join(' · ') : '',
    };
  }
  function plan(p, danger, ctx, add) {
    const { field, foe } = ctx;
    for (const name of moveList(p)) {
      if (!canUseMove(p, name, field)) continue;
      if (name === 'Sucker Punch' && !danger.attacks.length) continue;
      const m = moves.get(name),
        index = p.moves.indexOf(name);
      const [penalty, warning] = actionPenalty(p, m);
      const row = { kind: 'move', index, name, title: m.ko || name };
      if (m.category === 'Status') {
        const support = status(m, p, foe, field, danger);
        if (support) {
          if (!field.previewOnly && choiceItem(p) && itemOn(p, field)) {
            support.score -= m.boosts && m.target === 'self' ? 36 : 12;
            support.detail += ' · 구애 도구로 이 기술에 고정';
          }
          support.score -= penalty;
          if (warning) support.detail = warning + ' · ' + support.detail;
          add({ ...row, ...support }, [0, 0, 1, 0, 0, 0, 0, danger.loss, p.hpPercent / 100]);
        }
        continue;
      }
      const hit = attack(p, foe, name, field);
      if (!hit || hit.harmless || (selfKO.has(name) && !ctx.hasReserve)) continue;
      const { before, beforeLoss } = turn(danger, hit.priority);
      const survive = 1 - before,
        incoming = beforeLoss + (danger.loss - beforeLoss) * (1 - hit.ko);
      const item = afterHit(p, foe, hit, field);
      let score =
        survive * (53 * hit.loss + 68 * hit.ko + item.delta) - 40 * incoming - 55 * before - penalty;
      let extra = '';
      if (selfKO.has(name)) {
        score -= 42;
        extra = ' · 사용 후 기절';
      } else if (m.mindBlownRecoil && p.ability !== 'Magic Guard') {
        score -= 24;
        extra = ' · 최대 HP 절반 반동';
      } else if (m.flags?.recharge) {
        score -= 17;
        extra = ' · 다음 턴 행동 불가';
      } else if (m.recoil && !['Rock Head', 'Magic Guard'].includes(p.ability)) {
        score -= 7;
        extra = ' · 반동';
      } else if (name === 'Sucker Punch') {
        score -= 12;
        extra = ' · 상대 공격 시';
      } else if (pivot.has(name) && ctx.hasReserve) {
        score += 3;
        extra = ' · 공격 후 교체';
      }
      const order =
        hit.priority > 0
          ? '우선도 +' + hit.priority
          : hit.priority < 0
            ? '우선도 ' + hit.priority
            : danger.quick
              ? '선제공격손톱 반영 · 동일 우선도 선공 ' + percent(danger.first)
              : danger.first === 1
                ? '동일 우선도 선공'
                : danger.first === 0
                  ? '동일 우선도 후공'
                  : '동속';
      const reason = '예상 피해 ' + hit.text + ' · ' + order;
      const detail =
        '명중 시 최대 HP 기준' +
        hit.note +
        extra +
        item.note +
        (choiceItem(p) && itemOn(p, field)
          ? ' · ' + items.get(p.item).ko + (p.choiceMove ? ' 고정 중' : ' 사용 후 고정')
          : '') +
        (warning ? ' · ' + warning : '') +
        (before > 0.35 ? ' · 행동 전 기절 주의' : '') +
        (hit.acc < 1
          ? (m.multiaccuracy && hit.r.move.hits > 1 && p.ability !== 'Skill Link'
              ? ' · 전타 명중 추정 '
              : ' · 명중 추정 ') + percent(hit.acc)
          : '');
      add({ ...row, reason, detail, score, survive }, [
        1,
        0,
        0,
        hit.loss,
        hit.ko,
        Number(hit.priority > 0),
        1 - hit.acc,
        incoming,
        p.hpPercent / 100,
      ]);
    }
  }

  // Compute the state of an incoming reserve once, without changing its stored set.
  function entry(input, field = {}, side = field.attackerSide || {}) {
    if (fainted(input)) return null;
    // A voluntary switch starts with fresh stages just like a forced
    // replacement. Only the new entry effects (e.g. Sticky Web) carry over.
    let p = { ...effective(input), boosts: {}, firstTurn: true, lockedMove: '', choiceMove: '' };
    delete p.choiceHint;
    const stats = B.priorityContext(p, field);
    const skip = p.item === 'Heavy-Duty Boots' && itemOn(p, field),
      notes = [];
    let hazards = 0;
    if (p.ability !== 'Magic Guard' && !skip) {
      if (side.isSR)
        hazards += Math.max(
          1,
          Math.floor((stats.maxHP * B.effectiveness('Rock', B.getDefensiveTypes(p))) / 8),
        );
      if (stats.grounded && [1, 2, 3].includes(side.spikes))
        hazards += Math.max(1, Math.floor(stats.maxHP / [0, 8, 6, 4][side.spikes]));
    }
    if (stats.currentHP <= hazards) return null;
    if (hazards)
      p = {
        ...p,
        currentHP: stats.currentHP - hazards,
        hpPercent: Math.max(1, (100 * (stats.currentHP - hazards)) / stats.maxHP),
      };
    if (stats.grounded && !skip) {
      const types = B.getDefensiveTypes(p);
      if (side.toxicSpikes && types.includes('Poison')) notes.push('독압정 제거');
      else if (
        side.toxicSpikes &&
        !p.status &&
        !types.includes('Steel') &&
        field.terrain !== 'Misty' &&
        !['Immunity', 'Purifying Salt'].includes(p.ability) &&
        !(field.weather === 'Sun' && p.ability === 'Leaf Guard')
      ) {
        p = { ...p, status: side.toxicSpikes >= 2 ? 'tox' : 'psn' };
        notes.push(side.toxicSpikes >= 2 ? '독압정 맹독' : '독압정 독');
      }
      if (side.isStickyWeb && !['Clear Body', 'White Smoke', 'Mirror Armor'].includes(p.ability)) {
        let stage = clamp((p.boosts?.spe || 0) + (p.ability === 'Contrary' ? 1 : -1), -6, 6);
        const boosts = { ...p.boosts, spe: stage };
        if (p.ability === 'Defiant') boosts.atk = clamp((boosts.atk || 0) + 2, -6, 6);
        if (p.ability === 'Competitive') boosts.spa = clamp((boosts.spa || 0) + 2, -6, 6);
        p = { ...p, boosts };
        notes.push('끈적끈적네트 스피드 ' + (stage > 0 ? '+' : '') + stage);
      }
    }
    return { p, stats, hazards, notes };
  }
  function switchIn(p, index, current, ctx, add) {
    const { foe, field } = ctx;
    const incoming = entry(p, field);
    if (!incoming) return;
    const { stats, hazards, notes } = incoming;
    p = incoming.p;
    const danger = risk(p, ctx, current);
    let best = 0,
      follow = '';
    for (const name of moveList(p)) {
      if (!canUseMove(p, name, field)) continue;
      const h = attack(p, foe, name, field);
      if (!h || h.harmless || selfKO.has(name)) continue;
      const power = (0.62 * h.loss + 0.38 * h.ko) * (1 - turn(danger, h.priority).before);
      if (power > best) {
        best = power;
        follow = h.m.ko || name;
      }
    }
    const cost = danger.loss * 53 + danger.ko * 64 + (danger.worst?.ko || 0) * 18;
    const score =
      (current ? -14 + 29 * current.loss + 23 * current.ko : 5) +
      42 * best +
      (11 * p.hpPercent) / 100 -
      cost * (current ? 1 : 0.42) -
      (45 * hazards) / stats.maxHP;
    const reason = danger.worst
      ? (current ? '교체 시 ' : '다음 턴 ') +
        (danger.worst.m.ko || danger.worst.m.name) +
        ' 피해 ' +
        received(danger.worst, p) +
        (danger.worst.note || '')
      : '상대 공격 정보 부족';
    const detail =
      '남은 HP ' +
      Math.round(p.hpPercent) +
      '%' +
      (hazards ? ' (설치기 반영)' : '') +
      (notes.length ? ' · ' + notes.join(' · ') : '') +
      (follow ? ' · 반격 후보 ' + follow : ' · 반격 확인 필요');
    add(
      {
        kind: 'switch',
        name: p.species,
        index,
        survive: 1 - danger.ko,
        title: '교체 · ' + (species.get(p.species).ko || p.species),
        reason,
        detail,
        score,
      },
      [0, 1, 0, best, 0, 0, 0, danger.loss, p.hpPercent / 100],
    );
  }

  function rank({
    team = [],
    active = 0,
    foe: input,
    seen = {},
    field = {},
    model = null,
    unseenReserve = false,
    previewOnly = false,
  } = {}) {
    if (!input || !species.has(input.species)) return noAction('상대 포켓몬을 확인해 주세요.');
    if (fainted(input)) return noAction('상대 기절 · 다음 포켓몬을 기다립니다.');
    if (!validHP(input)) return noAction('상대 HP를 확인해 주세요.');
    if (!usable(team[active])) return noAction('현재 출전 중인 포켓몬을 선택해 주세요.');
    if (!fainted(team[active]) && !validHP(team[active])) return noAction('내 HP를 확인해 주세요.');
    if (!B.dataStatus().revision) B.setData(data);
    team = team.map((p) => p && effective(p));
    const selected = team.filter((p) => usable(p) && !fainted(p) && validHP(p));
    const mine = team[active],
      out = fainted(mine);
    const ctx = opponent(input, field, seen);
    ctx.selected = selected;
    ctx.hasReserve = selected.length > 1 || unseenReserve;
    ctx.field = { ...field, beatUpParty: selected, previewOnly };
    ctx.reverse = {
      ...field,
      previewOnly,
      attackerSide: field.defenderSide || {},
      defenderSide: field.attackerSide || {},
      beatUpParty: [ctx.foe],
    };
    const actions = [],
      w = weights(model);
    function add(row, features) {
      if (!Number.isFinite(row.score) || !features.every(Number.isFinite)) return;
      row.features = features.map((x) => clamp(x));
      row.baseScore = row.score;
      row.score = Math.round((row.score + 9 * Math.tanh(dot(w, row.features))) * 100) / 100;
      actions.push(row);
    }
    let danger;
    try {
      if (!B.validatePokemon(ctx.foe).valid || (!out && !B.validatePokemon(mine).valid))
        return noAction('포켓몬 설정과 능력치 배분을 확인해 주세요.');
      if (!out) {
        danger = risk(mine, ctx);
        plan(mine, danger, ctx, add);
      }
      if (!trapped(mine, input, field))
        team.forEach((p, i) => {
          if (i === active || !selected.includes(p) || !B.validatePokemon(p).valid) return;
          switchIn(p, i, danger, ctx, add);
        });
    } catch (_) {
      return noAction('현재 설정을 계산할 수 없습니다. HP와 배분을 확인해 주세요.');
    }
    actions.sort((a, b) => b.score - a.score);
    const worst = danger?.worst;
    const threat = !actions.length
      ? out && !selected.length
        ? '선출한 포켓몬이 모두 기절했습니다.'
        : out
          ? '교체 가능한 후속이 없습니다. 설치기와 HP를 확인하세요.'
          : '추천 가능한 기술·교체가 없습니다. 조건부 기술과 선출을 확인하세요.'
      : out
        ? '내 포켓몬 기절 · 다음 출전 후보' + ctx.inferred
        : (worst
            ? ctx.source +
              (ctx.opts.length > 1 ? ' · 최대 위협 ' : ' · ') +
              (worst.m.ko || worst.m.name) +
              ' 피해 ' +
              received(worst, mine) +
              (worst.note || '')
            : '상대 공격 정보 부족') + ctx.inferred;
    return {
      actions,
      threat,
      candidates: ctx.opts.map(([name]) => name),
      source: ctx.source,
      speed: danger?.speed,
      opponent: ctx.foe,
    };
  }
  g.Coach = {
    rank,
    learn,
    opponent,
    offensiveAlternative,
    observedRanks,
    usage,
    attack,
    entry,
    trapped,
    effective,
    fainted,
    choiceItem,
    itemActive: itemOn,
    lockedMove,
    canUseMove,
    observeMove,
    observeItem,
    restrictions,
  };
})(window);
