/* Only numeric policies are loaded. The simulator owns all action generation. */
(function (g) {
  'use strict';
  const names = Object.freeze([
    'attack',
    'switch',
    'status',
    'impact',
    'ko',
    'priority',
    'miss',
    'risk',
    'hp',
    'activeHp',
    'foeHp',
    'alive',
    'forced',
    'trickRoom',
    'activeStatus',
    'foeStatus',
  ]);
  const width = names.length;
  const approved = new WeakSet();
  const limit = 256 * 1024;
  const invalidText =
    /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ud800-\udfff\ufeff]/u;

  function requireValue(ok, message) {
    if (!ok) throw new Error(message);
  }

  // JSON.parse checks syntax first. Scan the original object keys separately:
  // a reviver cannot see keys overwritten by duplicates, including escaped keys.
  function checkKeys(text, maxDepth = 4) {
    const stack = [];
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '{' || c === '[') {
        requireValue(stack.length < maxDepth, '정책 파일의 중첩 단계가 너무 깊습니다.');
        stack.push(c === '{' ? new Set() : null);
      } else if (c === '}' || c === ']') {
        stack.pop();
      } else if (c === '"') {
        const start = i;
        for (i++; text[i] !== '"'; i++) {
          if (text[i] === '\\') i++;
        }
        let next = i + 1;
        while (next < text.length && /[ \t\n\r]/.test(text[next])) next++;
        if (text[next] === ':') {
          const key = JSON.parse(text.slice(start, i + 1));
          const keys = stack[stack.length - 1];
          requireValue(!keys.has(key), '정책 파일의 같은 객체 안에 중복된 항목이 있습니다.');
          keys.add(key);
        }
      }
    }
  }

  function parse(text) {
    requireValue(typeof text === 'string', '정책 파일을 UTF-8 문자열로 읽어 주세요.');
    let bytes = 0;
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      requireValue(bytes <= limit, '정책 파일은 UTF-8 기준 256 KiB까지 허용됩니다.');
    }
    let obj;
    try {
      obj = JSON.parse(text);
    } catch (_) {
      throw new Error('정책 파일의 JSON 문법이 올바르지 않습니다.');
    }
    checkKeys(text);
    return validate(obj);
  }

  // Validate the same structure when restoring a policy from application state.
  // Inspect data properties before reading them. Do not accept getters or holes.
  function valueAt(obj, key) {
    const desc = Object.getOwnPropertyDescriptor(obj, key);
    requireValue(
      desc && desc.enumerable && Object.prototype.hasOwnProperty.call(desc, 'value'),
      '필수 항목이 누락되었거나 잘못된 속성이 있습니다.',
    );
    return desc.value;
  }
  function record(obj, keys) {
    requireValue(obj && typeof obj === 'object' && !Array.isArray(obj), '정책에 필요한 객체가 없습니다.');
    const proto = Object.getPrototypeOf(obj);
    requireValue(
      proto === null || Object.getPrototypeOf(proto) === null,
      '기본 JSON 객체만 사용할 수 있습니다.',
    );
    requireValue(
      Reflect.ownKeys(obj).length === keys.length,
      '정책에 알 수 없는 항목이 있거나 필수 항목이 없습니다.',
    );
    for (const key of keys) valueAt(obj, key);
  }
  function list(arr, count, transform) {
    requireValue(
      Array.isArray(arr) && arr.length === count && Reflect.ownKeys(arr).length === count + 1,
      '입력 특성 또는 가중치 배열의 크기가 맞지 않습니다.',
    );
    const copy = [];
    for (let i = 0; i < count; i++) copy.push(transform(valueAt(arr, i), i));
    return copy;
  }
  function coefficient(v) {
    requireValue(
      Number.isFinite(v) && Math.abs(v) <= 16,
      '가중치와 편향은 −16~16 범위의 유한한 수여야 합니다.',
    );
    return v;
  }
  function vector(arr, count) {
    return Object.freeze(list(arr, count, coefficient));
  }
  function label(s) {
    requireValue(
      typeof s === 'string' && s.trim() && Array.from(s).length <= 60 && !invalidText.test(s),
      '모델 이름과 학습 방법은 제어 문자가 없는 1~60자여야 합니다.',
    );
    return s;
  }
  function readNetwork(net) {
    requireValue(net && typeof net === 'object', '모델 구조가 필요합니다.');
    const type = valueAt(net, 'type');
    if (type === 'linear') {
      record(net, ['type', 'weights', 'bias']);
      return Object.freeze({ type, weights: vector(net.weights, width), bias: coefficient(net.bias) });
    }
    requireValue(type === 'mlp-tanh', '선형 또는 단일 은닉층 tanh 모델만 지원합니다.');
    record(net, ['type', 'hiddenWeights', 'hiddenBias', 'weights', 'bias']);
    const size = Array.isArray(net.hiddenWeights) ? net.hiddenWeights.length : 0;
    requireValue(size >= 1 && size <= 64, '은닉층의 크기는 1~64여야 합니다.');
    return Object.freeze({
      type,
      hiddenWeights: Object.freeze(list(net.hiddenWeights, size, (row) => vector(row, width))),
      hiddenBias: vector(net.hiddenBias, size),
      weights: vector(net.weights, size),
      bias: coefficient(net.bias),
    });
  }
  function validate(obj) {
    if (approved.has(obj)) return obj;
    record(obj, ['format', 'version', 'regulation', 'features', 'name', 'training', 'network']);
    requireValue(
      obj.format === 'turncoach.policy' && obj.version === 1,
      '턴코치 정책 파일 버전 1이 필요합니다.',
    );
    requireValue(obj.regulation === 'M-D', 'M-D 레귤레이션 모델이 필요합니다.');
    list(obj.features, width, (name, i) => {
      requireValue(name === names[i], '모델 입력 특성의 이름과 순서를 확인하세요.');
    });
    const t = obj.training;
    record(t, ['algorithm', 'samples', 'demo']);
    requireValue(
      Number.isInteger(t.samples) && t.samples >= 1 && t.samples <= 1e9,
      '학습 표본 수는 1~10억 사이의 정수여야 합니다.',
    );
    requireValue(typeof t.demo === 'boolean', '시연용 모델 여부를 참 또는 거짓으로 지정하세요.');
    const result = Object.freeze({
      format: obj.format,
      version: 1,
      regulation: obj.regulation,
      features: names,
      name: label(obj.name),
      training: Object.freeze({ algorithm: label(t.algorithm), samples: t.samples, demo: t.demo }),
      network: readNetwork(obj.network),
    });
    approved.add(result);
    return result;
  }

  function unit(v) {
    requireValue(
      Number.isFinite(v) && v >= 0 && v <= 1,
      '모델 입력값은 0~1 범위의 유한한 수여야 합니다.',
    );
    return v;
  }
  const fainted = (p) => !!p.fainted || p.hpPercent === 0 || p.currentHP === 0;
  function features(action, ctx) {
    const team = ctx?.team;
    const active = team?.[ctx?.active ?? 0];
    const foe = ctx?.foe;
    requireValue(Array.isArray(team) && active && foe, '출전 중인 포켓몬과 상대 정보가 필요합니다.');
    const x = list(action?.features, 9, unit);
    const alive = team.filter(
      (p) => p && p.selected === true && !fainted(p) && (p.hpPercent > 0 || p.currentHP > 0),
    ).length;
    function hp(p) {
      if (fainted(p)) return 0;
      requireValue(Number.isFinite(p.hpPercent), '현재 HP 비율을 확인해 주세요.');
      return unit(p.hpPercent / 100);
    }
    return x.concat(
      hp(active),
      hp(foe),
      unit(alive / 3),
      Number(fainted(active)),
      Number(!!ctx.field?.isTrickRoom),
      Number(!!active.status),
      Number(!!foe.status),
    );
  }
  function affine(w, x, bias) {
    let sum = bias;
    for (let i = 0; i < w.length; i++) sum += w[i] * x[i];
    return sum;
  }
  function score(policy, x) {
    const net = validate(policy).network;
    const input = list(x, width, unit);
    const hidden =
      net.type === 'linear'
        ? input
        : net.hiddenWeights.map((row, i) => Math.tanh(affine(row, input, net.hiddenBias[i])));
    return affine(net.weights, hidden, net.bias);
  }
  function copy(value) {
    if (Array.isArray(value)) return value.map(copy);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copy(v)]));
    return value;
  }
  const round = (value) => Math.round(value * 100) / 100 || 0;
  function apply(ranked, ctx, policy = null, strength = 100) {
    requireValue(
      Number.isFinite(strength) && strength >= 0 && strength <= 100,
      '모델 반영 강도는 0~100 사이의 숫자여야 합니다.',
    );
    requireValue(Array.isArray(ranked?.actions), '비교할 행동 목록이 필요합니다.');
    const model = policy === null ? null : validate(policy);
    const result = copy(ranked);
    const rows = result.actions.map((action, order) => {
      const x = features(action, ctx);
      const q = model === null ? null : score(model, x);
      const rlDelta = q === null ? 0 : round(((40 * strength) / 100) * Math.tanh(q));
      const localScore = action.score;
      requireValue(Number.isFinite(localScore), '기본 추천 점수가 올바르지 않습니다.');
      Object.assign(action, {
        rlFeatures: x,
        localScore,
        q,
        rlDelta,
        score: round(localScore + rlDelta),
      });
      return { action, order };
    });
    rows.sort((a, b) => b.action.score - a.action.score || a.order - b.order);
    result.actions = rows.map((row) => row.action);
    return result;
  }
  g.TurnRL = Object.freeze({ features, validate, parse, score, apply, names, checkKeys });
})(window);
