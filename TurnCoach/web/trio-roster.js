/* Reconstruct a possible opponent from the six public species. All choices
 * depend only on the opponent and trial seed, never on our chosen trio. */
(function (g) {
  'use strict';
  const byName = (list) => new Map(list.map((x) => [x.name, x]));
  const species = byName(g.CHAMPIONS_DATA.species),
    moves = byName(g.CHAMPIONS_DATA.moves),
    items = byName(g.CHAMPIONS_DATA.items),
    dex = g.LocalPS.Dex.mod('champions');
  const sets = new Map();
  for (const team of [...g.LocalPS.teams, ...(g.TURN_TRAINING_POOL || [])]) {
    for (const set of team.sets) {
      if (!sets.has(set.species)) sets.set(set.species, []);
      sets.get(set.species).push(set);
    }
  }

  function slot(name, index) {
    const form = species.get(name);
    const invalid = () => {
      throw Error('상대 ' + (index + 1) + '번째 포켓몬의 이름과 폼을 확인하세요.');
    };
    if (!form?.regulationEligible) invalid();
    const battleOnly = dex.species.get(name).battleOnly;
    const base = species.get(battleOnly === 'Aegislash' ? 'Aegislash-Shield' : battleOnly || name);
    if (!base?.regulationEligible || base.num !== form.num || base.mega) invalid();
    const stone = form.mega ? form.requiredItem : '';
    if (form.mega && items.get(stone)?.megaStone?.[base.name] !== name) invalid();
    return { index, base, stone, name };
  }

  function weighted(list, weight, random) {
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    const weights = list.map(weight);
    let x = random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; ++i) {
      x -= weights[i];
      if (x < 0) return list[i];
    }
    return list[list.length - 1];
  }

  function estimate({ base, name, stone: required }, used, random) {
    // Sample the form first. Duplicating a training set must not change the
    // probability of holding a Mega Stone. A shown Mega form is binding.
    const shown = required ? name : base.name;
    const profiles = g.Coach.usage(shown).filter(({ name: form, share }) =>
      share > 0 && (!required || form === name) && !used.has(species.get(form).requiredItem));
    const profile = weighted(profiles, (p) => p.share, random);
    const form = species.get(profile?.name || shown);
    const stone = form.mega ? form.requiredItem : '';
    const prior = profile?.prior || g.TURN_PRIOR[form.name];
    // These cutoffs are sampling safeguards, not inferred action odds.
    // Smaller monthly pools need stronger support for a coverage move.
    const floor = prior?.count < 100 ? 0.10 : 0.05;
    // A special Garchomp Z spread should not inherit Earthquake and
    // Swords Dance from the physical subset of the same form's marginals.
    const matchesBuild = (n) => form.name !== 'Garchomp-Mega-Z' ||
      (moves.get(n)?.category !== 'Physical' && n !== 'Swords Dance');
    const supported = new Set((prior?.moves || [])
      .filter(([n, rate]) => rate >= floor && matchesBuild(n)).map(([n]) => n));
    const builds = (sets.get(base.name) || []).filter(
      (p) => !used.has(p.item) &&
        (form.name !== 'Garchomp-Mega-Z' || (p.points?.spa || 0) > (p.points?.atk || 0)) &&
        (stone ? p.item === stone : (!profile && !prior) || !items.get(p.item)?.megaStone) &&
        (!prior || p.moves.every((n) => supported.has(n))),
    );
    if (builds.length && (!prior || random() < 0.5)) {
      const p = builds[Math.floor(random() * builds.length)];
      return { ...p, moves: p.moves.slice(), points: { ...p.points } };
    }

    // The simulator starts before Mega Evolution, even if a Mega set was drawn.
    const typical = g.TURN_PRIOR[base.name];
    const ability = typical?.ability || base.abilities[0];
    const item = [stone, prior?.item, 'Sitrus Berry', 'Lum Berry', 'Leftovers', 'Focus Sash',
      'Rocky Helmet', 'Expert Belt'].find((n) => items.has(n) && !used.has(n) &&
        (!items.get(n).megaStone || n === stone));
    const legal = (n) => base.moves.includes(n) && moves.has(n);
    const attack = (n) => moves.get(n).category !== 'Status';
    const suitable = (n) => legal(n) && matchesBuild(n) && (attack(n) ||
      (item !== 'Assault Vest' && (!item.startsWith('Choice ') || ['Trick', 'Switcheroo', 'Transform'].includes(n))));
    const legalMoves = (prior?.moves || []).filter(([n, rate]) => rate > 0 && suitable(n));
    // Avoid splicing niche special coverage into a physically invested set
    // (or vice versa). Complete training builds already retain any mixed set.
    const points = prior?.points || {};
    const offStat = points.atk >= 24 && (points.spa || 0) <= 4 ? 'Special' :
      points.spa >= 24 && (points.atk || 0) <= 4 ? 'Physical' : '';
    let options = legalMoves.filter(([n, rate]) => {
      const m = moves.get(n);
      return supported.has(n) && (rate >= 0.25 || m.category !== offStat || m.basePower < 80 ||
        m.overrideOffensiveStat || m.overrideOffensivePokemon || m.selfSwitch || m.priority > 0);
    });
    if (options.length < 4 || !options.some(([n]) => attack(n)))
      options = legalMoves.filter(([n]) => supported.has(n));
    // Only fill an incomplete pool from less common moves of this same form.
    if (options.length < 4 || !options.some(([n]) => attack(n)))
      options = legalMoves.slice(0, Math.max(4, legalMoves.findIndex(([n]) => attack(n)) + 1));
    // Use the most common legal attack of this form. Matching the base-form
    // threat list here used to force different moves into the Mega set.
    const selected = new Set();
    const first = options.find(([n]) => attack(n))?.[0];
    if (first) selected.add(first);
    while (selected.size < 4) {
      const pool = options.filter(([n]) => !selected.has(n));
      if (!pool.length) break;
      selected.add(weighted(pool, (p) => p[1] ** 2, random)[0]);
    }
    if (selected.size < 4 && base.name !== 'Ditto') {
      const guesses = g.Coach.opponent({ species: form.name, item: stone || 'none', hpPercent: 100 });
      for (const n of guesses.foe.moves.filter(suitable)) {
        if (selected.size >= 4) break;
        selected.add(n);
      }
    }
    // Species with neither a pool build nor usage data use Coach's coverage
    // heuristic. Assign a legal attacking spread rather than zero investment.
    const physical = base.baseStats.atk >= base.baseStats.spa;
    const fast = base.baseStats.spe >= 85;
    const spread = { [physical ? 'atk' : 'spa']: 32, spe: fast ? 32 : 2, hp: fast ? 2 : 32 };
    const nature = physical ? (fast ? 'Jolly' : 'Adamant') : (fast ? 'Timid' : 'Modest');
    return { species: base.name, ability, item, moves: [...selected],
      nature: prior?.nature || nature, points: { ...(prior?.points || spread) } };
  }

  function opponent(preview, seed) {
    if (!Array.isArray(preview) || preview.length !== 6 || !Number.isSafeInteger(seed))
      throw Error('상대 여섯 마리와 모의대전 설정을 확인하세요.');
    const slots = Array.from(preview, slot);
    if (new Set(slots.map((s) => s.base.num)).size !== 6)
      throw Error('상대 파티에서 도감 번호가 중복됩니다. 상대를 수정하세요.');
    const used = new Set(), out = [];
    // Vary which species gets a contested item without biasing the first
    // preview position. Restore the original order for the simulator.
    const random = g.LocalPS.random('opponent-' + seed);
    slots.sort((a, b) => a.base.num - b.base.num);
    for (const s of slots) s.order = random();
    slots.sort((a, b) => Number(!!b.stone) - Number(!!a.stone) || a.order - b.order);
    for (const s of slots) {
      const p = estimate(s, used, random);
      if (s.stone && p.item !== s.stone) throw Error('상대 메가스톤 중복을 확인하세요.');
      used.add(p.item);
      out[s.index] = p;
    }
    return g.LocalPlay.checkParty(out);
  }
  g.TrioRoster = Object.freeze({ opponent });
})(self);
