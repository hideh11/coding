/* Reconstruct a possible opponent from the six public species. All choices
 * depend only on the opponent and trial seed, never on our chosen trio. */
(function (g) {
  'use strict';
  const byName = (list) => new Map(list.map((x) => [x.name, x]));
  const species = byName(g.CHAMPIONS_DATA.species),
    moves = byName(g.CHAMPIONS_DATA.moves),
    items = byName(g.CHAMPIONS_DATA.items),
    dex = g.LocalPS.Dex.mod('champions');
  const sets = new Map(), evolutions = new Map();
  for (const team of [...g.LocalPS.teams, ...(g.TURN_TRAINING_POOL || [])]) {
    for (const set of team.sets) {
      if (!sets.has(set.species)) sets.set(set.species, []);
      sets.get(set.species).push(set);
    }
  }
  for (const item of items.values()) {
    for (const [from, to] of Object.entries(item.megaStone || {})) {
      if (!evolutions.has(from)) evolutions.set(from, []);
      evolutions.get(from).push(to);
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
    const weights = list.map(weight);
    let x = random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; ++i) {
      x -= weights[i];
      if (x < 0) return list[i];
    }
    return list[list.length - 1];
  }

  function estimate({ base, name, stone }, used, random) {
    // Prefer full, internally consistent builds in roughly half the trials.
    // The pool is synthetic and its frequencies are not player probabilities.
    const builds = (sets.get(base.name) || []).filter(
      (p) => (!stone || p.item === stone) && !used.has(p.item),
    );
    const forms = stone ? [name] : [base.name, ...(evolutions.get(base.name) || [])];
    const priors = forms.map((n) => g.TURN_PRIOR[n]).filter(Boolean);
    if (builds.length && (!priors.length || random() < 0.5)) {
      const p = builds[Math.floor(random() * builds.length)];
      return { ...p, moves: p.moves.slice(), points: { ...p.points } };
    }

    const prior = weighted(priors, (p) => p.count, random);
    const typical = g.TURN_PRIOR[base.name];
    const ability = typical?.ability || base.abilities[0];
    const item = [stone, prior?.item, 'Sitrus Berry', 'Lum Berry', 'Leftovers', 'Focus Sash',
      'Rocky Helmet', 'Expert Belt'].find((n) => items.has(n) && !used.has(n));
    const legal = (n) => base.moves.includes(n) && moves.has(n);
    const attack = (n) => moves.get(n).category !== 'Status';
    const suitable = (n) => legal(n) && (attack(n) ||
      (item !== 'Assault Vest' && (!item.startsWith('Choice ') || ['Trick', 'Switcheroo', 'Transform'].includes(n))));
    const options = (prior?.moves || []).filter(([n, rate]) => rate > 0 && suitable(n));
    const guesses = g.Coach.opponent({ species: base.name, hpPercent: 100 }).foe.moves.filter(suitable);
    // Keep a damaging move, then favour commonly used moves without replacement.
    const selected = new Set();
    const first = options.find(([n]) => attack(n) && guesses.includes(n))?.[0] ||
      options.find(([n]) => attack(n))?.[0] || guesses[0];
    if (first) selected.add(first);
    while (selected.size < 4) {
      const pool = options.filter(([n]) => !selected.has(n));
      if (!pool.length) break;
      selected.add(weighted(pool, (p) => p[1] ** 2, random)[0]);
    }
    for (const n of guesses) {
      if (selected.size >= 4) break;
      selected.add(n);
    }
    // Species with neither a pool build nor usage data use Coach's coverage
    // heuristic. Assign a legal attacking spread rather than zero investment.
    const physical = base.baseStats.atk >= base.baseStats.spa;
    const fast = base.baseStats.spe >= 85;
    const points = { [physical ? 'atk' : 'spa']: 32, spe: fast ? 32 : 2, hp: fast ? 2 : 32 };
    const nature = physical ? (fast ? 'Jolly' : 'Adamant') : (fast ? 'Timid' : 'Modest');
    return { species: base.name, ability, item, moves: [...selected],
      nature: prior?.nature || nature, points: { ...(prior?.points || points) } };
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
