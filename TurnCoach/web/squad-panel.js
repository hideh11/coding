'use strict';

// app.js supplies the editor, dialog and storage helpers after this script loads.
window.SquadPanel = (() => {
  const slot = () => S.spSlot || 'base';
  const entries = () => window.SP_DATA?.teams || [];
  const entry = (id) => entries().find((row) => row.id === id);
  const saved = (id) => (id === slot() ? S : S.spParties?.[id]);

  function banner() {
    const id = slot(),
      personal = id === 'base';
    const title = personal ? '개인 파티' : entry(id)?.title || id;
    return `<section class="card sp-banner">
      <div class="row"><div><small>${personal ? '사용 중' : '추천 파티 · ' + h(id)}</small>
        <strong>${h(title)}</strong></div>
        ${btn('spList', '추천 파티 보기' + icon('arrow', 16), 'sub')}</div>
      ${
        personal
          ? '<p>추천 파티로 바꿔도 내 파티와 대전 상태는 따로 보관됩니다.</p>'
          : btn('spApply', icon('switch', 16) + '개인 파티로 전환', 'outline wide', 'base')
      }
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
  let comparing = false;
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
      const pair = comparing ? data[row.id] : null;
      const { rate, results } = record(row);
      const tag = row.id === slot() ? badge('사용 중', 'violet') : saved(row.id) ? badge('저장됨') : '';
      return btn(
        'spPreview',
        `<span class="sp-rank">${i + 1}</span>
          <span class="sp-summary"><strong>${h(row.title)}</strong> ${tag}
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
          ${
            existing
              ? `<details><summary>원본 6마리 보기</summary>${members(initial)}</details>
               <h3>${current ? '사용 중인' : '저장한'} 파티</h3><p>수정한 구성과 마지막 대전 상태가 유지됩니다.</p>`
              : '<p>처음 적용하면 이 세 마리가 선출됩니다.</p>'
          }
          <p>파티를 바꿔도 모델 설정은 유지됩니다.</p>
          ${members(existing || initial, !!existing)}
          <div class="sp-actions" style="bottom:calc(-24px - env(safe-area-inset-bottom))">
            ${btn('spList', '목록으로', 'soft', comparing ? 'compare' : '')}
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
      seen: ForecastPanel.observed(seen, foe),
      preview: ForecastPanel.names(state.preview),
      source,
      field,
      pin,
    });
  }

  function apply(id) {
    if (live || id === slot() || (id !== 'base' && !entry(id))) return;
    if (busy) return tip('화면 인식이 끝나면 전환하세요.');
    let next;
    try {
      const archive = { ...S.spParties, [slot()]: snapshot(S) };
      const target = archive[id] === undefined && id !== 'base' ? original(entry(id)) : archive[id];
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
    S = next;
    previousFoe = reading = lastFrame = null;
    ranksKey = lastObserved = '';
    lastStamp = repeat = 0;
    held = waiting = false;
    notice = '이름과 체력바를 찾는 중';
    go(1);
    tip(id === 'base' ? '개인 파티로 전환했습니다.' : '추천 파티로 전환했습니다.');
  }

  return { banner, commands: { spList: list, spPreview: preview, spApply: apply } };
})();
