
'use strict';
// Only copy data into this calculator. No mutation of battle state, replay, or storage.
window.ManualPanel = (() => {
  const B = BattleEngine;
  const side = ['내 포켓몬', '상대'];
  const sides = ['attackerSide', 'defenderSide'];
  const effects = ['isReflect', 'isLightScreen', 'isAuroraVeil', 'isTailwind'];
  const opts = { critical: '급소 가정', isTrickRoom: '트릭룸', isGravity: '중력', isMagicRoom: '매직룸' };
  const span = (a, b) => a === b ? String(a) : a + '~' + b;
  const sign = (n) => (n > 0 ? '+' : '') + n;
  const chance = (n) => n >= 1 - 1e-10 ? '100%' : n <= 0 ? '0%' :
    n > .999 ? '99.9% 초과' : n < .001 ? '0.1% 미만' : `${Math.round(n * 1000) / 10}%`;
  let match, field, turn, edit, pos, scroll;

  // A freshly chosen species stays in that exact form. Statistical
  // projection of an evolution is reserved for importing a live opponent.
  function preset(name) {
    const {foe:q, spreadSource} = Coach.opponent({ species: name, item: 'none', hpPercent: 100 }, field);
    q.item = sp(name).requiredItem || Coach.topSpread(name)?.item || '';
    return profile(q, '추천값', '내구 기준 · ' + spreadSource + ' / 기술은 통계 또는 습득기 기준입니다.');
  }
  function profile(input, tag, info = '') {
    if (!sp(input?.species)) return null;
    const src = Coach.effective(copy(input)), s = sp(src.species);
    const p = {
      species: src.species, nature: db.natures.has(src.nature) ? src.nature : 'Serious',
      points: { ...(src.points || src.evs || {}) },
      boosts: Object.fromEntries(Object.entries(src.boosts || {}).filter(([,v]) => v)),
      ability: s.abilities.includes(src.ability) ? src.ability : s.abilities[0],
      abilityState: src.abilityState === 'suppressed' ? 'suppressed' : '',
      abilityOn: !!src.abilityOn, item: s.requiredItem || (db.items.has(src.item) ? src.item : ''),
      moves: Array.from({ length: 4 }, (_, i) => db.moves.has(src.moves?.[i]) ? src.moves[i] : ''),
      status: cond[src.status] ? src.status : '', firstTurn: !!src.firstTurn,
      alliesFainted: src.alliesFainted || 0,
    };
    if (src.currentHP > 0) p.currentHP = src.currentHP;
    else p.hpPercent = src.hpPercent > 0 ? src.hpPercent : 100;
    if (!src.currentHP && !(src.hpPercent > 0)) info += ' HP는 100%로 가정했습니다.';
    return { p, tag, info: info.trim(), hits: {} };
  }
  function currentFoe(src) {
    if (!sp(src?.species)) return null;
    const calibrated = RivalPanel.informed(src);
    const forecast = Coach.opponent(copy(calibrated), field, copy(S.seen || {}));
    const guess = [];
    if (forecast.foe.species !== src.species || src.formGuess) guess.push('폼');
    if (!src.nature) guess.push('성격');
    if (!src.points && !src.evs) guess.push('포인트');
    if (!src.ability && !src.abilityState) guess.push('특성');
    if (!src.item && !src.itemState && !src.itemConsumed && !src.itemLost) guess.push('도구');
    if (!src.moves?.some(Boolean) && !src.lockedMove && !src.choiceMove) guess.push('기술');
    return profile(forecast.foe, calibrated.liveFit ? '관측 반영 · 추정' : guess.length ? '추정 포함' : '대전 정보',
      (calibrated.liveFit ? '대전 관측 반영 · ' : '') + '내구 기준 · ' + forecast.spreadSource + ' / ' +
      (guess.length ? '불러올 때 추정한 항목 · ' + guess.join(', ') : ''));
  }
  function open() {
    if (!B.dataStatus().revision) B.setData(d);
    const f = S.field || {};
    field = { weather: f.weather || '', terrain: f.terrain || '' };
    for (const key of Object.keys(opts)) field[key] = key !== 'critical' && !!f[key];
    // Entry hazards do not hit a Pokémon that is already on the field.
    for (const k of sides) field[k] = Object.fromEntries(effects.map(n => [n, !!f[k]?.[n]]));
    const active = mine() || S.team[0];
    const own = active && Coach.observedRanks(active, S.foe || {}, field);
    const foe = S.foe && Coach.observedRanks(S.foe, active || {}, field);
    match = [
      profile(own, S.example ? '예시' : mine() ? '등록값' : '파티 첫 번째'),
      currentFoe(foe),
    ];
    field.manualEntry = true;
    turn = 0;
    edit = null;
    board();
  }

  function health(p) {
    const c = B.priorityContext(p, field);
    return `${c.currentHP}/${c.maxHP}`;
  }
  function card(i) {
    const m = match[i], p = m?.p;
    const who = `<span class="mc-label">${side[i]} ${icon('edit', 13)}</span>`;
    if (!p) return btn('mcEdit', who + '<b>포켓몬 선택</b><small>이름 또는 폼 검색</small>', 'mc-card', i);
    const text = [ko('abilities', p.ability), ko('items', p.item) || '도구 없음'].join(' · ');
    const state = [cond[p.status], ...Object.entries(p.boosts).filter(([,v]) => v)
      .map(([k,v]) => BattleState.stats[k] + sign(v))].filter(x => x && x !== '정상');
    let hp;
    try { hp = health(p); } catch { hp = '확인 필요'; }
    return btn('mcEdit', `${who}<b>${h(shortName(p.species))}</b>
      <span class="mc-hp">HP ${hp}</span><small>${h(text)}</small>
      ${state.length ? `<small>${h(state.join(' · '))}</small>` : ''}
      <em>${h(m.tag)}</em>`, 'mc-card', i);
  }
  function speedText() {
    if (!match.every(Boolean)) return '';
    try {
      const { attacker, defender } = B.battleSpeeds(match[0].p, match[1].p, field);
      const first = attacker === defender ? '동속' :
        ((attacker > defender) !== field.isTrickRoom ? '내 선공' : '상대 선공');
      return `<p class="mc-speed">스피드 ${attacker} vs ${defender} · ${field.isTrickRoom ? '트릭룸 · ' : ''}같은 우선도에서 ${first}</p>`;
    } catch { return ''; }
  }
  function fieldName() {
    const parts = [field.weather && weather[field.weather], field.terrain && terrain[field.terrain]];
    for (const [k, label] of Object.entries(opts)) if (field[k]) parts.push(label);
    sides.forEach((s,i) => {
      for (const k of effects) if (field[s][k]) parts.push((i ? '상대 ' : '내 ') + BattleState.sideKeys[k]);
    });
    return parts.filter(Boolean).join(' · ') || '날씨 · 필드 · 장막 · 급소';
  }
  function board(y = 0) {
    edit = null;
    sheet('manual', '수동 데미지 계산', `<div class="mc">
      <div class="mc-intro">계산기에서만 변경됩니다. 닫으면 원래 대전으로 돌아갑니다.</div>
      <div class="pair mc-cards">${card(0)}${card(1)}</div>${speedText()}
      ${btn('mcField', `${icon('field', 16)}<span>${h(fieldName())}</span>${icon('arrow', 14)}`, 'mc-field')}
      <div class="mc-tabs">${['내 공격', '상대 공격'].map((s, i) =>
        `<button data-a="mcDir" data-i="${i}" aria-pressed="${turn === i}">${s}</button>`).join('')}</div>
      <div class="mc-legend">기술 변경 · 명중 시 이론 피해 / 최대 HP</div>
      <div id="mcRows">${results()}</div>
      <p class="mc-help">기술 이름을 누르면 바꿀 수 있습니다. 피해량은 명중 시 최대 HP 기준이며 남은 HP에는 생존 효과를 반영합니다. 1타 기절률은 기술을 사용했을 때의 명중률을 포함합니다.</p>
      <p class="mc-help">설정한 한 가지 배분으로 계산합니다. 행동 불가·선공 여부와 무작위 급소, 연타 중 열매 회복, 턴 종료 효과는 제외합니다.</p>
      ${btn('manualCalc', icon('again', 15) + ' 대전 정보 다시 불러오기', 'wide soft')}
      </div>`);
    for (let i = 0; i < 4; ++i) {
      const control = el('mcHit'+i);
      if (control) control.onchange = () => {
        match[turn].hits[i] = parseInt(control.value, 10) || 0;
        board(offset());
      };
    }
    setY(y);
  }
  function results() {
    if (!match.every(Boolean)) return '<p class="mc-empty">위에서 양쪽 포켓몬을 선택하세요.<br>파티 등록 없이도 계산할 수 있습니다.</p>';
    const a = match[turn], b = match[1-turn];
    const f = turn ? { ...field, attackerSide: field.defenderSide, defenderSide: field.attackerSide } : field;
    return a.p.moves.map((name, i) => {
      if (!name) return btn('mcMove', `＋ 기술 ${i+1} 선택`, 'mc-add', i);
      const m = db.moves.get(name);
      const head = btn('mcMove', `${h(mn(name))} ${icon('edit', 13)}`, 'mc-name', i);
      let body;
      try {
        body = calculate(a.p, b.p, m, { ...f, hits: a.hits[i] || undefined }, i);
      } catch {
        body = '<div class="mc-note">배분과 기술 조건을 확인하세요.</div>';
      }
      return `<section class="mc-result" data-move="${h(name)}">${head}${body}</section>`;
    }).join('');
  }

  function calculate(a, b, m, f, i) {
    const note = (s) => `<div class="mc-note">${h(s)}</div>`;
    if (m.category === 'Status') return note('변화기 · 직접 피해 없음');
    if (m.name === 'Beat Up') return note('후속 정보가 필요한 집단구타는 지원하지 않습니다.');
    if (['Fake Out','First Impression'].includes(m.name) && !a.firstTurn) return note('출전 첫 턴에만 사용 가능');
    if (m.name === 'Snore' && a.status !== 'slp') return note('잠듦 상태에서만 사용 가능');
    const v = DamageCheck.evaluate(a, b, m.name, m, f);
    if (!v) {
      const hit = Coach.attack(a, b, m.name, f);
      if (hit?.harmless) return note('피해 0 · 무효 또는 차단 · 1타 기절 0%');
      if (m.flags?.charge) {
        const r = B.calculate(a, b, m.name, f);
        return note(`충전 후 명중 시 이론 피해 ${span(r.min,r.max)} HP · 기절률 제외`);
      }
      return note('추가 조건이 필요하거나 계산을 지원하지 않는 기술입니다.');
    }
    const labels = [v.category === 'Physical' ? '물리' : '특수'];
    if (v.priority) labels.push('우선도 ' + sign(v.priority));
    if (v.ceilHits > 1) labels.push(span(v.floorHits,v.ceilHits) + '회');
    if (v.critical) labels.push('급소');
    else if (f.critical) labels.push('급소 미적용');
    if (v.sash) labels.push('첫 타 생존');
    if (v.band) labels.push('기합의머리띠');
    if (v.disguise) labels.push('탈');
    if (v.hitsLimited) labels.push('접촉 피해로 중단');
    const choices = B.moveHitOptions(m.name);
    const hits = choices.length > 1 && a.ability !== 'Skill Link' ? `<label class="mc-hits">${m.multiaccuracy ? '최대 타수' : '타수'} ${select('mcHit'+i,
      Object.fromEntries([['','자동'], ...choices.map(n => [n+'회', n+'회'])]), f.hits ? f.hits+'회' : '')}</label>` : '';
    const low = v.currentHP - v.maxDamage, high = v.currentHP - v.minDamage;
    return `<div class="mc-pct">${span(v.rawLow,v.rawHigh)}%</div>
      <div class="mc-kinds">${typed(v.moveType || m.type)} ${h(labels.join(' · '))}</div>
      <div class="mc-out"><b>${span(v.rawMinDamage,v.rawMaxDamage)} HP</b>
        <span class="${v.ko >= 1-1e-10 ? 'mc-ko' : ''}">1타 기절 ${chance(v.ko)}</span></div>
      <div class="mc-line"><i style="width:${100*high/v.maxHP}%"></i><b style="width:${100*low/v.maxHP}%"></b></div>
      <div class="mc-left">명중 후 HP ${span(low,high)} / ${v.maxHP}${hits}</div>`;
  }


  const offset = () => el('veil').querySelector('.sheetBody')?.scrollTop || 0;
  const setY = (y) => { el('veil').querySelector('.sheetBody').scrollTop = y; };
  function chooseMove(slot, draft = false) {
    const m = draft ? edit : match[turn], p = m.p;
    const names = sp(p.species).moves.filter(n => db.moves.has(n) && (!p.moves.includes(n) || p.moves[slot] === n));
    const y = offset();
    const done = () => draft ? editor(y) : board(y);
    pick('moves', `기술 ${slot+1} 선택`, names, p.moves[slot], doneName => {
      if (p.moves[slot] !== doneName) {
        p.moves[slot] = doneName;
        delete m.hits[slot];
        m.tag = '직접 수정';
      }
      done();
    }, done, '기술 비우기');
  }
  function openEdit(i) {
    pos = i;
    edit = copy(match[i]);
    scroll = offset();
    editor();
  }
  function chooseSpecies() {
    const y = offset();
    pick('species', '포켓몬 · 폼 선택', d.species.map(s => s.name), edit?.p.species,
      name => {
        if (name !== edit?.p.species) edit = preset(name);
        editor();
      }, () => editor(y));
  }
  function roster() {
    const list = pos ? S.preview : S.team.map(p => p.species);
    if (!list.length) return '';
    return `<div class="mc-roster">${list.map((name, j) =>
      btn('mcRoster', h(shortName(name)), 'soft', j)).join('')}</div>`;
  }
  function pickItem() {
    const p = edit.p, y = offset();
    if (sp(p.species).requiredItem) return tip('메가진화 폼에는 전용 도구가 필요합니다.');
    const restore = () => editor(y);
    const names = d.items.filter(it => !it.megaStone || it.megaStone[p.species]).map(it => it.name);
    pick('items', '지닌 도구', names, p.item, name => { p.item = name; restore(); }, restore, '도구 없음');
  }
  const rankOptions = (k, value) =>
    `<select aria-label="${h(BattleState.stats[k])} 랭크" data-mc-boost="${k}">${Array.from({length:13},(_,j)=>
      `<option value="${j-6}"${j-6===value?' selected':''}>${sign(j-6)}</option>`).join('')}</select>`;
  function editor(y = 0) {
    const title = side[pos] + ' 설정';
    const picker = `<div class="mc">${editButton('mcSpecies','포켓몬 · 폼',pn(edit?.p.species) || '이름 검색')}
      ${roster()}`;
    if (!edit) {
      sheet('mcEdit', title, picker+'<p class="mc-help">파티에 없는 포켓몬도 이름으로 검색할 수 있습니다.</p></div>');
      return;
    }
    const p = edit.p, s = sp(p.species);
    const nature = Object.fromEntries(d.natures.map(n =>
      [n.name, n.ko + (n.plus ? ` · ${stats[n.plus]}↑ ${stats[n.minus]}↓` : ' · 무보정')]));
    const rows = Object.entries(stats).map(([k, name]) =>
      `<div class="mc-stat"><b>${name}</b><input type="number" min="0" max="32" inputmode="numeric"
        aria-label="${name} 포인트" data-mc-point="${k}" value="${p.points[k] ?? 0}" placeholder="0">
        ${k === 'hp' ? '<span>—</span>' : rankOptions(k, p.boosts[k] || 0)}<output id="mcRaw${k}"></output></div>`).join('');
    const mode = p.currentHP !== undefined ? 'currentHP' : 'hpPercent';
    const on = B.abilityCondition({ species:p.species, ability:p.ability, points:{}, nature:'Serious' });
    const hint = `${edit.info || ''}${s.requiredItem ? ' 메가진화 전용 도구가 적용됩니다.' : ''}`;
    sheet('mcEdit', title, `${picker}
      ${hint.trim() ? `<p class="mc-help">${h(hint)}</p>` : ''}
      <div class="pair">${label('특성',select('mcAbility',currentOptions(s.abilities,'abilities'),p.ability))}
        ${editButton('mcItem','지닌 도구',ko('items',p.item)||'도구 없음')}</div>
      <div class="pair">${label('성격',select('mcNature',nature,p.nature))}
        ${label('상태 이상',select('mcStatus',cond,p.status))}</div>
      <div class="mc-health"><strong>현재 HP</strong>
        <input type="number" aria-label="현재 HP" id="mcHP" value="${p[mode]??''}" min="1" inputmode="numeric">
        ${select('mcUnit',{hpPercent:'%',currentHP:'HP'},mode)}
        <output id="mcHPRaw"></output></div>
      <div class="mc-title"><b>능력 포인트 <span id="mcTotal"></span></b>${btn('mcZero','배분 초기화','plain')}</div>
      <div class="mc-stat mc-caption"><span>능력</span><span>포인트</span><span>랭크</span><span>실수치</span></div>
      ${rows}
      <div class="mc-help">각 0~32 · 총 66까지. 실수치는 랭크와 도구 적용 전입니다.</div>
      <div class="pair">${label('명중 랭크',rankOptions('accuracy',p.boosts.accuracy || 0))}
        ${label('회피 랭크',rankOptions('evasion',p.boosts.evasion || 0))}</div>
      <div class="pair">${toggle('mcFirst','출전 첫 턴',p.firstTurn)}${toggle('mcMute','특성 억제',p.abilityState==='suppressed')}</div>
      ${on?.mode === 'manual' ? toggle('mcOn',p.ability==='Intimidate'?'위협 · 입력한 상대 공격에 −1 추가':h(on.manualLabel || '특성 발동'),p.abilityOn) : ''}
      <div class="mc-title"><b>기술배치</b>${btn('mcResetRanks','랭크 초기화','plain')}</div>
      <div class="pair mc-moves">${p.moves.map((n,i) => btn('mcEditMove',h(mn(n)||'＋ 기술 '+(i+1)),'soft',i)).join('')}</div>
      <div id="mcError" role="alert"></div>
      ${btn('mcApply','계산에 적용','primary wide')}</div>`);
    const inputs = [...el('veil').querySelectorAll('[data-mc-point]')];
    for (const x of inputs) {
      x.onfocus = () => x.select();
      x.oninput = () => { p.points[x.dataset.mcPoint] = x.value === '' ? 0 : Number(x.value); review(); };
    }
    el('mcHP').oninput = () => { p[mode] = el('mcHP').value === '' ? null : Number(el('mcHP').value); review(); };
    el('mcUnit').onchange = e => {
      const what = e.target.value;
      if (mode === what) return;
      const cap = maximum(p);
      const v = p[mode] || 0;
      delete p[mode];
      // The engine floors fractional HP. Round percentages up when switching
      // to the coarser % representation, and show the resulting absolute HP.
      p[what] = v > 0 && cap ? (what === 'currentHP' ? Math.max(1,Math.floor(cap*v/100)) : Math.ceil(100*v/cap)) : null;
      editor(offset());
    };
    el('mcAbility').onchange = e => { p.ability=e.target.value; p.abilityOn=false; editor(offset()); };
    el('mcNature').onchange = e => { p.nature=e.target.value; review(); };
    el('mcStatus').onchange = e => { p.status=e.target.value; review(); };
    el('mcFirst').onchange = e => { p.firstTurn=e.target.checked; };
    el('mcMute').onchange = e => { p.abilityState=e.target.checked?'suppressed':''; };
    if (el('mcOn')) el('mcOn').onchange = e => { p.abilityOn=e.target.checked; };
    for (const x of el('veil').querySelectorAll('[data-mc-boost]')) x.onchange = () => {
      if (+x.value) p.boosts[x.dataset.mcBoost] = Number(x.value);
      else delete p.boosts[x.dataset.mcBoost];
      review();
    };
    review();
    setY(y);
  }
  function raw(p) {
    try {
      const { currentHP, hpPercent, ...base } = p;
      return B.effectiveStats(base).raw;
    } catch { return {}; }
  }
  const maximum = (p) => raw(p).hp;
  function review() {
    const p = edit.p, values = Object.values(p.points);
    const total = values.reduce((a,b)=>a+b,0);
    const abs = p.currentHP !== undefined;
    let msg = '';
    if (values.some(n=>!Number.isInteger(n)||n<0||n>32)) msg = '각 포인트는 0~32 사이의 정수로 입력하세요.';
    else if (total>66) msg = '포인트 합계가 66을 넘습니다.';
    const base = msg ? {} : raw(p);
    for (const k of Object.keys(stats)) el('mcRaw'+k).textContent = base[k] || '—';
    el('mcTotal').textContent = total + ' / 66';
    const hp = abs ? p.currentHP : p.hpPercent, limit = abs ? base.hp : 100;
    if (!msg && (!Number.isInteger(hp) || hp < 1 || hp > limit))
      msg = `현재 HP를 1~${limit} 사이의 정수로 입력하세요.`;
    if (!msg) {
      const check = B.validatePokemon(p);
      if (!check.valid) msg = check.errors[0];
    }
    el('mcHP').max = limit || '';
    el('mcHPRaw').textContent = msg ? '—' : health(p);
    el('mcError').textContent = msg;
    el('veil').querySelector('[data-a=mcApply]').disabled = !!msg;
    return !msg;
  }

  function fieldEditor() {
    scroll = offset();
    sheet('mcField','날씨와 필드', `<div class="mc">
      <div class="pair">${label('날씨',select('mcWeather',weather,field.weather))}
      ${label('필드',select('mcTerrain',terrain,field.terrain))}</div>
      <div class="pair checks">${Object.entries(opts).map(([k, name]) => toggle('mc'+k,name,field[k])).join('')}</div>
      ${sides.map((s,i) => `<h3>${i?'상대':'내'} 진영</h3>
        <div class="pair checks">${effects.map(k=>toggle('mc'+i+k,BattleState.sideKeys[k],field[s][k])).join('')}</div>`).join('')}
      ${btn('mcFieldApply','계산에 적용','primary wide')}${btn('mcFieldZero','필드 효과 모두 해제','wide plain')}</div>`);
  }
  function applyField() {
    field.weather = el('mcWeather').value;
    field.terrain = el('mcTerrain').value;
    for (const k of Object.keys(opts)) field[k] = el('mc'+k).checked;
    sides.forEach((s,i) => {
      for (const k of effects) field[s][k] = el('mc'+i+k).checked;
    });
    board(scroll);
  }
  return {
    back() {
      if (modal !== 'mcEdit' && modal !== 'mcField') return false;
      board(scroll);
      return true;
    },
    commands: {
      manualCalc:open, mcField:fieldEditor, mcFieldApply:applyField, mcItem:pickItem,
      mcFieldZero: () => {
        el('mcWeather').value = el('mcTerrain').value = '';
        for (const x of el('veil').querySelectorAll('input[type=checkbox]')) x.checked = false;
      },
      mcDir: i => { turn = +i; board(offset()); },
      mcEdit: i => openEdit(+i),
      mcSpecies: chooseSpecies,
      mcRoster: i => {
        if (pos) {
          const name = S.preview[+i];
          const seen = S.foe.species === name ? S.foe : S.seen?.[name];
          edit = seen ? currentFoe(seen) : preset(name);
        } else edit = profile(S.team[+i], S.example ? '예시' : '등록값');
        editor();
      },
      mcZero: () => { edit.p.points = {}; editor(offset()); },
      mcResetRanks: () => { edit.p.boosts = {}; editor(offset()); },
      mcApply: () => {
        if (!review()) return;
        if (JSON.stringify(edit.p) !== JSON.stringify(match[pos]?.p)) edit.tag = '직접 설정';
        match[pos]=edit;
        board(scroll);
      },
      mcMove: i => chooseMove(+i),
      mcEditMove: i => chooseMove(+i, true),
    },
  };
})();
