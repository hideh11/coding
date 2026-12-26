'use strict';

// app.js supplies the editor, dialog and storage helpers after this script loads.
window.SquadPanel = (() => {
  const slot = () => S.spSlot || 'base';
  const entries = () => window.LEAGUE?.teams || [];
  const entry = (id) => entries().find((t) => t.id === id);
  const saved = (id) => (id === slot() ? S : S.spParties?.[id]);
  // Older recommendations are not in this catalog. Keep the user's active
  // slot and journal until they choose to switch back to their personal team.
  function guideFor(row) {
    const g = row?.guide;
    if (
      !g ||
      g.pick !== row.pick ||
      g.roles?.length !== 6 ||
      !row.sets.every((set, i) => g.species?.[i] === set.species)
    )
      return null;
    return g;
  }
  function changed(row, state) {
    if (!state) return false;
    return (
      state.team.length !== row.sets.length ||
      row.sets.some((p, i) => {
        const liveSet = state.team[i];
        return (
          ['species', 'ability', 'item', 'nature'].some((k) => (liveSet[k] || '') !== (p[k] || '')) ||
          p.moves.join('|') !== liveSet.moves.join('|') ||
          Object.keys(stats).some((k) => (liveSet.points?.[k] || 0) !== (p.points?.[k] || 0))
        );
      })
    );
  }

  function banner() {
    const id = slot(),
      personal = id === 'base';
    const row = entry(id);
    const title = personal ? '개인 파티' : id === 'photos' ? '사진 파티' : row?.title || '이전 저장 파티';
    const guide = personal ? null : guideFor(row);
    return `<section class="card sp-banner">
      <div class="row"><div><small>${row ? '추천 파티 · ' + h(row.id) : '사용 중'}</small>
        <strong>${h(title)}</strong></div>
        ${btn('spList', '추천 파티 ' + entries().length + '팀 ' + icon('arrow', 16), 'sub')}</div>
      ${
        personal
          ? '<p>추천 파티로 바꿔도 내 파티와 대전 상태는 따로 보관됩니다.</p>'
          : guide
            ? `<p>${changed(row, S) ? '원본 파티의 구성과 운용법을 확인할 수 있습니다.' : h(guide.summary)}</p>
            <div class="sp-banner-actions">${btn('spPreview', '파티 해설', 'sub')}${btn('spApply', icon('switch', 16) + '개인 파티로 전환', 'outline', 'base')}</div>`
            : btn('spApply', icon('switch', 16) + '개인 파티로 전환', 'outline wide', 'base')
      }
    ${id !== 'photos' && saved('photos') ? btn('spApply', '사진 파티로 전환', 'soft wide', 'photos') : ''}
    </section>`;
  }

  function record(row) {
    const total = row.w + row.d + row.l;
    return {
      rate: total ? ((100 * row.w) / total).toFixed(1) + '%' : '기록 없음',
      results: `${total}전 ${row.w}승 ${row.d}무 ${row.l}패`,
    };
  }

  let mode = 'auto',
    listOffset = 0;
  const precise = (r) => ((100 * r.w) / (r.w + r.l + r.d)).toFixed(2) + '%';
  const methods = { auto: '자동 선출', main: '기본 고정', alt: '대체 고정' };
  const cells = (team, key) => (key === 'auto' ? team : team[key]);
  function list(next) {
    if (modal !== 'spPreview') listOffset = 0;
    mode = Object.prototype.hasOwnProperty.call(methods, next) ? next : 'auto';
    const report = window.LEAGUE?.report;
    if (!report) return tip('최신 추천 기록이 없습니다. 앱을 업데이트하세요.');
    const options = Object.entries(methods)
      .map(
        ([k, v]) =>
          `<button data-a="spList" data-i="${k}" class="${mode === k ? 'primary' : 'soft'}" aria-pressed="${mode === k}">${v}</button>`,
      )
      .join('');
    const rows = entries()
      .slice()
      .sort(
        (a, b) =>
          cells(b, mode).w - cells(a, mode).w ||
          cells(b, mode).d - cells(a, mode).d ||
          cells(a, mode).fallback - cells(b, mode).fallback ||
          a.id.localeCompare(b.id),
      );
    const cards = rows
      .map((r, i) => {
        const flag = r.id === slot() ? badge('사용 중', 'violet') : saved(r.id) ? badge('저장됨') : '';
        const score = record(cells(r, mode));
        return btn(
          'spPreview',
          `<span class="sp-rank">${i + 1}</span>
        <span class="sp-summary"><strong>${h(r.title)}</strong>${flag}
        <span class="sp-idea">${h(r.guide.summary)}</span>
        <small>${r.sets.map((p) => h(pn(p.species))).join(' · ')}</small>
        <small>${h(r.id)} · ${h(score.results)}</small></span>
        <b>${h(score.rate)}</b>${icon('arrow', 14)}`,
          'sp-choice',
          r.id,
        );
      })
      .join('');
    sheet(
      'spList',
      '추천 파티 · ' + rows.length + '팀',
      `<div class="sp-list lg-list">
      <section class="sp-strategy"><small>싱글 M-D · 도구 효과와 교체 예측 반영</small>
        <h3>${methods[mode]} 모의 승률 순</h3>
        <p>새 후보 120팀에서 고른 12팀입니다. 각 팀은 최종 시험에서 새로운 상대 24팀과 양쪽 진영으로 48경기를 치렀습니다.</p>
        <b>12팀 합산 · ${h(precise(report[mode]))} (${report[mode].w}승 / 576전)</b>
      </section>
      <details><summary>검증 방법과 한계</summary><p>후보별 8전으로 36팀을 남기고 다시 16전씩 치러 12팀을 골랐습니다. 최종 시험에는 도구 효과와 기절 후 교체를 학습한 새 행동·상대 교체 모델을 사용했습니다. 세 방식은 상대 선출·진영·시드가 같습니다. 상대가 24팀이어서 작은 차이로도 순위가 바뀔 수 있습니다. 실제 승률은 다를 수 있습니다.</p></details>
      <div class="triple lg-modes">${options}</div>${cards}</div>`,
    );
    el('veil').querySelector('.sheetBody').scrollTop = listOffset;
  }
  function leagueStats(row) {
    const lineup = (p) =>
      [...p.pick]
        .map((n, i) => (i === 0 ? '선봉 ' : i === 1 ? '후속 ' : '') + h(pn(row.sets[n - 1].species)))
        .join(' · ');
    const line = (
      name,
      r,
    ) => `<div class="lg-rate"><div class="row"><strong>${name}</strong><b>${precise(r)}</b></div>
      <small>${h(record(r).results)}${r.fallback ? ' · 자동 대체 포함 ' + r.fallback + '전' : ''}</small>${r === row ? '' : `<p>${lineup(r)}</p>`}</div>`;
    return `<section class="pick-results lg-results"><h3>최종 시험 · 같은 상대 24팀</h3>
      ${line('상대별 자동 1순위', row)}
      ${line('기본 고정', row.main)}
      ${line('대체 고정', row.alt)}
      <small>선발전에서 가장 자주 추천된 선출을 기본으로, 세 마리 구성이 달라지는 다음 후보를 대체로 정했습니다. 각 방식의 상대 선출·시드·진영은 같습니다. 자동 대체는 시뮬레이터가 어느 한쪽의 행동이라도 대신 고른 경기입니다.</small></section>`;
  }
  function strategy(row, existing) {
    const g = guideFor(row);
    if (!g) return '';
    const order = [...row.pick].map((n) => Number(n) - 1);
    const pickLabel = (i) => (i === order[0] ? '선봉' : order.includes(i) ? '후속' : '대체');
    const roleList = row.sets
      .map(
        (set, i) => `
      <div class="sp-role">
        <div class="inline"><strong>${h(pn(set.species))}</strong>${badge(pickLabel(i), i === order[0] ? 'violet' : order.includes(i) ? 'green' : '')}</div>
        <p>${h(g.roles[i])}</p>
      </div>`,
      )
      .join('');
    return `<section class="sp-guide" aria-label="파티 해설" data-team="${h(row.id)}">
      <div class="sp-strategy">
        <div class="row"><strong>구성 의도 · ${h(g.tag)}</strong><small>${h(row.id)} · 원본 기준</small></div>
        <h3>${h(g.summary)}</h3>
        <p>${h(g.intent)}</p>
      </div>
      ${changed(row, existing) ? '<p class="sp-edited">저장한 구성과 원본이 다릅니다. 아래 해설은 원본 기술과 도구를 기준으로 합니다.</p>' : ''}
      <h3>기본 선출과 운용</h3>
      <div class="sp-lineup">${order.map((i) => `<span><small>${pickLabel(i)}</small>${h(pn(row.sets[i].species))}</span>`).join('')}</div>
      <p>${h(g.opening)}</p>
      <h3>모의대전에서 시험한 대체 선출</h3>
      <p>${h(g.swap)}</p>
      ${leagueStats(row)}
      <div class="sp-caution"><strong>주의할 점</strong><p>${h(g.warning)}</p></div>
      <details class="sp-roles"><summary>여섯 마리의 역할</summary>${roleList}</details>
    </section>`;
  }

  function original(row) {
    const picks = [...String(row.pick)].map((n) => Number(n) - 1);
    if (row.sets.length !== 6 || !/^[1-6]{3}$/.test(row.pick) || new Set(picks).size !== 3)
      throw Error('Invalid lineup');
    return {
      team: row.sets.map((p, i) => ({ ...copy(p), selected: picks.includes(i), hpPercent: 100 })),
      active: picks[0],
      example: false,
      foe: blank(),
      seen: {},
      preview: [],
      source: '대기',
      field: {},
      pin: false,
    };
  }

  function members(state, resumed = false) {
    if (!state.team.length) return '<p>이 파티에 등록한 포켓몬이 없습니다.</p>';
    return state.team
      .map((p, i) => {
        const moves = p.moves.map(
          (m) => `<span><i style="background:${colors[db.moves.get(m)?.type]}"></i>${h(mn(m))}</span>`,
        );
        const points = Object.entries(stats).map(
          ([k, name]) => `<span>${name}<b>${h(p.points?.[k] || 0)}</b></span>`,
        );
        return `<article class="sp-member">
        <div class="row"><strong>${i + 1}. ${h(pn(p.species))}</strong>
          ${i === state.active ? badge(resumed ? '출전 중' : '선봉', 'violet') : p.selected ? badge('후속', 'green') : badge('미선출')}</div>
        ${resumed ? `<p>HP ${h(pct(p.hpPercent))} · ${h(cond[p.status || ''])}</p>` : ''}
        <p>도구 ${h(ko('items', p.item) || '없음')} · 특성 ${h(ko('abilities', p.ability))} · 성격 ${h(ko('natures', p.nature))}</p>
        <div class="movelist">${moves.join('')}</div>
        <div class="sp-points" aria-label="능력 포인트">${points.join('')}</div>
      </article>`;
      })
      .join('');
  }

  function preview(id) {
    if (!id) {
      id = slot();
      mode = 'auto';
      listOffset = 0;
    } else if (modal === 'spList') {
      listOffset = el('veil').querySelector('.sheetBody').scrollTop;
    }
    const row = entry(id);
    if (!row) return;
    const current = id === slot(),
      existing = saved(id);
    try {
      const initial = original(row);
      sheet(
        'spPreview',
        row.title,
        `<div class="sp-detail">
          ${strategy(row, existing)}
          <p>처음 적용할 때는 기본 고정 선출로 시작합니다. 상대 여섯 마리를 입력하면 자동 선출을 다시 계산합니다.</p>
          ${
            existing
              ? `<details><summary>원본 6마리 보기</summary>${members(initial)}</details>
               <h3>${current ? '사용 중인' : '저장한'} 파티</h3><p>수정한 구성과 마지막 대전 상태가 유지됩니다.</p>`
              : ''
          }
          <p>파티를 바꿔도 모델 설정은 유지됩니다. 원본과 다른 세팅을 사용하면 선출별 결과도 달라질 수 있습니다.</p>
          ${members(existing || initial, !!existing)}
          <div class="sp-actions" style="bottom:calc(-24px - env(safe-area-inset-bottom))">
            ${btn('spList', '목록으로', 'soft', mode)}
            ${
              current
                ? btn('back', '현재 파티 보기', 'primary')
                : btn('spApply', existing ? '저장한 파티로 전환' : '이 파티 적용', 'primary', h(id))
            }
          </div>
        </div>`,
      );
    } catch {
      tip('파티 정보를 읽지 못했습니다. 지금 파티를 유지합니다.');
    }
  }

  // The active party lives in the normal editor fields. Only inactive slots are archived.
  // Never copy history, models, captures or calibration settings into a party.
  function snapshot(state) {
    const { team, active, example, foe, seen, source, field, pin } = state;
    if (
      !Array.isArray(team) ||
      team.length > 6 ||
      !Number.isInteger(active) ||
      active < -1 ||
      active >= team.length ||
      !foe ||
      !field ||
      !seen ||
      team.some((p) => !sp(p.species) || !Array.isArray(p.moves))
    )
      throw Error('Invalid party');
    return copy({
      team,
      active,
      example,
      foe,
      tracker: state.tracker || { turn: 1, timers: {}, log: [] },
      seen: ForecastPanel.observed(seen, foe),
      preview: ForecastPanel.names(state.preview),
      source,
      field,
      pin,
    });
  }

  function apply(id, imported = null) {
    if (live || (!imported && id === slot()) || (id !== 'base' && id !== 'photos' && !entry(id))) return;
    if (busy) return tip('화면 인식이 끝나면 전환하세요.');
    let next;
    try {
      const archive = { ...S.spParties, [slot()]: snapshot(S) };
      const target =
        imported || (archive[id] === undefined && id !== 'base' ? original(entry(id)) : archive[id]);
      delete archive[id];
      next = { ...S, ...snapshot(target), spSlot: id, spParties: archive };
    } catch {
      return tip('파티 정보를 확인할 수 없어 전환하지 않았습니다.');
    }
    try {
      // Commit all slots and the active battle in one write before changing the UI.
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      return tip('저장하지 못했습니다. 기존 파티를 유지합니다.');
    }
    if (imported) MatchBook.retire(saved(id)?.tracker?.book?.id);
    S = next;
    BattleState.init(S);
    TrackPanel.reset();
    previousFoe = S.tracker.lastFoe || null;
    reading = lastFrame = null;
    ranksKey = lastObserved = lastOwn = '';
    lastStamp = repeat = 0;
    held = waiting = false;
    notice = '이름과 체력바를 찾는 중';
    go(1);
    tip(
      id === 'base'
        ? '개인 파티로 전환했습니다.'
        : id === 'photos'
          ? '사진 파티로 전환했습니다.'
          : '추천 파티로 전환했습니다.',
    );
    return true;
  }
  function importPhotos(team) {
    return apply('photos', {
      team,
      active: -1,
      example: false,
      foe: blank(),
      seen: {},
      preview: [],
      field: {},
      source: '대기',
      pin: false,
    });
  }

  return {
    banner,
    importPhotos,
    commands: { spList: list, spPreview: preview, spApply: apply },
  };
})();
