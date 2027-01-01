/* One battle, one ledger per observed form. The recommendation receives
 * a derived copy only. Neither the party nor confirmed opponent facts are
 * replaced by the sampled build. No capture or transcript is retained. */
window.RivalPanel = (() => {
  'use strict';
  const B = BattleState;
  const available = p => !!sp(p?.species) && !B.dead(p) && Number.isFinite(p.hpPercent) && p.hpPercent > 0;
  const current = () => TrackPanel.activeFoe();
  const ready = () => mine()?.selected && available(mine()) && available(S.foe) && !ReplayPanel.phase();
  const automatic = () => live && !held && !modal && !remoteState && page === 0 &&
    S.autoMessages !== false && S.rivalOn !== false && !ReplayPanel.phase();
  const ledger = name => S.tracker.rivals?.[name];
  function book(name) {
    return ((S.tracker.rivals ??= {})[name] ??= { rows: [], moves: [] });
  }
  const evidence = p => {
    const entry = ledger(p.species);
    if (!entry) return [];
    const names = [...entry.moves, ...entry.rows.map(r => r.foeMove || (r.side === 'foe' && r.move))];
    return [...new Set(names.filter(n => db.moves.has(n) && sp(p.species)?.moves.includes(n)))].slice(-4);
  };
  // Keep information learned about the build after a switch, but never
  // project a Choice restriction from a previous stay on the field.
  function leave(p) {
    const entry = ledger(p.species);
    if (entry) entry.visit = (entry.visit || 0) + 1;
    reset();
  }
  function currentMoves(p) {
    const entry = ledger(p.species);
    return new Set([p.choiceHint,p.lastUsed?.name,...(entry?.rows || [])
      .filter(r => r.visit === (entry.visit || 0))
      .map(r => r.foeMove || (r.side==='foe' && r.move))].filter(n=>db.moves.has(n)));
  }
  const estimates = new WeakMap();
  let frame, prediction, previous;
  function fit(raw) {
    const rows = ledger(raw.species)?.rows;
    if (!rows?.length || !sp(raw.species)) return null;
    // Changing current HP or a new rank never changes a past hit.
    const known = { ...raw, observedMoves: evidence(raw) };
    if (currentMoves(raw).size>1 && !S.field.isMagicRoom) known.choiceHint=null;
    for (const k of ['hpPercent','currentHP','boosts','lastUsed','firstTurn','status']) delete known[k];
    const key = JSON.stringify([known, rows, S.field]);
    const cached = estimates.get(rows);
    if (cached?.key === key) return cached.result;
    let result;
    try {
      result = OpponentFit.solve({ ...raw, ...known }, S.field, S.seen, rows);
    } catch (e) {
      console.error(e);
      result = { reason: '추정 실패 · 기록과 배분을 확인해 주세요.', used: 0 };
    }
    estimates.set(rows, {key, result});
    return result;
  }
  function informed(raw) {
    if (!raw?.species || !ledger(raw.species) || S.rivalOn === false) return raw;
    const solved = fit(raw);
    const foe = { ...raw, observedMoves: evidence(raw) };
    if (solved?.best && !raw.formGuess) {
      const recent = currentMoves(raw);
      const choice = !raw.item && raw.choiceHint!==null && recent.size===1 &&
        solved.items.length && solved.items.every(n=>n.startsWith('Choice '));
      foe.liveFit = {
        likelyRepeat: choice ? [...recent][0] : '',
        species: raw.species, best: solved.best, used: solved.used,
        stats: solved.stats || [], samples: solved.extremes || solved.candidates || [],
      };
    }
    return foe;
  }
  function decorate(ctx) {
    // Only the live adapter can supply confirmed reserve builds. Never
    // expose a simulator's hidden team or turn an estimate into a fact.
    const foe = informed(ctx.foe);
    const reserve = p => !p?.species || B.dead(p) || p.pendingFaint ? p : informed(p);
    const seen = Object.fromEntries(Object.entries(ctx.seen || {}).map(([k,p])=>[k,reserve(p)]));
    return { ...ctx, foe, seen, lastFoe:reserve(ctx.lastFoe), liveRoster:true, observedMoves:foe?.observedMoves };
  }
  function snapshot() {
    const me = mine(), foe = current();
    if (!me?.selected || !available(me) || !available(foe) || foe.formGuess) return;
    return copy({me,foe,field:S.field});
  }
  function sequence() {
    const foe = current();
    if (!automatic() || !available(mine()) || !available(foe) || foe.formGuess) return;
    const key = JSON.stringify([S.active, mine().species, foe.species, S.tracker.turn]);
    if (!frame || frame.tracker !== S.tracker || frame.key !== key)
      frame = {tracker:S.tracker, key, events:[], changes:[], unsafe:new Set()};
    return frame;
  }
  function reset() { frame = null; }
  const stamp = () => [S.active, mine()?.species, current()?.species, S.tracker.turn].join('/');
  const statMove = name => db.moves.get(name)?.category === 'Status';
  function direct(name) {
    const m = db.moves.get(name);
    return m && m.category !== 'Status' && !m.multihit && !m.willCrit &&
      !['Counter','Mirror Coat','Endeavor','Super Fang','Final Gambit','Night Shade','Seismic Toss',
        'Metal Burst','Bide','Beat Up','Dragon Tail','Circle Throw','Future Sight','Doom Desire'].includes(name);
  }
  function append(row, auto = false) {
    if (auto && !OpponentFit.eligible(row)) return false;
    const entry = book(row.foe.species);
    row.visit = entry.visit || 0;
    row.turn = S.tracker.turn;
    row.origin = auto ? '화면' : '직접';
    const duplicate = entry.rows.find(r => r.turn === row.turn && r.me.species === row.me.species &&
      r.kind === row.kind && (r.kind === 'order' || r.side === row.side));
    // Allow a deliberate manual correction of a noisy observation.
    if (duplicate && auto) return false;
    if (duplicate) entry.rows.splice(entry.rows.indexOf(duplicate), 1);
    entry.rows.push(row);
    if (entry.rows.length > 12) entry.rows.shift();
    return true;
  }
  function unsafe(seq, side) {
    seq.unsafe.add(side);
    const entry = ledger(current().species);
    if (!entry) return false;
    const size = entry.rows.length;
    entry.rows = entry.rows.filter(r => r.origin !== '화면' || r.turn !== S.tracker.turn ||
      r.me.species !== mine().species || (r.kind === 'order' ? side !== 'order' : side !== r.side));
    return size !== entry.rows.length;
  }
  function caution(text) {
    if (!frame || !automatic() || !text) return;
    const seq = sequence();
    if (!seq) return;
    const s = String(text).replace(/\s/g, '');
    let changed = false;
    if (/급소|빗나|명중하지|실패|맞지않|대타출동|대신맞|회복|반동|독에의|화상에의|버텼|먹었다|피해를입었다|모래바람에|연속으로|번맞았/.test(s)) {
      for (const side of ['own','foe']) changed = unsafe(seq,side) || changed;
    }
    if (/선제공격손톱|퀵드로|잽싸게|재빠르게|행동이빨라/.test(s)) changed = unsafe(seq,'order') || changed;
    if (changed) { save(); render(); }
  }
  // Each *confirmed* HP change is associated with one attack at most.
  // OCR can finish just after the bar has already settled.
  function resolve(seq) {
    for (const event of seq.events) {
      if (event.applied || seq.unsafe.has(event.side) || !direct(event.name)) continue;
      const hit = seq.changes.find(c => c.side === event.side && c.at - event.at >= -2300 && c.at - event.at <= 14500);
      if (!hit || hit.before - hit.after < 3 || hit.after <= 1) continue;
      const state = event.at <= hit.at ? event.state : hit.state;
      const target = event.side === 'own' ? state.foe : state.me;
      if (target.hpPercent !== hit.before) continue;
      if (['brn','psn','tox'].includes(target.status) || state.field.weather === 'Sand' ||
          target.ability === 'Disguise' || target.item === 'Leftovers') continue;
      if (seq.events.some(e => e.side !== event.side &&
          (db.moves.get(e.name)?.recoil || db.moves.get(e.name)?.drain || db.moves.get(e.name)?.hasCrashDamage))) continue;
      event.applied = append({ ...state, kind:'damage', side:event.side, move:event.name,
        before:hit.before, after:hit.after }, true);
    }
  }
  function plate() {
    const seq = sequence();
    if (!seq) return reset();
    const state = snapshot();
    if (!state) return reset();
    const at = Date.now();
    const last = seq.last;
    if (last && at - last.at <= 23000) {
      for (const [side,key] of [['own','foe'],['foe','me']]) {
        const before = last.state[key].hpPercent, after = state[key].hpPercent;
        if (before === after) continue;
        if (after > before || seq.changes.some(x => x.side === side)) unsafe(seq, side);
        else seq.changes.push({side,before,after,at,state:last.state});
      }
    }
    seq.last = {state,at};
    resolve(seq);
  }
  function moved(e, via, multi) {
    if ((via === '화면' && !automatic()) || e.kind !== 'move' || e.failed || !db.moves.has(e.value) || S.rivalOn === false) return;
    const foe = current();
    if (!sp(foe?.species) || foe.formGuess) return;
    if (e.side === 'foe' && foe.species === e.species && sp(foe.species).moves.includes(e.value)) {
      const entry = book(foe.species);
      entry.moves = entry.moves.filter(n => n !== e.value).concat(e.value).slice(-4);
    }
    // Personal logs/confirmed batches are not a chronological action feed.
    if (via !== '화면' || multi) return reset();
    const seq = sequence(), state = snapshot();
    if (!seq || !state || !seq.last || Date.now() - seq.last.at > 23000) return;
    if (seq.events.some(x => x.side === e.side)) {
      unsafe(seq,'order'); unsafe(seq, e.side);
      return;
    }
    const event = {side:e.side,name:e.value,at:Date.now(),state};
    const earlier = seq.events[0];
    seq.events.push(event);
    if (earlier && earlier.side !== event.side && event.at-earlier.at <= 18000 &&
        !seq.unsafe.has('order') && !statMove(earlier.name) && !statMove(event.name)) {
      const mineFirst = earlier.side === 'own';
      append({ ...earlier.state, kind:'order', first:earlier.side,
        ownMove:mineFirst ? earlier.name : event.name, foeMove:mineFirst ? event.name : earlier.name }, true);
    }
    resolve(seq);
  }
  const itemName = n => n && n !== 'none' ? ko('items',n) : '도구 없음';
  const natureName = n => ko('natures',n);
  const labelOf = row => row.kind === 'swap' ? (row.name ? shortName(row.name)+' 교체' : '직접 교체') : mn(row.name);
  const types = { swap:'교체', pivot:'교체기', attack:'공격', status:'변화기' };
  function predicted(ranked) {
    if (!ready() || ranked.forcedReplacement) return {rows:[]};
    if (ranked !== previous) {
      try {
        prediction = RivalActions.predict(ranked, decorate(ForecastPanel.context()));
      } catch (err) {
        console.error(err);
        prediction = {rows:[]};
      }
      previous = ranked;
    }
    return prediction;
  }
  function compact(ranked) {
    const top = predicted(ranked).rows[0];
    if (!top) return ready() ? btn('rival','상대 예측 · 관측 보기 ›','plain rv-mini') : '';
    const active = S.rivalOn !== false && fit(S.foe)?.best && !S.foe.formGuess;
    const boosts = Object.keys(B.stats).filter(k => mine().boosts?.[k]).sort((a,b)=>Math.abs(mine().boosts[b])-Math.abs(mine().boosts[a]));
    const state = boosts.slice(0,2).map(k => B.stats[k] + (mine().boosts[k]>0?'+':'') + mine().boosts[k]).join(' ');
    return btn('rival', h('상대 예상 · ' + labelOf(top) + (active ? ' · 보정' : '') +
      (state ? '  /  내 ' + state : '')) + '  ›', 'plain rv-mini');
  }
  function summary(ranked) {
    if (!ready() || ranked?.forcedReplacement) return '';
    const {rows} = predicted(ranked);
    const line = rows.slice(0,2).map(r=>h(labelOf(r))).join(' · ');
    const solved = S.rivalOn !== false && fit(S.foe);
    const note = S.rivalOn === false ? '보정 꺼짐' : S.foe.formGuess ? '폼 확인 필요'
      : solved?.best ? '관측 '+solved.used+'건 반영' : solved?.conflicts ? '관측 확인 필요' : ranked.spreadSource || '기본 추정';
    return `<button data-a="rival" class="rv-link">
      <span><strong>${line || '행동 후보 확인'}</strong>
      <small>상대 기술·노력치 추정 · ${note}</small></span>${icon('arrow',16)}</button>`;
  }
  function ranks(p) {
    return Object.keys(B.stats).filter(k => p.boosts?.[k]).map(k =>
      B.stats[k] + (p.boosts[k]>0 ? '+' : '') + p.boosts[k]).join(' · ') || '변화 기록 없음';
  }
  function listRows() {
    const guess = predicted(rank());
    const rows = guess.rows.map((r,i) => `<li>
      <div class="rv-top"><b>${i+1}. ${h(labelOf(r))}</b>${badge(types[r.kind],'violet')}</div>
      ${r.damage ? '<strong>'+h(r.damage)+'</strong>' : ''}
      <small>${h([r.source,r.reason].filter(Boolean).join(' · '))}</small></li>`).join('');
    const t = guess.threat;
    return `<h3>다음 행동 후보</h3>
      ${rows ? '<ol>'+rows+'</ol>' : '<p>현재 대면에서 유효한 후보가 부족합니다.</p>'}
      ${t && t.name!==guess.rows[0]?.name ? '<p class="rv-risk">가장 위험한 공격 · '+h(labelOf(t))+' '+h(t.damage||'')+'</p>' : ''}
      <small>기술 채용 정보와 현재 대면으로 정한 순위입니다. 피해는 지금 내 포켓몬이 맞을 때 최대 HP 기준입니다.${guess.reference?' 선후공은 내 '+h(mn(guess.reference))+' 기준입니다.':''}</small>`;
  }
  function statsText(points) {
    return ['atk','spa','spe'].map(k => stats[k]+' '+(points?.[k] || 0)).join(' · ');
  }
  function estimate(raw, result) {
    const {foe:build, spreadSource} = Coach.opponent(informed(raw), S.field, S.seen);
    const pts = build.points;
    const bulk = 'HP ' + (pts.hp || 0) + ' · 방어 ' + (pts.def || 0) + ' · 특방 ' + (pts.spd || 0);
    const range = k => result.ranges[k][0]===result.ranges[k][1] ? result.ranges[k][0] : result.ranges[k].join('~');
    const observed = result?.best && !raw.formGuess && raw.species === build.species;
    const note = S.rivalOn === false ? '직접 입력한 값과 기본 배분으로 계산합니다.' : !observed ? raw.formGuess ? '상대 폼을 확인한 뒤 보정할 수 있습니다.' :
      result?.reason || '같은 턴의 두 기술 또는 한 번의 공격 전후 HP가 필요합니다.' :
      '관측 '+result.used+'건과 일치하는 대표 조합입니다. ' +
      (result.stats.some(k=>['hp','def','spd'].includes(k))
        ? '피해로 추정한 포인트는 아래 범위에서 달라질 수 있습니다.'
        : '상대가 받은 피해 기록이 없어 내구는 간접 추정입니다.');
    const item = itemName(build.item) + (raw.itemState==='removed' ? ' (제거)' :
      raw.itemState==='used' || raw.itemConsumed ? ' (소모)' : '');
    const lines = observed && result.stats?.length ?
      result.stats.map(k=>stats[k]+' '+range(k)).join(' · ') : '';
    const seen = evidence(raw);
    return `<h3>노력치·성격·도구</h3>
      <div class="rv-build">
      <div class="rv-top"><b>${observed?'보정한 대표 후보':'현재 계산 기준'}</b>${badge(observed?'추정':build.species!==raw.species?'폼 가정':shortName(build.species),'violet')}</div>
      <strong>${h(natureName(build.nature))} · ${h(item)}</strong>
      <p>내구 기준 · ${h(spreadSource)}</p>
      <strong>${h(bulk)}</strong>
      <p>${h(statsText(build.points))}</p></div>
      ${!observed && !raw.points && !raw.evs && Coach.topSpread(build.species)
        ? '<small>'+h(shortName(build.species))+' · 2026년 11월 M-C 싱글 성격·포인트 조합 기준입니다. 도구는 별도로 추정합니다.</small>' : ''}
      <small>${h(note)}${result?.ignored?' 제외 '+result.ignored+'건.':''}</small>
      ${lines ? '<p><b>일치한 포인트 범위</b><br>'+h(lines)+'</p>' : ''}
      ${observed ? `<details><summary>성격·도구 후보와 표본 보기</summary>
        <p>성격 · ${h(result.natures.map(natureName).join(', '))}</p>
        <p>도구 · ${h(result.items.map(itemName).join(', '))}</p>
        <small>대표 배분을 중심으로 표본 ${result.tested.toLocaleString('ko-KR')}개를 비교했습니다. 일치 수를 확률로 해석할 수 없습니다. 직접 입력한 정보가 우선합니다.</small>
        </details>`:''}
      ${seen.length ? '<p>이번 대전에서 본 기술 · '+h(seen.map(mn).join(', '))+'</p>' : ''}`;
  }
  function describe(r) {
    if (r.kind==='order') return mn(r.ownMove)+' / '+mn(r.foeMove)+' · '+(r.first==='own'?'내 선공':'상대 선공');
    return (r.side==='own'?'준 피해':'받은 피해')+' · '+mn(r.move)+' · '+
      (r.beforeHP!=null ? r.beforeHP+' → '+r.afterHP+' HP' : r.before+'% → '+r.after+'%');
  }
  function show() {
    if (!ready() || remoteState) return tip('양쪽 출전 포켓몬과 HP를 먼저 확인하세요.');
    const raw = S.foe, rows = ledger(raw.species)?.rows || [];
    const on = S.rivalOn !== false;
    const list = rows.map((r,i)=>`<li><div><b>${h(describe(r))}</b>
      <small>${r.turn}턴 · ${h(r.origin)} · 내 ${h(shortName(r.me.species))}</small></div>${btn('rvRemove','제외','soft',i)}</li>`).reverse().join('');
    sheet('rival','상대 예측 · '+shortName(raw.species),`<div class="rv-body">
      <div class="rv-top">${btn('rvForm','관측 추가','primary')}${btn('rvToggle',on?'보정 끄기':'보정 켜기','soft')}</div>
      ${listRows()}
      <details><summary>현재 랭크 · ${S.autoMessages===false?'자동 인식 꺼짐':live?'메시지 추적':'대전 기록'}</summary>
        <p>내 쪽 · ${h(ranks(mine()))}</p>
        <p>상대 · ${h(ranks(raw))}</p>
        <small>플로팅에서 능력치 변화 문구를 읽어 갱신합니다. 빠진 값은 게임의 상태 확인에서 맞출 수 있습니다.</small>
      </details>
      ${estimate(raw,on ? fit(raw) : null)}
      ${on ? '' : '<p>관측 수집과 보정을 멈췄습니다. 보정을 켜면 이 대전의 기록이 다시 반영됩니다.</p>'}
      <h3>관측 기록 · ${rows.length}건</h3>
      ${on && fit(raw)?.conflicts ? '<p class="rv-risk">관측이 서로 맞지 않거나 표본에 없는 조합입니다. 입력값과 아래 기록을 확인하세요.</p>' : ''}
      ${list?'<ul>'+list+'</ul>':'<small>플로팅에서 기술과 HP 변화가 함께 확인되면 여기에 쌓입니다.</small>'}
      <small>현재 폼의 최근 12건을 보관합니다. 잘못 읽은 기록은 제외하면 다시 계산합니다. 화면 인식에는 대전 추적의 메시지 자동 인식이 필요합니다.</small>
      </div>`);
  }
  let draft;
  function form(mode='own') {
    if (!ready() || remoteState) return;
    const board = snapshot();
    if (!board) return tip('상대 포켓몬의 폼을 먼저 확인하세요.');
    const order = mode==='order', own = mode==='own', exact = mode==='hp';
    const names = p => [...new Set(p)].filter(n => db.moves.has(n) && (order || direct(n)));
    const ours = names(mine().moves);
    const opp = names([...evidence(S.foe), ...(S.foe.moves||[]), ...(rank().candidates||[]),
      ...sp(S.foe.species).moves.slice().sort((a,b)=>mn(a).localeCompare(mn(b),'ko'))]);
    const opts = ns => Object.fromEntries([['','기술 선택'],...ns.map(n=>[n,mn(n)])]);
    const first = p => p.lastUsed?.turn===S.tracker.turn ? p.lastUsed.name : '';
    const hp = own ? S.foe.hpPercent : mine().hpPercent;
    const max = exact ? BattleEngine.priorityContext(Coach.effective(mine()),S.field).maxHP : 100;
    draft = {mode,board,max,stamp:stamp(),tracker:S.tracker};
    sheet('rvForm','관측 추가 · '+shortName(S.foe.species),`<div class="rv-body">
      ${label('관측 종류',select('rvMode',{own:'내가 준 피해 (%)',foe:'내가 받은 피해 (%)',hp:'내가 받은 피해 (HP)',order:'공격 순서'},mode))}
      ${own || order ? label('내 기술',select('rvOwn',opts(ours),first(mine()))) : ''}
      ${!own ? label('상대 기술',select('rvFoe',opts(opp),first(S.foe))) : ''}
      ${order ? label('먼저 행동한 쪽',select('rvFirst',{'':'선택',own:'나',foe:'상대'},'')) :
        `<div class="pair">${label('공격 전 '+(exact?'HP':'%'),'<input id="rvBefore" type="number" inputmode="numeric" min="1" max="'+max+'" value="'+max+'">')}
        ${label('공격 후 '+(exact?'HP':'%'),'<input id="rvAfter" type="number" inputmode="numeric" min="1" max="'+max+'" value="'+(!exact && hp<100 ? hp : '')+'">')}</div>`}
      <small>${order ? '같은 우선도의 기술끼리 비교합니다. 선제공격손톱 작동 등 순서가 달라진 경우는 제외하세요.' :
        '급소·연타·기절·회복·반동이 섞이지 않은 한 번의 타격만 입력하세요. 최대 '+max+(exact?' HP':'%')+'입니다.'}</small>
      <small>지금 대전의 랭크와 필드가 적용됩니다. 같은 턴·같은 종류의 기록은 교체됩니다. 대전 HP는 바꾸지 않습니다.</small>
      <div class="pair">${btn('rival','돌아가기','soft')}${btn('rvSave','추정에 반영','primary')}</div></div>`);
    el('rvMode').onchange=e=>form(e.target.value);
  }
  function commit() {
    if (modal!=='rvForm' || !draft || draft.tracker!==S.tracker || draft.stamp!==stamp() || !ready() || remoteState)
      return tip('대전 상태가 바뀌었습니다. 다시 입력하세요.');
    const {mode,board,max} = draft;
    const ownMove = el('rvOwn')?.value, foeMove=el('rvFoe')?.value;
    let row;
    if (mode==='order') {
      const first = el('rvFirst').value;
      if (!first || !ownMove || !foeMove) return tip('양쪽 기술과 먼저 행동한 쪽을 선택하세요.');
      row = {...board,kind:'order',ownMove,foeMove,first};
    } else {
      const before = Number(el('rvBefore').value), after = Number(el('rvAfter').value);
      if (!ownMove && !foeMove) return tip('공격 기술을 선택하세요.');
      if (!Number.isInteger(before) || !Number.isInteger(after) || before>max || before<=after || after<1)
        return tip('기절을 제외하고 감소한 HP를 정수로 입력하세요.');
      row = {...board,kind:'damage',side:mode==='own'?'own':'foe',move:ownMove||foeMove,
        ...(mode==='hp'?{beforeHP:before,afterHP:after}:{before,after})};
    }
    if (!OpponentFit.eligible(row)) return tip(mode==='order'?'우선도나 선공 효과가 달라 비교할 수 없습니다.':'이 기술이나 조건은 역산에 사용할 수 없습니다.');
    S.rivalOn=true;
    append(row);
    draft=null;
    refresh();
    if (!fit(S.foe)?.best) tip('모든 관측과 맞는 후보가 없습니다. 기록을 확인하세요.');
  }
  function refresh() {
    reset();
    save();
    render();
    show();
  }
  return { decorate, informed, plate, moved, caution, reset, leave, compact, summary,
    commands: {
      rival:show,
      rvForm:()=>form(),
      rvSave:commit,
      rvToggle:()=>{ if (modal==='rival' && !remoteState) { S.rivalOn=S.rivalOn===false; refresh(); } },
      rvRemove:i=>{
        const rows=ledger(S.foe.species)?.rows;
        if (modal==='rival' && !remoteState && rows?.[+i]) {rows.splice(+i,1);refresh();}
      },
    } };
})();
