'use strict';
window.SheetPanel = (() => {
  const picker = document.getElementById('sheets');
  let state = null;
  function open() {
    if (live || busy) return tip('앱의 내 파티 화면에서 불러오세요.');
    if (!BattleEngine.dataStatus().revision) BattleEngine.setData(CHAMPIONS_DATA);
    state = { images: {}, rows: [], token: 0 };
    input();
  }
  const badPair = '능력 1장과 스테이터스 1장을 선택하세요. 같은 탭 사진을 두 번 선택했습니다.';
  function input(message = '') {
    const { images } = state;
    sheet(
      'sheetInput',
      '사진으로 파티 등록',
      `<div class="si">
      <h3>같은 파티의 화면 두 장을 선택하세요.</h3>
      <p>한국어로 표시된 가로 캡처를 사용하세요. 보라색 카드 6개와 선택한 탭이 보여야 합니다. 사진 순서는 상관없습니다.</p>
      <div class="si-pair">${[
        ['ability', '능력', '특성 · 도구 · 기술'],
        ['stats', '스테이터스', '성격 보정 · 포인트'],
      ]
        .map(
          ([kind, name, info]) =>
            `<div class="${images[kind] ? 'loaded' : ''}"><b>${name}</b><small>${info}</small><div class="si-sample" aria-hidden="true">${'<i></i>'.repeat(6)}</div><small>${images[kind] ? '✓ 불러옴' : '선택 전'}</small></div>`,
        )
        .join('')}</div>
      ${message ? `<p role="alert" class="sheet-error">${h(message)}</p>` : ''}
      ${btn('sheetPick', icon('photo', 18) + (images.stats || images.ability ? ' 나머지 사진 선택' : ' 사진 2장 선택'), 'wide primary')}
      ${images.stats || images.ability ? btn('sheetOpen', '선택 초기화', 'wide plain') : ''}
      <small>두 장을 한꺼번에 선택하거나 한 장씩 불러오세요. 사진은 이 기기에서만 읽고 원본은 앱에 저장하지 않습니다.</small></div>`,
    );
  }
  function progress(title) {
    sheet(
      'sheetWait',
      '파티 인식 중',
      `<p role="status" class="si-wait">${h(title)}</p>${btn('back', '취소', 'soft wide')}`,
    );
  }
  const tick = () => new Promise((r) => setTimeout(r, 12));
  picker.onchange = async () => {
    const files = Array.from(picker.files || []);
    picker.value = '';
    if (!files.length || modal !== 'sheetInput' || !state) return;
    if (files.length > 2) return input('사진을 두 장까지만 선택하세요.');
    const c = state;
    const pictures = files.length === 2 ? {} : { ...c.images };
    const active = () => c === state && modal === 'sheetWait';
    progress('화면의 종류와 카드 위치를 찾는 중입니다.');
    try {
      for (const file of files) {
        const { kind, image } = await SheetLayout.load(file);
        if (!active()) return;
        if (pictures[kind]) throw Error(badPair);
        pictures[kind] = image;
      }
      if (!pictures.ability || !pictures.stats) {
        c.images = pictures;
        return input();
      }
      const rows = [];
      for (let i = 0; i < 6; i++) {
        el('veil').querySelector('.si-wait').textContent =
          `${i + 1} / 6 · 이름, 기술, 능력치를 대조하고 있습니다.`;
        await tick();
        if (!active()) return;
        const a = SheetText.read(pictures.ability, i);
        const b = SheetText.read(pictures.stats, i, true);
        if (
          a.species &&
          b.species &&
          !b.candidates.includes(a.species) &&
          !a.candidates.includes(b.species) &&
          b.ok &&
          !a.issues.some((x) => x.includes('이름'))
        )
          throw Error(`${i + 1}번 이름이 다릅니다. 같은 파티를 같은 순서로 캡처하세요.`);
        const species = a.species || b.species;
        const r = SheetStats.read(pictures.stats, i, species);
        const issues = [...a.issues, ...r.issues];
        if (!b.ok || !b.candidates.includes(species)) issues.push('두 사진의 이름 대조 필요');
        rows.push({
          issues,
          raw: r.stats,
          p: {
            species,
            item: a.item,
            ability: a.ability || sp(species)?.abilities[0] || '',
            moves: a.moves,
            nature: r.nature,
            points: r.points,
          },
        });
      }
      if (!active()) return;
      if (rows.filter((x) => x.p.species).length < 3)
        throw Error('이름을 충분히 읽지 못했습니다. 원본 해상도의 캡처를 사용하세요.');
      c.images = pictures;
      c.rows = rows;
      review();
    } catch (e) {
      if (active()) input(e.message || '두 사진을 확인해 주세요.');
    }
  };
  function issuesFor(p) {
    const s = sp(p.species),
      issues = [];
    if (!s) return ['포켓몬 이름을 선택하세요.'];
    if (!s.abilities.includes(p.ability)) issues.push('특성을 확인하세요.');
    const moves = p.moves.filter(Boolean);
    if (!moves.length || new Set(moves).size !== moves.length || moves.some((m) => !s.moves.includes(m)))
      issues.push('습득 가능한 기술을 중복 없이 선택하세요.');
    if (!BattleEngine.validatePokemon({ ...p, moves }).valid) issues.push('세팅과 배분을 확인하세요.');
    if (s.requiredItem && p.item !== s.requiredItem) issues.push('전용 도구를 확인하세요.');
    if (p.item && !db.items.has(p.item)) issues.push('도구를 확인하세요.');
    if (state.rows.some((x) => x.p !== p && sp(x.p.species)?.num === s.num))
      issues.push('같은 도감 번호가 있습니다.');
    if (p.item && state.rows.some((x) => x.p !== p && x.p.item === p.item)) issues.push('도구가 중복됩니다.');
    return issues;
  }
  function paint(elm, i) {
    for (const c of elm.querySelectorAll('canvas[data-side]')) {
      const x = 144 + (i % 2) * 641,
        y = 267 + Math.floor(i / 2) * 174;
      c.width = 610;
      c.height = 170;
      c.getContext('2d').putImageData(state.images[c.dataset.side], -x, -y);
    }
  }
  function source() {
    return '<details class="si-source"><summary>원본 두 장과 비교</summary><canvas data-side="ability"></canvas><canvas data-side="stats"></canvas></details>';
  }
  function review() {
    const cards = state.rows
      .map(({ p, issues }, i) => {
        const notes = [...new Set([...issues, ...issuesFor(p)])];
        return `<section class="sheet-set"><div class="row"><strong>${i + 1}. ${h(pn(p.species) || '이름 확인')}</strong>${btn('sheetEdit', icon('edit', 14) + ' 수정', 'sub', i)}</div>
      <p>${h(ko('abilities', p.ability) || '특성 미확인')} · ${h(ko('items', p.item) || '도구 없음')} · ${h(ko('natures', p.nature))}</p>
      <div class="movelist">${p.moves.map((n) => `<span>${h(mn(n) || '빈 기술')}</span>`).join('')}</div>
      <div class="sp-points">${Object.entries(stats)
        .map(([k, v]) => `<span>${v}<b>${h(p.points[k] || 0)}</b></span>`)
        .join('')}</div>
      ${notes.length ? `<p class="sheet-error">${h(notes.join(' · '))}</p>` : ''}
      ${source()}</section>`;
      })
      .join('');
    sheet(
      'sheetReview',
      '사진 인식 결과 · 6마리',
      `<div class="si">
       <p>특성·도구·성격과 기술, 능력 포인트를 확인하세요. 화살표로 성격 보정을 추정했습니다. 읽기 어려운 항목은 수정할 수 있습니다.</p>
       ${cards}
       <small>개인 파티와 추천 파티는 그대로 두고 사진 파티 한 곳에 저장합니다. 선출은 상대를 입력한 뒤 선택하세요.</small>
       ${btn('sheetOpen', '다른 사진으로 다시 읽기', 'plain wide')}
       <div class="trio-actions">${btn('sheetSave', '파티 저장', 'soft')}${btn('sheetNext', '저장 후 선출 추천', 'primary')}</div></div>`,
    );
    el('veil').querySelectorAll('.sheet-set').forEach(paint);
  }
  function edit(i) {
    const row = state.rows[i];
    editing = { p: copy(row.p), i, review: true };
    if (!editing.p.species) chooseSpecies();
    else editor();
  }
  function commitEdit() {
    const { i, p } = editing;
    const issue = issuesFor(p).find((msg) => !msg.includes('도감 번호') && !msg.includes('중복됩니다'));
    if (issue) return tip(issue);
    state.rows[i] = { ...state.rows[i], p, issues: [] };
    editing = null;
    review();
    el('veil').querySelectorAll('.sheet-set')[i].scrollIntoView({ block: 'center' });
  }
  function saveParty(next, confirm = false) {
    if (!state || state.rows.length !== 6) return;
    const invalid = state.rows.findIndex((row) => issuesFor(row.p).length);
    if (invalid >= 0) return tip(`${invalid + 1}번 · ${issuesFor(state.rows[invalid].p)[0]}`);
    const warning = state.rows.some((row) => row.issues.length);
    const replacing = S.spSlot === 'photos' || S.spParties?.photos;
    if (!confirm && (warning || replacing)) {
      state.next = next;
      return sheet(
        'sheetAsk',
        '사진 파티 저장',
        `<div class="si"><p>${warning ? '확인 표시가 있는 항목이 남았습니다. 인식 결과를 검토한 뒤 저장하세요. ' : ''}${replacing ? '이전에 저장한 사진 파티와 해당 대전 상태를 교체합니다. ' : ''}기존 개인 파티와 추천 파티는 유지됩니다.</p><div class="pair">${btn('back', '다시 확인', 'soft')}${btn('sheetConfirm', '저장', 'primary')}</div></div>`,
      );
    }
    const team = state.rows.map(({ p }) => ({
      species: p.species,
      item: p.item,
      ability: p.ability,
      nature: p.nature,
      points: copy(p.points),
      moves: p.moves.filter(Boolean),
      selected: false,
      hpPercent: 100,
    }));
    if (!SquadPanel.importPhotos(team)) return;
    state = null;
    if (next) ForecastPanel.commands.fcOpen();
  }
  return {
    source,
    paint,
    commitEdit,
    review,
    back() {
      if (!state) return false;
      if (modal === 'sheetAsk' || (modal === 'edit' && editing?.review)) {
        editing = null;
        review();
        return true;
      }
      if (['sheetInput', 'sheetWait', 'sheetReview'].includes(modal)) {
        state = null;
        closeSheet();
        return true;
      }
      return false;
    },
    commands: {
      sheetOpen: open,
      sheetPick: () => picker.click(),
      sheetEdit: (i) => edit(+i),
      sheetSave: () => saveParty(false),
      sheetNext: () => saveParty(true),
      sheetConfirm: () => saveParty(state.next, true),
    },
  };
})();
