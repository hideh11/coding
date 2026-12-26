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
  function launch() {
    return `<section class="card rp-launch"><div class="row"><h2>대전 기록</h2>${btn('bookList', '복기 보기 ' + icon('arrow', 14), 'sub')}</div><small>대전별 추천과 실제 선택, 교체와 HP 변화를 확인하세요.</small></section>`;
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
