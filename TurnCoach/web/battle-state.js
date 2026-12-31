// Persistent battle facts, scoped to one party. No screenshots or OCR strings are saved.
window.BattleState = (() => {
  'use strict';
  const stats = {
    atk: '공격',
    def: '방어',
    spa: '특공',
    spd: '특방',
    spe: '스피드',
    accuracy: '명중',
    evasion: '회피',
  };
  const sideKeys = {
    isTailwind: '순풍',
    isReflect: '리플렉터',
    isLightScreen: '빛의장막',
    isAuroraVeil: '오로라베일',
    isSR: '스텔스록',
    isStickyWeb: '끈적끈적네트',
    spikes: '압정',
    toxicSpikes: '독압정',
  };
  const globalKeys = {
    weather: '날씨',
    terrain: '필드',
    isTrickRoom: '트릭룸',
    isMagicRoom: '매직룸',
    isGravity: '중력',
  };
  const sideNames = { attackerSide: '내', defenderSide: '상대' };
  const paths = [
    ...Object.keys(globalKeys),
    ...Object.keys(sideNames).flatMap((k) => Object.keys(sideKeys).map((x) => k + '.' + x)),
  ];
  const names = Object.fromEntries(
    ['species', 'items', 'abilities', 'moves'].map((k) => [
      k,
      new Map(CHAMPIONS_DATA[k].map((x) => [x.name, x.ko])),
    ]),
  );
  const name = (k, v) => names[k].get(v) || v || '';
  const conditions = { par: '마비', brn: '화상', psn: '독', tox: '맹독', frz: '얼음', slp: '잠듦' };
  const fields = {
    Rain: '비',
    Sun: '쾌청',
    Snow: '눈',
    Sand: '모래바람',
    Psychic: '사이코필드',
    Misty: '미스트필드',
    Grassy: '그래스필드',
    Electric: '일렉트릭필드',
  };
  const dead = (p) =>
    !!p && (p.fainted === true || p.hpPercent === 0 || p.currentHP === 0 || p.status === 'fnt');
  const dex = new Map(CHAMPIONS_DATA.species.map(p => [p.name, p.num]));
  // A named faint can finish OCR after its replacement has entered. Never
  // redirect a late message to the new active, an unselected or a preview slot.
  function bench(s, e) {
    if (e.kind !== 'faint' || !e.bench || !dex.has(e.species)) return;
    const own = e.side === 'own';
    if (!own && e.side !== 'foe') return;
    const active = own ? s.team[s.active] : s.foe?.species ? s.foe : s.tracker?.lastFoe;
    if (dex.get(active?.species) === dex.get(e.species)) return;
    const entries = own ? s.team.filter(p => p?.selected) : Object.values(s.seen || {});
    const found = entries.filter(p => p?.species === e.species);
    return found.length === 1 ? found[0] : undefined;
  }
  const clamp = (n, l, u) => Math.min(u, Math.max(l, n));
  function info(s) {
    return (s.tracker ??= { turn: 1, timers: {}, log: [] });
  }
  function note(s, text, via = '직접', action = '', sourceTurn) {
    const t = info(s);
    // Confirmation can occur one command after the recorded event.
    // Keep the original turn on the entry without moving the live clock.
    const turn = sourceTurn === t.turn - 1 && sourceTurn > 0 ? sourceTurn : t.turn;
    t.seq = (t.seq || 0) + 1;
    t.log.unshift({ turn, text, via, seq: t.seq, ...(action ? { action } : {}) });
    t.log.length = Math.min(t.log.length, 40);
  }
  function exit(p) {
    if (!p) return;
    p.boosts = {};
    p.trapped = p.taunted = p.firstTurn = false;
    p.lockedMove = '';
    delete p.choiceMove;
    delete p.choiceHint;
    delete p.lastUsed;
    delete p.separateLock;
    delete p.abilityState;
    delete p.abilityOn;
    delete p.fireBoost;
  }
  function hp(p, value, manual = false) {
    if (!p || !Number.isFinite(value) || value < 0 || value > 100 || (!manual && dead(p) && value !== 0))
      return false;
    p.hpPercent = value;
    delete p.currentHP;
    if (value === 0) {
      p.fainted = true;
      exit(p);
    } else {
      delete p.fainted;
      if (p.status === 'fnt') delete p.status;
    }
    return true;
  }
  function fresh(p) {
    if (p.baseItem !== undefined) p.item = p.baseItem;
    if (p.baseAbility !== undefined) p.ability = p.baseAbility;
    if (p.battleBase) {
      Object.assign(p, p.battleBase);
      delete p.battleBase;
    }
    for (const k of ['status', 'baseItem', 'baseAbility', 'itemState', 'itemConsumed', 'itemLost'])
      delete p[k];
    hp(p, 100, true);
    exit(p);
  }
  function init(s) {
    info(s);
    for (const p of [...s.team, s.foe, ...Object.values(s.seen || {}), s.tracker.lastFoe]) {
      if (dead(p)) hp(p, 0);
      // Up to v1.8 the single lock field was cleared when the item was lost.
      else if (p?.lockedMove && !p.separateLock && !p.choiceMove && window.Coach?.choiceItem?.(p)) {
        p.choiceMove = p.lockedMove;
        p.lockedMove = '';
      }
    }
  }
  const get = (f, path) => path.split('.').reduce((v, k) => v?.[k], f);
  function put(f, path, v) {
    if (!paths.includes(path)) return;
    const [a, b] = path.split('.');
    if (b) (f[a] ??= {})[b] = v;
    else f[a] = v;
  }
  function fieldName(path, v) {
    const [a, b] = path.split('.');
    return b
      ? sideNames[a] + ' ' + sideKeys[b] + (typeof v === 'number' && v ? ' ' + v + '겹' : '')
      : fields[v] || globalKeys[a];
  }
  function duration(path, v) {
    if (!v) return 0;
    if (path.endsWith('isTailwind')) return 4;
    if (path in globalKeys || /\.(isReflect|isLightScreen|isAuroraVeil)$/.test(path)) return 5;
    return 0;
  }
  const screenMoves = new Map([
    ['Aurora Veil', 'isAuroraVeil'],
    ['Reflect', 'isReflect'],
    ['Light Screen', 'isLightScreen'],
    ['Tailwind', 'isTailwind'],
  ]);
  // The announcement alone cannot establish success. Return a proposed
  // change for explicit confirmation, without modifying the battle.
  function screenEvent(e) {
    if (e?.kind !== 'move' || !['own', 'foe'].includes(e.side) || !e.species) return null;
    const key = screenMoves.get(e.value);
    return key ? { kind: 'side', side: e.side, key, value: true, species: '' } : null;
  }
  // A reveal (even Knock Off) can identify what was held at setup.
  // Receiving an item later must not extend existing screens.
  function checkClay(s, p, acquired = false) {
    if (!p?.species || !p.item) return;
    for (const timer of Object.values(info(s).timers)) {
      if (!timer.possibleClay || timer.setter !== p.species) continue;
      if (!acquired && timer.estimate && p.item === 'Light Clay') timer.left += 3;
      delete timer.possibleClay;
      delete timer.setter;
    }
  }
  function timerFor(s, path, v) {
    const d = duration(path, v);
    if (!d) return null;
    const timer = { left: d, estimate: true };
    // With a screen, we know which side set it. Weather messages omit the
    // setter, so guessing the rock from either active would overstate its life.
    if (d === 5 && path.includes('.')) {
      const own = path.startsWith('attackerSide.');
      const p = own ? s.team[s.active] : s.foe?.species ? s.foe : info(s).lastFoe;
      if (
        !p?.itemState &&
        !p?.itemConsumed &&
        !p?.itemLost &&
        !s.field.isMagicRoom &&
        (p?.ability !== 'Klutz' || p.abilityState === 'suppressed')
      ) {
        if (p?.item === 'Light Clay') timer.left += 3;
        else if (!own && !p?.item) {
          timer.possibleClay = true;
          if (p?.species) timer.setter = p.species;
        }
      }
    }
    return timer;
  }
  function change(s, path, v, via, restart = false, sourceTurn) {
    if (!paths.includes(path)) return false;
    const old = get(s.field, path);
    if ((!old && !v) || (old === v && !restart)) return false;
    const t = info(s);
    if (path === 'terrain') delete t.hudTerrain;
    put(s.field, path, v);
    delete t.timers[path];
    const timer = timerFor(s, path, v);
    if (timer) t.timers[path] = timer;
    note(s, fieldName(path, v || old) + (v ? ' 시작' : ' 종료'), via, '', sourceTurn);
    return true;
  }
  function advance(s, to, via) {
    const t = info(s);
    if (!Number.isInteger(to) || to <= t.turn || to > 999) return false;
    const n = to - t.turn;
    t.turn = to;
    t.turnVia = via || '턴 번호';
    // An incoming forced replacement has not yet had its first command.
    // An ordinary voluntary switch has already spent its turn on entry.
    const opener = n === 1 && t.afterFaint === s.active ? s.team[s.active] : null;
    delete t.afterFaint;
    if (dead(s.team[s.active])) t.downAtBoundary = s.active;
    else delete t.downAtBoundary;
    // A HUD counter alone does not specify remaining turns. Only carry it
    // through the current turn, unless the log or player has taken over.
    if (t.hudTerrain) {
      if (s.field.terrain === t.hudTerrain.value) delete s.field.terrain;
      delete t.hudTerrain;
    }
    delete t.ignoreHudTerrain;
    for (const p of [...s.team, s.foe, t.lastFoe]) if (p?.firstTurn && p !== opener) p.firstTurn = false;
    for (const [path, timer] of Object.entries(t.timers)) {
      timer.left -= n;
      if (timer.left <= 0)
        change(
          s,
          path,
          path === 'weather' || path === 'terrain' ? '' : false,
          timer.estimate ? '만료 추정' : '턴 경과',
        );
    }
    return true;
  }
  const who = (e) => (e.side === 'own' ? '내 ' : '상대 ') + name('species', e.species);
  function describe(e) {
    const v = e.value,
      label = who(e) + ' ';
    switch (e.kind) {
      case 'move':
        return label + name('moves', v) + ' 사용';
      case 'lock':
        return label + name('moves', v) + ' 구애 고정';
      case 'end':
        return (
          '대전 종료 · ' +
          ({ win: '승리', loss: '패배', draw: '무승부', unknown: '결과 미정' }[v] || '결과 미정')
        );
      case 'turn':
        return v + '턴으로 이동';
      case 'turnEnd':
        return (v || '이번 ') + '턴 종료';
      case 'faint':
        return label + '기절';
      case 'ability':
        return label + name('abilities', v) + ' 확인';
      case 'boost':
        return label + stats[e.key] + (e.absolute ? ' 설정 ' : ' ') + (v > 0 ? '+' : '') + v;
      case 'item':
        return (
          label +
          name('items', e.item) +
          ' ' +
          ({ revealed: '확인', removed: '제거', used: '소모', acquired: '획득' }[v] || '변경')
        );
      case 'status':
        return label + (conditions[v] || '상태 회복');
      case 'volatile':
        return label + (e.key === 'trapped' ? '교체 불가' : '도발') + (v ? ' 적용' : ' 해제');
      case 'clearBoosts':
        return (e.side === 'both' ? '양쪽 ' : label) + '랭크 초기화';
      case 'weather':
      case 'terrain':
        return v ? fields[v] + ' 시작' : globalKeys[e.kind] + ' 종료';
      case 'side':
      case 'field':
        return (
          (e.kind === 'side' ? (e.side === 'own' ? '내 ' : '상대 ') + sideKeys[e.key] : globalKeys[e.key]) +
          (v ? ' 시작' : ' 해제')
        );
      default:
        return '';
    }
  }
  function apply(s, e, via = '메시지') {
    const t = info(s),
      v = e.value,
      key = e.key;
    const own = s.team[s.active],
      foe = s.foe?.species ? s.foe : t.lastFoe;
    if (e.kind === 'turn') return advance(s, v, via);
    if (e.kind === 'turnEnd') return Number.isInteger(v) && v >= 1 && advance(s, v + 1, via);
    if (e.kind === 'weather' || e.kind === 'terrain' || e.kind === 'field')
      return change(s, e.kind === 'field' ? key : e.kind, v, via, true);
    if (e.kind === 'side') {
      if (!['own', 'foe'].includes(e.side)) return false;
      const path = (e.side === 'own' ? 'attackerSide.' : 'defenderSide.') + key;
      const levels = key === 'spikes' ? 3 : key === 'toxicSpikes' ? 2 : 0;
      // A second read, including a delayed result after confirmation,
      // cannot refresh an active screen or overwrite a manual countdown.
      const next = levels ? (v ? Math.min(levels, 1 + (get(s.field, path) || 0)) : 0) : v;
      return change(s, path, next, via);
    }
    if (e.kind === 'clearBoosts' && e.side === 'both') {
      for (const p of [own, foe]) if (p) p.boosts = {};
      note(s, describe(e), via);
      return true;
    }
    if (!['own', 'foe'].includes(e.side)) return false;
    const p = e.bench ? bench(s,e) : e.side === 'own' ? own : foe;
    if (!p?.species || p.species !== e.species || dead(p)) return false;
    let extra = '';
    switch (e.kind) {
      case 'move': {
        if (!names.moves.has(v) || !window.Coach || !Coach.canUseMove(p, v, s.field)) return false;
        if (e.side === 'own' && !p.moves.includes(v)) return false;
        const dupe =
          p.lastUsed?.name === v && p.lastUsed?.turn === t.turn && Date.now() - p.lastUsed?.at < 7500;
        if (dupe) return false;
        p.lastUsed = { name: v, at: Date.now(), turn: t.turn };
        Coach.observeMove(p, v, s.field);
        p.firstTurn = false;
        if (p.choiceMove === v && Coach.itemActive(p, s.field)) extra = ' · 구애 고정';
        break;
      }
      case 'lock':
        if (
          !window.Coach ||
          !Coach.choiceItem(p) ||
          !Coach.itemActive(p, s.field) ||
          !p.moves.includes(v) ||
          p.choiceMove === v
        )
          return false;
        p.choiceMove = v;
        delete p.choiceHint;
        break;
      case 'faint':
        hp(p, 0);
        break;
      case 'boost': {
        if (!Object.prototype.hasOwnProperty.call(stats, key) || !Number.isInteger(v) || Math.abs(v) > 6) return false;
        const b = (p.boosts ??= {});
        const after = clamp(e.absolute ? v : (b[key] || 0) + v, -6, 6);
        if (after === (b[key] || 0)) return false;
        b[key] = after;
        extra = ' → ' + (after > 0 ? '+' : '') + after;
        break;
      }
      case 'item': {
        if (!names.items.has(e.item)) return false;
        if (v === 'revealed' && (p.itemState || p.item === e.item)) return false;
        if (e.side === 'own' && e.item !== p.item) p.baseItem ??= p.item || '';
        p.item = e.item;
        p.itemState = v === 'used' || v === 'removed' ? v : '';
        delete p.itemConsumed;
        window.Coach?.observeItem?.(p, v);
        if (e.side === 'foe') checkClay(s, p, v === 'acquired');
        if (e.item === 'White Herb' && v === 'used')
          for (const k of Object.keys(stats)) if (p.boosts?.[k] < 0) p.boosts[k] = 0;
        break;
      }
      case 'ability':
        if (!names.abilities.has(v) || p.ability === v) return false;
        if (e.side === 'own') p.baseAbility ??= p.ability || '';
        p.ability = v;
        break;
      case 'clearBoosts':
        p.boosts = {};
        break;
      case 'status':
        if (p.status === v) return false;
        p.status = v;
        break;
      case 'volatile':
        if (!['taunted', 'trapped'].includes(key)) return false;
        p[key] = v;
        break;
      default:
        return false;
    }
    note(s, describe(e) + extra, via, e.kind === 'move' ? e.side : '',
      e.kind === 'boost' || e.kind === 'faint' ? e.sourceTurn : undefined);
    return true;
  }
  return {
    init,
    info,
    note,
    hp,
    dead,
    bench,
    fresh,
    exit,
    get,
    put,
    change,
    screenEvent,
    timerFor,
    checkClay,
    fieldName,
    paths,
    duration,
    globalKeys,
    sideKeys,
    stats,
    advance,
    describe,
    apply,
  };
})();
