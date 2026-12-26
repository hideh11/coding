'use strict';
// Build disjoint six-species lineups from the 262-team kit, not copies of the old recommendation list.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { TeamValidator } = require(process.env.PS_ROOT || 'pokemon-showdown');
const checker = TeamValidator.get('gen9championsbssregmd');
global.window = global;
require('../web/data.js');
require('node:vm').runInThisContext(fs.readFileSync(path.join(__dirname, '../web/engine.bundle.js'), 'utf8'));
const D = CHAMPIONS_DATA,
  B = BattleEngine;
B.setData(D);
const index = (arr) => Object.fromEntries(arr.map((s) => [s.name, s]));
const S = index(D.species),
  I = index(D.items),
  M = index(D.moves);
const origin = [...require('../selfplay/teams.json'), ...require('./train.json')];
const signature = (sets) =>
  sets
    .map((p) => S[p.species].num)
    .sort((a, b) => a - b)
    .join('/');
const seen = new Set(
  [...origin, ...require('./evaluation.json'), ...require('./challengers.json')].map((t) =>
    signature(t.sets),
  ),
);
const avoid = new Set([
  'Rest',
  'Follow Me',
  'Helping Hand',
  'Rage Powder',
  'After You',
  'Instruct',
  'Decorate',
  'Revival Blessing',
  'Soak',
  'Minimize',
  'Octolock',
  'Double Team',
  'Trick Room',
  'Power Trick',
  'Perish Song',
  'Substitute',
  'Ally Switch',
  'Healing Wish',
  'Clangorous Soul',
  'Fake Tears',
  'Life Dew',
  'Beat Up',
]);
const kit = origin
  .flatMap((t) => t.sets)
  .filter((p) => {
    const s = S[p.species],
      b = s.baseStats;
    if (Object.values(b).reduce((v, k) => v + k) < 450 || p.moves.some((m) => avoid.has(m))) return false;
    if (
      [
        'Light Clay',
        'Damp Rock',
        'Heat Rock',
        'Smooth Rock',
        'Grassy Seed',
        'Red Card',
        'Chesto Berry',
      ].includes(p.item)
    )
      return false;
    if (['Truant', 'Klutz', 'Defeatist', 'Emergency Exit', 'Unburden'].includes(p.ability)) return false;
    return p.moves.some((m) => M[m].category !== 'Status' && s.types.includes(M[m].type));
  });
let seed = 261226;
const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
const pick = (pool) => pool[Math.floor(rand() * pool.length)];
const mega = (p) => !!I[p.item].megaStone;
const counts = (p, k) => p.moves.filter((m) => M[m].category === k).length;
const main = (p) => (counts(p, 'Physical') > counts(p, 'Special') ? 'Physical' : 'Special');
const boost = (p) => (main(p) === 'Physical' ? 'Choice Band' : 'Choice Specs');
const attack = (p) =>
  !counts(p, 'Status') &&
  !mega(p) &&
  !p.moves.some((m) => ['Fake Out', 'First Impression', 'Rapid Spin'].includes(m)) &&
  counts(p, main(p)) >= 3 &&
  !['Light Ball', 'Thick Club', 'Leek', 'White Herb', 'Normal Gem'].includes(p.item);
const sub = kit.filter((p) => !mega(p) && !p.item.startsWith('Choice'));
const stones = kit.filter(mega),
  hitters = kit.filter(attack);
const types = (p) => S[p.species].types,
  stats = (p) => S[p.species].baseStats;
function assemble(id, i) {
  for (let tries = 0; tries < 1000; tries++) {
    const sets = [],
      used = new Map();
    const special = ['Choice Band', 'Choice Specs', 'Choice Scarf', 'Assault Vest'][i % 4];
    const first = pick(
      hitters.filter((p) =>
        special.startsWith('Choice ') && special !== 'Choice Scarf'
          ? boost(p) === special
          : special === 'Choice Scarf'
            ? stats(p).spe >= 78
            : stats(p).hp >= 80,
      ),
    );
    for (let idx = 0; idx < 6; idx++) {
      for (let j = 0; j < 48; j++) {
        const p = idx === 0 ? { ...first, item: special } : pick(idx === 1 ? stones : sub);
        if (
          sets.some((a) => S[a.species].num === S[p.species].num || a.item === p.item) ||
          types(p).some((t) => used.get(t) >= 2)
        )
          continue;
        if (p.moves.includes('Aurora Veil') && p.ability !== 'Snow Warning') continue;
        sets.push(p);
        for (const t of types(p)) used.set(t, (used.get(t) || 0) + 1);
        break;
      }
    }
    if (sets.length !== 6 || seen.has(signature(sets))) continue;
    if (
      !sets.some((p) => stats(p).spe >= 100) ||
      !sets.some((p) => stats(p).hp + stats(p).def + stats(p).spd >= 270)
    )
      continue;
    if (['Physical', 'Special'].some((k) => sets.filter((p) => counts(p, k) >= 2).length < 2)) continue;
    if (
      sets.filter((p) => ['Snow Warning', 'Drizzle', 'Drought', 'Sand Stream'].includes(p.ability)).length > 1
    )
      continue;
    if (
      !sets.every((p) => {
        const r = B.validatePokemon(p);
        return r.valid && r.pointsTotal === 66 && !r.unsupportedMechanics.length && !r.warnings.length;
      })
    )
      continue;
    if (
      checker.validateTeam(
        sets.map((p) => ({ name: p.species, ...p, moves: [...p.moves], level: 50, evs: { ...p.points } })),
      )?.length
    )
      continue;
    for (let k = 5; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      [sets[k], sets[j]] = [sets[j], sets[k]];
    }
    seen.add(signature(sets));
    return { id, sets };
  }
  throw Error(id);
}
const build = (k, n) => Array.from({ length: n }, (_, i) => assemble(k + String(i + 1).padStart(3, '0'), i));
const candidates = build('N', 120),
  opponents = build('R', 48);
// This set has no attacking Grass move. Keep the draw and species pool fixed while
// applying the correction without changing any other occurrence of the source set.
const corrected = candidates.find((t) => t.id === 'N029').sets;
const rose = corrected.find((p) => p.species === 'Roserade');
assert.equal(rose.item, 'Miracle Seed');
assert(!rose.moves.some((m) => M[m].type === 'Grass' && M[m].category !== 'Status'));
const update = { ...rose, item: 'Leftovers' };
corrected[corrected.indexOf(rose)] = update;
const check = B.validatePokemon(update);
assert(check.valid && check.pointsTotal === 66 && !check.unsupportedMechanics.length && !check.warnings.length);
assert.equal(new Set(corrected.map((p) => p.item)).size, 6);
assert(!checker.validateTeam(
  corrected.map((p) => ({ name: p.species, ...p, moves: [...p.moves], level: 50, evs: { ...p.points } })),
)?.length);
const target = path.join(__dirname, 'refresh-pool.json');
const out = JSON.stringify({ candidates, opponents }) + '\n';
if (process.argv.includes('--check')) assert.equal(fs.readFileSync(target, 'utf8'), out);
else fs.writeFileSync(target, out);
for (const group of [candidates, opponents])
  console.log(
    group.length,
    'teams',
    new Set(group.flatMap((t) => t.sets.map((p) => S[p.species].num))).size,
    'species',
  );
