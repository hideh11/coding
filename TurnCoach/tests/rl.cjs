'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

global.window = global;
for (const name of ['data.js', 'engine.bundle.js', 'prior.js', 'coach.js', 'rl.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'web', name), 'utf8'), { filename: name });
}
const { names, validate, parse, features, score, apply } = TurnRL;
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'rl', 'policy.schema.json'), 'utf8'));
const seq = [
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
];
const zeros = (n) => Array(n).fill(0);
function base() {
  return {
    format: 'turncoach.policy',
    version: 1,
    regulation: 'M-D',
    features: [...seq],
    name: '검증용 선형 모델',
    training: { algorithm: '테스트', samples: 1, demo: true },
    network: { type: 'linear', weights: zeros(16), bias: 0 },
  };
}
function mlp(count = 2) {
  return {
    ...base(),
    network: {
      type: 'mlp-tanh',
      hiddenWeights: Array.from({ length: count }, () => zeros(16)),
      hiddenBias: zeros(count),
      weights: zeros(count),
      bias: 0,
    },
  };
}
const original = JSON.stringify(base());
const act = (index, score, switchIn = false) => ({
  index,
  kind: switchIn ? 'switch' : 'move',
  name: switchIn ? 'Corviknight' : 'Earthquake',
  title: switchIn ? '교체 · 아머까오' : '지진',
  reason: '설명',
  detail: '상세',
  score,
  features: [+!switchIn, +switchIn, 0, 0.8, 0.3, 0, 0, 0.7, 0.4],
});
const mon = (species, moves, hpPercent, extra = {}) => ({
  species,
  moves,
  hpPercent,
  selected: true,
  ability: CHAMPIONS_DATA.species.find((x) => x.name === species).abilities[0],
  nature: 'Serious',
  points: {},
  item: '',
  ...extra,
});
const ctx = {
  active: 1,
  team: [
    mon('Pikachu', ['Thunderbolt'], 97, { selected: false }),
    mon('Garchomp', ['Earthquake', 'Dragon Claw', 'Fire Blast', 'Swords Dance'], 40, { status: 'par' }),
    mon('Mamoswine', ['Earthquake', 'Ice Shard'], 0),
    mon('Corviknight', ['Brave Bird', 'Roost'], 100),
  ],
  foe: mon('Lucario', ['Close Combat', 'Bullet Punch'], 61, { item: 'none' }),
  field: { isTrickRoom: true },
};
const ranked = {
  actions: [act(0, 6), act(3, -2, true)],
  threat: '상대 공격',
  speed: { attacker: 91, defender: 127 },
};
const testFeature = features(ranked.actions[0], ctx);
let count = 0,
  denied = 0;
function test(description, fn) {
  try {
    fn();
    count++;
  } catch (error) {
    console.error('FAILED:', description);
    throw error;
  }
}
function fails(fn) {
  assert.throws(fn, (e) => e instanceof Error && /[가-힣]/.test(e.message));
  denied++;
}
function invalid(change, make = base) {
  const obj = make();
  change(obj);
  fails(() => validate(obj));
}
const read = (policy) => parse(JSON.stringify(policy));
test('public feature contract, schema and normalization', () => {
  assert.deepEqual(names, seq);
  assert.deepEqual(schema.properties.features.const, seq);
  assert.deepEqual(read(base()), base());
  assert.deepEqual(validate(mlp()), mlp());
  assert.equal(schema.$defs.mlp.oneOf.length, 64);
  for (let n = 1; n <= 64; n++) {
    const shape = schema.$defs.mlp.oneOf[n - 1].properties;
    for (const k of ['hiddenWeights', 'hiddenBias', 'weights'])
      assert.deepEqual(shape[k], { minItems: n, maxItems: n });
    assert.deepEqual(read(mlp(n)), mlp(n));
  }
});
test('minimum and maximum scalar values', () => {
  const obj = mlp(64);
  obj.training = { algorithm: '한'.repeat(60), samples: 1e9, demo: false };
  obj.name = '😀'.repeat(60);
  obj.network.weights.fill(16);
  obj.network.hiddenWeights.forEach((row) => row.fill(-16));
  obj.network.hiddenBias.fill(16);
  obj.network.bias = -16;
  const result = read(obj);
  assert.deepEqual(result, obj);
  assert(Number.isFinite(score(result, testFeature)));
  assert.equal(score(result, testFeature), -1040);
});
test('UTF-8 input boundary including Hangul and emoji', () => {
  const obj = base();
  obj.name = '한글😀';
  const text = JSON.stringify(obj),
    max = 256 * 1024;
  const input = text + ' '.repeat(max - Buffer.byteLength(text));
  assert.equal(Buffer.byteLength(input), max);
  assert.deepEqual(parse(input), obj);
  fails(() => parse(input + ' '));
  fails(() => parse('가'.repeat(90000)));
});
test('malformed JSON, depth and duplicate keys (including escaped equivalent names)', () => {
  for (const x of [
    null,
    {},
    [original],
    1,
    '',
    'true',
    '[]',
    'null',
    original + '{}',
    original.replace('0,', 'NaN,'),
    original.replace('"bias":0', '"bias":9e9999'),
    '['.repeat(9500) + '0' + ']'.repeat(9500),
    original.replace('{', '{"name":"먼저",'),
    original.replace('{', '{"na\\u006de":"먼저",'),
    original.replace('"samples":1', '"samples":2,"samples" \n :1'),
    original.replace('"bias":0', '"bi\\u0061s":3,"bias":0'),
    original.replace('"weights":', '"weights":[],"weights":'),
  ])
    fails(() => parse(x));
  const text = base();
  text.name = '이름 " \\ : { } [] , \\u0022';
  assert.deepEqual(read(text), text);
});
test('deny unfamiliar fields, inherited data, accessors and sparse vectors', () => {
  for (const path of [
    (p) => p,
    (p) => p.network,
    (p) => p.training,
    (p) => p.network.weights,
    (p) => p.features,
  ]) {
    for (const prop of ['extra', 'prototype', 'constructor', '__proto__', Symbol('extra')])
      invalid((p) => Object.defineProperty(path(p), prop, { value: 1, enumerable: true }));
  }
  for (const section of [(p) => p, (p) => p.training, (p) => p.network]) {
    for (const name of Object.keys(section(base()))) invalid((p) => delete section(p)[name]);
  }
  let invoked = false;
  invalid((p) =>
    Object.defineProperty(p.training, 'samples', {
      get() {
        invoked = true;
        return 1;
      },
    }),
  );
  invalid((p) =>
    Object.defineProperty(p.network.weights, '2', {
      get() {
        invoked = true;
        return 0;
      },
    }),
  );
  assert.equal(invoked, false);
  invalid((p) => {
    delete p.network.weights[1];
  });
  invalid((p) => Object.setPrototypeOf(p, { extra: 1 }));
  invalid((p) => {
    p.training = Object.create(p.training);
  });
  fails(() => parse(original.replace('{', '{"__proto__":{"polluted":1},')));
  assert.equal({}.polluted, undefined);
});
test('strict tags, ordered input names, sample bounds and label safety', () => {
  for (const [key, bad] of [
    ['format', 'turncoach'],
    ['version', 2],
    ['version', '1'],
    ['regulation', 'M-C'],
    ['features', {}],
    ['network', null],
  ])
    invalid((p) => (p[key] = bad));
  for (const label of [
    '',
    '   ',
    1,
    'a'.repeat(61),
    '\n',
    '이름\u0000',
    '\u0080',
    '\u202eX',
    '\ud800',
    '\udfff',
    '\ufeff라벨',
  ]) {
    invalid((p) => (p.name = label));
    invalid((p) => (p.training.algorithm = label));
  }
  for (const count of [-1, 0, 1.5, 1e9 + 1, '1', NaN, Infinity, true])
    invalid((p) => (p.training.samples = count));
  for (const demo of [1, null, 'false']) invalid((p) => (p.training.demo = demo));
  invalid((p) => p.features.reverse());
  invalid((p) => (p.features[1] = 'attack'));
  invalid((p) => p.features.push('extra'));
  invalid((p) => (p.network.type = 'script'));
});
test('invalid matrix shapes and non-finite or out-of-range numbers', () => {
  for (const v of [NaN, Infinity, -Infinity, -16.1, 16.000001, null, false, '1', {}, []]) {
    invalid((p) => (p.network.weights[15] = v));
    invalid((p) => (p.network.bias = v));
    invalid((p) => (p.network.hiddenBias[1] = v), mlp);
    invalid((p) => (p.network.hiddenWeights[1][3] = v), mlp);
    invalid((p) => (p.network.weights[0] = v), mlp);
  }
  for (const n of [0, 65]) fails(() => read(mlp(n)));
  invalid((p) => p.network.weights.pop());
  invalid((p) => p.network.weights.push(0));
  invalid((p) => (p.network.hiddenBias = [0]));
  invalid((p) => p.network.hiddenWeights[0].pop(), mlp);
  invalid((p) => p.network.hiddenWeights.push(zeros(16)), mlp);
  invalid((p) => p.network.hiddenBias.push(0), mlp);
  invalid((p) => p.network.weights.pop(), mlp);
  invalid((p) => delete p.network.hiddenBias, mlp);
  invalid((p) => (p.network.type = 'linear'), mlp);
});
test('normalized model isolated from original and nested modifications', () => {
  const source = mlp(),
    policy = validate(source);
  source.network.hiddenWeights[0][0] = NaN;
  source.training.samples = 0;
  source.name = '수정';
  assert.deepEqual(policy, mlp());
  assert(
    Object.isFrozen(names) &&
      Object.isFrozen(policy.training) &&
      Object.isFrozen(policy.network.hiddenWeights[0]),
  );
  assert.throws(() => (policy.network.weights[0] = 1), TypeError);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(policy))), policy);
});
test('linear and one-hidden-layer tanh reference calculations', () => {
  const p = base();
  p.network.weights[0] = 2;
  p.network.weights[3] = -4;
  p.network.bias = 0.25;
  assert(Math.abs(score(p, testFeature) - (2 - 4 * 0.8 + 0.25)) < 1e-12);
  const m = mlp();
  m.network.hiddenWeights[0][0] = 2;
  m.network.hiddenWeights[1][3] = -1;
  m.network.hiddenBias = [-0.5, 1];
  m.network.weights = [0.3, -2];
  m.network.bias = 0.25;
  const expected = 0.3 * Math.tanh(1.5) - 2 * Math.tanh(0.2) + 0.25;
  assert(Math.abs(score(read(m), testFeature) - expected) < 1e-12);
  for (const x of [[], zeros(17), null, zeros(16).fill(NaN), zeros(16).fill(2)]) fails(() => score(p, x));
});
test('exact 16 features and selected survival fraction', () => {
  assert.deepEqual(testFeature, [...ranked.actions[0].features, 0.4, 0.61, 2 / 3, 0, 1, 1, 0]);
  const dead = structuredClone(ctx);
  dead.team[1].hpPercent = 0;
  dead.foe.status = 'brn';
  dead.field.isTrickRoom = false;
  assert.deepEqual(features(ranked.actions[1], dead).slice(9), [0, 0.61, 1 / 3, 1, 0, 1, 1]);
  const bad = structuredClone(ctx);
  bad.foe.hpPercent = null;
  fails(() => features(ranked.actions[0], bad));
});
test('apply is immutable with or without policy and stable on equal scores', () => {
  const before = structuredClone(ranked),
    input = structuredClone(ctx);
  const out = apply(ranked, ctx, null);
  assert.deepEqual(
    out.actions.map((x) => x.q),
    [null, null],
  );
  assert.deepEqual(
    out.actions.map((x) => x.rlDelta),
    [0, 0],
  );
  assert.deepEqual(out.actions[0].rlFeatures, testFeature);
  out.actions[0].features[0] = 9;
  out.speed.attacker = 0;
  assert.deepEqual(ranked, before);
  assert.deepEqual(ctx, input);
  const tie = { actions: [act(9, 0), act(2, 0), act(7, 0)] };
  assert.deepEqual(
    apply(tie, ctx, base()).actions.map((x) => x.index),
    [9, 2, 7],
  );
  assert.deepEqual(apply({ actions: [], threat: '대기' }, {}, base()), { actions: [], threat: '대기' });
});
test('raw Q, saturated, fractional and zero strength', () => {
  const p = base();
  p.network.weights[1] = 16;
  p.network.weights[0] = -16;
  const scaled = apply(ranked, ctx, p, 25);
  assert.deepEqual(
    scaled.actions.map((x) => x.index),
    [3, 0],
  );
  assert.deepEqual(
    scaled.actions.map((x) => x.q),
    [16, -16],
  );
  assert.deepEqual(
    scaled.actions.map((x) => x.localScore),
    [-2, 6],
  );
  assert.deepEqual(
    scaled.actions.map((x) => x.rlDelta),
    [10, -10],
  );
  assert.deepEqual(
    scaled.actions.map((x) => x.score),
    [8, -4],
  );
  assert.deepEqual(
    apply(ranked, ctx, p, 0).actions.map((x) => x.score),
    [6, -2],
  );
  assert.deepEqual(
    apply(ranked, ctx, p, 100).actions.map((x) => x.rlDelta),
    [40, -40],
  );
  p.network.weights[1] = 0.27;
  assert.equal(
    apply(ranked, ctx, p, 31.75).actions[0].rlDelta,
    Math.round(12.7 * Math.tanh(0.27) * 100) / 100,
  );
  for (const strength of [-1, 101, '50', NaN, Infinity]) fails(() => apply(ranked, ctx, p, strength));
});
test('actual Coach.rank candidates, explanations, forced replacement and local feedback preserved', () => {
  const originalRank = Coach.rank(ctx),
    before = structuredClone(originalRank);
  assert(
    originalRank.actions.some((a) => a.kind === 'move') &&
      originalRank.actions.some((a) => a.kind === 'switch'),
  );
  const p = mlp();
  p.network.hiddenWeights[0][1] = 1;
  p.network.weights[0] = 16;
  const ranked = apply(originalRank, ctx, p, 60);
  assert.equal(ranked.threat, before.threat);
  assert.deepEqual(ranked.candidates, before.candidates);
  assert.deepEqual(originalRank, before);
  assert.equal(ranked.actions.length, before.actions.length);
  for (const row of ranked.actions) {
    const a = before.actions.find((x) => x.kind === row.kind && x.index === row.index);
    assert(a);
    assert.equal(row.name, a.name);
    assert.equal(row.localScore, a.score);
    assert.equal(row.reason, a.reason);
    assert.equal(row.detail, a.detail);
    assert.deepEqual(row.features, a.features);
    assert.equal(row.rlFeatures.length, 16);
    assert.equal(Coach.learn(null, row, true).count, 1);
    assert(!['Pikachu', 'Mamoswine'].includes(row.name));
    assert(Math.abs(row.rlDelta) <= 24);
  }
  const dead = structuredClone(ctx);
  dead.team[1].hpPercent = 0;
  const forced = apply(Coach.rank(dead), dead, p).actions;
  assert.deepEqual(
    forced.map((a) => a.name),
    ['Corviknight'],
  );
  assert.equal(forced[0].rlFeatures[12], 1);
});
console.log('TurnRL passed', count, 'scenario groups, including', denied, 'rejected inputs.');
