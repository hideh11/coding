/* A single manual preview session. Results live only inside the recommendation
 * sheet, never in an ongoing battle, training set or user policy. */
'use strict';
window.TrioSimPanel = (() => {
  const percent = (r) => r.n ? +(100 * r.w / r.n).toFixed(1) + '%' : '대기';
  // A single win should never be presented as a 100% prediction.
  // The minimum selectable batch is ten games, including draws.
  const summary = (r) => !r.n ? '대기' : r.n < 10 ? r.w + '승' : percent(r);
  const record = (r) => r.w + '승 ' + r.d + '무 ' + (r.n - r.w - r.d) + '패';
  function create(c) {
    const first = Math.min(3, c.rows.length);
    let rounds = 10, run = null, worker = null, opened = false;
    const label = (i) => i === 0 ? '1순위' : i < first ? '대안 ' + i : '조합 ' + (i + 1);
    const names = (i) => c.rows[i].pick.map((p) => pn(c.team[p].species));
    const markup = () =>
      '<section class="ts-box" aria-label="선출 모의대전">' +
        '<div class="ts-head"><b id="tsTitle">현재 상대 · 모의대전</b>' +
        '<label>조합당 <select id="tsRounds" aria-label="조합당 경기 수">' +
        '<option value="10">10전</option><option value="30">30전</option></select></label></div>' +
        '<div id="tsNote"></div><progress id="tsBar" aria-label="모의대전 진행률" hidden></progress>' +
        '<div id="tsDetail" hidden></div><div id="tsIssue" role="status" hidden></div>' +
        '<button id="tsList" data-a="trioList" hidden></button>' +
        '<div id="tsRows" hidden></div></section>';

    function stop(refresh = true) {
      if (!worker) return;
      const past = worker;
      worker = null;
      past.terminate();
      if (run.state === 'running') run.state = 'stopped';
      if (refresh) paint();
    }
    function fail(message) {
      run.state = 'error';
      run.error = message || '모의대전을 실행하지 못했습니다. 다시 시도하세요.';
      stop(false);
      paint();
    }
    function toggle() {
      if (modal !== 'trio') return;
      if (worker) return stop();
      if (typeof Worker !== 'function') return tip('이 환경은 모의대전을 지원하지 않습니다.');
      // A new trial always starts over from the recommended three.
      opened = false;
      // Invalidate the previous final ordering even with the same sample size.
      const previousList = el('tsRows');
      previousList.textContent = '';
      delete previousList.dataset.mode;
      const current = run = {
        rounds, state: 'running', expanded: false, games: 0, caps: 0, fallback: 0,
        records: c.rows.map((_, i) => ({ i, n: 0, w: 0, d: 0 })),
      };
      try {
        const w = worker = new Worker('trio-sim-worker.js');
        const valid = () => worker === w && run === current && modal === 'trio';
        w.onerror = (event) => {
          event.preventDefault();
          if (valid()) fail('모의대전 엔진을 불러올 수 없습니다.');
        };
        w.onmessageerror = () => { if (valid()) fail(); };
        w.onmessage = ({ data }) => {
          if (!valid()) return;
          if (data.type === 'error') return fail(data.error);
          const count = current.expanded ? c.rows.length : first;
          if (data.type === 'game') {
            const r = current.records[data.index];
            if (!r || r.i >= count || r.n >= current.rounds || !['W','D','L'].includes(data.outcome))
              return fail('경기 결과를 확인하지 못해 중지했습니다.');
            r.n++;
            if (data.outcome === 'W') r.w++;
            if (data.outcome === 'D') r.d++;
            if (data.cap) current.caps++;
            if (data.fallback) current.fallback++;
            current.games++;
          } else if (data.type === 'expand') {
            if (current.expanded || current.games !== first * current.rounds ||
                current.records.slice(0, first).some(r => r.w * 2 > current.rounds)) return fail();
            current.expanded = true;
          } else if (data.type === 'done') {
            if (current.games !== count * current.rounds) return fail();
            current.state = 'done';
            stop(false);
          } else return fail();
          paint();
        };
        w.postMessage({
          team: c.team, preview: c.preview, picks: c.rows.map(r => r.pick),
          rounds, seed: Math.floor(Math.random() * 0x7fffffff),
        });
        paint();
        // The sticky controls can be reached even from the end of the sheet.
        // Reveal the running totals in short floating windows.
        const tabs = document.querySelector('.trio-tabs');
        const box = document.querySelector('.ts-box');
        const body = box.closest('.sheetBody');
        if (tabs.getBoundingClientRect().top < body.getBoundingClientRect().top ||
            box.getBoundingClientRect().bottom > document.querySelector('.trio-actions').getBoundingClientRect().top)
          tabs.scrollIntoView({block:'start'});
      } catch {
        fail('모의대전 엔진을 시작할 수 없습니다.');
      }
    }
    function list() {
      opened = !opened;
      paint();
    }

    function standings() {
      const node = el('tsRows');
      node.hidden = !opened || !run.expanded;
      if (node.hidden) return;
      // Don't move buttons under the user's finger as individual games finish.
      const order = run.records.slice();
      if (!worker)
        order.sort((a,b) => (b.n > 0) - (a.n > 0) || b.w * a.n - a.w * b.n || b.n - a.n || a.i - b.i);
      const mode = worker ? 'playing' : 'sorted';
      if (node.dataset.mode !== mode || node.dataset.games !== String(run.rounds)) {
        node.dataset.mode = mode;
        node.dataset.games = run.rounds;
        node.innerHTML = order.map(({ i }) => {
          const [lead, a, b] = names(i).map(h);
          return btn('trioSelect',
            '<span><b>' + h(label(i)) + ' · ' + lead + '</b><small>후속 ' + a + ' · ' + b + '</small></span>' +
            '<span><strong></strong><small></small></span>', 'ts-row', i);
        }).join('');
      }
      for (const row of node.children) {
        const r = run.records[+row.dataset.i];
        row.setAttribute('aria-pressed', String(c.selected === r.i));
        row.lastChild.firstChild.textContent = summary(r);
        row.lastChild.lastChild.textContent = r.n + '전';
      }
    }

    function paint() {
      if (modal !== 'trio' || !el('tsTitle')) return;
      const root = el('veil');
      const trigger = root.querySelector('[data-a="trioSim"]');
      trigger.textContent = worker ? '중지' : run && run.games ? '다시 계산' : '모의대전';
      trigger.classList.toggle('ts-running', !!worker);
      el('tsRounds').value = rounds;
      el('tsRounds').disabled = !!worker;
      el('tsRounds').onchange = (e) => {
        if (!worker) rounds = +e.target.value === 30 ? 30 : 10;
      };
      const note = el('tsNote');
      if (!run) {
        note.textContent = c.rows.length > first
          ? '추천 ' + first + '개가 모두 승률 50% 이하면 전체 ' + c.rows.length + '개 조합을 검사합니다.'
          : '현재 상대를 기준으로 추천 ' + first + '개 조합을 비교합니다.';
        return;
      }
      root.querySelectorAll('.trio-tabs button').forEach((tab,i) => {
        let info = tab.querySelector('span');
        if (!info) {
          info = document.createElement('span');
          tab.appendChild(info);
        }
        const r = run.records[i];
        info.textContent = summary(r) + (r.n ? ' · ' + r.n + '전' : '');
      });
      const count = run.expanded ? c.rows.length : first;
      const total = count * run.rounds;
      const status = {running: run.games ? '진행 중' : '준비 중', done:'완료', stopped:'중지됨', error:'오류'};
      el('tsTitle').textContent = (run.expanded ? '전체 ' : '추천 ') + count + '개 · ' + status[run.state];
      const bar = el('tsBar');
      bar.hidden = false;
      bar.max = total;
      bar.value = run.games;
      const r = run.records[c.selected];
      const detail = el('tsDetail');
      detail.hidden = false;
      detail.textContent = label(r.i) + ' · ' + (r.n ? (r.n < 10
        ? record(r) + ' · 10전부터 승률 표시'
        : '모의 승률 ' + percent(r) + ' (' + record(r) + ')') :
        r.i >= count ? '이번 검사 대상 밖' : '계산 대기');
      const report = run.games + '/' + total + '전';
      note.textContent = report + (run.expanded ? ' · 추천 조합 모두 50% 이하' : ' · 현재 상대 6마리의 세팅 추정');
      const issues = [run.error,
        run.caps && '턴 제한 무승부 ' + run.caps + '전',
        run.fallback && '자동 행동 대체 ' + run.fallback + '전'].filter(Boolean);
      el('tsIssue').hidden = !issues.length;
      el('tsIssue').textContent = issues.join(' · ');
      const button = el('tsList');
      button.hidden = !run.expanded;
      if (run.expanded) {
        button.setAttribute('aria-expanded', String(opened));
        button.textContent = opened ? '목록 접기' : worker ? '전체 조합 보기' : '전체 조합 · 승률순 보기';
        if (!worker && !opened && run.state !== 'done') button.textContent = '중간 전적 · 전체 조합 보기';
        if (run.state === 'done' && !opened) {
          const top = run.records.filter(r => r.n).sort((a,b) => b.w * a.n - a.w * b.n || b.n - a.n)[0];
          if (top) button.textContent = '최고 ' + percent(top) + ' · ' + label(top.i) + ' 외 전체 보기';
        }
        standings();
      } else el('tsRows').hidden = true;
    }
    return { toggle, stop, list, markup, paint, collapse() { opened = false; } };
  }
  return { create };
})();
