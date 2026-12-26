'use strict';
// Simulate the worker API without network or localStorage.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const clone = (x) => JSON.parse(JSON.stringify(x));
function worker(entry) {
  const ctx = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
  vm.runInContext('self=window=globalThis;', ctx);
  ctx.importScripts = (...files) => {
    for (const file of files) {
      const src = fs.readFileSync(path.resolve(__dirname, '../web', file), 'utf8');
      vm.runInContext(src, ctx, { filename: file });
    }
  };
  ctx.postMessage = (value) => {
    ctx.received = clone(value);
  };
  ctx.close = () => {};
  ctx.importScripts(entry);
  ctx.request = (data) => {
    ctx.received = null;
    ctx.onmessage({ data: clone(data) });
    if (ctx.received?.type === 'error' || ctx.received?.error)
      throw Error(ctx.received.message || ctx.received.error);
    assert(ctx.received);
    return ctx.received.record || ctx.received;
  };
  return ctx;
}
const tracked = worker('device-worker.js');
const spec = {
  source: 'pool',
  total: 2,
  done: 0,
  seed: 1286,
  feedback: [],
  party: null,
  wide: false,
  stateAware: true,
};
const checkpoint = tracked.request({ type: 'init', spec, state: null, cal: null });
assert.equal(checkpoint.resume.stateAware, true);
assert.equal(checkpoint.resume.done, 1);
assert.equal(tracked.STATE_MODELS.forecast.width, 70);
assert.equal(tracked.TURN_FORECAST.width, 45);
assert.equal(tracked.StateFeatures.names.length, 25);
const continued = tracked.request({ type: 'step' });
assert.equal(continued.resume, null);
assert.equal(continued.report.games, 2);
assert.equal(continued.stateAware, true);
const resumed = worker('device-worker.js');
const complete = resumed.request({
  type: 'init',
  spec: checkpoint.resume,
  state: checkpoint.state,
  cal: checkpoint.calibration,
});
assert.deepEqual(complete, continued);
assert(complete.calibration.trainRows > 0);
assert(complete.policy);
const model = tracked.DeviceCalibration.model(tracked.STATE_MODELS.forecast, complete.calibration);
assert.equal(model.width, 70);
assert.match(model.profile, /^device_/);
const legacy = worker('device-worker.js');
const original = legacy.request({
  type: 'init',
  spec: { ...spec, stateAware: undefined },
  state: null,
  cal: null,
});
assert.equal(original.stateAware, false);
assert.notEqual(original.state.baseKey, checkpoint.state.baseKey);
assert.throws(() =>
  worker('device-worker.js').request({
    type: 'init',
    spec: { ...spec, stateAware: false },
    state: checkpoint.state,
    cal: checkpoint.calibration,
  }),
);

const mon = {
  species: { id: 'garchomp' },
  set: { species: 'Garchomp', moves: ['Earthquake'], evs: {}, item: 'Life Orb', nature: 'Adamant' },
  hp: 90,
  maxhp: 100,
  status: 'brn',
  boosts: { atk: +1, accuracy: -2, evasion: 1 },
  ability: 'roughskin',
  volatiles: {},
  item: 'lifeorb',
};
const side = {
  pokemon: [mon],
  battle: { field: { weather: 'snowscape', pseudoWeather: { gravity: {}, magicroom: {} } } },
  activeRequest: {},
  sideConditions: { toxicspikes: { layers: 2 }, stickyweb: {}, reflect: {} },
  foe: { active: [mon], sideConditions: { stealthrock: {}, spikes: { layers: 3 }, tailwind: {} } },
};
const obs = tracked.LocalPS.observation(side);
assert.equal(obs.field.weather, 'Snow');
assert.equal(obs.field.isMagicRoom, true);
assert.equal(obs.field.isGravity, true);
assert.equal(obs.field.attackerSide.toxicSpikes, 2);
assert.equal(obs.field.attackerSide.isStickyWeb, true);
assert.equal(obs.field.defenderSide.spikes, 3);
assert.deepEqual(clone(obs.foe.boosts), { atk: 1, accuracy: -2, evasion: 1 });
assert.equal(obs.foe.item, '');
assert.equal(obs.foe.ability, '');
const ctx = { ...obs, preview: [], seen: {} };
const f = tracked.TurnForecast.extract(tracked.Coach.rank(ctx), ctx);
assert.equal(f.x.length, 70);
assert.equal(f.x[45 + tracked.StateFeatures.names.indexOf('snow')], 1);
assert.equal(f.x[45 + tracked.StateFeatures.names.indexOf('myLifeOrb')], 0);
for (const net of [tracked.TURN_FORECAST, tracked.STATE_MODELS.forecast, model]) {
  const p = tracked.TurnForecast.probabilities(f, net);
  assert(Number.isFinite(p.p));
  assert(Math.abs(p.attack + p.p + p.pivot + p.status - 1) < 1e-8);
}
// Preview and fresh games must restore exchanged items and abilities.
const sets = clone(tracked.LocalPS.teams[0].sets).slice(0, 3);
const stale = sets.map((p) => ({
  ...p,
  ability: 'Unknown',
  baseAbility: p.ability,
  item: '',
  baseItem: p.item,
  abilityState: 'suppressed',
  itemState: 'used',
  fainted: true,
  currentHP: 0,
  hpPercent: 0,
  status: 'brn',
  boosts: { atk: -6 },
  selected: false,
}));
assert.deepEqual(clone(tracked.LocalPlay.checkParty(stale)), sets);
const trio = worker('trio-worker.js');
const preview = Array.from(tracked.LocalPS.teams[1].sets, (s) => s.species);
assert.deepEqual(trio.request({ team: sets, preview }), trio.request({ team: stale, preview }));
console.log(
  'Device state model, legacy isolation, continuation, 70 features, field adapter and preview reset passed.',
);
