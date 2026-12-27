/* Team preview. All pairings use fresh HP and the same public opponent priors.
 * The value ranks possible selections for this preview. It is not a win rate. */
(function (g) {
  'use strict';
  const B = g.BattleEngine,
    data = g.CHAMPIONS_DATA;
  if (!['species', 'items', 'moves', 'abilities'].every((k) => Array.isArray(data?.[k]))) {
    g.Trio = { rank: () => fail('포켓몬 기초 데이터를 불러올 수 없습니다.') };
    return;
  }
  const table = (xs) => new Map(xs.map((x) => [x.name, x]));
  const mons = table(data.species),
    moves = table(data.moves),
    items = table(data.items),
    abilities = table(data.abilities);
  const label = (map, name) => map.get(name)?.ko || name;
  const mon = (p) => label(mons, p.species);
  const weather = { Drizzle: 'Rain', Drought: 'Sun', 'Sand Stream': 'Sand', 'Snow Warning': 'Snow' };
  const terrain = {
    'Grassy Surge': 'Grassy',
    'Electric Surge': 'Electric',
    'Psychic Surge': 'Psychic',
    'Misty Surge': 'Misty',
  };
  const boosts = {
    Rain: 'Swift Swim',
    Sun: 'Chlorophyll',
    Sand: 'Sand Rush',
    Snow: 'Slush Rush',
    Electric: 'Surge Surfer',
  };
  const fieldNames = {
    Rain: '비',
    Sun: '강한 햇살',
    Sand: '모래바람',
    Snow: '눈',
    Grassy: '그래스필드',
    Electric: '일렉트릭필드',
    Psychic: '사이코필드',
    Misty: '미스트필드',
  };
  const pivots = new Set(['Flip Turn', 'U-turn', 'Volt Switch', 'Parting Shot', 'Chilly Reception']);
  const hazards = new Set([
    'Stealth Rock',
    'Spikes',
    'Sticky Web',
    'Toxic Spikes',
    'Stone Axe',
    'Ceaseless Edge',
  ]);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  function suffix(s, closed, open, exceptL = false) {
    const c = s
      .replace(/[)\s]+$/, '')
      .slice(-1)
      .charCodeAt(0);
    if (/[XYZ2]$/.test(s)) return s + open;
    if (c < 44032 || c > 55203) return s + '(' + closed + ')' + open;
    const f = (c - 44032) % 28;
    return s + (f && !(exceptL && f === 8) ? closed : open);
  }
  const topic = (s) => suffix(s, '은', '는'),
    subject = (s) => suffix(s, '이', '가'),
    via = (s) => suffix(s, '으로', '로', true);
  function fail(s) {
    throw new Error(s);
  }
  function check(xs, side) {
    const numbers = new Set();
    for (const name of xs) {
      const s = mons.get(name);
      if (!s) fail(side + ' 포켓몬 이름을 모두 확인해 주세요.');
      if (numbers.has(s.num)) fail(side + ' 파티에 같은 도감 번호의 포켓몬이 있습니다.');
      numbers.add(s.num);
    }
  }
  function clean(p, i) {
    if (p?.battleBase) p = { ...p, ...p.battleBase };
    const s = mons.get(p.species);
    const names = Array.isArray(p.moves) ? p.moves.filter((n) => n !== '' && n != null) : [];
    if (
      !names.length ||
      names.length > 4 ||
      new Set(names).size !== names.length ||
      names.some((n) => !moves.has(n) || !s.moves.includes(n))
    ) {
      fail(i + 1 + '번째 포켓몬의 습득 가능한 기술을 중복 없이 1~4개 입력해 주세요.');
    }
    // A previous battle may have temporarily exchanged an item or ability.
    const item = (p.baseItem ?? p.item) || s.requiredItem || '',
      ability = (p.baseAbility ?? p.ability) || s.abilities[0];
    const set = {
      species: p.species,
      moves: names,
      item,
      ability,
      nature: p.nature || 'Serious',
      points: { ...p.points },
      hpPercent: 100,
      selected: true,
      firstTurn: true,
    };
    if (
      (s.requiredItem && s.requiredItem !== item) ||
      (item && !items.has(item)) ||
      !s.abilities.includes(ability) ||
      !B.validatePokemon(set).valid
    ) {
      fail(i + 1 + '번째 포켓몬의 특성·도구·성격과 능력치 배분을 확인해 주세요.');
    }
    return set;
  }
  function evolution(p) {
    const s = mons.get(items.get(p.item)?.megaStone?.[p.species]);
    if (!s?.mega || s.requiredItem !== p.item || p.moves.some((n) => !s.moves.includes(n))) return null;
    return { ...p, species: s.name, ability: s.abilities[0] };
  }
  function enter(p, field = {}) {
    const f = { ...field };
    if (weather[p.ability]) f.weather = weather[p.ability];
    if (terrain[p.ability]) f.terrain = terrain[p.ability];
    return f;
  }
  function consumeSeed(p, field) {
    if (!field.terrain || p.item !== field.terrain + ' Seed' || p.ability === 'Klutz') return p;
    const stat = ['Grassy', 'Electric'].includes(field.terrain) ? 'def' : 'spd';
    return {
      ...p,
      item: '',
      itemState: 'used',
      boosts: { [stat]: p.ability === 'Contrary' ? -1 : 1 },
      abilityOn: p.ability === 'Unburden',
    };
  }
  // Score each possible duel only once per combination of set, weather and terrain.
  // Other teammates are deliberately hidden from the turn policy.
  function evaluate(p, foe, field) {
    const result = g.Coach.rank({
      // Keep published lineup scores comparable to the pre-battle evaluation.
      // In-battle item costs and automatic locks are evaluated after selection.
      previewOnly: true,
      team: [consumeSeed(p, field)],
      active: 0,
      unseenReserve: true,
      foe: { species: foe.species, hpPercent: 100, firstTurn: true },
      field,
    });
    if (!result.opponent) fail(mon(p) + ' 대 ' + mon(foe) + '의 설정을 계산할 수 없습니다.');
    const action = result.actions[0];
    if (!result.candidates.length || p.species === 'Ditto') {
      return { value: 0, move: '', detail: '변신 전후의 대면을 추정하기 어렵습니다.' };
    }
    if (!action) {
      const support = p.moves.find((n) => moves.get(n).category === 'Status');
      return {
        value: support ? -24 : -57,
        move: '',
        detail: support ? '지원 기술의 사용 조건 확인 필요' : '유효한 직접 공격을 찾지 못함',
      };
    }
    const isStatus = moves.get(action.name).category === 'Status';
    const detail = isStatus
      ? action.reason.replace(/\.$/, '')
      : action.reason.replace('예상 피해', '명중 시 피해') +
        (action.name === 'Sucker Punch' ? ' · 상대 공격 시' : '') +
        (action.detail.includes('1타 생존 보정') ? ' · 1타 생존 가정' : '');
    // Limit the influence of isolated KO rolls or extreme losing matchups.
    const value = 64 * Math.tanh(action.baseScore / 64);
    return { value, move: action.name, detail, isStatus };
  }
  function setup(lead, p) {
    if (p === lead) return null;
    const f = enter(lead);
    for (const kind of [f.weather, f.terrain]) {
      if (!kind) continue;
      if (boosts[kind] === p.ability) {
        return {
          value: 4,
          reason:
            fieldNames[kind] +
            ' 상태에서 ' +
            mon(p) +
            '의 ' +
            subject(label(abilities, p.ability)) +
            ' 스피드를 높입니다.',
        };
      }
      if (p.item === kind + ' Seed' && p.ability === 'Unburden') {
        return {
          value: 4,
          reason:
            fieldNames[kind] +
            ' 상태에서 ' +
            subject(mon(p)) +
            ' ' +
            suffix(label(items, p.item), '을', '를') +
            ' 소비하면 곡예로 스피드가 오릅니다.',
        };
      }
      const fastMoves =
        kind === 'Rain' ? ['Electro Shot'] : kind === 'Sun' ? ['Solar Beam', 'Solar Blade'] : [];
      const m = p.moves.find((n) => fastMoves.includes(n));
      if (m)
        return {
          value: 3,
          reason:
            fieldNames[kind] +
            ' 상태에서 ' +
            subject(mon(p)) +
            ' ' +
            suffix(label(moves, m), '을', '를') +
            ' 한 턴에 사용할 수 있습니다.',
        };
    }
    return null;
  }
  function describe(p, row, foe, lead) {
    const who = mon(p),
      target = mon(foe),
      move = label(moves, row.move);
    const prefix = (lead ? '선봉 ' : '후속 ') + topic(who) + ' 상대 ' + target;
    if (!move) {
      if (p.species === 'Ditto' || foe.species === 'Ditto')
        return prefix + ' 대면에서 변신 후 얻는 기술에 따라 역할이 달라집니다.';
      const support = p.moves.find((n) => moves.get(n).category === 'Status');
      return (
        prefix +
        ' 대면에서 ' +
        (support
          ? label(moves, support) + ' 사용 조건을 먼저 확인해야 합니다.'
          : '유효한 공격이 없어 다른 선출로 교체할 준비가 필요합니다.')
      );
    }
    if (row.isStatus) return prefix + ' 앞에서 ' + via(move) + ' ' + row.detail + '.';
    return prefix + ' 견제에 ' + suffix(move, '을', '를') + ' 씁니다 (' + row.detail + ').';
  }
  function scoreLine(pick, players, foes, getRow) {
    const [lead] = players,
      field = enter(lead);
    const cols = players.map((p, k) => getRow(p, k ? enter(p, field) : field));
    const orders = foes.map((_, j) => [0, 1, 2].sort((a, b) => cols[b][j].value - cols[a][j].value));
    const scores = players.map((_, k) => orders.map((order, j) => cols[order[k]][j].value));
    const opening = cols[0].map((x) => x.value),
      options = players.map((p) => setup(lead, p)).filter(Boolean);
    // A reliable lead, broad coverage, an alternative if a counter is lost,
    // and the weakest matchup all matter. Both backups are unordered.
    let score =
      0.27 * mean(opening) +
      0.08 * Math.min(...opening) +
      0.3 * mean(scores[0]) +
      0.13 * mean(scores[1]) +
      0.06 * mean(scores[2]) +
      0.16 * Math.min(...scores[0]);
    if (lead.moves.some((n) => pivots.has(n) && cols[0].some((v) => v.move === n))) score += 1.5;
    if (lead.moves.some((n) => hazards.has(n) && cols[0].some((v) => v.move === n))) score += 1.5;
    score += options.reduce((sum, x) => sum + x.value, 0);
    return { pick, score, players, cols, orders, options };
  }
  function explain({ pick, score, players, cols, orders, options }, foes) {
    const best = orders.map((order, j) => cols[order[0]][j]);
    const matches = orders.map((order, j) => ({
      index: pick[order[0]],
      move: best[j].move,
      detail: best[j].detail,
    }));
    const biggest = (fn) => foes.reduce((n, _, j) => (fn(j) > fn(n) ? j : n), 0);
    const weak = biggest((j) => -best[j].value);
    const answer = players[orders[weak][0]];
    const caution =
      '상대 ' +
      mon(foes[weak]) +
      ' 대면이 가장 까다로우므로 ' +
      (best[weak].move
        ? '내 ' + mon(answer) + '의 체력을 남겨 ' + label(moves, best[weak].move) + ' 사용 기회를 잡으세요.'
        : '무리하게 교체하지 말고 상대 기술을 먼저 확인하세요.');
    const help = biggest((j) => best[j].value - cols[0][j].value);
    let synergy;
    if (options.length)
      synergy =
        mon(players[0]) +
        '의 ' +
        label(abilities, players[0].ability) +
        ' 특성으로 만든 ' +
        options[0].reason;
    else if (orders[help][0] !== 0)
      synergy =
        '상대 ' +
        mon(foes[help]) +
        ' 대면에서는 선봉보다 내 ' +
        subject(mon(players[orders[help][0]])) +
        ' 유리하므로 이 후속의 체력을 아껴 두세요.';
    else
      synergy =
        mon(players[0]) +
        '의 대면 평가가 여섯 상대 모두에서 가장 높아 후속 둘은 선봉이 소모된 뒤를 맡습니다.';
    const highlighted = new Set();
    const reasons = players.map((p, k) => {
      // Prefer an opponent for which this member has a distinctive contribution.
      const j = biggest(
        (j) =>
          cols[k][j].value +
          0.35 * (cols[k][j].value - Math.max(...cols.filter((_, n) => n !== k).map((c) => c[j].value))) +
          (cols[k][j].move ? 200 : 0) -
          (highlighted.has(j) ? 10 : 0),
      );
      highlighted.add(j);
      return describe(p, cols[k][j], foes[j], k === 0);
    });
    const matchups = [];
    foes.forEach((foe, j) => {
      matchups[foe.slot] = matches[j];
    });
    return { pick, score: Math.round(score * 100) / 100, reasons, synergy, caution, matchups };
  }
  function rank(team, preview) {
    if (!Array.isArray(team) || team.length < 3 || team.length > 6)
      fail('내 파티를 3~6마리로 구성해 주세요.');
    if (!Array.isArray(preview) || preview.length !== 6) fail('상대 포켓몬 6마리를 입력해 주세요.');
    if (!B?.dataStatus || !g.Coach?.rank) fail('배틀 계산기를 불러올 수 없습니다.');
    if (!B.dataStatus().revision) B.setData(data);
    check(
      team.map((p) => p?.species),
      '내',
    );
    check(preview, '상대');
    const sets = team.map(clean),
      megas = sets.map(evolution);
    const foes = preview
      .map((species, slot) => ({ species, slot }))
      .sort((a, b) => (a.species < b.species ? -1 : 1));
    const cache = new Map();
    function getRow(p, field) {
      const key = [p.species, field.weather, field.terrain].join('|');
      if (!cache.has(key))
        cache.set(
          key,
          foes.map((f) => evaluate(p, f, field)),
        );
      return cache.get(key);
    }
    const out = [];
    for (let a = 0; a < sets.length; ++a)
      for (let b = 0; b < sets.length; ++b)
        for (let c = b + 1; c < sets.length; ++c) {
          if (a === b || a === c) continue;
          const pick = [a, b, c];
          const fixed = pick.filter((i) => mons.get(sets[i].species).mega);
          if (fixed.length > 1) continue;
          const choices = fixed.length ? [-1] : [-1, ...pick.filter((i) => megas[i])];
          let best;
          for (const mega of choices) {
            const variant = pick.map((i) => (i === mega ? megas[i] : sets[i]));
            const line = scoreLine(pick, variant, foes, getRow);
            if (!best || line.score > best.score) best = line;
          }
          out.push(explain(best, foes));
        }
    if (!out.length) fail('메가진화한 폼은 한 번에 한 마리만 선출할 수 있습니다.');
    return out.sort(
      (a, b) => b.score - a.score || a.pick[0] - b.pick[0] || a.pick[1] - b.pick[1] || a.pick[2] - b.pick[2],
    );
  }
  g.Trio = { rank };
})(window);
