'use strict';
// PS_ROOT=/absolute/path/to/pokemon-showdown node selfplay/validate-teams.cjs
// Use the built Showdown checkout used for the simulation. No network requests.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { TeamValidator } = require(
  process.env.PS_ROOT ? path.resolve(process.env.PS_ROOT) : 'pokemon-showdown',
);
const teams = require('./teams.json');
const root = path.join(__dirname, '..', 'web');
const app = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
app.window = app;
for (const filename of ['data.js', 'engine.bundle.js', 'prior.js', 'coach.js', 'rl.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, filename), 'utf8'), app, { filename });
}
const data = app.CHAMPIONS_DATA,
  engine = app.BattleEngine;
assert.equal(data.meta.regulation, 'M-D');
engine.setData(data);
const index = (list) => new Map(list.map((row) => [row.name, row]));
const species = index(data.species),
  moves = index(data.moves),
  items = index(data.items),
  natures = index(data.natures);
const validator = TeamValidator.get('gen9championsbssregmd');
assert.equal(validator.format.id, 'gen9championsbssregmd');
const ids = new Set(),
  compositions = new Set(),
  partitions = { C: new Set(), H: new Set() };
const totals = { C: 0, H: 0, sets: 0, moves: 0, mega: 0, contexts: 0 };
const stats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const testFoe = {
  species: 'Garchomp',
  ability: 'Rough Skin',
  hpPercent: 100,
  moves: ['Earthquake', 'Dragon Claw'],
};
function validateMember(p, team, mode) {
  const label = team.id + ' ' + p.species + ' ' + mode;
  const check = engine.validatePokemon(p);
  assert(
    check.valid && !check.warnings.length && !check.unsupportedMechanics.length,
    label + ' ' + JSON.stringify(check),
  );
  assert.equal(check.pointsTotal, 66, label);
  for (const move of p.moves) {
    const r = engine.calculate(p, testFoe, move, {});
    assert(Number.isFinite(r.min) && Number.isFinite(r.max), label + ' ' + move);
  }
}
function fingerprint(s) {
  return JSON.stringify([
    s.species,
    s.item,
    s.ability,
    s.nature,
    ...[...s.moves].sort(),
    ...stats.map((k) => s.points[k] || 0),
  ]);
}
function validateTeam(t) {
  assert(/^[CH]\d{2}$/.test(t.id) && !ids.has(t.id), t.id);
  ids.add(t.id);
  assert.equal(t.sets.length, 6, t.id);
  assert(typeof t.title === 'string' && /[가-힣]/.test(t.title), t.id);
  const group = t.id[0];
  totals[group]++;
  const party = t.sets
    .map((p) => p.species)
    .sort()
    .join('|');
  assert(!compositions.has(party), t.id + ' repeats a roster');
  compositions.add(party);
  const national = new Set(),
    equipment = new Set();
  let stones = 0;
  for (const s of t.sets) {
    const label = t.id + ' ' + s.species;
    const sp = species.get(s.species),
      item = items.get(s.item);
    assert(sp?.regulationEligible && !sp.mega && !['Illusion', 'Imposter'].includes(s.ability), label);
    assert(!national.has(sp.num), label + ' repeats a species');
    national.add(sp.num);
    assert(sp.abilities.includes(s.ability) && natures.has(s.nature), label);
    assert(item?.regulationEligible && !equipment.has(s.item), label + ' ' + s.item);
    equipment.add(s.item);
    const entries = Object.entries(s.points);
    assert(
      entries.every(([k, x]) => stats.includes(k) && Number.isInteger(x) && x >= 0 && x <= 32),
      label,
    );
    assert.equal(
      entries.reduce((sum, [, x]) => sum + x, 0),
      66,
      label,
    );
    assert.equal(s.moves.length, 4, label);
    assert.equal(new Set(s.moves).size, 4, label);
    assert(
      s.moves.every((m) => moves.has(m) && sp.moves.includes(m)),
      label,
    );
    assert(
      s.moves.some((m) => moves.get(m).category !== 'Status'),
      label,
    );
    if (s.item === 'Assault Vest' || s.item.startsWith('Choice '))
      assert(
        s.moves.every((m) => moves.get(m).category !== 'Status'),
        label,
      );
    validateMember(s, t, 'base');
    if (item.megaStone) {
      stones++;
      const form = species.get(item.megaStone[s.species]);
      assert(form?.mega && form.requiredItem === s.item, label);
      validateMember({ ...s, species: form.name, ability: form.abilities[0] }, t, 'mega');
    }
    partitions[group].add(fingerprint(s));
    totals.sets++;
    totals.moves += s.moves.length;
  }
  assert(stones <= 1, t.id + ' has multiple Mega Stones');
  totals.mega += stones;
  // Showdown mutates input during canonicalization, so do not pass source records directly.
  const imported = t.sets.map((p) => ({
    name: p.species,
    species: p.species,
    item: p.item,
    ability: p.ability,
    nature: p.nature,
    level: 50,
    moves: [...p.moves],
    evs: { ...p.points },
  }));
  const issues = validator.validateTeam(imported);
  assert(!issues?.length, t.id + ' ' + JSON.stringify(issues));

  // Check all six members as leads. The first context uses the intended default trio.
  for (let active = 0; active < 6; active++) {
    const ctx = {
      team: t.sets.map((s, i) => ({ ...s, selected: (i + 6 - active) % 6 < 3, hpPercent: 100 })),
      active,
      foe: testFoe,
      field: {},
    };
    const rank = app.Coach.rank(ctx);
    assert(
      rank.actions.some((a) => a.kind === 'move'),
      t.id + ' lead ' + active + ' · ' + rank.threat,
    );
    assert.equal(rank.actions.filter((a) => a.kind === 'switch').length, 2, t.id + ' lead ' + active);
    for (const a of rank.actions) {
      const x = app.TurnRL.features(a, ctx);
      assert(x.length === 16 && x.every((v) => v >= 0 && v <= 1), t.id + ' lead ' + active);
    }
    totals.contexts++;
  }
}
for (const t of teams) validateTeam(t);
assert(totals.C >= 10 && totals.C <= 12 && totals.H >= 8, 'candidate / holdout count');
for (const signature of partitions.H)
  assert(!partitions.C.has(signature), 'a holdout set appears in candidates');
console.log(
  'Showdown M-D + TurnCoach OK',
  JSON.stringify({
    ...totals,
    uniqueCandidates: partitions.C.size,
    uniqueHoldouts: partitions.H.size,
    sharedSets: 0,
  }),
);
