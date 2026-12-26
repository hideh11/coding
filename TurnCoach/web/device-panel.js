/* Offline lab. Learning never changes the model used for recommendations
 * until the user reviews it in the existing preview and applies it. */
'use strict';
window.DevicePanel = (() => {
  // Keep the two prior distributions and their calibration totals independent.
  const priorKey = 'turncoach.device.source.1';
  const trackedAvailable = !!window.STATE_MODELS?.policy && window.STATE_MODELS?.forecast?.width === 70;
  // 1.10 changed the prior and the calibration targets. Keep old results
  // accessible without mixing them into new, incompatible statistics.
  const recordKey = (tracked) => (tracked ? 'turncoach.device.state.2' : 'turncoach.device.1');
  let tracked = trackedAvailable,
    archivedPolicy = null;
  try {
    tracked = trackedAvailable && localStorage.getItem(priorKey) !== 'original';
    const previous = JSON.parse(localStorage.getItem('turncoach.device.state.1'));
    if (previous?.policy) archivedPolicy = TurnRL.validate(previous.policy);
  } catch {}
  let key = recordKey(tracked);
  const sources = {
    pool: '내장 파티 자가대전',
    party: '내 파티 모의대전',
    feedback: '행동 평가만 갱신',
  };
  const config = { source: 'pool', games: 30, rated: false, wide: true };
  let saved = null,
    worker = null,
    job = null,
    pausing = false,
    error = '',
    corrupt = false;
  const validSpec = (j) =>
    j &&
    Object.prototype.hasOwnProperty.call(sources, j.source) &&
    (j.wide === undefined || typeof j.wide === 'boolean') &&
    (j.stateAware === undefined || typeof j.stateAware === 'boolean') &&
    (j.stateAware === true) === tracked &&
    Number.isSafeInteger(j.seed) &&
    Number.isInteger(j.total) &&
    j.total >= 0 &&
    j.total <= 2000 &&
    Number.isInteger(j.done) &&
    j.done >= 0 &&
    (j.source === 'feedback' ? j.done === 0 && j.total === 0 : j.done < j.total) &&
    Array.isArray(j.feedback) &&
    j.feedback.length <= 50 &&
    (j.source === 'party' ? Array.isArray(j.party) && [3, 6].includes(j.party.length) : j.party === null);
  function restore() {
    if (location.search.includes('live')) return;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const d = JSON.parse(raw),
        r = d.report;
      if (
        !d.state ||
        (d.stateAware === true) !== tracked ||
        d.state.version !== 1 ||
        r.games !== d.state.games ||
        !Number.isSafeInteger(r.games) ||
        !Number.isSafeInteger(r.trainRows) ||
        !Number.isSafeInteger(r.validRows) ||
        r.samples !== r.trainRows + r.feedbackRows ||
        !d.calibration?.report ||
        (d.resume !== null && !validSpec(d.resume))
      )
        throw Error();
      if (d.policy) d.policy = TurnRL.validate(d.policy);
      for (const v of [r.baseRMSE, r.rmse, d.calibration.report.baseBrier, d.calibration.report.brier])
        if (v !== null && !Number.isFinite(v)) throw Error();
      config.rated = r.feedbackRows > 0;
      if (d.resume)
        Object.assign(config, {
          source: d.resume.source,
          games: d.resume.total,
          rated: d.resume.feedback.length > 0,
          wide: d.resume.wide === true,
        });
      saved = d;
    } catch {
      corrupt = true;
      error = '기기 학습 기록을 열지 못했습니다. 저장 공간을 확인하거나 아래에서 학습 결과를 지워 주세요.';
    }
  }
  restore();
  function refresh() {
    const panel = el('devicePanel');
    if (panel) panel.outerHTML = sectionHTML();
  }
  function stop() {
    worker?.terminate();
    worker = null;
    job = null;
    pausing = false;
  }
  function fail(msg) {
    stop();
    error = msg;
    refresh();
  }
  function run(spec) {
    if (worker || live || corrupt || !validSpec(spec)) return;
    error = '';
    job = spec;
    try {
      const w = (worker = new Worker('device-worker.js'));
      w.onerror = (ev) => {
        ev.preventDefault();
        if (worker === w)
          fail('학습 모듈을 열 수 없습니다. Android System WebView를 업데이트하고 다시 시도하세요.');
      };
      w.onmessageerror = () => {
        if (worker === w) fail('학습 결과를 읽을 수 없습니다.');
      };
      w.onmessage = ({ data }) => {
        if (worker !== w) return;
        if (data.type === 'error') return fail(data.message);
        if (data.type !== 'checkpoint') return;
        const r = data.record;
        try {
          localStorage.setItem(key, JSON.stringify(r));
        } catch {
          return fail(
            '공간이 부족하거나 저장소를 사용할 수 없습니다. 마지막 저장 이후의 학습을 중지했습니다.',
          );
        }
        saved = r;
        if (!r.resume || pausing) {
          stop();
          if (!r.resume)
            tip(r.policy ? '학습 완료 · 결과를 비교한 뒤 적용하세요.' : '유효한 경기 없이 종료했습니다.');
          refresh();
          return;
        }
        job = r.resume;
        const p = el('dlProgress');
        if (p) p.outerHTML = progress(job);
        w.postMessage({ type: 'step' });
      };
      w.postMessage({
        type: 'init',
        spec,
        state: saved?.state || null,
        cal: saved?.calibration || null,
      });
      refresh();
    } catch {
      fail('이 환경에서 학습을 시작할 수 없습니다. 설치한 앱에서 시도해 주세요.');
    }
  }
  function start() {
    if (worker || saved?.resume || corrupt) return;
    const source = el('dlSource').value,
      only = source === 'feedback';
    const total = only ? 0 : Number(el('dlGames').value);
    if (!only && (!Number.isInteger(total) || total < 1 || total > 2000))
      return tip('경기 수는 1~2,000 사이의 정수로 입력하세요.');
    if (source === 'party' && ![3, 6].includes(S.team.length))
      return tip('내 파티에 3마리 또는 6마리를 등록하세요.');
    const wide = !only && el('dlWide').checked;
    const rated = el('dlUseFeedback').checked;
    const feedback = only || rated ? PolicyPanel.feedback() : [];
    if (only && !feedback.length) return tip('대전 분석에서 행동을 기록하고 먼저 평가하세요.');
    const party =
      source === 'party'
        ? S.team.map(({ species, moves, ability, item, baseAbility, baseItem, nature, points }) => ({
            species,
            moves: moves.filter(Boolean),
            ability: baseAbility ?? ability,
            item: baseItem ?? item,
            nature,
            points,
          }))
        : null;
    Object.assign(config, { source, games: total || config.games, rated });
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    run({ source, total, done: 0, seed, feedback, party, wide, stateAware: tracked });
  }
  function pause() {
    if (worker && !pausing) {
      pausing = true;
      refresh();
    }
  }
  function suspend() {
    if (worker) {
      stop();
      refresh();
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  document.addEventListener('change', ({ target: t }) => {
    if (t.id === 'dlModel' && trackedAvailable && !worker) {
      tracked = t.value === 'state';
      key = recordKey(tracked);
      saved = null;
      error = '';
      corrupt = false;
      config.rated = false;
      try {
        localStorage.setItem(priorKey, t.value);
      } catch {}
      restore();
      refresh();
      return;
    }
    if (t.id === 'dlSource') {
      config.source = t.value;
      refresh();
    }
    if (t.id === 'dlWide') {
      config.wide = t.checked;
      el('dlScope').textContent = scope(config.source, config.wide);
    }
    if (t.id === 'dlUseFeedback') config.rated = t.checked;
    if (t.id === 'dlGames' && t.value) config.games = Number(t.value);
  });
  function scope(source, wide) {
    if (source === 'party')
      return (
        (wide ? '확장 262팀' : '기본 22팀') +
        '에서 상대를 뽑습니다. 내 파티 3마리는 등록 순서대로, 6마리는 자동 선출로 출전합니다.'
      );
    return wide
      ? '기본 22팀과 추가 240팀을 섞습니다. 131경기마다 262팀이 한 번씩 출전합니다.'
      : '기본 22팀에서 서로 다른 두 팀을 뽑아 싱글 3대3을 진행합니다.';
  }
  function progress(j) {
    const pct = j.total ? Math.floor((j.done * 100) / j.total) : 0;
    return `<div id="dlProgress"><div class="row"><b>${h(sources[j.source])}</b>
      <strong>${j.total ? j.done + ' / ' + j.total + '경기' : '계산 중'}</strong></div>
      ${j.source === 'feedback' ? '' : '<small>' + (j.wide === true ? '확장 262팀' : '기본 22팀') + ' · 싱글 3대3</small>'}
      <div class="dl-track"><div style="width:${pct}%"></div></div>
      <small>${pausing ? '현재 경기를 마치는 중입니다.' : worker ? '경기마다 저장합니다. 앱을 화면에 열어 두세요.' : '시작할 때의 파티와 평가를 사용해 이어서 학습합니다.'}</small></div>`;
  }
  function inputForm(n) {
    const only = config.source === 'feedback';
    return `<div class="dl-inputs ${only ? 'dl-only' : ''}">
      ${label('학습 방식', select('dlSource', sources, config.source))}
      <label ${only ? 'hidden' : ''}><span>경기 수</span><input type="number" inputmode="numeric" id="dlGames" step="1" min="1" max="2000" value="${config.games}"></label></div>
      <div ${only ? 'hidden' : ''}>${toggle('dlWide', '확장 파티 사용 · 262팀', config.wide)}</div>
      <small id="dlScope">${only ? '최근 행동 중 평가한 ' + n + '건을 반영합니다. 누적 대전 통계는 유지합니다.' : scope(config.source, config.wide)}</small>
      <div ${only ? 'hidden' : ''}>${toggle('dlUseFeedback', '최근 행동 평가도 반영 · ' + n + '건', config.rated)}</div>
      ${btn('dlStart', only ? '평가 반영하기' : saved?.report.games ? '추가 학습 시작' : '학습 시작', 'primary wide')}
      <small class="dl-note">${only ? '이전에 반영한 평가는 새 목록으로 대체합니다.' : '한 번에 1~2,000경기 · 화면을 벗어나면 일시 정지합니다.'}</small>`;
  }
  function metric(title, base, value) {
    if (value == null || base == null) return '';
    const change = value - base;
    return `<div class="dl-metric"><span>${title}</span><b>${base.toFixed(4)} → ${value.toFixed(4)}</b>
       <em class="${change > 0.00005 ? 'loss' : ''}">${Math.abs(change) < 0.00005 ? '유사' : change > 0 ? '증가' : '감소'}</em></div>`;
  }
  function summary() {
    const r = saved.report,
      c = saved.calibration.report;
    const stats = [
      ['훈련 경기', r.trainGames],
      ['검증 경기', r.validGames],
      ['제외 경기', r.skippedGames],
    ];
    return `<div class="dl-report"><div class="row"><h3>누적 학습 결과</h3>${badge('총 ' + r.games + '경기', 'violet')}</div>
       ${saved.source === 'feedback' ? '' : '<small>최근 학습 · ' + (saved.wide === true ? '확장 262팀' : '기본 22팀') + ' · ' + h(String(saved.lastGames)) + '경기</small>'}
       <div class="dl-stats">${stats.map(([s, n]) => `<div><span>${s}</span><b>${h(String(n))}</b></div>`).join('')}</div>
       <p>훈련 행동 ${r.trainRows.toLocaleString('ko-KR')}건 · 평가 ${h(String(r.feedbackRows))}건</p>
       ${
         r.validGames
           ? `<small>기준 모델 → 학습 모델 · 오차가 작을수록 좋습니다.</small>
         ${metric('행동 가치 RMSE', r.baseRMSE, r.rmse)}
         ${metric('교체 확률 Brier', c.baseBrier, c.brier)}
         <small>검증 행동 ${r.validRows.toLocaleString('ko-KR')}건 · 교체 예측 ${h(String(c.validRows))}건</small>`
           : ''
       }
       ${r.smallSample ? `<p class="dl-caution">${r.validGames ? '검증 경기가 5경기 미만이어서 결과가 불안정합니다.' : '유효한 대전 5경기마다 1경기를 검증에 사용합니다.'}</p>` : ''}
       ${r.rmse > r.baseRMSE || c.brier > c.baseBrier ? '<p class="dl-caution">오차가 커진 항목은 기존 모델 유지도 고려하세요.</p>' : ''}
       ${saved.policy ? `<div class="dl-actions">${btn('dlCompare', '행동 모델 비교', 'primary') + btn('dlExport', 'JSON 저장', 'outline')}</div>` : '<p>학습할 수 있는 행동이 없습니다. 경기를 더 진행하세요.</p>'}
       ${
         c.trainRows
           ? `<div class="dl-actions">${btn('dlForecast', '교체 예측 검토', 'sub') + btn('dlForecastExport', 'JSON 저장', 'outline')}</div>
       <small>${c.changed ? '교체 여부와 교체 대상 중 학습으로 달라진 확률만 보정했습니다.' : '이번 학습에서는 기준 모델의 교체 확률을 유지했습니다.'}</small>`
           : ''
       }
       <small>학습 결과는 직접 적용할 때만 추천에 반영됩니다. 검증 오차는 실전 승률과 다릅니다.</small></div>`;
  }
  function sectionHTML() {
    const current = job || saved?.resume;
    const state = worker
      ? pausing
        ? '정지 중'
        : '학습 중'
      : current
        ? '일시 정지'
        : saved
          ? '저장됨'
          : '오프라인';
    const box = current
      ? progress(current) +
        (worker
          ? btn('dlPause', pausing ? '저장 중…' : '일시 정지', 'soft wide')
          : `<div class="dl-actions">${btn('dlResume', '이어서 학습', 'primary') + btn('dlEnd', '여기서 종료', 'soft')}</div>`)
      : corrupt
        ? ''
        : inputForm(PolicyPanel.feedback().length);
    const selector = !trackedAvailable
      ? ''
      : worker
        ? '<small>기준 모델 · ' + (tracked ? '도구·후속 교체 70특성' : '기존 45특성') + '</small>'
        : label(
            '학습 기준 모델',
            select(
              'dlModel',
              { original: '기존 · 교체 예측 45특성', state: '도구·기절 후 교체 · 예측 70특성' },
              tracked ? 'state' : 'original',
            ),
          ) + '<small>모델별로 학습 기록을 따로 저장합니다. 기준을 바꿔도 추천 설정은 유지됩니다.</small>';
    return `<section class="card" id="devicePanel">
      <div class="row dl-title"><h2 class="inline">${icon('brain', 21)}기기에서 학습</h2><span>${state}</span></div>
      ${!worker ? btn('rpLearn', '저장한 실전 기록으로 학습', 'sub wide') : ''}
      ${selector}
      ${
        tracked && archivedPolicy && !worker
          ? `<details><summary>이전 기기 학습 기록</summary>
      <small>1.8·1.9의 행동 모델을 보관했습니다. 새 기준 모델의 학습 통계와 교체 확률 보정은 따로 시작합니다.</small>
      ${btn('dlArchived', '이전 행동 모델 JSON 저장', 'soft wide')}</details>`
          : ''
      }
      ${error ? `<p class="dl-caution" role="alert">${h(error)}</p>` : ''}
      ${box}
      ${saved && !worker ? summary() : ''}
      ${(saved || corrupt) && !worker ? btn('dlClear', '기기 학습 결과 삭제', 'plain wide') : ''}
      </section>`;
  }
  function forecast(save) {
    if (!saved || worker) return;
    try {
      const original = saved.stateAware ? window.STATE_MODELS.forecast : ForecastFile.builtin;
      const text = JSON.stringify(DeviceCalibration.model(original, saved.calibration));
      if (save) {
        ForecastFile.parse(text);
        PolicyPanel.send('forecast', text);
      } else ForecastFile.preview(text);
    } catch {
      tip('교체 예측 모델을 확인할 수 없습니다.');
    }
  }
  const commands = {
    dlArchived: () => {
      if (archivedPolicy && !worker) PolicyPanel.send('policy', JSON.stringify(archivedPolicy) + '\n');
    },
    dlStart: start,
    dlPause: pause,
    dlResume: () => run(saved?.resume),
    dlEnd: () =>
      ask(
        '이번 학습 종료',
        '남은 경기를 취소하고 지금까지 학습한 결과를 보존합니다.',
        'dlEndYes',
        '학습 종료',
      ),
    dlEndYes: () => {
      if (!saved?.resume || worker) return;
      const record = { ...saved, resume: null };
      try {
        localStorage.setItem(key, JSON.stringify(record));
        saved = record;
        error = '';
      } catch {
        return tip('저장 공간을 확인해 주세요.');
      }
      closeSheet();
      refresh();
    },
    dlCompare: () => PolicyPanel.preview(TurnRL.validate(saved.policy), false, true),
    dlExport: () => PolicyPanel.send('policy', JSON.stringify(saved.policy) + '\n'),
    dlForecast: () => forecast(false),
    dlForecastExport: () => forecast(true),
    dlClear: () =>
      ask(
        '기기 학습 결과 삭제',
        '선택한 기준 모델의 자가대전 통계, 진행 중인 회차와 학습 결과를 지웁니다. 이미 적용한 모델, 파티와 행동 기록은 유지됩니다.',
        'dlClearYes',
        '결과 삭제',
      ),
    dlClearYes: () => {
      if (worker) return;
      try {
        localStorage.removeItem(key);
      } catch {
        return tip('저장 공간을 확인해 주세요.');
      }
      saved = null;
      corrupt = false;
      error = '';
      closeSheet();
      refresh();
    },
  };
  return { sectionHTML, commands, suspend, pause };
})();
