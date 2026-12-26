'use strict';
// Independent storage lets a user retain a v1 value function while replacing the forecast.
window.ForecastFile = (() => {
  const builtin = window.TURN_FORECAST,
    key = 'turncoach.forecast.1';
  let pending = null,
    external = false,
    warning = '';
  function parse(text) {
    const fail = () => {
      throw Error('M-D 행동 예측 파일의 구조나 수치가 올바르지 않습니다.');
    };
    if (typeof text !== 'string' || text.length > 262144 || new TextEncoder().encode(text).length > 262144)
      fail();
    const m = JSON.parse(text);
    TurnRL.checkKeys(text, 20);
    function object(a, fields) {
      if (
        !a ||
        typeof a !== 'object' ||
        Array.isArray(a) ||
        Object.keys(a).sort().join(' ') !== fields.split(' ').sort().join(' ') ||
        !fields.split(' ').every((k) => Object.prototype.hasOwnProperty.call(a, k))
      )
        fail();
    }
    function bounded(n, max = 1000) {
      if (!Number.isFinite(n) || Math.abs(n) > max) fail();
    }
    function vector(a, n, limit) {
      if (!Array.isArray(a) || a.length !== n) fail();
      a.forEach((x) => bounded(x, limit));
    }
    object(
      m,
      'format version regulation width samples counts prior conditional_prior partial switch pivot status target theta profile',
    );
    if (
      m.format !== 'turncoach.forecast' ||
      m.version !== 1 ||
      m.regulation !== 'M-D' ||
      ![45, 70].includes(m.width) ||
      !Number.isInteger(m.samples) ||
      m.samples < 1 ||
      m.samples > 1e9 ||
      typeof m.profile !== 'string' ||
      !/^[a-z0-9_]{1,24}$/.test(m.profile)
    )
      fail();
    vector(m.counts, 4, 1e9);
    if (
      m.counts.some((v) => !Number.isInteger(v) || v < 0) ||
      m.counts.reduce((s, v) => s + v, 0) !== m.samples
    )
      fail();
    for (const p of [m.prior, m.conditional_prior]) {
      bounded(p, 1);
      if (p < 0) fail();
    }
    vector(m.target, 23, 16);
    vector(m.theta, 6, 32);
    if (m.theta.slice(0, 4).some((x) => Math.abs(x) > 2)) fail();
    object(m.partial, 'switch pivot status');
    function checkNode(a, partial, depth = 0) {
      if (!Array.isArray(a)) return bounded(a, 32);
      if (
        depth >= 14 ||
        a.length !== 4 ||
        !Number.isInteger(a[0]) ||
        a[0] < 0 ||
        a[0] >= m.width ||
        (partial && a[0] >= 1 && a[0] <= 4)
      )
        fail();
      bounded(a[1], 10000);
      checkNode(a[2], partial, depth + 1);
      checkNode(a[3], partial, depth + 1);
    }
    for (const pool of [m, m.partial])
      for (const k of ['switch', 'pivot', 'status']) {
        const net = pool[k];
        object(net, 'bias trees');
        bounded(net.bias, 32);
        if (!Array.isArray(net.trees) || !net.trees.length || net.trees.length > 128) fail();
        net.trees.forEach((t) => checkNode(t, pool === m.partial));
      }
    return m;
  }
  function restore() {
    external = false;
    window.TURN_FORECAST = builtin;
    warning = '';
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        window.TURN_FORECAST = parse(raw);
        external = true;
      }
    } catch {
      warning = '저장된 예측 파일을 읽지 못해 내장 모델을 사용합니다.';
    }
  }
  restore();
  function preview(text) {
    pending = parse(text);
    sheet(
      'forecastImport',
      '상대 행동 예측 모델',
      '<p class="desc">M-D · ' +
        (pending.profile === 'device_replay' ? '실전 복기' : h(pending.profile)) +
        (pending.profile.startsWith('device_') ? ' · 기준 모델' : '') +
        ' · ' +
        pending.samples.toLocaleString('ko-KR') +
        '개 관측</p>' +
        '<p>기술·교체 점수를 매기는 기존 강화학습 모델은 유지됩니다. 가져온 파일은 내장 예측 모델 대신 사용하며, 언제든 내장 모델로 복원할 수 있습니다.</p>' +
        '<small>추천 반영은 대전 분석의 상대 파티 · 설정에서 선택합니다.</small>' +
        '<div class="pair">' +
        btn('back', '취소', 'soft') +
        btn('forecastInstall', '예측 모델 적용', 'primary') +
        '</div>',
    );
  }
  function commit(reset, refresh) {
    if (!reset && (!pending || modal !== 'forecastImport')) return;
    try {
      if (reset) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(pending));
    } catch {
      return tip('저장할 수 없어 이전 예측 모델을 유지합니다.');
    }
    pending = null;
    restore();
    refresh();
    closeSheet();
    render();
    tip(reset ? '내장 예측 모델로 복원했습니다.' : '예측 모델을 적용했습니다.');
  }
  function summary() {
    const model = window.TURN_FORECAST;
    return model
      ? '<div class="sp-fit"><div class="row"><b>상대 행동 예측</b>' +
          badge(
            external
              ? model.profile === 'device_replay'
                ? '실전 학습'
                : model.profile.startsWith('device_')
                  ? '기기 학습'
                  : '가져온 모델'
              : '내장',
            'violet',
          ) +
          '</div><p>' +
          (model.profile === 'device_replay' ? '실전 복기' : h(model.profile)) +
          (model.profile.startsWith('device_') ? ' · 기준 모델' : '') +
          ' · ' +
          model.samples.toLocaleString('ko-KR') +
          '개 관측</p>' +
          '<small>대전 분석 → 상대 파티 · 설정에서 추천 반영을 선택하세요.</small>' +
          (warning ? '<p class="warn">' + h(warning) + '</p>' : '') +
          (external || warning ? btn('forecastRestore', '내장 예측 모델로 복원', 'plain wide') : '') +
          '</div>'
      : '';
  }
  return { builtin, parse, summary, commit, preview, restore, key };
})();
