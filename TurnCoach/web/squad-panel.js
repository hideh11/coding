'use strict';

// app.js supplies the editor, dialog and storage helpers after this script loads.
window.SquadPanel = (() => {
  const slot = () => S.spSlot || 'base';
  const entries = () => window.SP_DATA?.teams || [];
  const expandedRows = () => window.LEAGUE?.teams || [];
  const entry = (id) => entries().find((row) => row.id === id) || expandedRows().find((row) => row.id === id);
  const saved = (id) => (id === slot() ? S : S.spParties?.[id]);
  // The two rankings use different orders. Keep advice attached to a preset,
  // never to a rank or a user's edited slot.
  function guideFor(row) {
    const g = row?.guide || window.SQUAD_GUIDES?.[row?.id];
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
    const title = personal ? '개인 파티' : id === 'photos' ? '사진 파티' : row?.title || id;
    const guide = personal ? null : guideFor(row);
    return `<section class="card sp-banner">
      <div class="row"><div><small>${personal || id === 'photos' ? '사용 중' : row?.origin ? '확장 추천 · ' + h(row.origin) : '추천 파티 · ' + h(id)}</small>
        <strong>${h(title)}</strong></div>
        ${btn('spList', '기존 12팀' + icon('arrow', 16), 'plain')}</div>
      ${expandedRows().length ? btn('spLeague', icon('party', 18) + ' 확장 추천 12팀 보기 ' + icon('arrow', 15), 'sub wide lg-open') : ''}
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

  // Sorting the report must never reorder party slots or change the stored lineup.
  let comparing = false,
    listOffset = 0;
  const fraction = (r) => r.w / (r.w + r.d + r.l);
  const precise = (r) => (fraction(r) * 100).toFixed(2) + '%';
  function compareRate({ on, off }) {
    const delta = (fraction(on) - fraction(off)) * 100;
    return (delta > 0 ? '+' : '') + delta.toFixed(2) + '%p';
  }
  function breakdown(pair) {
    return `<section class="sp-result">
      <small>1.3.0 · M-D 싱글 모의대전</small>
      <div class="row"><strong>${precise(pair.on)}</strong>${badge('켬 − 끔 ' + compareRate(pair), 'violet')}</div>
      ${[
        ['켬', pair.on],
        ['끔', pair.off],
      ]
        .map(([name, r]) => `<p><b>예측 ${name} · ${precise(r)}</b><br>${record(r).results}</p>`)
        .join('')}
      <small>같은 상대와 선출, 난수 시드로 비교했습니다. 적용되는 파티 구성과 기본 선출은 1.2.0과 같습니다.</small>
    </section>`;
  }
  function list(mode) {
    const returning = modal === 'spPreview';
    if (!returning) listOffset = 0;
    const rows = entries().slice();
    const data = window.FC_RECORDS;
    const available =
      rows.length &&
      rows.every((r) => ['on', 'off'].every((k) => Number.isFinite(fraction(data?.[r.id]?.[k] || {}))));
    comparing = !!available && mode === 'compare';
    if (comparing)
      rows.sort((a, b) => fraction(data[b.id].on) - fraction(data[a.id].on) || a.id.localeCompare(b.id));
    const tabs = available
      ? `<div class="pair">
      ${btn('spList', '1.2.0 승률 순', comparing ? 'soft' : 'primary')}
      ${btn('spList', '1.3.0 예측 비교', comparing ? 'primary' : 'soft', 'compare')}
    </div>`
      : '';
    const cards = rows.map((row, i) => {
      const g = guideFor(row);
      const pair = comparing ? data[row.id] : null;
      const { rate, results } = record(row);
      const tag = row.id === slot() ? badge('사용 중', 'violet') : saved(row.id) ? badge('저장됨') : '';
      return btn(
        'spPreview',
        `<span class="sp-rank">${i + 1}</span>
          <span class="sp-summary"><strong>${h(row.title)}</strong> ${tag}
            ${g ? `<span class="sp-idea">${h(g.summary)}</span>` : ''}
            <small>${row.sets.map((p) => h(pn(p.species))).join(' · ')}</small>
            <small>${pair ? '끔 ' + precise(pair.off) + ' · 차이 ' + compareRate(pair) : h(results)}</small>
          </span><b>${pair ? '<small style="margin:0;text-align:right;color:inherit">예측 켬</small>' + precise(pair.on) : h(rate)}</b>${icon('arrow', 15)}`,
        'sp-choice',
        h(row.id),
      );
    });
    sheet(
      'spList',
      '추천 파티 · ' + rows.length + '팀',
      `<div class="sp-list">${tabs}
      <h3>${comparing ? '교체 예측을 켠 승률 순' : '1.2.0 · M-D 싱글 모의대전 승률 순'}</h3>
      <p>${comparing ? '같은 조건에서 예측을 켜고 끈 모의대전 결과입니다. 파티 구성과 기본 선출은 1.2.0과 같고 예측 설정은 유지됩니다.' : '교체 예측을 끈 원본 파티의 전적입니다. 실제 랭크배틀 결과는 상대와 선출에 따라 달라집니다.'}</p>
        ${cards.join('') || '<p>추천 파티를 불러오지 못했습니다.</p>'}</div>`,
    );
    if (returning) el('veil').querySelector('.sheetBody').scrollTop = listOffset;
  }

  function league() {
    comparing = false;
    if (modal !== 'spPreview') listOffset = 0;
    const report = window.LEAGUE.comparison;
    const list = expandedRows()
      .map((r, i) => {
        const flag = r.id === slot() ? badge('사용 중', 'violet') : saved(r.id) ? badge('저장됨') : '';
        return btn(
          'spPreview',
          `<span class="sp-rank">${i + 1}</span>
      <span class="sp-summary"><strong>${h(r.title)}</strong>${flag}
        <span class="sp-idea">${h(r.guide.summary)}</span>
        <small>${r.sets.map((p) => h(pn(p.species))).join(' · ')}</small>
        <small>${h(r.origin)} · ${h(record(r).results)}</small></span>
        <b>${h(record(r).rate)}</b>${icon('arrow', 14)}`,
          'sp-choice',
          r.id,
        );
      })
      .join('');
    const overall = (g) => ((100 * g.W) / (g.W + g.L + g.D)).toFixed(2) + '%';
    sheet(
      'spList',
      '확장 추천 12팀',
      `<div class="sp-list lg-list">
      <section class="sp-strategy"><small>싱글 M-D · 262팀에서 선발</small>
        <h3>상대별 자동 선출 승률 순</h3>
        <p>최종 12팀은 선발에 쓰지 않은 상대 48팀과 각각 96경기를 치렀습니다. 승률이 비슷한 팀의 순위는 달라질 수 있습니다.</p>
        <div class="row"><b>새 12팀 ${overall(report.new)}</b><b>기존 12팀 ${overall(report.previous)}</b></div>
      </section>
      <details><summary>시험 조건과 비교 방법</summary><p>262팀을 16전씩 시험해 48팀을 남기고, 각 64전으로 최종 12팀을 정했습니다. 자동 선출 1순위와 MC48 강도 100%를 사용해 새 상대와 양 진영에서 시험했습니다. 교체 확률 보정은 껐습니다. 기존 12팀도 같은 상대 집단으로 비교했습니다. 실제 랭크배틀 성적과 다를 수 있습니다.</p></details>
      ${list}</div>`,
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
      <small>${h(record(r).results)}</small>${r === row ? '' : `<p>${lineup(r)}</p>`}</div>`;
    return `<section class="pick-results lg-results"><h3>최종 시험 · 같은 상대 48팀</h3>
      ${line('상대별 자동 1순위', row)}
      ${line('기본 고정', row.main)}
      ${line('대체 고정', row.alt)}
      <small>선발전에서 가장 자주 추천된 선출을 기본으로, 세 마리 구성이 달라지는 다음 후보를 대체로 정했습니다. 세 방식 모두 같은 상대 선출·시드·진영으로 비교했습니다.</small></section>`;
  }
  function comparison(row) {
    if (row.origin) return leagueStats(row);
    const entry = window.PICK_RESULTS?.[row.id];
    if (!entry || entry.main !== String(row.pick)) return '';
    const [lead, b, c] = [...entry.alt].map((i) => h(pn(row.sets[i - 1].species)));
    const line = (group, label) => {
      const { base, alt, n } = entry[group];
      const change = ((alt - base) * 100) / n;
      const cell = (name, w) =>
        `<div><small>${name}</small><b>${((w * 100) / n).toFixed(1)}%</b><small>${w}/${n}</small></div>`;
      return `<div class="pick-row"><strong>${label}</strong>
        <div>${cell('기본', base)}${cell('대체', alt)}<div><small>차이</small><b class="${change > 0 ? 'gain' : change < 0 ? 'loss' : ''}">${change > 0 ? '+' : ''}${change.toFixed(1)}%p</b></div></div></div>`;
    };
    return `<section class="pick-results">
      <h3>선출별 모의 승률 · 승수/경기 수</h3>
      <p>대체 선봉 <b>${lead}</b> · 후속 ${b}, ${c}</p>
      ${line('target', h(entry.condition) + ' · 8팀')}
      ${line('general', '일반 상대 · 32팀')}
      <small>${entry.target.alt < entry.target.base ? '조건에 맞는 8팀과의 대전에서는 기본 선출이 더 많이 이겼습니다.' : entry.target.alt > entry.target.base ? '조건에 맞는 8팀과의 대전에서는 대체 선출이 더 많이 이겼습니다.' : '위 조건에서는 두 선출의 승수가 같습니다.'} 소수의 상대와 반복한 결과입니다.</small>
      <details><summary>비교 조건과 한계</summary>
      <p>원본 파티로 같은 상대 선출과 시드에서 양 진영을 바꿨습니다. 조건별 상대는 팀당 4개 시드, 일반 상대는 팀당 1개 시드입니다. 조건은 상대 6마리 기준이며 해당 포켓몬이 실제로 출전하지 않을 수도 있습니다.</p>
      <p>빠른 포켓몬은 스피드 종족값 98 이상입니다. MC48 강도 100%, 교체 예측 끔. 무승부도 경기 수에 포함합니다. 기존 순위 산정과는 별도 시험입니다.</p></details>
    </section>`;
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
      ${comparison(row)}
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
      comparing = false;
      listOffset = 0;
    } else if (modal === 'spList') {
      listOffset = el('veil').querySelector('.sheetBody').scrollTop;
    }
    const row = entry(id);
    if (!row) return;
    const { rate, results } = record(row);
    const { model, strength } = window.SP_DATA;
    const name = typeof model === 'string' ? model : model?.name;
    const current = id === slot(),
      existing = saved(id);
    try {
      const initial = original(row);
      const [lead, second, third] = [...String(row.pick)].map((n) => h(pn(row.sets[n - 1].species)));
      sheet(
        'spPreview',
        row.title,
        `<div class="sp-detail">
          ${strategy(row, existing)}
          ${
            row.origin
              ? '<p>처음 적용할 때는 기본 고정 선출로 시작합니다. 상대 여섯 마리를 입력하면 자동 선출을 다시 계산합니다.</p>'
              : `          <h3>모의대전 기록</h3>
          ${
            comparing
              ? breakdown(window.FC_RECORDS[id])
              : `<section class="sp-result">
            <small>1.2.0 · M-D 싱글 모의대전 · 교체 예측 끔</small>
            <div class="row"><strong>${h(rate)}</strong><b>${h(results)}</b></div>
            <p>${h(name || '외부 모델')} · 반영 강도 ${h(strength)}%</p>
          </section>`
          }
          <h3>${comparing ? '1.2.0 · ' : ''}${row.fixed ? '선봉 비교에서 가장 좋았던 선출' : '승리 횟수가 가장 많았던 선출'}</h3>
          <p>선봉 ${lead} · 후속 ${second}, ${third}</p>
          <small>${row.fixed ? '별도 선봉 재시험' : '이 조합으로'} ${row.pickGames}전 ${row.pickWins}승 · ${row.fixed ? '같은 세 마리로 선봉을 바꿔 비교했습니다.' : '자주 쓴 조합일수록 승수가 많을 수 있습니다.'}</small>
`
          }
          ${
            existing
              ? `<details><summary>원본 6마리 보기</summary>${members(initial)}</details>
               <h3>${current ? '사용 중인' : '저장한'} 파티</h3><p>수정한 구성과 마지막 대전 상태가 유지됩니다.</p>`
              : row.origin
                ? ''
                : '<p>처음 적용하면 이 세 마리가 선출됩니다.</p>'
          }
          <p>파티를 바꿔도 모델 설정은 유지됩니다. 원본과 다른 세팅을 사용하면 선출별 결과도 달라질 수 있습니다.</p>
          ${members(existing || initial, !!existing)}
          <div class="sp-actions" style="bottom:calc(-24px - env(safe-area-inset-bottom))">
            ${btn(row.origin ? 'spLeague' : 'spList', '목록으로', 'soft', comparing ? 'compare' : '')}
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
    commands: { spLeague: league, spList: list, spPreview: preview, spApply: apply },
  };
})();
