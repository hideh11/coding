'use strict';
// Node.js 18+. Load the five local browser bundles once per process.
//   node rl/features.cjs rl/context-example.json
//   const {candidates} = require('./rl/features.cjs');
//   const rows = candidates(ctx);  // [{kind, index, name, x}], in app order
// For a transition, save the selected row's x and the next state's rows.map(r=>r.x).
// Use next: [] only at the end of the episode.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { types } = require('node:util');
const runtime = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
runtime.window = runtime;
for (const file of ['data.js', 'engine.bundle.js', 'prior.js', 'coach.js', 'rl.js']) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'web', file), 'utf8');
  vm.runInContext(code, runtime, { filename: file });
}

// Copy JSON values only. Never interpolate a simulator value into JavaScript
// or invoke getters, custom serializers or callbacks supplied by the caller.
function dataOnly(value, depth = 0) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value))
    return value;
  if (depth > 24 || typeof value !== 'object' || types.isProxy(value))
    throw new TypeError('JSON 데이터만 입력할 수 있습니다.');
  const array = Array.isArray(value),
    proto = Object.getPrototypeOf(value);
  if (array ? proto !== Array.prototype : proto !== null && proto !== Object.prototype)
    throw new TypeError('JSON 객체와 배열을 사용하세요.');
  const out = array ? [] : {};
  for (const key of Reflect.ownKeys(value)) {
    if (array && key === 'length') continue;
    const d = Object.getOwnPropertyDescriptor(value, key);
    if (
      typeof key !== 'string' ||
      !d.enumerable ||
      !Object.hasOwn(d, 'value') ||
      ['constructor', 'prototype', '__proto__'].includes(key) ||
      (array && String(out.length) !== key)
    )
      throw new TypeError('허용되지 않는 JSON 속성입니다.');
    out[key] = dataOnly(d.value, depth + 1);
  }
  if (array && out.length !== value.length) throw new TypeError('누락된 배열 항목이 있습니다.');
  return out;
}
function candidates(input) {
  const ctx = dataOnly(input);
  if (
    !Array.isArray(ctx?.team) ||
    !Number.isInteger(ctx.active ?? 0) ||
    !ctx.team[ctx.active ?? 0] ||
    !ctx.foe ||
    typeof ctx.foe !== 'object'
  )
    throw new TypeError('team, active, foe 설정을 확인하세요.');
  const ranked = runtime.Coach.rank(ctx);
  return Array.from(ranked.actions, (a) => ({
    kind: a.kind,
    index: a.index,
    name: a.name,
    x: Array.from(runtime.TurnRL.features(a, ctx)),
  }));
}
module.exports = { candidates };
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error('사용법 · node rl/features.cjs rl/context-example.json');
    const text = fs.readFileSync(process.argv[2], 'utf8');
    process.stdout.write(JSON.stringify(candidates(JSON.parse(text)), null, 2) + '\n');
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'JSON 문법을 확인하세요.' : error.message);
    process.exitCode = 1;
  }
}
