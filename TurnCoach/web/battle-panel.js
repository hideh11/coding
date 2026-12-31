'use strict';
window.TrackPanel = (() => {
  const B = BattleState;
  const items = {
    'Focus Sash': 'HP가 가득 찼을 때 일격을 1 HP로 버팀',
    'Air Balloon': '터지기 전 땅 기술 회피 · 중력 중 예외',
    'Life Orb': '공격기 위력 증가 · 반동 주의',
    'Choice Band': '공격 증가 · 한 기술 고정',
    'Choice Scarf': '스피드 증가 · 한 기술 고정',
    'Choice Specs': '특공 증가 · 한 기술 고정',
    'Assault Vest': '특방 증가 · 변화기 제한',
    Leftovers: '턴 종료 시 HP 회복',
    'Black Sludge': '독 타입은 회복 · 그 외는 피해',
    'Sitrus Berry': 'HP 절반 이하에서 회복',
    'Lum Berry': '상태 이상·혼란 회복',
    'Rocky Helmet': '접촉한 상대에게 피해',
    'Light Clay': '장막 지속 턴 연장',
    'Damp Rock': '비 지속 턴 연장',
    'Heat Rock': '쾌청 지속 턴 연장',
    'Smooth Rock': '모래바람 지속 턴 연장',
    'Icy Rock': '눈 지속 턴 연장',
    'Terrain Extender': '필드 지속 턴 연장',
    'Heavy-Duty Boots': '진입 시 설치기 효과 방지',
    'Shed Shell': '교체를 막는 효과 무시',
    'White Herb': '하락한 능력치 랭크 회복',
    'Mental Herb': '도발 등 일부 방해 효과 회복',
    'Weakness Policy': '약점 피격 시 공격·특공 상승',
    Eviolite: '진화 가능하면 방어·특방 증가',
    'Flame Orb': '턴 종료 시 화상 유발',
    'Toxic Orb': '턴 종료 시 맹독 유발',
  };
  function fieldNotes() {
    const f = S.field;
    const effects = [
      {
        Sun: '쾌청 · 불꽃 강화, 물 약화',
        Rain: '비 · 물 강화, 불꽃 약화',
        Sand: '모래바람 · 바위의 특방 상승, 턴 종료 피해 주의',
        Snow: '눈 · 얼음의 방어 상승',
      }[f.weather],
      {
        Grassy: '그래스 · 접지 시 회복, 지진 피해 감소',
        Electric: '일렉트릭 · 접지 시 수면 방지',
        Misty: '미스트 · 접지 시 상태 이상 방지, 드래곤 피해 감소',
        Psychic: '사이코 · 접지한 상대에게 선제공격 제한',
      }[f.terrain],
      f.isGravity && '중력 · 공중의 대상도 땅 공격에 주의',
      f.isTrickRoom && '트릭룸 · 같은 우선도에서 느린 쪽이 먼저 행동',
      f.isMagicRoom && '매직룸 · 지닌 도구의 효과 정지',
    ];
    for (const side of ['attackerSide', 'defenderSide']) {
      const a = f[side] || {},
        prefix = side === 'attackerSide' ? '내 진영' : '상대 진영';
      const parts = [
        a.isTailwind && '스피드 상승',
        a.isReflect && '물리 피해 감소',
        a.isLightScreen && '특수 피해 감소',
        a.isAuroraVeil && '물리·특수 피해 감소',
        (a.isSR || a.spikes) && '교체 피해 주의',
        a.toxicSpikes && '교체 시 독 주의',
        a.isStickyWeb && '교체 시 스피드 하락 주의',
      ].filter(Boolean);
      if (parts.length) effects.push(prefix + ' · ' + parts.join(', '));
    }
    return effects
      .filter(Boolean)
      .map((v) => '<small>' + h(v) + '</small>')
      .join('');
  }
  let epoch = 0,
    undo = null,
    pending = null;
  const recent = new Map();
  const lastRanks = new Map();
  const departures = new Map(), zeroPlates = new Map();
  // Never persist camera observations, menu state or countdown readings.
  const watch = TurnWatch.create();
  let turnCheck = false;
  const watchOn = () => S.autoTurns !== false;
  // A log can show earlier turns. Keep agreement state only while the
  // latest page remains visible, independent of dialogue OCR.
  let historySample = null, blockedHeader = null;
  // Only confirmed effects belong to the persistent field. Retain an
  // unresolved announcement separately over one command boundary.
  const screens = ['isAuroraVeil', 'isReflect', 'isLightScreen', 'isTailwind'];
  const paths = ['attackerSide', 'defenderSide'].flatMap((s) => screens.map((k) => s + '.' + k));
  const screenPath = (e) => (e.side === 'own' ? 'attackerSide.' : 'defenderSide.') + e.key;
  const isScreen = (e) => e.kind === 'side' && screens.includes(e.key);
  const hints = new Map();
  let lastCast = null, hud = null, historyRead = null;
  function clearScreens() {
    hints.clear();
    lastCast = hud = historyRead = null;
  }
  function pruneScreens() {
    const t = B.info(S);
    for (const [path, hint] of hints) {
      if (hint.tracker !== t || t.turn < hint.turn || t.turn > hint.turn + 1 ||
          !!B.get(S.field, path) === hint.e.value) hints.delete(path);
    }
    if (lastCast && (hints.get(screenPath(lastCast.e)) !== lastCast ||
        Date.now() - lastCast.at > 6500)) lastCast = null;
    if (hud && (hud.tracker !== t || hud.turn !== t.turn)) hud = null;
  }
  function suggest(e, turn, origin, cast = false) {
    const path = screenPath(e);
    if (!!B.get(S.field, path) === e.value) {
      hints.delete(path);
      return;
    }
    const hint = { e, turn, origin, at: Date.now(), tracker: B.info(S), setter: target(e)?.species };
    hint.initial = B.timerFor(S, path, e.value);
    hints.set(path, hint);
    if (cast) lastCast = hint;
  }
  function screenHud(found) {
    if (!screens.includes(found.screen) || finished() || S.autoMessages === false) return;
    // A fraction may be elapsed or remaining. Show it verbatim, without
    // guessing a side, restarting a timer or setting an absolute turn.
    const t = B.info(S);
    const key = [t.turn, found.screen, found.side, found.counter].join('/');
    if (hud?.id === key || paths.some((p) => p.endsWith('.' + found.screen) &&
        (!found.side || p === screenPath({ side: found.side, key: found.screen })) && B.get(S.field, p))) return;
    hud = { ...found, id: key, tracker: t, turn: t.turn };
    render();
  }
  function ribbon() {
    pruneScreens();
    const hint = [...hints.keys()][0];
    if (hint || (hud && !hud.dismissed))
      return btn('track', h((hint ? B.fieldName(hint, true) : B.sideKeys[hud.screen] + ' ' + hud.counter) + ' 확인'), 'plain tc-ribbon');
    const timers = B.info(S).timers;
    const rows = paths.filter((p) => timers[p] && B.get(S.field, p)).map((p) =>
      B.fieldName(p, true).replace('오로라베일', '베일').replace('빛의장막', '빛장막') +
      ' ' + timers[p].left + '턴' + (timers[p].possibleClay ? '?' : ''));
    for (const [p, side] of [[mine(), '내'], [activeFoe(), '상대']]) {
      const values = Object.entries(B.stats).filter(([k]) => p?.boosts?.[k]);
      if (values.length) rows.push(side + ' ' + values.map(([k,v]) => v + signed(p.boosts[k])).join(' '));
    }
    if (!rows.length) return '';
    return btn('track', h(rows.slice(0, 2).join(' · ') + (rows.length > 2 ? ' 외 ' + (rows.length - 2) : '')), 'plain tc-ribbon');
  }
  function screenControls() {
    if (finished()) return '';
    const prompts = [...hints].map(([path, hint]) =>
      `<div class="tc-pending"><b>${h(B.fieldName(path, true))} ${hint.e.value ? '시작' : '종료'} 확인</b>
      <small>${hint.turn}턴 · ${h(hint.origin)}</small><div class="pair">
      ${btn('screenSkip', '아니요', 'soft', path)}${btn('screenYes', '반영', 'primary', path)}</div></div>`).join('');
    const read = hud && !hud.dismissed ? `<div class="tc-pending"><b>${h(B.sideKeys[hud.screen] + ' ' + hud.counter)}</b>
      <small>상단 표시를 읽었습니다. 진영을 선택한 뒤 남은 턴을 확인하세요.</small><div class="triple">
      ${hud.side === 'foe' ? '' : btn('screenHud', '내 진영', 'sub', 'own')}
      ${hud.side === 'own' ? '' : btn('screenHud', '상대 진영', 'sub', 'foe')}
      ${btn('screenHud', '무시', 'soft', 'skip')}</div></div>` : '';
    return prompts + read;
  }
  function screenButtons() {
    if (finished()) return '';
    return `<div class="tc-screens">${paths.map((path) => {
      const active = !!B.get(S.field, path);
      return btn('toggleScreen', h(B.fieldName(path, true)) + (active ? ' 해제' : ' 추가'), active ? 'sub' : 'soft', path);
    }).join('')}</div>`;
  }
  function setScreen(path, hint) {
    if (modal !== 'track' || !paths.includes(path) || finished()) return;
    const t = B.info(S);
    if (hint && (hint.tracker !== t || t.turn < hint.turn || t.turn > hint.turn + 1)) return show();
    const value = hint ? hint.e.value : !B.get(S.field, path);
    hints.delete(path);
    record(() => {
      if (!B.change(S, path, value, hint ? '메시지 확인' : '직접', false, hint?.turn)) return;
      if (value && hint) {
        const timer = t.timers[path];
        timer.left -= t.turn - hint.turn;
        if (hint.setter !== target(hint.e)?.species && hint.initial) {
          // A switch after an announcement must not lend the next
          // Pokémon's Light Clay to the earlier setter.
          t.timers[path] = { ...hint.initial, left: hint.initial.left - (t.turn - hint.turn) };
        }
      }
    });
    show();
  }
  // A latest log contains the *completed* turn. Its body and undo key
  // keep that number. Only the command clock uses its successor.
  async function readLogScreens(canvas, completed, tracker) {
    if (!canvas || S.autoMessages === false || !window.HAS_MESSAGE_OCR || MessageReader.busy ||
        historyRead?.turn === completed && historyRead.tracker === tracker) return;
    const job = historyRead = { tracker, turn: completed };
    try {
      const out = await MessageReader.read(canvas, true);
      if (historyRead !== job || historySample?.number !== completed || tracker !== B.info(S) ||
          tracker.turn !== completed + 1 || S.autoMessages === false || !watchOn() || !live ||
          held || modal || remoteState || page !== 0 || finished()) return;
      if (!out?.text) return;
      const parsed = EventText.parse(out.text, ctx());
      const changes = parsed.filter(isScreen);
      // Never replay a log automatically. A named knockout may describe
      // a Pokémon already replaced; a rank change must still be active.
      const ranks = parsed.filter((e) => e.kind === 'boost' &&
        e.species === target(e)?.species && !B.dead(target(e)) &&
        lastRanks.get(rankId(e))?.turn !== completed &&
        !tracker.log.some((line) => line.turn === completed && line.text.includes(' ' + B.stats[e.key] + ' ') &&
          (e.side === 'foe' ? line.text.startsWith('상대 ') : line.text.startsWith('내 '))));
      // The history screen shows a completed turn. A KO there can recover
      // a missing bench record, never overwrite a currently visible slot.
      const review = [...ranks, ...namedFaints(out.text, true).filter(e => e.bench)];
      if (review.length && !pending) pending = {
        events: review.map((e) => ({ ...e, baseline: stage(e), review: true, sourceTurn: completed })),
        match: match(), history: true,
      };
      if (!changes.length && !review.length) return;
      for (const e of changes) suggest(e, completed, '최신 대전 기록');
      render();
    } catch {
      // The numeric turn correction is independent of the Korean OCR worker.
    }
  }
  function historyFrame(found, canvas) {
    if (!found) {
      historyRead = null;
      historySample = blockedHeader = null;
      return '';
    }
    forgetCounter();
    rankPrefix = null;
    watch.reset();
    epoch++; // discard a previous dialogue job that returns over the log
    const t = B.info(S);
    const { turn: completed, latest } = found;
    if (!live || !watchOn() || held || modal || remoteState || page !== 0 || finished()) {
      historySample = historyRead = null;
      return '턴 자동 추적 중지됨';
    }
    if (!Number.isInteger(completed) || completed < 1 || completed > 999 || !latest ||
        completed + 1 < t.turn || completed === blockedHeader || completed === 999) {
      historySample = historyRead = null;
      if (completed && completed === blockedHeader) return '되돌린 턴 유지 · 기록을 닫아 주세요';
      if (completed && (!latest || completed + 1 < t.turn)) return '이전 기록 ' + completed + '턴 · 현재 ' + t.turn + '턴 유지';
      if (completed === 999) return '추적 한도 999턴 · 현재 턴 유지';
      return '턴 번호와 양쪽 화살표를 확인 중';
    }
    const current = completed + 1;
    const now = Date.now();
    const consistent = historySample?.number === completed && historySample.tracker === t &&
      now >= historySample.at && now - historySample.at < 4000;
    historySample = { number: completed, at: now, tracker: t };
    if (!consistent) {
      historyRead = null;
      return '기록 ' + completed + '턴 · 다시 확인 중';
    }
    const from = t.turn;
    const text = completed + '턴 종료 · 현재 ' + current + '턴';
    if (current > from) {
      const skipped = !!pending;
      if (!advance(current, '최신 기록 · ' + completed + '턴 종료', false, true)) return '현재 ' + from + '턴 유지';
      if (undo) undo.history = completed;
      // Advancing clears transient camera observations, including agreement.
      historySample = { number: completed, at: now, tracker: t };
      tip(from + '턴 → ' + current + '턴 보정' + (skipped && !pending ? ' · 미확인 메시지 제외' : ''));
    }
    turnCheck = false;
    void readLogScreens(canvas, completed, t);
    return text;
  }
  // The fraction belongs to an effect, never to the match. Compare two
  // stable observations across a full selection gap. Consume a change only
  // if the main detector has not already credited that boundary.
  let counterBase = null, counterRead = null, menuSerial = 0, menuGap = 0,
    menuLive = false, menuAt = 0, menuSize = '', rankPrefix = null;
  function forgetCounter() {
    counterBase = counterRead = null;
    menuSerial = menuGap = menuAt = 0;
    menuLive = false;
    menuSize = '';
  }
  function menuFrame(observed, down, size, time) {
    if (size !== menuSize || time < menuAt || time - menuAt > 5000) forgetCounter();
    menuSize = size;
    menuAt = time;
    menuLive = !down && observed.menu;
    if (!menuLive) {
      if (!down && observed.seconds == null) menuGap++;
      else menuGap = 0;
      return;
    }
    if (menuGap >= 2) menuSerial++;
    menuGap = 0;
  }
  function counter(found) {
    if (!live || !watchOn() || !menuLive || held || modal || remoteState || !found?.value ||
        page !== 0 || S.autoMessages === false || finished() || S.tracker.ignoreHudTerrain ||
        (S.field.terrain && S.field.terrain !== found.value)) return;
    const parts = /^([1-8])\/([58])$/.exec(found.counter);
    if (!parts || +parts[1] > +parts[2]) return;
    const t = B.info(S), now = Date.now(), value = +parts[1], key = found.value + '/' + parts[2];
    const next = { key, value, time: now, serial: menuSerial, tracker: t, turn: t.turn };
    const prev = counterRead;
    counterRead = next;
    if (!prev || prev.key !== key || prev.value !== value || prev.tracker !== t ||
        prev.serial !== menuSerial || now - prev.time < 180 || now - prev.time > 6000) return;
    const base = counterBase;
    counterBase = next;
    if (!base || base.tracker !== t || base.key !== key || now - base.time > 90000 ||
        now < base.time || menuSerial !== base.serial + 1 || base.turn !== t.turn ||
        Math.abs(value - base.value) !== 1 || pending?.events.some((e) => e.kind === 'end')) return;
    const reason = '명령 복귀 · 필드 표시 ' + base.value + ' → ' + value;
    if (advance(t.turn + 1, reason, true)) {
      watch.reset();
      next.turn = t.turn;
      tip(t.turn + '턴 · ' + reason);
    }
  }
  let statusSample = null, statusReview = null;
  const confirmed = {};
  function interrupt(disconnected = false) {
    if (disconnected) {
      confirmed.own = confirmed.foe = null;
      departures.clear();
      zeroPlates.clear();
    }
    statusSample = null;
    forgetCounter();
    rankPrefix = null;
    historySample = null;
    watch.reset();
  }
  function finished() {
    return ReplayPanel.phase() || !!S.tracker?.book?.ended || !!MatchBook.outcome();
  }
  function applyTerrain(found, auto) {
    // A fresh HUD reading is part of the just-observed turn. Keep Undo
    // available when a single terrain refresh is the only additional change.
    const attach = auto && undo?.turn && undo.after === signature();
    if (!B.change(S, 'terrain', found.value, '상단 표시')) return;
    delete S.tracker.timers.terrain;
    S.tracker.hudTerrain = found;
    save();
    if (attach) undo.after = signature();
    if (auto) render();
  }
  function advance(to, via, fromMenu = false, fromLog = false) {
    const t = B.info(S);
    if (finished() || !Number.isInteger(to) || to <= t.turn || to > 999) return false;
    if (!fromMenu) interrupt();
    // A named outgoing slot stays unavailable pending review. Other
    // corrections are only valid across one automatic turn boundary.
    const adjacent = (fromMenu || fromLog) && to === t.turn + 1;
    const carry = pending && !pending.history ? pending.events.filter((e) =>
      e.species === target(e)?.species && !B.dead(target(e)) &&
      (e.bench || (adjacent && pending.match === match() && !e.carried &&
        (e.kind === 'faint' || (e.kind === 'boost' && e.baseline === stage(e)))))) : [];
    pending = null;
    turnCheck = false;
    const changed = record(() => {
      if (B.advance(S, to, via)) {
        B.note(S, to + '턴 시작', via);
        if (carry.length) pending = { events: carry.map((e) => e.bench ? e :
          { ...e, carried: true, sourceTurn: to - 1 }), match: match() };
      }
    });
    if (changed && undo) undo.turn = true;
    return changed;
  }
  function watchFrame(image, scan) {
    if (
      !live ||
      !watchOn() ||
      held ||
      modal ||
      remoteState ||
      page !== 0 ||
      scan?.multiple ||
      !image?.width ||
      !image?.height ||
      finished()
    ) {
      interrupt();
      return;
    }
    const o = scan?.own,
      f = scan?.foe,
      t = B.info(S);
    const own = okName(o) && teamIndex(o.name) >= 0 ? sp(o.name)?.num : null;
    const foe = okName(f) ? sp(f.name)?.num : null;
    const board = own || foe ? {
      own, foe,
      hp: own && okHp(o) && o.hp > 0 ? o.hp : null,
      other: foe && okHp(f) && f.hp > 0 ? f.hp : null,
    } : null;
    const down = B.dead(mine()) || B.dead(activeFoe());
    const observed = CommandVision.scan(image);
    const now = Date.now();
    menuFrame(observed, down, image.width + '/' + image.height, now);
    const hit = watch.step({
      time: now,
      turn: t.turn,
      size: image.width + '/' + image.height,
      menu: observed.menu,
      down,
      seconds: !observed.menu && down ? null : observed.seconds,
      board,
    });
    if (!hit || t.turn >= 999) return;
    prune();
    if (hit.check || down || pending?.events.some(e => e.kind === 'end')) {
      // A possible match end or an unfinished forced switch needs review.
      if (hit.next) interrupt();
      turnCheck = true;
      render();
      return;
    }
    // Uncertain messages belong to the previous turn. They cannot veto
    // an independently confirmed turn or be replayed on a different matchup.
    const skipped = !!pending;
    if (advance(hit.next, '명령 복귀 · ' + hit.cause, true))
      tip(hit.next + '턴 · ' + hit.cause + (pending ? ' · 직전 기록 확인' :
        skipped ? ' · 미확인 메시지 제외' : ''));
  }

  function reset() {
    blockedHeader = null;
    RivalPanel.reset();
    statusReview = confirmed.own = confirmed.foe = null;
    clearScreens();
    interrupt();
    turnCheck = false;
    epoch++;
    undo = pending = null;
    recent.clear();
    departures.clear();
    zeroPlates.clear();
    lastRanks.clear();
    window.MessageReader?.reset();
  }
  function activeFoe() {
    return S.foe.species ? S.foe : S.tracker?.lastFoe || previousFoe || S.foe;
  }
  const ctx = () => ({ ...ForecastPanel.context(), foe: activeFoe() });
  const snapshot = () =>
    copy({
      team: S.team,
      active: S.active,
      foe: S.foe,
      seen: S.seen,
      field: S.field,
      tracker: S.tracker,
      source: S.source,
    });
  const signature = () => JSON.stringify(snapshot());
  function record(fn, options = {}) {
    const before = snapshot();
    fn();
    if (!S.foe.species && S.tracker?.lastFoe) previousFoe = S.tracker.lastFoe;
    if (!options.finish && JSON.stringify(before) === signature()) return false;
    save(options);
    if (S.tracker.book && !before.tracker.book)
      before.tracker.book = { id: S.tracker.book.id, started: S.tracker.book.started };
    undo = options.finish ? null : { before, after: signature() };
    render();
    return true;
  }
  function timed(path) {
    const t = B.info(S).timers[path];
    return (
      B.fieldName(path, B.get(S.field, path)) + (t ? ' ' + (t.estimate ? '약 ' : '') + t.left + '턴' : '') +
      (t?.possibleClay && t.estimate ? ' (빛의점토면 ' + (t.left + 3) + '턴)' : '')
    );
  }
  function effects() {
    return B.paths.filter((path) => B.get(S.field, path)).map(timed);
  }
  function details(p, short = false) {
    if (!p?.species) return '';
    const parts = [];
    if (p.status && cond[p.status]) parts.push(cond[p.status]);
    for (const [k, n] of Object.entries(B.stats)) {
      const v = p.boosts?.[k];
      if (v) parts.push(n + (v > 0 ? '+' : '') + v);
    }
    if (p.trapped) parts.push('교체 불가');
    if (p.taunted) parts.push('도발');
    if (p.abilityState === 'suppressed') parts.push('특성 억제');
    else if (p.ability && !short) parts.push(ko('abilities', p.ability));
    if (p.itemState || p.itemConsumed)
      parts.push((ko('items', p.item) || '도구') + (p.itemState === 'removed' ? ' 제거' : ' 소모'));
    else if (p.item === 'none') parts.push('도구 없음');
    else if (p.item) {
      const off = S.field.isMagicRoom || (p.ability === 'Klutz' && p.abilityState !== 'suppressed');
      if (!short || off) parts.push(ko('items', p.item) + (off ? ' 효과 정지' : ''));
    }
    const lock = Coach.lockedMove(p, S.field);
    if (lock) parts.push(mn(lock) + ' 고정');
    if (p.choiceMove && lock !== p.choiceMove) parts.push(mn(p.choiceMove) + ' 고정 일시 중단');
    return parts.join(' · ');
  }
  const health = (p) => (B.dead(p) ? '기절' : pct(p?.hpPercent));
  function card() {
    prune();
    const t = B.info(S),
      foe = activeFoe(),
      a = details(mine(), true),
      b = [details(foe, true), foe?.nature && ko('natures', foe.nature), foe?.points && '포인트 지정']
        .filter(Boolean)
        .join(' · ');
    const rows = [effects().join(' · '), a ? '내 ' + a : '', b ? '상대 ' + b : ''].filter(Boolean);
    const out = team().filter(B.dead).length,
      opp = [foe, ...Object.values(S.seen)].filter(B.dead).length;
    return `<div class="tc-summary"><div class="row">${btn('track', '대전 추적 · ' + t.turn + '턴 ' + icon('arrow', 13), 'plain')}${btn('nextTurn', '다음 턴', 'soft')}</div><small>내 생존 ${team().length - out}/${team().length} · 상대 기절 ${opp}마리${pending ? ' · 확인 필요' : ''}${turnCheck ? ' · 턴 확인 필요' : ''}${t.turnVia ? ' · ' + h(t.turnVia) : ''}</small>${rows.map((s) => '<div>' + h(s) + '</div>').join('')}${t.log.length ? '<small>최근 · ' + h(t.log[0].text) + '</small>' : ''}</div>`;
  }
  function mini() {
    prune();
    const t = B.info(S);
    return btn('track', pending && !hints.size ? '확인' : t.turn + (turnCheck || hints.size ? '턴?' : '턴'), 'plain tc-mini');
  }
  function member(p, key, role) {
    if (!p?.species) return '';
    const item = db.items.get(p.item);
    const info =
      !B.dead(p) &&
      item &&
      !p.itemState &&
      !p.itemConsumed &&
      !S.field.isMagicRoom &&
      (p.ability !== 'Klutz' || p.abilityState === 'suppressed')
        ? items[p.item] || (item.megaStone ? '메가진화용 도구' : item.shortDesc)
        : '';
    const infoText = details(p) || '특성·도구 미확인';
    return `<button class="tc-member ${B.dead(p) ? 'tc-out' : ''}" data-a="${key === 'seen' ? 'fcOpen' : 'state'}" data-i="${key}"><span class="row"><b>${h(role + ' ' + pn(p.species))}</b><b>${health(p)}</b></span><small>${h(infoText)}</small>${info ? '<small>' + h(info) + '</small>' : ''}</button>`;
  }
  function show() {
    prune();
    const t = B.info(S),
      f = activeFoe();
    const timers = Object.keys(t.timers).filter((k) => B.get(S.field, k));
    const log = t.log
      .map((e) => `<li><b>${e.turn}턴</b> ${h(e.text)} <small>${h(e.via)}</small></li>`)
      .join('');
    const preview = pending
      ? `<div class="tc-pending"><b>${pending.history ? '최신 기록 ' + pending.events[0].sourceTurn + '턴 · 아직 적용되지 않은 변화만 선택' : pending.events.some((e) => e.carried) ? '직전 턴 변화 확인' : pendingBench().length ? '기절 확인 · 확인 전까지 후속에서 제외' : '메시지 확인'}</b>${pending.events.map((e, i) => toggle('event' + i, h(B.describe(e)), !pending.history)).join('')}<div class="pair">${btn('trackDismiss', '무시', 'soft')}${btn('trackAccept', '반영', 'primary')}</div></div>`
      : '';
    sheet(
      'track',
      '대전 추적 · ' + t.turn + '턴',
      `<div class="tc-body">${screenControls()}${preview}
   ${turnCheck ? `<div class="tc-pending"><b>다음 턴으로 넘어갔나요?</b><p>명령 화면이 돌아왔습니다. 턴이 그대로라면 현재 턴을 유지하세요.</p>${btn('turnDismiss', '현재 턴 유지', 'soft wide')}</div>` : ''}
   ${t.turnVia ? `<small>현재 턴 반영 근거 · ${h(t.turnVia)}</small>` : ''}
   <div class="pair">${btn('nextTurn', '다음 턴', 'primary')}${btn('field', '필드 수정', 'sub')}</div>
   ${
     !finished() && t.turn < 999
       ? `<details class="tc-jump"><summary>여러 턴을 놓쳤을 때</summary><small>실제 턴 번호를 입력하면 경과한 턴만큼 필드 지속 시간을 줄입니다.</small>
   <div class="pair">${label('현재 게임 턴', `<input type="number" inputmode="numeric" min="${t.turn + 1}" max="999" id="syncTurnValue" placeholder="${t.turn + 1} 이상">`)}${btn('syncTurn', '턴 맞추기', 'sub')}</div></details>`
       : ''
   }
   ${!ReplayPanel.phase() && mine()?.selected && !B.dead(mine()) ? btn('pickUsedMove', '사용 기술 기록 · ' + h(pn(mine().species)), 'soft wide') : ''}
   ${ReplayPanel.buttons()}
   <div class="row">${btn('trackInput', '메시지 입력', 'plain')}${btn('trackRead', '현재 화면 읽기', 'plain')}</div>
   ${undo && undo.after === signature() ? btn('trackUndo', '직전 메시지·턴 변경 취소', 'soft wide') : ''}
   <div class="tc-field">${h(
     effects()
       .filter((z) => !timers.some((k) => timed(k) === z))
       .join(' · ') || (timers.length ? '남은 턴' : '날씨·필드 효과 없음'),
   )}
   ${timers.map((k) => `<div class="row"><span>${h(timed(k))}</span><span>${btn('timerDown', '−', 'soft', k)} ${btn('timerUp', '+', 'soft', k)}</span></div>`).join('')}</div>
   ${screenButtons()}
   ${fieldNotes()}
   <small>현재 턴을 포함한 수치입니다. 연장 도구 등으로 다르면 ±로 보정하세요. 게임에서 턴이 지났는데 표시가 그대로라면 ‘다음 턴’을 누르세요.</small>
   <h3>내 선출 · 생존 ${team().filter((p) => !B.dead(p)).length}마리</h3>
   ${S.team.map((p, i) => (p.selected ? member(p, 't' + i, i === S.active ? '출전' : '후속') : '')).join('')}
   <div class="row"><h3>상대 · 확인된 정보</h3>${btn('fcOpen', '출전 기록 수정', 'plain')}</div>
   ${
     member(f, 'foe', S.foe.species ? '출전' : '직전') +
       Object.values(S.seen)
         .map((p) => member(p, 'seen', '이전'))
         .join('') || '<small>상대의 이름과 HP를 확인하세요.</small>'
   }
   <h3>최근 변화</h3><ol>${log || '<li>아직 기록이 없습니다.</li>'}</ol>
   ${toggle('autoTurns', '플로팅 중 턴 자동 추적', watchOn())}
   <small>명령 화면이 돌아오면 HP, 교체, 기술 메시지와 선택 시간을 비교합니다. 턴이 밀렸다면 게임의 ‘로그 확인’에서 최신 페이지를 약 2초간 보여 주세요. 마지막으로 끝난 턴을 두 번 확인해 다음 턴으로 맞춥니다. 예를 들어 로그가 6턴이면 현재는 7턴입니다.</small>
   ${toggle('autoRead', '플로팅 중 메시지·랭크 자동 인식', S.autoMessages !== false)}
   <small>대전 중 상승·하락 결과가 보이면 실시간으로 랭크를 기록합니다. 누락을 보정하려면 양쪽 이름과 HP가 보인 뒤 게임의 ‘상태 확인’을 열고 원하는 쪽을 선택하세요. 같은 랭크 표를 두 번 읽으면 해당 포켓몬의 7개 랭크를 맞춥니다. 표와 위쪽 아이콘을 가리지 마세요.</small>
   <small>실험 기능입니다. 화면 하단의 짧은 문구는 놓칠 수 있습니다. 확실하지 않은 결과는 확인 후 적용합니다. 기절을 잘못 읽었다면 직접 HP를 수정하세요.</small></div>`,
    );
    el('autoTurns').onchange = (e) => {
      S.autoTurns = e.target.checked;
      turnCheck = false;
      interrupt();
      epoch++;
      save();
      render();
    };
    el('autoRead').onchange = (e) => {
      S.autoTurns ??= watchOn();
      S.autoMessages = e.target.checked;
      if (!S.autoMessages) clearScreens();
      epoch++;
      MessageReader.reset();
      save();
    };
  }
  function input() {
    sheet(
      'trackInput',
      '대전 메시지',
      `<p class="desc">사용한 기술은 ‘한카리아스의 지진!’처럼 느낌표를 넣어 적으세요. 여러 문장은 줄바꿈으로 구분합니다.</p><textarea id="battleText" rows="5" maxlength="1500" placeholder="${h(pn(mine()?.species) || '한카리아스')}의 공격이 크게 올라갔다!&#10;비가 내리기 시작했다!"></textarea><div class="pair">${btn('track', '돌아가기', 'soft')}${btn('trackPreview', '내용 확인', 'primary')}</div>`,
    );
  }
  function match(turn = B.info(S).turn) {
    return JSON.stringify([S.spSlot, S.active, slotId(mine()?.species), slotId(activeFoe()?.species), turn]);
  }
  const target = (e) => e.bench ? B.bench(S, e) : e.side === 'own' ? mine() : activeFoe();
  function healthPlate(side, bar) {
    // A single good frame is a hint, not proof. A second zero is handled
    // normally by observeHP. A later positive reading cancels this hint.
    const p = target({side});
    if (bar.hp === 0 && bar.hpConfidence >= .85 && bar.confidence >= .85 && p?.species && !B.dead(p))
      zeroPlates.set(side, {species:p.species, at:Date.now()});
    else zeroPlates.delete(side);
  }
  function depart(side, p) {
    const zero = zeroPlates.get(side);
    departures.delete(side);
    zeroPlates.delete(side);
    if (!p?.species || B.dead(p)) return;
    const now = Date.now(), t = B.info(S);
    departures.set(side, {p, tracker:t, turn:t.turn, at:now});
    const e = {kind:'faint', key:'', side, species:p.species, value:true, bench:true, sourceTurn:t.turn};
    if (pending?.history) return;
    const existing = pending?.events.find(x => x.kind === 'faint' && x.side === side && x.species === p.species);
    if (existing) existing.bench = true;
    else if (zero?.species === p.species && now - zero.at < 8000) {
      pending ??= { events:[], match:match() };
      pending.events.push(e);
      tip(who(e) + ' HP 0 추정 · 확인 전까지 후속에서 제외');
    }
  }
  function pendingBench() {
    if (!pending || pending.history) return [];
    return pending.events.filter(e => e.bench).map(target).filter(p => p && !B.dead(p));
  }
  const who = (e) => (e.side === 'own' ? '내 ' : '상대 ') + shortName(e.species);
  const signed = (n) => (n > 0 ? '+' : '') + n;
  const eventId = (e) => JSON.stringify([e.kind, e.side, e.kind === 'boost' ? slotId(e.species) : e.species, e.key, e.value, e.item, e.absolute]);
  const rankId = (e) => [e.side, slotId(e.species), e.key].join(':');
  const stage = (e) => target(e)?.boosts?.[e.key] || 0;
  function prune() {
    pruneScreens();
    if (!pending) return;
    if (pending.match !== match()) {
      // Only an explicit KO tied to the departed slot survives a switch.
      pending.events = pending.events.filter(e => !pending.history && e.bench && e.kind === 'faint' &&
        target(e) && !B.dead(target(e)));
      pending.match = match();
    }
    // A pending relative change is valid only against the observed rank.
    // An independent edit must not add that delta a second time.
    pending.events = pending.events.filter((e) => {
      if (e.bench) return !!target(e) && !B.dead(target(e));
      if (e.kind !== 'boost') return !e.species || e.species === target(e)?.species;
      if (B.dead(target(e)) || !sameSlot(e.species, target(e)?.species) || stage(e) !== e.baseline) return false;
      e.species = target(e).species;
      return true;
    });
    if (!pending.events.length) pending = null;
  }
  function markRank(e) {
    lastRanks.set(rankId(e), { turn: B.info(S).turn, stage: stage(e), id: eventId(e) });
  }
  function edited(side, species, before, after) {
    epoch++;
    zeroPlates.delete(side);
    if (departures.get(side)?.p.species === species) departures.delete(side);
    if (!pending || !species) return;
    pending.events = pending.events.filter(e => e.kind !== 'faint' || e.side !== side || e.species !== species);
    for (const e of pending.events) {
      if (e.kind === 'boost' && e.side === side && e.species === species &&
          (before?.[e.key] || 0) !== (after?.[e.key] || 0)) markRank(e);
    }
    prune();
  }
  function resetRanks(side) {
    for (const key of ['own', 'foe']) if (side === 'both' || side === key) confirmed[key] = null;
    rankPrefix = null;
    for (const key of lastRanks.keys())
      if (side === 'both' || key.startsWith(side + ':')) lastRanks.delete(key);
    if (pending) {
      pending.events = pending.events.filter(
        (e) => e.kind !== 'boost' || (side !== 'both' && e.side !== side),
      );
      if (!pending.events.length) pending = null;
    }
  }
  // Only the selected side is visible. Take its identity from the last
  // stable plate in this match, never from a roster default or old save.
  function statusPlate(side, stable) {
    const p = target({ side });
    confirmed[side] = stable && p?.species && !B.dead(p)
      ? { species: p.species, turn: B.info(S).turn, tracker: S.tracker, at: Date.now() }
      : null;
  }
  function statusText(boosts) {
    return Object.keys(B.stats).filter(k => boosts[k])
      .map(k => B.stats[k] + signed(boosts[k])).join(' · ') || '모든 랭크 0';
  }
  function statusTarget(found) {
    if (!found?.boosts || !['own','foe'].includes(found.side) || remoteState || finished()) return;
    const p = target(found);
    if (!p?.species || B.dead(p) || (found.side === 'own' && !p.selected)) return;
    if (Object.keys(B.stats).every(k => Number.isInteger(found.boosts[k]) && Math.abs(found.boosts[k]) <= 6)) return p;
  }
  function setStatus(found) {
    const p = statusTarget(found);
    if (!p) return false;
    const { side, boosts } = found;
    epoch++;
    rankPrefix = null;
    // Evidence from before the snapshot must not be added to it again.
    if (pending) {
      pending.events = pending.events.flatMap(e => {
        if (e.kind !== 'boost' && e.kind !== 'clearBoosts') return [e];
        if (e.side !== 'both') return e.side === side ? [] : [e];
        const other = side === 'own' ? 'foe' : 'own';
        const species = target({side:other})?.species;
        return species ? [{ ...e, side:other, species }] : [];
      });
      if (!pending.events.length) pending = null;
    }
    record(() => {
      // Zero is also an observation. It suppresses a second application
      // of entry effects (e.g. Intimidate) in Coach.observedRanks.
      if (Object.keys(B.stats).every(k => p.boosts?.[k] === boosts[k])) return;
      p.boosts = { ...boosts };
      B.note(S, who({side, species:p.species}) + ' 랭크 · ' + statusText(boosts), '상태 확인');
    });
    return true;
  }
  function reviewStatus(found) {
    statusReview = null;
    if (!found?.boosts) return tip('위쪽 선택 아이콘과 랭크 표 전체가 보이도록 해 주세요.');
    const mon = statusTarget(found);
    if (!mon) return tip('먼저 대전 중인 포켓몬을 확인하세요.');
    statusReview = { found, mon, tracker: S.tracker, match: match() };
    ask('상태 확인 · ' + who({side:found.side, species:mon.species}),
      h(statusText(found.boosts)) + '<br>표시되지 않은 랭크는 0이 됩니다. 캡처와 같은 포켓몬인지 확인하세요.',
      'applyStatus', '7개 랭크 적용');
  }
  function statusFrame(found) {
    // Block late dialogue and never feed a status page to the turn clock.
    epoch++;
    historyFrame(null);
    forgetCounter();
    watch.reset();
    rankPrefix = null;
    const p = statusTarget(found);
    if (!p || S.autoMessages === false) {
      statusSample = null;
      if (S.autoMessages === false) return '메시지·랭크 자동 인식 꺼짐';
      return found.incomplete ? '선택 아이콘과 랭크 표를 확인하세요' : '출전 포켓몬을 먼저 확인하세요';
    }
    const now = Date.now(), { side, boosts } = found;
    const key = JSON.stringify([match(), side, p.species, boosts]);
    const label = (side === 'own' ? '내 ' : '상대 ') + shortName(p.species).replace(/^메가/, 'M');
    if (statusSample?.key !== key || now - statusSample.at > 4000) {
      statusSample = { key, at: now };
      return label + ' · 한 번 더 확인 중';
    }
    statusSample.at = now;
    const anchor = confirmed[side];
    if (!statusSample.done && (!anchor || anchor.tracker !== S.tracker || anchor.species !== p.species ||
        anchor.turn !== S.tracker.turn || now - anchor.at > 30000)) {
      statusSample.review = found;
      return label + ' · 눌러서 적용 대상 확인';
    }
    if (!statusSample.done) statusSample.done = setStatus(found);
    return label + ' · ' + statusText(boosts);
  }
  const faintId = (e) => ['faint', e.side, e.species].join(':');

  // HP and dialogue are independent observations of one knockout. Keep
  // the name and the next decision visible even if the HP bar arrived first.
  function knockout(e, duplicate = false) {
    const label = who(e) + ' 기절';
    if (duplicate) return label + ' · 이미 HP 0으로 기록됨';
    const verdict = MatchBook.outcome();
    if (verdict) return label + ' · ' + (verdict === 'unknown' ? '결과 확인' : MatchBook.labels[verdict]);
    if (e.bench) return label + ' · 후속 후보에서 제외';
    if (e.side === 'foe') return label + ' · 상대 후속 대기';
    if (mine()?.species !== e.species) return label + ' · 후속 후보에서 제외';
    return label + (team().some((x) => !B.dead(x)) ? ' · 다음 출전 선택' : ' · 선출 전원 기절');
  }
  function hpFaint(side, species) {
    const e = { kind: 'faint', side, species };
    recent.set(faintId(e), Date.now());
    if (pending) {
      pending.events = pending.events.filter(
        (x) => x.kind !== 'faint' || x.side !== side || x.species !== species,
      );
      if (!pending.events.length) pending = null;
    }
    tip(knockout(e));
  }
  function unchanged(e) {
    const p = target(e);
    if (e.kind === 'turn') return '현재 ' + B.info(S).turn + '턴 · 턴 번호 유지';
    if (e.species) {
      if (!p?.species) return who(e) + ' · 현재 출전 정보가 없습니다.';
      if (p.species !== e.species)
        return who(e) + ' 기록 제외 · 현재 출전은 ' + shortName(p.species);
      if (B.dead(p))
        return e.kind === 'faint' ? knockout(e, true) : who(e) + ' 기절 상태 · 변경 없음';
    }
    if (e.kind === 'boost') {
      const rank = p.boosts?.[e.key] || 0;
      return who(e) + ' ' + B.stats[e.key] + ' ' + signed(rank) +
        (rank === 6 ? ' · 최대 랭크' : rank === -6 ? ' · 최저 랭크' : ' 유지');
    }
    if (e.kind === 'move') {
      const used = p.lastUsed?.turn === B.info(S).turn && p.lastUsed.name === e.value;
      return who(e) + ' ' + mn(e.value) + (used ? ' · 이번 턴 기록됨' : ' · 기술 사용 조건 확인');
    }
    if (e.kind === 'item' && p.itemState)
      return who(e) + ' · 도구 ' + (p.itemState === 'removed' ? '제거됨' : '소모됨');
    if (e.kind === 'side' && e.value && ['spikes', 'toxicSpikes'].includes(e.key))
      return (e.side === 'own' ? '내 ' : '상대 ') + B.sideKeys[e.key] + ' · 최대 겹수';
    return B.describe(e) + ' · 기존 기록 유지';
  }
  function acceptBatch(events, via, feedback) {
    if (!events.length || ReplayPanel.phase()) return [];
    const applied = [];
    const multipleMoves = events.filter(e => e.kind === 'move').length > 1;
    const end = events.find((e) => e.kind === 'end');
    const options = {};
    if (end) options.finish = { result: end.value, via: via === '화면' ? '종료 문구' : '결과 확인' };
    if (events.some((e) => e.kind === 'move')) options.before = MatchBook.point();
    const changed = record(() => {
      for (const e of events) {
        if (e.kind !== 'end' && !B.apply(S, e, via)) {
          feedback.skipped.push(unchanged(e));
          continue;
        }
        applied.push(e);
        if (e.kind === 'move') RivalPanel.moved(e, via, multipleMoves);
        if (isScreen(e)) {
          hints.delete(screenPath(e));
          if (hud?.screen === e.key) hud = null;
          if (e.value && e.elapsed === 1) B.info(S).timers[screenPath(e)].left--;
        }
        if (e.kind === 'move' && !e.failed && !e.screenHandled && via !== '화면') {
          const effect = B.screenEvent(e);
          if (effect && !events.some((z) => isScreen(z) && screenPath(z) === screenPath(effect)))
            suggest(effect, B.info(S).turn, '사용 기술 · 성공 여부 미확인', true);
        }
        if (e.kind === 'faint') recent.set(faintId(e), Date.now());
        if (e.kind === 'boost') markRank(e);
        if (e.kind === 'clearBoosts' || (e.kind === 'faint' && !e.bench)) resetRanks(e.side);
        if (e.kind === 'move') lastRanks.clear();
        const message = e.kind === 'boost'
          ? who(e) + ' ' + B.stats[e.key] + ' → ' + signed(target(e).boosts[e.key])
          : B.describe(e);
        feedback.updated.push(message);
      }
      if (applied.some((e) => e.side === 'foe') && S.source === '예시') S.source = '메시지';
    }, options);
    if (!changed) return [];
    if (via === '화면') {
      if (applied.some((e) => e.kind === 'move')) watch.signal('기술 사용');
      else if (applied.some((e) => isScreen(e) && e.value && !e.elapsed)) watch.signal('장막·순풍 시작', true);
      else if (applied.some((e) => !e.elapsed && ['side', 'field', 'terrain', 'weather'].includes(e.kind)))
        watch.signal('진영·필드 변화');
      else if (applied.some((e) => !e.elapsed && !e.bench && ['boost', 'status', 'faint', 'clearBoosts'].includes(e.kind)))
        watch.signal('대전 상태 변화');
    }
    if (end) {
      interrupt();
      turnCheck = false;
      pending = null;
      clearScreens();
    }
    return applied;
  }
  function accept(events, via) {
    if (ReplayPanel.phase()) return tip('이미 종료된 대전입니다. 새 대전을 시작하세요.');
    // A replay step carries its own turn number. Flush any preceding actions
    // before crossing the boundary, even if OCR returned a single block.
    if (!events.length) return tip('반영할 항목을 선택하지 않았습니다.');
    const applied = [],
      batch = [],
      feedback = { updated: [], skipped: [] };
    const flush = () => applied.push(...acceptBatch(batch.splice(0), via, feedback));
    for (const e of events) {
      if (e.kind !== 'turn') {
        batch.push(e);
        continue;
      }
      flush();
      if (advance(e.value, via === '화면' ? '화면 턴 번호' : '턴 번호 확인')) {
        applied.push(e);
        feedback.updated.push(B.describe(e));
      } else feedback.skipped.push(unchanged(e));
    }
    flush();
    const down = applied.filter((e) => e.kind === 'faint');
    const end = applied.find((e) => e.kind === 'end');
    if (end) return tip([...down.map(B.describe), B.describe(end)].join(' · '));
    if (down.length) {
      const others = applied.length - down.length;
      return tip(down.map((e) => knockout(e)).join(' / ') + (others ? ' 외 ' + others + '건' : ''));
    }
    const lines = feedback.updated.length ? feedback.updated : feedback.skipped;
    const extra = lines.length > 2 ? ' 외 ' + (lines.length - 2) + '건' : '';
    tip(lines.slice(0, 2).join(' · ') + extra);
  }
  function normalizeTurns(raw, manual, score) {
    const t = B.info(S),
      end = raw.some((e) => e.kind === 'end');
    const numbered = raw.some((e) => e.kind === 'turn' || (e.kind === 'turnEnd' && e.value != null));
    let cursor = t.turn;
    const out = [];
    // A repeated frame can contain the last action of the previous turn.
    // Only the suffix after a current-turn heading is still applicable.
    let skipBefore = -1;
    if (!manual && !end) {
      for (let i = 0; i < raw.length; i++) {
        const e = raw[i];
        if (e.kind === 'turn' && e.value <= t.turn) skipBefore = e.value === t.turn ? i : raw.length;
        if (e.kind === 'turnEnd' && e.value != null && e.value < t.turn)
          skipBefore = e.value + 1 === t.turn ? i : raw.length;
      }
    }
    for (const e of raw.slice(skipBefore + 1)) {
      if (e.kind !== 'turn' && e.kind !== 'turnEnd') {
        out.push(e);
        continue;
      }
      if (end || finished() || (!manual && !watchOn())) continue;
      if (e.kind === 'turnEnd' && e.value == null) {
        if (numbered || cursor !== t.turn) continue;
        // An unnumbered end can remain visible over many frames. Use it only
        // as evidence for a full menu cycle, or request explicit confirmation.
        if (!manual) {
          const last = recent.get('end-marker');
          recent.set('end-marker', Date.now());
          if (last && Date.now() - last < 7500) continue;
          if (score >= 85 && watch.signal('턴 종료 문구')) continue;
        }
      }
      const to = e.kind === 'turn' ? e.value : (e.value ?? t.turn) + 1;
      if (!Number.isInteger(to) || to <= cursor || to > 999) continue;
      out.push({ ...e, kind: 'turn', value: to, unnumbered: e.value == null });
      cursor = to;
    }
    return out;
  }
  // Bind only an explicit result sentence to a known participant. Never
  // infer a KO from the names in preview, an isolated log row, or a switch.
  function namedFaints(text, history = false) {
    if (typeof text !== 'string') return [];
    const line = text.normalize('NFKC').replace(/\s/g, '');
    if (!/(?:쓰러졌다|기절했다)/.test(line) || (!history && /로그|기록|리플레이|다시보기|턴/.test(line))) return [];
    const foe = activeFoe(), seen = { ...S.seen };
    if (foe?.species) seen[foe.species] = foe;
    const entries = EventText.parse(text, { team:S.team, active:-1, seen });
    const found = [];
    for (const e of entries) {
      if (e.kind !== 'faint' || !/(?:쓰러졌다|기절했다)$/.test(e.text.replace(/\s/g, ''))) continue;
      e.bench = target(e)?.species !== e.species;
      const p = target(e);
      if (!p || B.dead(p) || (e.side === 'own' && !p.selected)) continue;
      if (e.bench && !history) {
        const last = departures.get(e.side);
        if (last?.p !== p || last.tracker !== S.tracker || S.tracker.turn - last.turn > 1 ||
            Date.now() - last.at > 8000) continue;
        e.sourceTurn = last.turn;
      }
      found.push(e);
    }
    return found;
  }
  function process(text, score, manual, late = false, previous = null) {
    if (ReplayPanel.phase()) return;
    for (const [k, time] of recent) if (Date.now() - time > 7500) recent.delete(k);
    prune();
    let eventTurn = B.info(S).turn;
    const queued = new Set(pending?.events.map(eventId) || []);
    let duplicateRank;
    const now = Date.now();
    if (!manual && !late && !previous && score >= 85 && typeof text === 'string' &&
        text.includes('메가') && readEvolution(text)) {
      rankPrefix = null;
      return;
    }
    if (!manual && !late && !previous) RivalPanel.caution(text);
    let raw;
    if (previous) {
      raw = namedFaints(text).filter(e => e.bench && previous[e.side] === e.species);
      if (!raw.length) return;
    } else {
      raw = EventText.parse(text, ctx());
      if (!manual && departures.size) {
        for (const e of namedFaints(text)) if (e.bench && !raw.some(x => eventId(x) === eventId(e))) raw.push(e);
      }
    }
    if (!manual && !previous) {
      const prior = rankPrefix;
      rankPrefix = null;
      if (!raw.length && !late && prior && prior.match === match() && now >= prior.at && now - prior.at <= 2200)
        raw = EventText.rankResult(text, ctx(), prior.actor);
      if (!raw.length && !late && score >= 85) {
        const actor = EventText.rankPrefix(text, ctx());
        if (actor) rankPrefix = { actor, at: now, match: match() };
      }
    }
    if (raw.some((e) => e.review)) score = Math.min(79, score);
    const failed = !previous && EventText.failed(text);
    if (failed) {
      for (const e of raw) if (B.screenEvent(e)) e.failed = true;
      if (!manual && lastCast) {
        hints.delete(screenPath(lastCast.e));
        lastCast = null;
        render();
      }
    } else if (!manual && lastCast && !raw.length && lastCast.setter === target(lastCast.e)?.species) {
      const partial = EventText.screenResult(text, lastCast.e);
      if (partial) raw = [{ ...partial, elapsed: eventTurn - lastCast.turn }];
    }
    if (late) {
      eventTurn--;
      // A delayed capture can contain several lines from the previous
      // turn. A mixed result is not sufficient to zero an active HP bar.
      // A switch already identified by name can still recover a bench KO.
      const onlyFaints = raw.every(e => e.kind === 'faint');
      raw = raw.filter((e) => isScreen(e) || (e.kind === 'faint' && (e.bench || onlyFaints) &&
        /쓰러졌다|기절했다/.test(e.text.replace(/\s/g, ''))) ||
        (e.kind === 'boost' &&
        e.species === target(e)?.species && !B.dead(target(e)) &&
        lastRanks.get(rankId(e))?.turn !== B.info(S).turn))
        .map((e) => ({ ...e, elapsed: 1, carried: true, sourceTurn: eventTurn }));
    }
    if (!manual) {
      for (const e of raw) {
        const effect = B.screenEvent(e);
        if (e.kind === 'move' && !effect) lastCast = null;
        if (effect) e.screenHandled = true;
        if (effect && !failed && !raw.some((z) => isScreen(z) && screenPath(z) === screenPath(effect))) {
          const path = screenPath(effect);
          if (!hints.has(path)) suggest(effect, eventTurn, '기술 사용 감지 · 성공 여부 미확인', true);
        }
        if (!isScreen(e)) continue;
        const path = screenPath(e);
        const hint = hints.get(path);
        if (hint && hint.e.value === e.value && now - hint.at < 6500) e.elapsed = eventTurn - hint.turn;
        if (score < 85) {
          suggest(e, eventTurn - (e.elapsed || 0), '화면 판독 · 확인 필요');
          render();
        } else hints.delete(path);
      }
      if (score < 85) {
        // The separate effect prompt is sufficient for an uncertain call.
        if (raw.some((e) => B.screenEvent(e))) render();
        raw = raw.filter((e) => !isScreen(e) && !B.screenEvent(e));
      }
    }
    const events = normalizeTurns(raw, manual, score).filter((e) => {
        if (e.kind === 'turn') eventTurn = e.value;
        if (e.kind === 'boost') {
          const last = lastRanks.get(rankId(e));
          if (last?.turn === eventTurn && last.stage === stage(e) && last.id === eventId(e)) {
            duplicateRank = e;
            return false;
          }
          e.baseline = stage(e);
          return manual || score >= 85 || !queued.has(eventId(e));
        }
        if (manual) return true;
        if (e.kind === 'faint' && target(e)?.species === e.species && B.dead(target(e))) {
          // No second confirmation for a knockout already observed from HP.
          if (!recent.has(faintId(e))) tip(knockout(e, true));
          recent.set(faintId(e), now);
          return false;
        }
        if (e.kind === 'faint' && score >= 92 && queued.has(eventId(e))) return true;
        if (B.screenEvent(e) && score >= 85 && queued.has(eventId(e))) return true;
        if (isScreen(e)) return !!B.get(S.field, screenPath(e)) !== e.value || raw.some((z) =>
          isScreen(z) && screenPath(e) === screenPath(z) && z.value !== e.value);
        const id = eventTurn + ':' + eventId(e);
        const seen = recent.get(id);
        recent.set(id, now);
        return !seen || now - seen > 7500;
      });
    if (!events.length) {
      if (!manual && raw.some(isScreen)) render();
      if (manual) tip(duplicateRank
        ? who(duplicateRank) + ' ' + B.stats[duplicateRank.key] + ' ' + signed(stage(duplicateRank)) + ' · 이번 턴 기록됨'
        : '확인할 변화가 없습니다. 이름과 문구를 확인해 주세요.');
      return;
    }
    if (
      manual ||
      score < 85 ||
      events.some(
        (e) =>
          (e.kind === 'end' &&
            (score < 92 || e.value === 'unknown' || (!S.tracker.book && S.source === '예시'))) ||
          (e.kind === 'turn' && (e.unnumbered || e.value !== B.info(S).turn + 1)) ||
          (e.kind === 'item' && e.side === 'own' && e.item !== mine()?.item) ||
          (e.kind === 'faint' && score < 92),
      )
    ) {
      // Do not concatenate unrelated turn boundaries or past log sections.
      // Keep independent pending observations from this same matchup.
      const standalone = (e) => !['turn', 'end'].includes(e.kind);
      const keep = pending && !pending.history && pending.events.every(standalone) && events.every(standalone);
      const merged = keep ? pending.events.concat(events.filter((e) => !queued.has(eventId(e)))) : events;
      pending = { events: merged.slice(-32), match: match() };
      if (manual) show();
      else {
        const down = events.find((e) => e.kind === 'faint');
        const prompt = live && !expanded ? '상단 ‘확인’을 누르세요.' : '대전 추적에서 확인하세요.';
        tip((down ? who(down) + ' 기절 추정' : B.describe(events[0])) + ' · ' + prompt);
        render();
      }
    } else {
      if (pending) {
        const confirmed = new Set(events.map(eventId));
        pending.events = pending.events.filter((e) => !confirmed.has(eventId(e)));
        if (!pending.events.length) pending = null;
      }
      accept(events, '화면');
    }
  }
  async function frame(canvas, manual = false) {
    if (
      !manual &&
      (S.autoMessages === false ||
        !window.HAS_MESSAGE_OCR ||
        reading?.multiple ||
        modal ||
        held ||
        page !== 0)
    )
      return;
    const turn = match(),
      number = B.info(S).turn,
      tracker = B.info(S),
      actors = { own:mine()?.species, foe:activeFoe()?.species },
      id = epoch;
    try {
      const at = Date.now();
      const out = await MessageReader.read(canvas, manual, !manual);
      if (remoteState) return;
      if (id !== epoch || tracker !== B.info(S) ||
          (manual ? modal !== 'track' : !!modal || held || page !== 0 || S.autoMessages === false)) return;
      const late = !manual && tracker.turn === number + 1 && match(number) === turn && Date.now() - at < 3500;
      if (match() !== turn && !late) {
        if (!manual && out?.text && tracker.turn >= number && tracker.turn <= number + 1 && Date.now() - at < 3500)
          process(out.text, out.conf || 0, false, tracker.turn !== number, actors);
        return;
      }
      if (out?.text) process(out.text, out.conf || 0, manual, late);
      else if (manual) tip('읽을 수 있는 메시지가 없습니다.');
    } catch {
      if (manual) tip('메시지를 읽지 못했습니다. 직접 입력을 이용하세요.');
    }
  }
  function read() {
    if (!lastFrame) return tip('캡처를 불러오거나 화면 공유를 시작하세요.');
    if (StatusRanks.scan(lastFrame)) return tip('상태 화면은 캡처 불러오기에서 랭크를 확인하세요.');
    // Manual dialogue recognition must not replay an entire previous turn.
    const log = HistoryVision.scan(lastFrame);
    if (log) return tip(log.latest && log.turn && log.turn < 999
      ? log.turn + '턴 종료 · 현재 ' + (log.turn + 1) + '턴입니다. 자동 보정은 추적 창을 닫고 로그를 유지하세요.'
      : '지난 대전 기록입니다. 최신 페이지의 턴 번호를 확인하세요.');
    const c = document.createElement('canvas');
    c.width = lastFrame.width;
    c.height = lastFrame.height;
    c.getContext('2d').putImageData(lastFrame, 0, 0);
    tip('한국어 메시지 읽는 중');
    frame(c, true);
  }
  function adjust(path, n) {
    const v = B.info(S).timers[path];
    if (!v) return;
    record(() => {
      v.left = Math.max(1, Math.min(99, v.left + n));
      v.estimate = false;
      delete v.possibleClay;
      delete v.setter;
      B.note(S, timed(path) + ' 설정');
    });
    show();
  }
  function pickUsedMove() {
    const p = mine();
    if (!p?.selected || B.dead(p) || ReplayPanel.phase()) return;
    sheet(
      'usedMove',
      '사용 기술 기록',
      `<div class="tc-body">
      <b>${h(pn(p.species))} · ${B.info(S).turn}턴</b>
      <small>${h(Coach.restrictions(p, S.field).join(' · ') || '실제로 사용한 기술을 선택하세요.')}</small>
      ${p.moves.map((m, i) => (!m ? '' : Coach.canUseMove(p, m, S.field) ? btn('usedMove', h(mn(m)), 'sub wide', i) : `<button class="soft wide" disabled>${h(mn(m))} · 사용 불가</button>`)).join('')}
      ${btn('state', '출전 상태와 고정 기술 수정', 'plain', 'own')}
      ${btn('track', '돌아가기', 'soft wide')}
    </div>`,
    );
  }
  function nextTurn() {
    if (ReplayPanel.phase()) return tip('이미 종료된 대전입니다. 새 대전을 시작하세요.');
    const opened = modal === 'track';
    if (!advance(B.info(S).turn + 1, '직접')) return tip('현재 턴에서는 더 진행할 수 없습니다.');
    if (opened) show();
  }
  return {
    card,
    mini,
    screenHud,
    ribbon,
    health,
    details,
    reset,
    frame,
    watchFrame,
    counter,
    historyFrame,
    statusFrame,
    statusPlate,
    healthPlate,
    depart,
    pendingBench,
    reviewStatus,
    endStatus: () => { statusSample = null; },
    canReviewStatus: () => !!statusSample?.review,
    interrupt,
    applyTerrain,
    process,
    activeFoe,
    hpFaint,
    edited,
    resetRanks,
    commands: {
      track: show,
      reviewStatus: () => {
        if (statusSample?.review) reviewStatus(statusSample.review);
      },
      applyStatus: () => {
        if (modal !== 'ask' || !statusReview) return;
        const item = statusReview;
        statusReview = null;
        closeSheet();
        if (remoteState || item.tracker !== S.tracker || item.match !== match() ||
            item.mon !== target(item.found) || !setStatus(item.found))
          return tip('대전 상태가 바뀌어 보정하지 않았습니다.');
        go(0);
        tip('상태 확인 화면의 랭크를 적용했습니다.');
      },
      toggleScreen: (path) => setScreen(path),
      screenSkip: (path) => { hints.delete(path); pruneScreens(); render(); show(); },
      screenYes: (path) => {
        pruneScreens();
        if (hints.has(path)) setScreen(path, hints.get(path));
        else show();
      },
      screenHud: (side) => {
        pruneScreens();
        if (!hud || hud.dismissed) return;
        hud.dismissed = true;
        if (['own', 'foe'].includes(side)) {
          const path = screenPath({ side, key: hud.screen });
          if (!B.get(S.field, path)) return setScreen(path);
        }
        render();
        show();
      },
      pickUsedMove,
      usedMove: (i) => {
        const p = mine(),
          name = p?.moves[+i];
        if (modal !== 'usedMove' || !name || !Coach.canUseMove(p, name, S.field) || ReplayPanel.phase())
          return;
        accept([{ kind: 'move', side: 'own', species: p.species, value: name }], '직접');
        pending = null;
        show();
      },
      trackInput: input,
      trackRead: read,
      nextTurn,
      turnDismiss: () => {
        turnCheck = false;
        show();
        render();
      },
      syncTurn: () => {
        const to = Number(el('syncTurnValue')?.value);
        if (!advance(to, '직접 보정')) return tip('현재 턴보다 큰 999 이하의 턴 번호를 입력하세요.');
        show();
      },
      timerDown: (k) => adjust(k, -1),
      timerUp: (k) => adjust(k, 1),
      trackPreview: () => process(el('battleText').value, 100, true),
      trackDismiss: () => {
        pending = null;
        render();
        show();
      },
      trackAccept: () => {
        const p = pending;
        pending = null;
        if (!p) return tip('확인 대기 중인 메시지가 없습니다.');
        if (p.match === match())
          accept(
            p.events.filter((e, i) => el('event' + i)?.checked &&
              (e.kind !== 'boost' || stage(e) === e.baseline)),
            '확인',
          );
        else tip('출전 포켓몬이나 턴이 바뀌어 이전 메시지를 건너뛰었습니다.');
        render();
        show();
      },
      trackUndo: () => {
        if (!undo || undo.after !== signature()) return tip('대전 상태가 바뀌어 취소할 수 없습니다.');
        interrupt();
        turnCheck = false;
        epoch++;
        lastRanks.clear();
        departures.clear();
        zeroPlates.clear();
        clearScreens();
        confirmed.own = confirmed.foe = null;
        RivalPanel.reset();
        blockedHeader = undo.history || null;
        Object.assign(S, undo.before);
        previousFoe = S.tracker?.lastFoe || null;
        undo = null;
        pending = null;
        save({ undo: true });
        render();
        show();
      },
    },
  };
})();
