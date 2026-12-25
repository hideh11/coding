'use strict';
// Independent validation of the released files. Does not regenerate or write anything.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { TeamValidator } = require(
  process.env.PS_ROOT ? path.resolve(process.env.PS_ROOT) : 'pokemon-showdown',
);
const train = require('./train.json');
const evaluation = require('./evaluation.json');
const previous = require('../selfplay/teams.json');
const app = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
app.window = app;
for (const name of ['data', 'engine.bundle', 'prior', 'coach', 'rl']) {
  const file = path.join(__dirname, '..', 'web', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), app, { filename: name + '.js' });
}
const data = app.CHAMPIONS_DATA,
  engine = app.BattleEngine;
assert.equal(data.meta.regulation, 'M-D');
engine.setData(data);
const validator = TeamValidator.get('gen9championsbssregmd');
assert.equal(validator.format.id, 'gen9championsbssregmd');
const index = (arr) => new Map(arr.map((x) => [x.name, x]));
const species = index(data.species),
  items = index(data.items),
  moves = index(data.moves),
  natures = index(data.natures);
const stats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const national = (s) => species.get(s.species).num;
const signature = (t) =>
  t.sets
    .map(national)
    .sort((a, b) => a - b)
    .join('/');
const fingerprints = (ts) =>
  new Set(
    ts.flatMap((t) =>
      t.sets.map((s) =>
        JSON.stringify([
          s.species,
          s.item,
          s.ability,
          s.nature,
          ...s.moves.slice().sort(),
          ...stats.map((k) => s.points[k] || 0),
        ]),
      ),
    ),
  );
const overlap = (a, b) => [...a].filter((x) => b.has(x)).length;
const compositions = new Set(previous.map(signature));
const foe = {
  species: 'Milotic',
  ability: 'Marvel Scale',
  hpPercent: 100,
  moves: ['Surf', 'Ice Beam'],
};
let damages = 0,
  contexts = 0;
function checkCalc(s, label) {
  const v = engine.validatePokemon(s);
  assert(
    v.valid && v.warnings.length === 0 && v.unsupportedMechanics.length === 0,
    label + JSON.stringify(v),
  );
  assert.equal(v.pointsTotal, 66, label);
  for (const move of s.moves) {
    const d = engine.calculate(s, foe, move, {
      incomingDamage: 40,
      incomingCategory: 'Physical',
      beatUpParty: [s],
    });
    assert(Number.isFinite(d.min) && Number.isFinite(d.max) && d.min <= d.max, label + ' ' + move);
    damages++;
  }
}
function checkSet(s, label) {
  const base = species.get(s.species),
    item = items.get(s.item);
  assert(base?.regulationEligible && !base.mega, label);
  assert(base.abilities.includes(s.ability) && !['Illusion', 'Imposter'].includes(s.ability), label);
  assert(natures.has(s.nature) && item?.regulationEligible, label);
  assert(
    Object.entries(s.points).every(
      ([k, v]) => stats.includes(k) && Number.isInteger(v) && v >= 0 && v <= 32,
    ),
    label,
  );
  assert.equal(
    Object.values(s.points).reduce((a, b) => a + b, 0),
    66,
    label,
  );
  assert.equal(s.moves.length, 4, label);
  assert.equal(new Set(s.moves).size, 4, label);
  assert(
    s.moves.every((m) => moves.has(m) && base.moves.includes(m)),
    label,
  );
  const attacks = s.moves.filter((m) => moves.get(m).category !== 'Status');
  assert(attacks.length > 0, label);
  if (s.item === 'Assault Vest' || s.item.startsWith('Choice ')) assert.equal(attacks.length, 4, label);
  checkCalc(s, label);
  if (item.megaStone) {
    const form = species.get(item.megaStone[s.species]);
    assert(form?.mega && form.requiredItem === s.item, label);
    checkCalc({ ...s, species: form.name, ability: form.abilities[0] }, label + ' Mega');
  }
}
const has = (s, type) => species.get(s.species).types.includes(type);
const fast = (s) => species.get(s.species).baseStats.spe >= 98;
const weak = (s, type) => engine.effectiveness(type, species.get(s.species).types) > 1;
function condition(sets, g) {
  switch (g) {
    case 1:
      return sets.some((s) => s.species === 'Rotom-Wash');
    case 2:
      return sets.filter((s) => has(s, 'Fairy')).length >= 2;
    case 3:
    case 9:
      return sets.some((s) => s.moves.some((m) => ['Swords Dance', 'Dragon Dance'].includes(m)));
    case 4:
      return sets.some((s) => fast(s) && has(s, 'Dragon'));
    case 5:
      return sets.some((s) => fast(s) && has(s, 'Water'));
    case 6:
    case 10:
      return sets.some((s) => has(s, 'Water') && has(s, 'Ground'));
    case 7:
    case 12:
      return sets.some(
        (s) =>
          has(s, 'Ground') &&
          s.moves.some((m) => moves.get(m).category === 'Physical' && moves.get(m).type === 'Ground'),
      );
    case 8:
      return (
        sets.some((s) => fast(s) && weak(s, 'Flying')) &&
        sets.filter((s) => weak(s, 'Flying')).length >= 2
      );
    case 11:
      return sets.filter((s) => weak(s, 'Rock')).length >= 2;
    default:
      return true;
  }
}
function checkTeam({ id, sets }, g) {
  assert.equal(sets.length, 6, id);
  assert.equal(new Set(sets.map(national)).size, 6, id);
  assert.equal(new Set(sets.map((s) => s.item)).size, 6, id);
  assert(sets.filter((s) => items.get(s.item).megaStone).length <= 1, id);
  const sig = signature({ sets });
  assert(!compositions.has(sig), id + ' duplicate composition');
  compositions.add(sig);
  assert(condition(sets, g), id + ' scenario ' + g);
  assert(sets.some(fast), id);
  for (const cat of ['Physical', 'Special'])
    assert(sets.filter((s) => s.moves.some((m) => moves.get(m).category === cat)).length >= 2, id);
  for (const s of sets) checkSet(s, id + ' ' + s.species);
  const packed = sets.map((s) => ({
    name: s.species,
    species: s.species,
    item: s.item,
    ability: s.ability,
    nature: s.nature,
    level: 50,
    moves: [...s.moves],
    evs: { ...s.points },
  }));
  const issues = validator.validateTeam(packed);
  assert(!issues?.length, id + ' ' + JSON.stringify(issues));
  for (let active = 0; active < 6; active++) {
    const team = sets.map((s, i) => ({ ...s, hpPercent: 100, selected: (i - active + 6) % 6 < 3 }));
    const ctx = { team, active, foe, field: {} };
    const rank = app.Coach.rank(ctx);
    assert(
      rank.actions.some((a) => a.kind === 'move'),
      id + ' ' + active,
    );
    assert.equal(rank.actions.filter((a) => a.kind === 'switch').length, 2, id + ' ' + active);
    for (const a of rank.actions) {
      const features = app.TurnRL.features(a, ctx);
      assert(features.length === 16 && features.every((v) => v >= 0 && v <= 1), id + ' ' + active);
    }
    contexts++;
  }
}
function coverage(ts) {
  const sets = ts.flatMap((t) => t.sets);
  return {
    teams: ts.length,
    species: new Set(sets.map(national)).size,
    sets: sets.length,
    uniqueSets: fingerprints(ts).size,
    mega: sets.filter((s) => items.get(s.item).megaStone).length,
  };
}
for (const [ts, key, n] of [
  [train, 'T', 240],
  [evaluation, 'E', 128],
]) {
  assert.equal(ts.length, n);
  for (let i = 0; i < n; i++) {
    assert.equal(ts[i].id, key + String(i + 1).padStart(3, '0'));
    checkTeam(ts[i], key === 'E' ? Math.floor(i / 8) + 1 : 0);
  }
}
const tRoster = train.map((t) => new Set(t.sets.map(national)));
const maxOverlap = {};
for (const t of evaluation) {
  const e = new Set(t.sets.map(national));
  const k = Math.max(...tRoster.map((r) => overlap(r, e)));
  maxOverlap[k] = (maxOverlap[k] || 0) + 1;
}
console.log(
  JSON.stringify(
    {
      previous: coverage(previous),
      train: coverage(train),
      evaluation: coverage(evaluation),
      scenarios: coverage(evaluation.slice(0, 96)),
      general: coverage(evaluation.slice(96)),
      allGenerated: coverage([...train, ...evaluation]),
      sharedTrainEvaluationSets: overlap(fingerprints(train), fingerprints(evaluation)),
      maxTrainSpeciesOverlapByEvaluationTeam: maxOverlap,
      damages,
      contexts,
    },
    null,
    2,
  ),
);
