// Regression test for the paired six-species preview vs no-preview experiment.
// Run from the project root with: node anticipation/check-partial.cjs
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

global.window = global;
for (const name of ['data', 'engine.bundle', 'prior', 'coach', 'forecast-data', 'forecast']) {
  const source = path.join(__dirname, '../web', name + '.js');
  vm.runInThisContext(fs.readFileSync(source, 'utf8'), { filename: name + '.js' });
}
BattleEngine.setData(CHAMPIONS_DATA);

const teams = require('../selfplay/teams.json');
const F = TurnForecast;
const numbers = new Set(teams.flatMap((t) => t.sets.map((s) => F.num(s.species))));
const assumed = (species) => Coach.opponent({ species, hpPercent: 100 }).foe.moves;

// Beat Up can depend on the exact composition of the bench, beyond the presence
// of a live reserve. A new roster or prior introducing this move needs a review.
for (const s of CHAMPIONS_DATA.species) {
  if (numbers.has(s.num)) assert(!assumed(s.name).includes('Beat Up'), s.name);
}

const used = new Set();
function visit(node) {
  if (!Array.isArray(node)) return;
  used.add(node[0]);
  visit(node[2]);
  visit(node[3]);
}
for (const net of Object.values(TURN_FORECAST.partial)) net.trees.forEach(visit);
for (const column of [1, 2, 3, 4]) assert(!used.has(column));

let cases = 0;
for (const opponent of teams.filter((t) => t.id.startsWith('H'))) {
  const preview = opponent.sets.map((s) => s.species);
  for (const species of preview) {
    // These attacks can change the assumed move ranking when the presence of
    // an unrevealed reserve is incorrectly interpreted as an empty bench.
    const relevant = (name) => F.pivot.has(name) || name === 'Explosion' || name === 'Beat Up';
    if (!assumed(species).some(relevant)) continue;
    for (const ours of teams.filter((t) => t.id.startsWith('C'))) {
      const team = ours.sets.slice(0, 3).map((p) => ({ ...p, selected: true, hpPercent: 100 }));
      const context = {
        team,
        active: 0,
        foe: { species, hpPercent: 100 },
        field: {},
        seen: {},
        preview,
      };
      const base = Coach.rank(context);
      const full = F.extract(base, context);
      const partial = F.extract(base, { ...context, preview: [] });
      const label = [ours.id, opponent.id, species].join(' ');
      assert(full.complete && !partial.complete, label);
      const retain = (x) => x.filter((_, i) => i === 0 || i >= 5);
      assert.deepEqual(retain(partial.x), retain(full.x), label);
      assert.equal(
        F.probabilities(partial, TURN_FORECAST).p,
        F.predict(TURN_FORECAST.partial.switch, full.x),
        label,
      );
      cases++;
    }
  }
}
assert(cases > 0);
console.log('Partial preview feature and probability parity:', cases, 'matchups');
