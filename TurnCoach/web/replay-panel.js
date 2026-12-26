/* Read-only snapshots, with separate result and note corrections. */
'use strict';
window.ReplayPanel = (() => {
  const book = MatchBook;
  let current = null,
    index = 0,
    query = '',
    busy = false,
    viewToken = 0;
  const active = () => S.tracker?.book;
  function syncBook(id, update) {
    // The match can belong to a saved party as well as the active slot.
    const trackers = [S.tracker, ...Object.values(S.spParties || {}).map((x) => x?.tracker)].filter(
      (t) => t?.book?.id === id,
    );
    for (const t of trackers) update(t);
    if (trackers.length) {
      save({ skip: true });
      render();
    }
  }
  const resultLabel = (r) => (r?.ended ? book.labels[r.result] || '결과 미정' : '진행 중');
  const mark = (r) => `<span class="rp-result rp-${r.result || 'live'}">${h(resultLabel(r))}</span>`;
  const phase = () => !!active()?.fixed;
  const date = (n) =>
    new Date(n).toLocaleString('ko-KR', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  const names = (list) => list.map((n) => pn(n)).join(' · ') || '미확인';
  const teamLine = (x) => names(x.roster.map((p) => p.n));
  const hp = (p) => (p.out ? '기절' : pct(p.hp));
  const round = (p) => Math.round(p * 100) + '%';
  function buttons() {
    return `<div class="rp-actions">${btn('bookList', '대전 복기', 'plain')}${active()?.ended ? btn('bookCurrent', '결과 보기', 'sub') : btn('finish', '대전 종료', 'sub')}</div>`;
  }
  function status() {
    const m = active();
    if (book.fault) return '<p class="rp-alert">복기 저장 실패 · 기기 저장 공간을 확인하세요.</p>';
    if (!m?.ended) return '';
    return `<div class="rp-closed"><span>${mark(m)} ${h(m.via)} · 대전 종료</span>${btn('bookCurrent', '복기 보기', 'plain')}</div>`;
  }
  // Keep a fitted preview only for this session. The standard policy &
  // forecast panels independently persist a model after explicit approval.
  let choices = [],
    ready = [],
    fitted = null,
    trainer = null;
  const available = (r) => ReplayFit.usable(r) && !r.example;
  function entry(title, body) {
    sheet('rpLearn', title, `<div class="rp-body rp-fit">${body}</div>`);
  }
  function abandon() {
    ++viewToken;
    trainer?.terminate();
    trainer = null;
    choices = [];
    ready = [];
  }
  async function learn(id) {
    if (live) return;
    abandon();
    const token = viewToken;
    entry('실전 기록 학습', '<small>저장된 경기를 확인합니다.</small>');
    try {
      const all = await book.list();
      if (token !== viewToken || modal !== 'rpLearn') return;
      choices = all.filter(available);
      const legacy = choices.some((r) => r.journalVersion !== 2);
      entry(
        '실전 기록 학습',
        `
        <div class="row"><b>선택 가능 ${choices.length}경기</b><small>전체 ${all.length}경기</small></div>
        <small>승패와 내 행동이 정확한 실전만 선택하세요. 미완료·결과 미정·무승부·예시 경기는 제외합니다. 학습은 이 기기에서만 진행합니다.</small>
        ${legacy ? `<aside class="rp-pick">${toggle('rpLegacy', '1.9 기록도 부분 복원', false)}<small>이전 버전은 예시 여부를 알 수 없습니다. 실제 경기를 직접 고르세요. 누락된 성격·능력 포인트 등은 기본값으로 추정하며 행동 학습에 ¼의 가중치만 부여합니다.</small></aside>` : ''}
        ${
          choices.length
            ? `<div class="row">${btn('rpAll', '새 형식만 전체 선택', 'plain')}${btn('rpNone', '선택 해제', 'plain')}</div>
        <div class="rp-select">
          ${choices
            .map(
              (r, i) => `<label class="rp-check">
           <input type="checkbox" id="rpGame${i}" ${r.journalVersion !== 2 ? 'disabled' : r.id === id ? 'checked' : ''}>
           <span><span class="row">${mark(r)} <small>${h(date(r.started))}</small></span>
           <b>${h(teamLine(r))}</b><small>${h(names(r.foes))} · ${r.turns}턴${r.journalVersion !== 2 ? ' · 1.9 복원' : ''}</small></span></label>`,
            )
            .join('')}
        </div>
        ${btn('rpCheck', '선택한 경기 확인', 'primary wide')}`
            : '<p>대전에서 실제 사용한 기술이나 교체를 기록하고 승리·패배로 저장하면 이곳에서 선택할 수 있습니다.</p>'
        }
        <small>기준은 이번 버전의 내장 모델입니다. 매번 선택한 경기로 새로 학습하므로 이전 학습과 중복 누적되지 않습니다. 적용은 결과를 확인한 뒤 직접 결정합니다.</small>
        ${fitted ? btn('rpResultView', '방금 학습한 결과 보기', 'sub wide') : ''}
        ${btn('bookList', '대전 복기로', 'soft wide')}`,
      );
      if (legacy)
        el('rpLegacy').onchange = () =>
          choices.forEach((r, i) => {
            if (r.journalVersion === 2) return;
            const c = el('rpGame' + i);
            c.disabled = !el('rpLegacy').checked;
            c.checked = !c.disabled && r.id === id;
          });
    } catch {
      if (token === viewToken) entry('실전 기록 학습', '경기 목록을 불러오지 못했습니다.');
    }
  }
  function chooseAll(value) {
    choices.forEach((r, i) => {
      const input = el('rpGame' + i);
      if (input) input.checked = value && r.journalVersion === 2;
    });
  }
  const signature = (r) => JSON.stringify([r.id, r.result, r.ended, r.updated, r.count]);
  async function inspect() {
    const allowLegacy = !!el('rpLegacy')?.checked;
    const selected = choices.filter(
      (r, i) => el('rpGame' + i)?.checked && (allowLegacy || r.journalVersion === 2),
    );
    if (!selected.length) return tip('실제 대전한 경기를 선택하세요.');
    const token = ++viewToken;
    ready = [];
    entry('실전 기록 확인', '<small id="rpLoad">행동과 결과를 대조합니다.</small>');
    const seen = new Set();
    try {
      for (const [i, head] of selected.entries()) {
        if (token !== viewToken || modal !== 'rpLearn') return;
        if (seen.has(head.id)) continue;
        seen.add(head.id);
        const row = await book.get(head.id);
        if (token !== viewToken || modal !== 'rpLearn') return;
        el('rpLoad').textContent = i + 1 + ' / ' + selected.length + '경기 확인 중';
        if (!row || signature(head) !== signature(row)) continue;
        const data = ReplayFit.collect(row, allowLegacy);
        if (data) ready.push({ head, data });
      }
      const moves = ready.reduce((n, { data }) => n + data.actions.length, 0);
      const hasSwitch = ready.some(({ data }) => data.predictions.some((p) => p.y));
      entry(
        '학습 전 확인',
        `<div class="rp-pick"><strong>${ready.length}경기 · 내 행동 ${moves}건</strong>
        <small>선택한 ${selected.length}경기 중 ${selected.length - ready.length}경기 제외 · 턴의 첫 행동 전 상태로 선택을 대조합니다. 기절 후 교체는 출전 직전 상태를 씁니다.</small></div>
        ${ready.length ? '<small>내 행동이나 상대 기술을 잘못 읽었다면 해당 항목의 체크를 해제하세요. 원본 기록은 유지됩니다.</small>' : ''}
        ${hasSwitch ? '<p><b>상대가 직접 교체한 경우만 체크하세요.</b> 기절 후 출전·교체 기술·강제 교체 및 원인이 불확실한 경우는 체크하지 마세요.</p>' : ''}
        ${ready
          .map(
            ({ head, data }, i) => `<div class="rp-unit">
          <div class="row">${mark(head)}<small>${h(date(head.started))}</small></div>
          <p>${h(teamLine(head))}</p>
          <small>${data.legacy ? '1.9 복원 · ' : ''}${data.actions.length}행동 · 상대 기술 확인 ${data.predictions.filter((p) => !p.y).length}건</small>
          <details><summary>학습할 행동 선택</summary>
          ${data.actions.map((a, j) => toggle('rpAction' + i + '_' + j, h(a.turn + '턴 · ' + a.label), true)).join('')}</details>
          ${data.predictions.some((p) => !p.y) ? `<details><summary>상대 기술 사용 확인</summary>
          ${data.predictions.map((p, j) => (!p.y ? toggle('rpStay' + i + '_' + j, h(p.turn + '턴 · ' + p.label), true) : '')).join('')}</details>` : ''}
          ${data.predictions.map((p, j) => (p.y ? toggle('rpSwitch' + i + '_' + j, h(p.turn + '턴 · ' + p.label + ' 직접 교체'), false) : '')).join('')}
          </div>`,
          )
          .join('')}
        ${
          ready.length
            ? `<small>원하지 않는 행동은 체크를 해제하세요. 승리 +1, 패배 −1을 종료 전 한 턴마다 0.95배 할인합니다. 5경기마다 1경기를 검증용으로 분리합니다.</small>
          ${btn('rpTrain', '실전 기록으로 학습 시작', 'primary wide')}`
            : '<p>사용한 기술이나 교체 직전에 포켓몬·HP와 합법적인 행동을 확인할 수 있는 경기가 없습니다.</p>'
        }
        ${btn('rpLearn', '다시 선택', 'soft wide')}`,
      );
    } catch {
      if (token === viewToken)
        entry(
          '실전 기록 확인',
          '기록을 분석할 수 없습니다. 다른 경기를 선택하세요.' + btn('rpLearn', '다시 선택', 'sub wide'),
        );
    }
  }
  async function train() {
    if (!ready.length || trainer || modal !== 'rpLearn') return;
    const games = [],
      accepted = [];
    for (const [i, { head, data }] of ready.entries()) {
      const checked = data.predictions.flatMap((p, j) => (el('rpSwitch' + i + '_' + j)?.checked ? [j] : []));
      const excludedMoves = data.predictions.flatMap((p, j) =>
        !p.y && !el('rpStay' + i + '_' + j)?.checked ? [j] : [],
      );
      const actions = data.actions.filter((a, j) => el('rpAction' + i + '_' + j)?.checked);
      if (actions.length) {
        games.push(ReplayFit.numeric({ ...data, actions }, checked, excludedMoves));
        accepted.push(signature(head));
      }
    }
    if (!games.length) return tip('학습할 행동을 하나 이상 선택하세요.');
    const token = ++viewToken;
    entry('실전 기록 학습', '<small>행동 가치와 상대의 직접 교체 확률을 계산하고 있습니다.</small>');
    const fail = () => {
      if (token !== viewToken) return;
      abandon();
      entry(
        '실전 기록 학습',
        '학습하지 못했습니다. 경기 자료와 기기 상태를 확인하세요.' + btn('rpLearn', '다시 선택', 'soft wide'),
      );
    };
    try {
      const known = new Set((await book.list()).map(signature));
      if (token !== viewToken || modal !== 'rpLearn') return;
      if (accepted.some((id) => !known.has(id)))
        return entry(
          '실전 기록 변경',
          '결과 수정이나 삭제가 있었습니다. 다시 선택하세요.' + btn('rpLearn', '다시 선택', 'soft wide'),
        );
      const w = (trainer = new Worker('replay-worker.js'));
      w.onerror = fail;
      w.onmessageerror = fail;
      w.onmessage = ({ data }) => {
        if (trainer !== w || modal !== 'rpLearn' || token !== viewToken) return;
        if (data.error) return fail();
        try {
          const policy = TurnRL.validate(data.policy);
          const forecast = data.forecast ? ForecastFile.parse(JSON.stringify(data.forecast)) : null;
          fitted = { policy, forecast, report: data.report };
          abandon();
          render();
          viewFit();
        } catch {
          fail();
        }
      };
      w.postMessage({ games });
    } catch {
      fail();
    }
  }
  function viewFit() {
    if (!fitted) return;
    const r = fitted.report;
    const metric = (before, after) => before.toFixed(4) + ' → ' + after.toFixed(4);
    entry(
      '실전 학습 결과',
      `<div class="rp-play"><small>선택한 실전 ${r.games}경기 · ${r.win}승 ${r.games - r.win}패</small>
        <strong>훈련 ${r.trained}경기 · 행동 ${r.rows}건</strong>
        <small>전체 중 기절 후 교체 ${r.forced}건 · 1.9 복원 ${r.legacy}경기</small></div>
      ${r.held ? `<p>검증 ${r.held}경기 · 행동 ${r.heldRows}건<br>행동 가치 오차(RMSE) ${metric(r.baseRMSE, r.rmse)}</p>` : '<p>5경기 미만이라 별도 검증 자료가 없습니다.</p>'}
      ${r.held < 5 ? '<small>표본이 적어 결과가 불안정합니다. 행동 모델은 낮은 강도로 미리 봅니다.</small>' : ''}
      ${r.held && r.rmse > r.baseRMSE ? '<small class="rp-alert">검증에서 행동 가치 오차가 커졌습니다. 기존 모델 유지도 고려하세요.</small>' : ''}
      ${btn('rpPolicy', '행동 모델 비교 · 적용', 'primary wide')}
      <b>상대 교체 예측</b>
      ${r.groups
        .map(
          (
            g,
            i,
          ) => `<div class="rp-unit"><p>${i ? '상대 파티 일부 확인' : '상대 파티 확인'} · ${g.changed ? '보정' : '기준 유지'}</p>
      <small>훈련 직접 교체 ${g.pos}건 · 기술 사용 ${g.neg}건${g.validRows ? ' · 검증 ' + g.validRows + '건 · Brier ' + metric(g.baseBrier, g.brier) : ''}</small></div>`,
        )
        .join('')}
      ${r.groups.some((g) => g.validRows && g.brier > g.baseBrier) ? '<small class="rp-alert">교체 예측 오차가 증가한 항목이 있습니다.</small>' : ''}
      ${fitted.forecast ? btn('rpForecast', '교체 예측 검토 · 적용', 'sub wide') : ''}
      <small>교체와 기술 사용이 모두 있고 훈련 관측이 4건 이상일 때만 확률을 보정합니다. 검증 수치는 기준 모델에서 학습 모델 순이며 작을수록 좋습니다. 실제 승률은 측정하지 않습니다.</small>
      <small>적용한 모델만 기기에 남습니다. 각 모델은 따로 적용하세요. 이번 결과는 앱을 닫기 전까지 학습 기록에서 다시 열 수 있습니다.</small>
      ${btn('rpLearn', '경기 다시 선택', 'soft wide')}`,
    );
  }

  function launch() {
    return `<section class="card rp-launch"><div class="row"><h2>대전 기록</h2>${btn('bookList', '복기 보기 ' + icon('arrow', 14), 'sub')}</div><small>대전별 추천과 실제 선택, 교체와 HP 변화를 확인하세요.</small>
      ${btn('rpLearn', '실전 기록으로 학습', 'sub wide')}
      ${fitted ? btn('rpResultView', '실전 학습 결과 다시 보기', 'plain wide') : ''}</section>`;
  }
  async function list() {
    const token = ++viewToken;
    sheet('bookList', '대전 복기', '<p class="desc">기록을 불러오는 중입니다.</p>');
    try {
      const rows = await book.list();
      if (token !== viewToken || modal !== 'bookList') return;
      const decided = rows.filter((x) => x.result === 'win' || x.result === 'loss');
      const wins = decided.filter((x) => x.result === 'win').length;
      const visible = rows.filter((r) => !query || (r.result || 'live') === query);
      sheet(
        'bookList',
        '대전 복기',
        `<div class="rp-body">
      <div class="row"><b>전체 ${rows.length}경기</b><small>${wins}승 · ${decided.length - wins}패 · ${rows.filter((r) => r.result === 'draw').length}무</small></div>
      ${select('rpFilter', { '': '모든 경기', ...book.labels, live: '진행 중' }, query)}
      ${
        visible
          .map(
            (r) => `<button class="rp-entry" data-a="bookDetail" data-i="${h(r.id)}">
       <span class="row"><span>${mark(r)} <b>${r.turns}턴</b></span><small>${h(date(r.started))}</small></span>
       <strong>${h(teamLine(r))}</strong><small>상대 · ${h(names(r.foes))}</small>
       ${r.note ? '<small class="rp-memo">' + h(r.note) + '</small>' : ''}</button>`,
          )
          .join('') ||
        '<p class="desc">표시할 대전이 없습니다. 대전 중 확인한 변화와 실제 행동을 이곳에 저장합니다.</p>'
      }
      <small>기기 안에 저장됩니다. 앱을 지우기 전에 필요한 경기를 파일로 저장하세요.</small></div>`,
      );
      el('rpFilter').onchange = (e) => {
        query = e.target.value;
        list();
      };
    } catch {
      if (modal === 'bookList')
        sheet('bookList', '대전 복기', '<p>기록을 열지 못했습니다. 앱 저장 공간을 확인하세요.</p>');
    }
  }
  async function detail(id, last = false) {
    const token = ++viewToken;
    sheet('bookDetail', '경기 기록', '<p>기록을 여는 중입니다.</p>');
    try {
      const row = await book.get(id);
      if (token !== viewToken || modal !== 'bookDetail') return;
      if (!row?.steps.length) {
        list();
        return tip('저장된 경기를 찾지 못했습니다.');
      }
      current = row;
      index = last ? row.steps.length - 1 : 0;
      step();
    } catch {
      if (modal === 'bookDetail') {
        closeSheet();
        tip('복기 기록을 열지 못했습니다.');
      }
    }
  }
  function cards(list, n) {
    return (
      list
        .slice()
        .sort((a, b) => Number(b.n === n) - Number(a.n === n))
        .map(
          (p) => `<div class="rp-unit ${p.out ? 'rp-out' : ''}">
    <div class="row"><strong>${h(pn(p.n))}</strong><b>${hp(p)}</b></div>
    ${hpbar(p.hp)}<small>${h([p.n === n ? '출전' : '', p.state].filter(Boolean).join(' · '))}</small>
   </div>`,
        )
        .join('') || '<small>미확인</small>'
    );
  }
  const changes = (s) => s.events.map((e) => e.text).join(' · ') || '대면과 HP 확인';
  function recommended(r, heading) {
    const a = r?.actions?.[0],
      f = r?.forecast;
    return `<div class="rp-pick"><small>${h(heading)} · ${h(r?.model || '기본')}</small>
    <strong>${h(a?.title || r?.threat || '추천 대기')}</strong>
    ${a ? '<p>' + h(a.reason) + '</p><small>' + h(a.detail) + '</small>' : ''}
    ${f ? '<small>상대 직접 교체 예상 ' + round(f.p) + (f.target ? ' · ' + h(pn(f.target)) : '') + '</small>' : ''}
    ${
      r?.actions?.length > 1
        ? '<small>대안 · ' +
          h(
            r.actions
              .slice(1)
              .map((z) => z.title)
              .join(' / '),
          ) +
          '</small>'
        : ''
    }</div>`;
  }
  function step() {
    const row = current,
      s = row.steps[index];
    const acts = s.events.filter((e) => e.action),
      others = s.events.filter((e) => !e.action);
    const prior = s.prior || row.steps[index - 1]?.advice;
    const all = row.steps.map((p, i) => [String(i), p.turn + '턴 · ' + changes(p).slice(0, 36)]);
    sheet(
      'bookDetail',
      '경기 기록',
      `<div class="rp-body">
    <div class="row">${btn('bookList', '‹ 목록', 'plain')}<span>${mark(row)} <b>${row.turns}턴</b></span><small>${index + 1} / ${row.count}</small></div>
    <small>${h(date(row.started))} · ${h(row.via || '진행 중')}</small>
    ${row.note ? '<p class="rp-note">' + h(row.note) + '</p>' : ''}
    <div class="rp-nav"><button data-a="bookPrev" aria-label="이전 장면" ${index ? '' : 'disabled'}>‹</button>
     ${select('rpStep', Object.fromEntries(all), String(index))}
    <button data-a="bookNext" aria-label="다음 장면" ${index + 1 === row.count ? 'disabled' : ''}>›</button></div>
    ${acts.length && prior ? recommended(prior, '행동 직전 추천') : ''}
    ${acts.map((e) => `<div class="rp-play"><small>확인한 행동 · ${h(e.via)}</small><strong>${h(e.text)}</strong></div>`).join('')}
    ${others.length ? '<div class="rp-events">' + others.map((e) => '<div>' + h(e.text) + ' <small>· ' + h(e.via) + '</small></div>').join('') + '</div>' : !acts.length ? '<small>대면과 HP 확인</small>' : ''}
    <div class="rp-pair"><div><h3>내 선출</h3>${cards(s.left, s.active)}</div>
    <div><h3>${s.recent ? '직전 상대' : '상대'}</h3>${cards(s.right, s.foe)}</div></div>
    <small>${h(s.field.join(' · ') || '날씨·필드 효과 없음')}</small>
    ${!(row.ended && index === row.count - 1) && (!acts.length || s.advice.forced) ? recommended(s.advice, s.advice.forced ? '다음 출전 추천' : '당시 추천') : ''}
    <details><summary>파티 구성과 상대 후보</summary>${row.roster.map((p) => `<p><b>${h(pn(p.n))}</b> · ${h(ko('items', p.item) || '도구 없음')} · ${h(ko('abilities', p.ability))}</p><small>${h(p.moves.map(mn).join(' / '))}</small>`).join('')}<p>상대 후보 · ${h(names(s.preview))}</p></details>
    <div class="pair">${btn('bookEdit', '결과 · 메모', 'soft')}${!live ? btn('bookExport', '파일로 저장', 'sub') : btn('bookList', '목록', 'sub')}</div>
    ${!live && available(row) ? btn('rpSingle', '이 경기로 학습', 'sub wide') : ''}
    ${row.id === active()?.id && row.fixed ? btn('bookResume', '종료 취소 · 대전 계속', 'plain wide') : ''}
    ${!row.ended && row.id === active()?.id ? '<small>진행 중인 대전입니다.</small>' : btn('bookRemove', '이 기록 삭제', 'plain wide')}
    </div>`,
    );
    el('rpStep').onchange = (e) => {
      index = Number(e.target.value);
      step();
    };
  }
  function form(edit = false) {
    if (!edit && !active() && team().length !== 3) return tip('먼저 내 선출 3마리를 지정하세요.');
    const r = edit ? current : active();
    sheet(
      edit ? 'bookEdit' : 'finish',
      edit ? '결과와 메모 수정' : '대전 종료',
      `<div class="rp-body">
     <b>${h(edit ? teamLine(r) : names(team().map((p) => p.species)))}</b>
     ${label('대전 결과', select('rpResult', { unknown: '결과 미정', win: '승리', loss: '패배', draw: '무승부' }, r?.result || 'unknown'))}
     <label><span>복기 메모 · 선택</span><textarea id="rpMemo" rows="4" maxlength="1000" placeholder="어느 턴에서 선택을 바꾸고 싶었나요?">${h(edit ? r.note : '')}</textarea></label>
     <small>확인한 행동과 추천, HP와 필드 변화를 이 기기에 보관합니다.</small>
     ${btn(edit ? 'bookEdited' : 'bookFinish', edit ? '수정 저장' : '종료하고 저장', 'primary wide')}</div>`,
    );
  }
  async function commit(edit) {
    if (busy || modal !== (edit ? 'bookEdit' : 'finish')) return;
    busy = true;
    const note = el('rpMemo').value.trim().slice(0, 1000),
      result = el('rpResult').value;
    try {
      if (edit) {
        if (!(await book.edit(current.id, result, note))) throw Error();
        fitted = null;
        syncBook(current.id, (t) =>
          Object.assign(t.book, {
            result,
            via: '직접 수정',
            ended: current.ended || current.updated,
            fixed: true,
          }),
        );
        if (modal === 'bookEdit') detail(current.id, true);
      } else {
        const ok = await save({ finish: { result, via: '직접 종료', note } });
        if (!ok) throw Error();
        if (modal === 'finish') {
          closeSheet();
          render();
          tip('대전 기록을 저장했습니다. 대전 복기에서 확인하세요.');
        }
      }
    } catch {
      tip('기록을 저장하지 못했습니다. 저장 공간을 확인하세요.');
    } finally {
      busy = false;
    }
  }
  async function remove() {
    if (!current || busy || modal !== 'bookRemove') return;
    busy = true;
    try {
      await book.remove(current.id);
      fitted = null;
      syncBook(current.id, (t) => {
        delete t.book;
        t.archivedDeleted = true;
      });
      current = null;
      list();
    } catch {
      tip('삭제하지 못했습니다.');
    } finally {
      busy = false;
    }
  }
  function exportText() {
    const r = current;
    const rows = [
      '# 턴코치 대전 복기',
      date(r.started) + ' · ' + resultLabel(r) + ' · ' + r.turns + '턴',
      '내 선출 · ' + teamLine(r),
      '상대 · ' + names(r.foes),
    ];
    if (r.note) rows.push('메모 · ' + r.note);
    for (const [i, s] of r.steps.entries()) {
      rows.push('## ' + s.turn + '턴 · 장면 ' + (i + 1), changes(s));
      for (const [k, side] of [
        ['내 선출', s.left],
        ['상대', s.right],
      ])
        rows.push(
          k +
            ' · ' +
            side.map((p) => pn(p.n) + ' ' + hp(p) + (p.state ? ' (' + p.state + ')' : '')).join(' / '),
        );
      if (s.field.length) rows.push(s.field.join(' · '));
      if (r.ended && i === r.steps.length - 1 && !s.prior) continue;
      const a = s.prior || s.advice,
        f = a.forecast;
      if (a.actions?.length)
        rows.push(
          (s.prior ? '직전 추천' : '추천') + ' · ' + a.actions[0].title + ' · ' + a.actions[0].reason,
        );
      if (f) rows.push('직접 교체 예상 ' + round(f.p) + (f.target ? ' · ' + pn(f.target) : ''));
    }
    const text = rows.join('\n\n') + '\n';
    if (native?.saveTrainingFile) return native.saveTrainingFile('replay', text);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=UTF-8' }));
    a.download = 'TurnCoach-' + r.started + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function back() {
    if (modal === 'rpLearn') {
      abandon();
      closeSheet();
      return true;
    }
    if (modal === 'bookEdit' || modal === 'bookRemove') {
      step();
      return true;
    }
    if (modal === 'bookDetail') {
      list();
      return true;
    }
    return false;
  }
  return {
    buttons,
    status,
    launch,
    back,
    phase,
    commands: {
      rpLearn: () => learn(),
      rpSingle: () => learn(current?.id),
      rpAll: () => chooseAll(true),
      rpNone: () => chooseAll(false),
      rpCheck: inspect,
      rpTrain: train,
      rpResultView: viewFit,
      rpPolicy: () => {
        if (fitted) PolicyPanel.preview(fitted.policy, false, true, fitted.report.held < 5 ? 25 : 50);
      },
      rpForecast: () => {
        if (fitted?.forecast) ForecastFile.preview(JSON.stringify(fitted.forecast));
      },
      bookList: () => {
        query = '';
        list();
      },
      bookCurrent: () => (active() ? detail(active().id, true) : list()),
      bookDetail: (id) => detail(id),
      bookPrev: () => {
        if (index > 0) {
          index--;
          step();
        }
      },
      bookNext: () => {
        if (index + 1 < current.steps.length) {
          index++;
          step();
        }
      },
      finish: () => form(),
      bookFinish: () => commit(false),
      bookEdit: () => form(true),
      bookEdited: () => commit(true),
      bookRemove: () =>
        sheet(
          'bookRemove',
          '대전 기록 삭제',
          `<p class="desc">이 대전의 모든 장면과 메모가 삭제됩니다.</p><div class="pair">${btn('back', '취소', 'soft')}${btn('bookDeleted', '삭제', 'primary')}</div>`,
        ),
      bookDeleted: remove,
      bookExport: exportText,
      bookResume: async () => {
        if (!busy && current && active()?.id === current.id) {
          busy = true;
          try {
            if (await save({ reopen: true })) {
              closeSheet();
              render();
              tip('대전 기록을 다시 시작했습니다.');
            }
          } finally {
            busy = false;
          }
        }
      },
    },
  };
})();
