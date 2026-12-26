'use strict';
// The policy is never merged into the team or the nine-feature preference model.
const PolicyPanel = (() => {
  const storageKey = 'turncoach.external.1',
    limit = 256 * 1024;
  let draft = null,
    revision = 0,
    warning = '',
    current = null,
    previous = null;
  function restoreEntry(value) {
    if (value === null) return null;
    if (
      typeof value?.enabled !== 'boolean' ||
      !Number.isInteger(value.strength) ||
      value.strength < 0 ||
      value.strength > 100 ||
      typeof value.personal !== 'boolean'
    )
      throw Error();
    return {
      policy: TurnRL.validate(value.policy),
      enabled: value.enabled,
      strength: value.strength,
      personal: value.personal,
    };
  }
  function load() {
    current = previous = null;
    warning = '';
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw === null) return;
      const pair = JSON.parse(raw);
      try {
        current = restoreEntry(pair.current);
      } catch {
        warning = '저장된 모델이 손상되어 기본 추천을 사용합니다.';
      }
      try {
        previous = restoreEntry(pair.previous);
      } catch {
        warning += ' 이전 모델을 읽지 못했습니다.';
      }
    } catch {
      warning = '모델 설정을 읽지 못해 기본 추천을 사용합니다.';
    } finally {
      revision++;
    }
  }
  load();
  window.addEventListener('storage', (e) => {
    if (e.key === storageKey || e.key === ForecastFile.key || e.key === null) {
      ForecastFile.restore();
      load();
      if (!modal) render();
    }
  });
  function commit(next, backup, msg) {
    try {
      const c = restoreEntry(next),
        p = restoreEntry(backup);
      if (!c && !p) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify({ current: c, previous: p }));
      current = c;
      previous = p;
      warning = '';
      revision++;
    } catch {
      tip('설정을 저장하지 못했습니다. 기존 추천을 유지합니다.');
      return;
    }
    draft = null;
    closeSheet();
    render();
    tip(msg);
  }
  const on = () => !!(current?.enabled && current?.strength > 0);
  const marker = () =>
    on()
      ? (current.policy.training.demo
          ? '예제'
          : current.policy.name === '턴코치 M-D · 실전 복기'
            ? '실전'
            : current.policy.name === '턴코치 M-D · 기기 학습'
              ? '기기'
              : current.policy.name === '턴코치 M-D · 도구와 후속 262팀'
                ? '도구·후속'
                : current.policy.name === '턴코치 M-D · 상태 추적 262팀'
                  ? '상태'
                  : current.policy.name === '턴코치 M-D · 확장 240팀'
                    ? '확장'
                    : '외부') +
        ' ' +
        current.strength +
        '%'
      : '';
  function apply(ctx) {
    const use = on();
    const base = Coach.rank(use && !current.personal ? { ...ctx, model: null } : ctx);
    let ranked;
    try {
      ranked = ForecastPanel.apply(
        TurnRL.apply(base, ctx, use ? current.policy : null, use ? current.strength : 0),
        ctx,
      );
    } catch {
      if (use) warning = '현재 대면에는 모델을 적용하지 못했습니다. 기본 추천을 사용합니다.';
      ranked = { ...Coach.rank(ctx), rlFailed: true };
    }
    return BattleReview.refine(ctx, ranked);
  }
  function scoreLabel(a) {
    const external = Number.isFinite(a.q);
    const adjusted = Number.isFinite(a.forecastDelta) && a.forecastDelta !== 0;
    if (!external && !adjusted) return '';
    const title = external ? h(marker()) + ' · ' + (current.personal ? '기본+개인' : '기본') : '기존';
    const model = external ? ' ' + diff(a.rlDelta) : '';
    const predicted = adjusted ? ' · 예측 ' + diff(a.forecastDelta) : '';
    const review = a.checkPenalty ? ' · 피해·생존 ' + diff(-a.checkPenalty) : '';
    return `<div class="qline">${title} ${a.localScore.toFixed(2)}${model}${predicted}${review} → ${a.score.toFixed(2)}점</div>`;
  }
  function diff(n) {
    return (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(2);
  }
  function feedback() {
    const rows = [];
    for (const entry of S.history.slice().reverse()) {
      const x = entry.action?.rlFeatures;
      if (
        typeof entry.good !== 'boolean' ||
        !Array.isArray(x) ||
        x.length !== 16 ||
        !x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
      )
        continue;
      rows.push({
        format: 'turncoach.transition',
        version: 1,
        regulation: 'M-D',
        episode: 'feedback-' + (rows.length + 1),
        step: 0,
        x: x.slice(),
        reward: entry.good ? 1 : -1,
        done: true,
        next: [],
      });
    }
    return rows;
  }
  function describe(p) {
    const t = p.training,
      n = p.network;
    return `<div class="policy-name">${h(p.name)}</div>
   <div class="policy-meta">${badge('M-D', 'violet')}${badge(n.type === 'linear' ? '선형' : 'MLP · ' + n.weights.length + '개')}${badge(t.samples.toLocaleString('ko-KR') + '표본')}${t.demo ? badge('합성 예제', 'warm') : ''}</div>
   <small>학습 방식 · ${h(t.algorithm)}</small>`;
  }
  const pairBackup = 'turncoach.state-models.undo.2';
  function statePanel() {
    if (!window.STATE_MODELS) return '';
    const { policy, forecast, report, comparison } = STATE_MODELS;
    const events = report?.events;
    const count = (n) => n.toLocaleString('ko-KR');
    const active =
      on() &&
      current.policy.name === policy.name &&
      current.strength === 100 &&
      !current.personal &&
      window.TURN_FORECAST.profile === forecast.profile &&
      S.forecastOn;
    let backup = false;
    try {
      backup = !!localStorage.getItem(pairBackup);
    } catch {}
    return `<section class="card tc-model"><div class="row"><h2>도구·기절 후 교체 모델</h2>${badge(active ? '적용 중' : '262팀 · 재학습', active ? 'green' : 'violet')}</div>
      <p>기술·교체 평가 ${policy.training.samples.toLocaleString('ko-KR')}건과 상대 행동 ${forecast.samples.toLocaleString('ko-KR')}건을 학습했습니다. 구애 고정과 도구 효과, 기절 후 교체를 반영합니다.</p>
      ${events ? `<small>행동 표본 중 구애 고정 ${count(events.locked)}건 · 기절 후 교체 ${count(events.forced)}건</small>` : ''}
      ${comparison ? `<small>상대 96팀을 대상으로 모델별 총 ${comparison.all.pairs}전 · 이전 ${comparison.all.old.w}승, 새 모델 ${comparison.all.fresh.w}승. 모의대전 결과입니다.</small>` : ''}
      ${active ? '<small>상대 6마리 또는 출전 3마리가 확인되면 교체 예측을 순위에 반영합니다.</small>' : btn('pairAsk', '재학습 모델 두 개 적용', 'primary wide')}
      ${backup ? btn('pairRestore', '적용 전 두 모델로 복원', 'plain wide') : ''}</section>`;
  }
  function pairChange(restore) {
    let before;
    const keys = [storageKey, ForecastFile.key, key, pairBackup];
    try {
      before = keys.map((k) => localStorage.getItem(k));
      const original = { policy: before[0], forecast: before[1], on: S.forecastOn };
      const model = restore
        ? JSON.parse(before[3])
        : {
            policy: JSON.stringify({
              current: {
                enabled: true,
                personal: false,
                strength: 100,
                policy: TurnRL.validate(STATE_MODELS.policy),
              },
              previous: current,
            }),
            forecast: JSON.stringify(ForecastFile.parse(JSON.stringify(STATE_MODELS.forecast))),
            on: true,
          };
      if (!model || typeof model.on !== 'boolean') throw Error();
      const backup = restore ? null : before[3] || JSON.stringify(original);
      const after = [model.policy, model.forecast, JSON.stringify({ ...S, forecastOn: model.on }), backup];
      const write = (i, v) =>
        v == null ? localStorage.removeItem(keys[i]) : localStorage.setItem(keys[i], v);
      try {
        for (const i of [3, 0, 1, 2]) write(i, after[i]);
      } catch (err) {
        for (const i of [3, 0, 1, 2]) if (localStorage.getItem(keys[i]) !== before[i]) write(i, before[i]);
        throw err;
      }
      S.forecastOn = model.on;
    } catch {
      return tip('저장에 실패했습니다. 모델과 저장 공간을 확인하세요.');
    }
    ForecastFile.restore();
    load();
    closeSheet();
    render();
    tip(restore ? '이전 설정을 복원했습니다.' : '도구·기절 후 교체 모델과 상대 교체 예측을 적용했습니다.');
  }
  function sectionHTML() {
    const count = feedback().length;
    const status = current ? (on() ? '적용 중' : '꺼짐') : '기본 추천';
    return `<section class="card policy">
    <div class="row"><h2>추천에 사용할 모델</h2>${badge(status, on() ? 'green' : '')}</div>
    ${warning ? `<p class="warn">${h(warning)}</p>` : ''}
    ${
      current
        ? describe(current.policy) +
          `<p>강도 ${current.strength}% · 기기 평가 ${current.personal ? '함께 반영' : '별도 보관'}</p>
      <div class="pair">${btn('policyToggle', on() ? '모델 끄기' : '모델 켜기', 'soft')}${btn('policyTune', '강도 · 비교', 'sub')}</div>`
        : '<p>기기에서 학습한 모델이나 가져온 모델로 기술과 교체 순위를 조정합니다. 적용 전에 현재 대면으로 비교해 보세요.</p>'
    }
    <div class="pair importRow">${btn('policyOpen', icon('plus', 16) + ' 모델 가져오기', 'primary')}${btn('policyDemo', '예제 미리보기', 'outline')}</div>
    <small>턴코치 정책 또는 상대 행동 예측 JSON v1 · 256 KiB 이하</small>
    <div class="sp-fit"><div class="row"><b>자가대전 모델</b>${badge('싱글 M-D', 'violet')}</div>
    <p>2,640경기에서 모은 행동 58,359개로 학습했습니다. 기술과 교체 순위에 반영할 수 있습니다.</p>
    ${btn('policyBuiltIn', '자가대전 모델 비교', 'sub wide')}</div>
    <div class="sp-fit"><div class="row"><b>확장 자가대전 모델</b>${badge('240팀 · 실험', 'violet')}</div>
    <p>새로운 240팀으로 1,440경기를 진행해 MC48의 출력층을 다시 학습했습니다. 기술·교체를 평가하며 선출 추천과 독립적으로 작동합니다.</p><p>일반 상대 32팀에 대한 768전에서 기존 모델 553승, 확장 모델 549승입니다. 승률 개선은 확인되지 않았습니다.</p>
    ${btn('policyWide', '확장 모델 비교', 'sub wide')}</div>
    ${previous ? btn('policyBack', '이전 모델로 복원 · ' + h(previous.policy.name), 'plain wide') : ''}
    ${current || previous || warning ? `<div class="row">${current ? btn('policyExport', '모델 저장', 'plain') : ''}${btn('policyDelete', '모델 삭제', 'plain')}</div>` : ''}
    ${ForecastFile.summary()}
    <div class="transfer"><div class="row"><b>학습 데이터</b>${badge('평가 ' + count + '건')}</div>
      <p>최근 기록 중 16개 특징과 평가가 모두 있는 행동만 PC 학습용으로 저장합니다.</p>
      ${btn('feedbackExport', '평가 내보내기 · JSONL', 'soft wide')}
    </div>
   </section>`;
  }
  function previewRows(entry) {
    const ctx = ForecastPanel.context();
    const before = apply(ctx);
    if (!before.actions.length)
      return '<p class="hint">대전 분석에서 상대 이름과 HP를 지정하면 현재 대면으로 순위를 비교할 수 있습니다.</p>';
    const baseline = Coach.rank(entry.personal || !entry.strength ? ctx : { ...ctx, model: null });
    const after = BattleReview.refine(
      ctx,
      ForecastPanel.apply(TurnRL.apply(baseline, ctx, entry.policy, entry.strength), ctx),
    );
    const pos = (a) =>
      before.actions.findIndex((b) => b.kind === a.kind && b.index === a.index && b.name === a.name);
    return `<div class="compare"><div class="row"><b>현재 대면</b><span>${h(pn(mine().species))} vs ${h(pn(S.foe.species))}</span></div>
    <table><thead><tr><th>추천 행동</th><th>순위 변화</th><th>모델 보정</th></tr></thead><tbody>
    ${after.actions.map((a, i) => `<tr><td>${h(a.title)}</td><td>${pos(a) + 1} → ${i + 1}</td><td class="${a.rlDelta > 0 ? 'upScore' : ''}">${diff(a.rlDelta)}</td></tr>`).join('')}
    </tbody></table><small>현재 순위 → 적용 후 순위 · ${after.forecast?.enabled ? '양쪽에 교체 예측 반영 · ' : ''}점수는 승률이 아닙니다.</small></div>`;
  }
  // This chooses preview defaults only. Every import still goes through
  // the regular schema checks and requires manual confirmation.
  function matchesDeviceFit(policy) {
    const net = policy.network,
      base = window.SP_DATA.model.network;
    return (
      !policy.training.demo &&
      ['턴코치 M-D · 기기 학습', '턴코치 M-D · 확장 240팀'].includes(policy.name) &&
      policy.training.algorithm.endsWith('MC48 출력층 회귀') &&
      net.type === base.type &&
      JSON.stringify(net.hiddenWeights) === JSON.stringify(base.hiddenWeights) &&
      JSON.stringify(net.hiddenBias) === JSON.stringify(base.hiddenBias)
    );
  }
  function preview(policy, editing = false, device = matchesDeviceFit(policy), initialStrength = null) {
    const tested = JSON.stringify(policy) === JSON.stringify(TurnRL.validate(window.SP_DATA.model));
    draft = {
      policy,
      enabled: editing ? current.enabled : true,
      strength: editing
        ? current.strength
        : Number.isInteger(initialStrength)
          ? Math.min(100, Math.max(0, initialStrength))
          : device
            ? 100
            : tested
              ? window.SP_DATA.strength
              : 50,
      personal: editing ? current.personal : !device && !tested,
      editing,
    };
    sheet(
      'policy',
      editing ? '반영 강도 조정' : '적용 전 확인',
      `<div class="policy-preview">
     ${describe(policy)}
     ${tested ? '<p class="hint">모의대전과 같은 설정은 강도 ' + window.SP_DATA.strength + '%와 기기 선호도 해제입니다. 실제 랭크배틀에서의 효과는 확인되지 않았습니다.</p>' : ''}
     ${!draft.enabled ? '<p class="hint">모델을 켰을 때의 순위를 미리 봅니다. 설정을 저장해도 꺼진 상태를 유지합니다.</p>' : ''}
     ${policy.training.demo ? '<p class="warn">합성 데이터로 학습한 예제입니다. 가져오기와 계산 확인용으로만 사용하세요.</p>' : ''}
     <div class="row intensity"><b>행동 모델 반영 강도</b><b id="strengthLabel"></b></div>
     <input id="policyStrength" type="range" min="0" max="100" step="1" value="${draft.strength}" aria-label="행동 모델 반영 강도">
     <small id="maxDelta"></small>
     ${toggle('policyPersonal', '기기에서 평가한 선호도도 반영', draft.personal)}
     <small>같은 평가를 모델 학습에 사용했다면 중복 반영을 피하려고 체크를 해제할 수 있습니다.</small>
     <div id="compareArea"></div>
     <div class="pair">${btn('back', '취소', 'soft')}${btn('policyApply', editing ? '설정 저장' : '모델 적용', 'primary')}</div></div>`,
    );
    function update() {
      draft.strength = Number(el('policyStrength').value);
      draft.personal = el('policyPersonal').checked;
      el('strengthLabel').textContent = draft.strength + '%';
      el('maxDelta').textContent = draft.strength
        ? '행동별 보정 한도 ±' + (0.4 * draft.strength).toFixed(1) + '점'
        : '기본 추천과 기기 평가만 반영합니다.';
      el('compareArea').innerHTML = previewRows(draft);
    }
    el('policyStrength').oninput = update;
    el('policyPersonal').onchange = update;
    update();
  }
  function fail(msg) {
    sheet(
      'policyError',
      '가져올 수 없는 파일',
      `<p class="desc">${h(msg)}</p>
    <p>기존 모델과 학습 기록은 그대로 유지됩니다.</p><small>턴코치 정책 또는 행동 예측 JSON을 선택하세요. 평가 기록 JSONL과 학습 체크포인트는 PC에서 먼저 변환해야 합니다.</small>
    ${btn('back', '확인', 'primary wide')}`,
    );
  }
  function readBytes(bytes) {
    try {
      if (bytes.byteLength > limit) throw Error('파일 크기가 256 KiB를 초과합니다.');
      let text;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        throw Error('UTF-8로 저장한 JSON을 선택하세요.');
      }
      if (/"format"\s*:\s*"turncoach\.transition"/.test(text))
        throw Error('학습용 행동 데이터입니다. PC에서 훈련한 뒤 출력된 정책 JSON을 선택하세요.');
      if (text.includes('turncoach.forecast') && JSON.parse(text)?.format === 'turncoach.forecast') {
        ForecastFile.preview(text);
        return;
      }
      preview(TurnRL.parse(text));
    } catch (e) {
      fail(e.message);
    }
  }
  window.receiveTurnPolicy = (b64) => {
    if (live) return;
    try {
      if (typeof b64 !== 'string' || b64.length > 4 * Math.ceil(limit / 3)) throw Error();
      readBytes(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    } catch {
      fail('파일을 다시 선택하세요.');
    }
  };
  document.getElementById('policyFile').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || live) return;
    if (file.size > limit) return fail('파일 크기가 256 KiB를 초과합니다.');
    try {
      readBytes(new Uint8Array(await file.arrayBuffer()));
    } catch {
      fail('파일을 읽을 수 없습니다.');
    }
  };
  function send(kind, text) {
    if (native?.saveTrainingFile) {
      native.saveTrainingFile(kind, text);
      return;
    }
    const link = document.createElement('a'),
      p = kind !== 'feedback';
    link.href = URL.createObjectURL(
      new Blob([text], { type: p ? 'application/json' : 'application/x-ndjson' }),
    );
    link.download =
      kind === 'forecast'
        ? 'TurnCoach-forecast.json'
        : p
          ? 'TurnCoach-policy.json'
          : 'TurnCoach-feedback.jsonl';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  const commands = {
    forecastInstall: () => ForecastFile.commit(false, () => revision++),
    forecastRestore: () => ForecastFile.commit(true, () => revision++),
    policyOpen: () => (native?.choosePolicy ? native.choosePolicy() : el('policyFile').click()),
    pairAsk: () =>
      ask(
        '도구·기절 후 교체 모델 적용',
        '새 행동 평가 모델을 강도 100%로 적용하고 교체 예측을 켭니다. 기존 두 모델과 설정은 따로 보관합니다. 개인 평가 기록은 삭제하지 않습니다.',
        'pairInstall',
        '두 모델 적용',
      ),
    pairInstall: () => pairChange(false),
    pairRestore: () =>
      ask(
        '두 모델 복원',
        '이번 모델을 적용하기 전의 행동 모델과 교체 예측 설정으로 돌아갑니다. 이후 선택한 모델은 교체됩니다.',
        'pairRevert',
        '복원',
      ),
    pairRevert: () => pairChange(true),
    policyDemo: () => preview(TurnRL.validate(window.DEMO_POLICY)),
    policyBuiltIn: () => preview(TurnRL.validate(window.SP_DATA.model)),
    policyWide: () => preview(TurnRL.validate(window.EXPANDED_MODEL), false, true),
    policyTune: () => preview(current.policy, true),
    policyApply: () => {
      if (modal !== 'policy' || !draft) return;
      const backup = draft.editing ? previous : current || previous;
      const enabled = draft.enabled && draft.strength > 0;
      commit(
        { ...draft, enabled },
        backup,
        enabled ? '추천에 모델을 적용했습니다.' : '설정을 저장했습니다. 행동 모델은 꺼져 있습니다.',
      );
    },
    policyToggle: () =>
      commit(
        { ...current, enabled: !on(), strength: current.strength || 50 },
        previous,
        on() ? '기본 추천으로 전환했습니다.' : '모델을 켰습니다.',
      ),
    policyBack: () =>
      ask(
        '이전 모델 복원',
        `<b>${h(previous.policy.name)}</b> 모델과 당시 강도·활성 상태를 복원합니다.`,
        'policyRestore',
        '복원',
      ),
    policyRestore: () => commit(previous, current, '이전 모델을 복원했습니다.'),
    policyDelete: () =>
      ask(
        '적용 모델 삭제',
        '현재 모델과 이전 모델을 기기에서 삭제합니다. 파티와 직접 남긴 행동 평가는 유지됩니다.',
        'policyClear',
        '삭제',
      ),
    policyClear: () => commit(null, null, '적용 모델을 삭제했습니다.'),
    policyExport: () => send('policy', JSON.stringify(current.policy, null, 2) + '\n'),
    feedbackExport: () => {
      const n = feedback().length;
      if (!n) return tip('업데이트 후 기록하고 평가한 행동이 필요합니다.');
      ask(
        '평가 데이터 저장',
        `평가한 행동 ${n}건을 각각 독립된 1단계 자료로 저장합니다. 효과적은 +1, 아쉬움은 −1입니다. 승패 기록은 포함되지 않습니다.<br><br>화면, 이름, 시각, 파티 정보는 제외합니다. 최근 50개 행동을 기준으로 하므로 이전 파일과 중복될 수 있습니다.`,
        'feedbackSave',
        '저장 위치 선택',
      );
    },
    feedbackSave: () => {
      const rows = feedback();
      closeSheet();
      if (rows.length) send('feedback', rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    },
  };
  return {
    apply,
    scoreLabel,
    marker,
    sectionHTML,
    statePanel,
    commands,
    feedback,
    preview,
    send,
    get revision() {
      return revision;
    },
  };
})();
