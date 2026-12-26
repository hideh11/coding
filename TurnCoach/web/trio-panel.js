'use strict';
window.TrioPanel = (() => {
  let ctx, worker;
  function stop() {
    worker?.terminate();
    worker = null;
  }
  function cancel(close = false) {
    stop();
    const editor = close && ctx.icons ? IconPanel.leave : ctx.editor;
    ctx = null;
    editor();
  }
  function answer(c, data) {
    if (c !== ctx) return;
    stop();
    if (data.error || !data.rows?.length) {
      cancel();
      return tip(data.error || '선출할 수 있는 조합을 찾지 못했습니다.');
    }
    Object.assign(c, data, { selected: 0 });
    show();
  }
  function open(preview, enabled, editor, icons = false) {
    if (busy) return tip('화면 인식이 끝나면 다시 시도하세요.');
    if (S.team.length < 3) return tip('내 파티를 먼저 3마리 이상 등록하세요.');
    if (preview.length !== 6) return tip('상대 6마리를 모두 입력하세요.');
    const c = (ctx = { preview: preview.slice(), enabled, editor, icons, team: copy(S.team) });
    sheet(
      'trioWait',
      '선출 추천',
      `<div class="trio-wait" role="status">상대 여섯 마리와의 대면을 비교하고 있습니다…</div>${btn('back', '취소', 'soft wide')}`,
    );
    function fallback() {
      if (c !== ctx) return;
      stop();
      setTimeout(() => {
        if (c !== ctx) return;
        try {
          const all = Trio.rank(c.team, c.preview);
          answer(c, { total: all.length, rows: all.slice(0, 3) });
        } catch (e) {
          answer(c, { error: e.message });
        }
      }, 16);
    }
    try {
      const w = (worker = new Worker('trio-worker.js'));
      w.onmessage = (e) => answer(c, e.data);
      w.onerror = (e) => {
        e.preventDefault();
        fallback();
      };
      w.postMessage({ team: c.team, preview: c.preview });
    } catch {
      fallback();
    }
  }
  const member = (i) => h(pn(ctx.team[i].species));
  function trials() {
    const rows = [
      ['base', '고정 기본'],
      ['trio', '1순위'],
      ['second', '대안 1'],
      ['third', '대안 2'],
    ];
    const cell = ([w, n]) => `<td>${((w * 100) / n).toFixed(1)}%<small>${w}/${n}</small></td>`;
    return `<table class="trio-trials"><thead><tr><th>선출 방식</th><th>조건별</th><th>일반</th></tr></thead><tbody>
      ${rows.map(([key, title]) => `<tr><th>${title}</th>${cell(TRIO_TRIALS.target[key])}${cell(TRIO_TRIALS.general[key])}</tr>`).join('')}
      </tbody></table>`;
  }
  function show() {
    const { rows, selected, preview, total } = ctx;
    const r = rows[selected];
    const tabs = rows
      .map(
        (x, i) =>
          `<button data-a="trioSelect" data-i="${i}" aria-pressed="${i === selected}">${i ? '대안 ' + i : '1순위'}</button>`,
      )
      .join('');
    const members = r.pick
      .map(
        (idx, i) => `<article class="trio-member">
      <div>${badge(i ? '후속 ' + i : '선봉', i ? 'green' : 'violet')}<strong>${member(idx)}</strong><span class="types">${types(ctx.team[idx].species)}</span></div>
      <p>${h(r.reasons[i])}</p></article>`,
      )
      .join('');
    const matchups = r.matchups
      .map(
        (m, j) => `<li><div><strong>${h(pn(preview[j]))}</strong><span>대응 · ${member(m.index)}</span></div>
      <p>${m.move ? h(mn(m.move)) + ' · ' : ''}${h(m.detail)}</p></li>`,
      )
      .join('');
    sheet(
      'trio',
      '선봉과 후속 추천',
      `<div class="trio-result${ctx.icons ? ' pv-result' : ''}">
      ${ctx.icons ? `<div class="pv-line">${r.pick.map((v, i) => `<div><small>${i ? '후속 ' + i : '선봉'}</small><b>${member(v)}</b></div>`).join('')}</div>${IconPanel.summary(preview)}` : ''}
      <div class="trio-tabs">${tabs}</div>
      <small>선봉을 구분한 ${total}개 조합 비교 · 후속 둘의 순서는 자유입니다.</small>
      <section>${members}</section>
      <div class="trio-plan"><b>함께 쓰는 법</b><p>${h(r.synergy)}</p><b>주의할 상대</b><p>${h(r.caution)}</p></div>
      <details><summary>상대 6마리별 대응</summary><ul>${matchups}</ul></details>
      <details><summary>추천 기준과 모의대전 결과</summary>
        <p>선봉이 여러 상대를 견제할 수 있는지, 후속이 불리한 대면을 보완하는지 살핍니다. 첫 턴의 기술 위력과 명중률, 스피드, 교체기, 날씨·필드 연계를 고려합니다. 메가진화는 한 마리까지 가정합니다.</p>
        <p>아래는 1.5.0의 기존 추천 12팀으로 측정한 합산 모의 승률입니다. 조건별 상대는 파티당 8팀, 일반 상대는 공통 32팀입니다. 각 칸에 승수와 경기 수를 함께 표시했습니다.</p>
        ${trials()}
        <p>1순위는 현재 대면 점수가 가장 높은 조합입니다. 모의대전에서는 대안이 더 많이 이긴 경우도 있습니다. 표의 수치로 지금 상대에 대한 승률을 추정할 수는 없습니다.</p>
      </details>
      <small>모두 HP 100%에서 시작합니다. 상대의 기술과 도구는 추정치이며, 대면 점수와 조합을 바탕으로 정한 순위입니다. 상대의 실제 선출이나 승률을 보장하지 않습니다.</small>
      <div class="trio-actions">${btn(ctx.icons ? 'iconReview' : 'back', '상대 수정', 'soft')}${btn('trioApply', '이 선출로 시작', 'primary')}</div>
    </div>`,
    );
  }
  function askStart() {
    const p = ctx.rows[ctx.selected].pick;
    sheet(
      'trioAsk',
      '새 대전을 시작할까요?',
      `<div class="trio-confirm">
      <strong>선봉 ${member(p[0])} · 후속 ${member(p[1])}, ${member(p[2])}</strong>
      <p>입력한 상대 6마리와 예측 설정을 저장합니다. 현재 경기 기록을 복기에 보관하고 HP, 상태와 필드를 초기화합니다. 파티 세팅과 학습 기록은 유지됩니다.</p>
      <div class="pair">${btn('back', '취소', 'soft')}${btn('trioConfirm', '새 대전 시작', 'primary')}</div></div>`,
    );
  }
  function start() {
    if (modal !== 'trioAsk' || !ctx) return;
    if (busy) return tip('화면 인식이 끝나면 다시 시도하세요.');
    if (JSON.stringify(S.team) !== JSON.stringify(ctx.team))
      return tip('내 파티가 변경되었습니다. 다시 추천받으세요.');
    const pick = ctx.rows[ctx.selected].pick;
    const team = copy(ctx.team);
    team.forEach((p, i) => {
      BattleState.fresh(p);
      p.selected = pick.includes(i);
      p.firstTurn = i === pick[0];
      p.hpPercent = 100;
      delete p.currentHP;
      delete p.status;
    });
    const next = {
      ...S,
      team,
      active: pick[0],
      foe: blank(),
      field: {},
      pin: false,
      tracker: { turn: 1, timers: {}, log: [] },
      seen: {},
      source: '대기',
      preview: ctx.preview.slice(),
      forecastOn: ctx.enabled,
    };
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      return tip('저장하지 못했습니다. 현재 대전을 유지합니다.');
    }
    MatchBook.retire(S.tracker?.book?.id);
    S = next;
    TrackPanel.reset();
    if (ctx.icons) IconPanel.reset();
    ctx = null;
    previousFoe = reading = lastFrame = null;
    ranksKey = lastObserved = lastOwn = '';
    lastStamp = repeat = 0;
    held = waiting = false;
    notice = '이름과 체력바를 찾는 중';
    go(0);
    tip('추천 선출을 적용했습니다. 상대 선봉을 확인해 주세요.');
  }
  return {
    open,
    back() {
      if (!ctx) return false;
      if (modal === 'trioAsk') show();
      else if (modal === 'trio' || modal === 'trioWait') cancel(true);
      else return false;
      return true;
    },
    commands: {
      trioSelect: (i) => {
        if (ctx?.rows[+i]) {
          ctx.selected = +i;
          show();
        }
      },
      iconReview: () => cancel(),
      trioApply: askStart,
      trioConfirm: start,
    },
  };
})();
