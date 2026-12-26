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
  function reset() {
    epoch++;
    undo = pending = null;
    recent.clear();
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
      B.fieldName(path, B.get(S.field, path)) + (t ? ' ' + (t.estimate ? '약 ' : '') + t.left + '턴' : '')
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
    const t = B.info(S),
      foe = activeFoe(),
      a = details(mine(), true),
      b = [details(foe, true), foe?.nature && ko('natures', foe.nature), foe?.points && '포인트 지정']
        .filter(Boolean)
        .join(' · ');
    const rows = [effects().join(' · '), a ? '내 ' + a : '', b ? '상대 ' + b : ''].filter(Boolean);
    const out = team().filter(B.dead).length,
      opp = [foe, ...Object.values(S.seen)].filter(B.dead).length;
    return `<div class="tc-summary"><div class="row">${btn('track', '대전 추적 · ' + t.turn + '턴 ' + icon('arrow', 13), 'plain')}${btn('nextTurn', '다음 턴', 'soft')}</div><small>내 생존 ${team().length - out}/${team().length} · 상대 기절 ${opp}마리${pending ? ' · 확인 필요' : ''}</small>${rows.map((s) => '<div>' + h(s) + '</div>').join('')}${t.log.length ? '<small>최근 · ' + h(t.log[0].text) + '</small>' : ''}</div>`;
  }
  function mini() {
    const t = B.info(S);
    return btn('track', pending ? '확인' : t.turn + '턴', 'plain tc-mini');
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
    const t = B.info(S),
      f = activeFoe();
    const timers = Object.keys(t.timers).filter((k) => B.get(S.field, k));
    const log = t.log
      .map((e) => `<li><b>${e.turn}턴</b> ${h(e.text)} <small>${h(e.via)}</small></li>`)
      .join('');
    const preview = pending
      ? `<div class="tc-pending"><b>메시지 확인</b>${pending.events.map((e, i) => toggle('event' + i, h(B.describe(e)), true)).join('')}<div class="pair">${btn('trackDismiss', '무시', 'soft')}${btn('trackAccept', '반영', 'primary')}</div></div>`
      : '';
    sheet(
      'track',
      '대전 추적 · ' + t.turn + '턴',
      `<div class="tc-body">${preview}
   <div class="pair">${btn('nextTurn', '다음 턴', 'primary')}${btn('field', '필드 수정', 'sub')}</div>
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
   ${fieldNotes()}
   <small>현재 턴을 포함한 수치입니다. 연장 도구 등으로 다르면 ±로 보정하세요. 턴 번호 인식 또는 ‘다음 턴’으로 진행합니다.</small>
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
   ${toggle('autoRead', '플로팅 중 한국어 메시지 자동 인식', S.autoMessages !== false)}
   <small>실험 기능입니다. 화면 하단의 짧은 문구는 놓칠 수 있습니다. 확실하지 않은 결과는 확인 후 적용합니다. 기절을 잘못 읽었다면 직접 HP를 수정하세요.</small></div>`,
    );
    el('autoRead').onchange = (e) => {
      S.autoMessages = e.target.checked;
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
  function match() {
    return JSON.stringify([S.spSlot, S.active, mine()?.species, activeFoe()?.species, B.info(S).turn]);
  }
  function accept(events, via) {
    if (ReplayPanel.phase()) return tip('이미 종료된 대전입니다.');
    const applied = [];
    const end = events.find((e) => e.kind === 'end');
    const options = {};
    if (end) options.finish = { result: end.value, via: via === '화면' ? '종료 문구' : '결과 확인' };
    if (events.some((e) => e.kind === 'move')) options.before = MatchBook.point();
    const changed = record(() => {
      for (const e of events) if (e.kind === 'end' || B.apply(S, e, via)) applied.push(e);
      if (applied.some((e) => e.side === 'foe') && S.source === '예시') S.source = '메시지';
    }, options);
    if (changed) tip(applied.map(B.describe).join(' · '));
    else tip('이미 반영했거나 현재 대면에 해당하지 않습니다.');
  }
  function process(text, score, manual) {
    if (ReplayPanel.phase()) return;
    for (const [k, time] of recent) if (Date.now() - time > 7500) recent.delete(k);
    const now = Date.now(),
      events = EventText.parse(text, ctx()).filter((e) => {
        if (e.kind === 'turn' && e.value <= B.info(S).turn) return false;
        if (manual) return true;
        const id = JSON.stringify([
          B.info(S).turn,
          e.kind,
          e.side,
          e.species,
          e.key,
          e.value,
          e.item,
          e.absolute,
        ]);
        const seen = recent.get(id);
        recent.set(id, now);
        return !seen || now - seen > 7500;
      });
    if (!events.length) {
      if (manual) tip('확인할 변화가 없습니다. 이름과 문구를 확인해 주세요.');
      return;
    }
    if (
      manual ||
      score < 85 ||
      events.some(
        (e) =>
          (e.kind === 'end' &&
            (score < 92 || e.value === 'unknown' || (!S.tracker.book && S.source === '예시'))) ||
          (e.kind === 'turn' && e.value !== B.info(S).turn + 1) ||
          (e.kind === 'item' && e.side === 'own' && e.item !== mine()?.item) ||
          (e.kind === 'faint' && score < 92),
      )
    ) {
      pending = { events, match: match() };
      if (manual) show();
      else {
        tip('대전 추적에서 메시지를 확인하세요.');
        render();
      }
    } else accept(events, '화면');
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
      id = epoch;
    try {
      const out = await MessageReader.read(canvas, manual);
      if (remoteState) return;
      if (id !== epoch || match() !== turn || (manual ? modal !== 'track' : !!modal || held || page !== 0))
        return;
      if (out?.text) process(out.text, out.conf || 0, manual);
      else if (manual) tip('읽을 수 있는 메시지가 없습니다.');
    } catch {
      if (manual) tip('메시지를 읽지 못했습니다. 직접 입력을 이용하세요.');
    }
  }
  function read() {
    if (!lastFrame) return tip('캡처를 불러오거나 화면 공유를 시작하세요.');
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
    record(() => B.advance(S, B.info(S).turn + 1, '직접'));
    pending = null;
    if (opened) show();
  }
  return {
    card,
    mini,
    health,
    details,
    reset,
    frame,
    process,
    activeFoe,
    commands: {
      track: show,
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
      timerDown: (k) => adjust(k, -1),
      timerUp: (k) => adjust(k, 1),
      trackPreview: () => process(el('battleText').value, 100, true),
      trackDismiss: () => {
        pending = null;
        show();
      },
      trackAccept: () => {
        const p = pending;
        pending = null;
        if (p && p.match === match())
          accept(
            p.events.filter((e, i) => el('event' + i)?.checked),
            '확인',
          );
        else tip('대면이 바뀌어 적용하지 않았습니다.');
        show();
      },
      trackUndo: () => {
        if (!undo || undo.after !== signature()) return tip('대전 상태가 바뀌어 취소할 수 없습니다.');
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
