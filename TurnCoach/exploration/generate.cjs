'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const assert = require('node:assert/strict');
const { TeamValidator } = require(
  process.env.PS_ROOT ? path.resolve(process.env.PS_ROOT) : 'pokemon-showdown',
);
const checker = TeamValidator.get('gen9championsbssregmd');
const app = vm.createContext({});
app.window = app;
for (const name of ['data.js', 'prior.js', 'engine.bundle.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', name), 'utf8'), app);
const D = app.CHAMPIONS_DATA,
  B = app.BattleEngine,
  P = app.TURN_PRIOR;
B.setData(D);
const index = (arr) => Object.fromEntries(arr.map((x) => [x.name, x]));
const S = index(D.species),
  I = index(D.items),
  M = index(D.moves),
  N = index(D.natures);
const old = require('../selfplay/teams.json'),
  known = old.flatMap((t) => t.sets);
const mega = (s) => I[s.item]?.megaStone?.[s.species];
const species = (s) => S[s.species];
const nums = (t) =>
  t.sets
    .map((s) => species(s).num)
    .sort((a, b) => a - b)
    .join('/');
const seen = new Set(old.map(nums));
const league = process.argv.includes('--league');
if (league) for(const t of [...require('./train.json'), ...require('./evaluation.json')]) seen.add(nums(t));
let seed = league ? 161225 : 122501;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const boosting = (s) => s.moves.some((m) => ['Swords Dance', 'Dragon Dance'].includes(m));
const has = (s, t) => species(s).types.includes(t);
const fast = (s) => species(s).baseStats.spe >= 98;
const attacks = (s, c) => s.moves.some((m) => M[m].category === c);
const physGround = (s) =>
  has(s, 'Ground') && s.moves.some((m) => M[m].category === 'Physical' && M[m].type === 'Ground');
const fly = (s) =>
  ['Fighting', 'Grass', 'Bug'].some((t) => has(s, t)) &&
  !['Electric', 'Rock', 'Steel'].some((t) => has(s, t));
const rock = (s) =>
  ['Fire', 'Ice', 'Flying', 'Bug'].some((t) => has(s, t)) &&
  !['Fighting', 'Ground', 'Steel'].some((t) => has(s, t));
const avoided = new Set([
  'Sleep Talk',
  'Rest',
  'Baton Pass',
  'Sheer Cold',
  'Guillotine',
  'Fissure',
  'Horn Drill',
  'Counter',
  'Mirror Coat',
  'Endeavor',
  'Trick',
  'Switcheroo',
  'Last Resort',
  'Memento',
  'Final Gambit',
  'Explosion',
]);
function legal(s) {
  const r = B.validatePokemon(s);
  return r.valid && r.pointsTotal === 66 && !r.warnings.length && !r.unsupportedMechanics.length;
}
function candidate(x, p) {
  const available = p.moves
    .filter(([m]) => M[m] && x.moves.includes(m) && !avoided.has(m))
    .map(([m, w]) => [m, w * (0.7 + 0.6 * random())])
    .sort((a, b) => b[1] - a[1])
    .map((a) => a[0]);
  const damage = available.filter((m) => M[m].category !== 'Status');
  const stab = damage.find((m) => x.types.includes(M[m].type));
  if (!stab || damage.length < 2 || available.length < 4) return;
  const moves = [...new Set([stab, damage.find((m) => m !== stab), ...available])].slice(0, 4);
  const item = I[p.item]?.regulationEligible && !I[p.item].megaStone ? p.item : 'Sitrus Berry';
  const s = { species: x.name, moves, item, ability: p.ability, nature: p.nature, points: p.points };
  if (x.abilities.includes(s.ability) && N[s.nature] && legal(s)) return s;
}
const pool = [];
for (const x of D.species) {
  const p = P[x.name];
  if (
    !x.regulationEligible ||
    x.mega ||
    !p ||
    p.count < 20 ||
    ['Illusion', 'Imposter', 'Zero to Hero', 'Stance Change'].includes(p.ability)
  )
    continue;
  for (let n = 0; n < 3; n++) {
    const s = candidate(x, p);
    if (s) pool.push(s);
  }
}
pool.sort((a, b) => P[b.species].count - P[a.species].count);
const stones = known.filter(mega),
  dancers = known.filter(boosting);
function groups(i) {
  switch (i) {
    case 1:
      return [pool.filter((s) => s.species === 'Rotom-Wash')];
    case 2:
      return [pool.filter((s) => has(s, 'Fairy')), pool.filter((s) => has(s, 'Fairy'))];
    case 3:
    case 9:
      return [dancers];
    case 4:
      return [pool.filter((s) => has(s, 'Dragon') && fast(s))];
    case 5:
      return [pool.filter((s) => has(s, 'Water') && fast(s))];
    case 6:
    case 10:
      return [pool.filter((s) => s.species === 'Swampert')];
    case 7:
    case 12:
      return [pool.filter(physGround)];
    case 8:
      return [pool.filter((s) => fast(s) && fly(s)), pool.filter(fly)];
    case 11:
      return [pool.filter(rock), pool.filter(rock)];
    default:
      return [];
  }
}
const status = (s) => attacks(s, 'Status');
function equip(s, sets) {
  const choices = [
    s.item,
    ...(status(s) && species(s).baseStats.spe < 80
      ? ['Leftovers', 'Rocky Helmet', 'Sitrus Berry']
      : ['Life Orb', 'Focus Sash', 'Lum Berry', 'Expert Belt']),
    'Sitrus Berry',
    'Leftovers',
    'Rocky Helmet',
    'Lum Berry',
    'Expert Belt',
    'Focus Sash',
  ];
  const item = choices.find(
    (a) =>
      !sets.some((x) => x.item === a) &&
      (!status(s) || !(a.startsWith('Choice ') || a === 'Assault Vest')),
  );
  return { ...s, item };
}
function make(id, g) {
  const anchors = groups(g);
  for (const a of anchors) assert(a.length, 'empty group ' + g);
  for (let k = 0; k < 500; k++) {
    const sets = [],
      types = {};
    for (let i = 0; i < 6; i++) {
      const a =
        anchors[i] || (!sets.some(mega) && i === anchors.length && random() < 0.78 ? stones : pool);
      for (let j = 0; j < 50; j++) {
        const s = a[Math.floor(random() ** (a === pool ? 1.65 : 1) * a.length)];
        if (
          sets.some((p) => species(p).num === species(s).num) ||
          species(s).types.some((t) => types[t] >= 2)
        )
          continue;
        if (mega(s) && sets.some(mega)) continue;
        sets.push(equip(s, sets));
        for (const t of species(s).types) types[t] = (types[t] || 0) + 1;
        break;
      }
    }
    if (
      sets.length !== 6 ||
      !sets.some(fast) ||
      !sets.some(
        (s) => species(s).baseStats.hp + species(s).baseStats.def + species(s).baseStats.spd >= 270,
      )
    )
      continue;
    if (!['Physical', 'Special'].every((c) => sets.filter((s) => attacks(s, c)).length >= 2)) continue;
    if (
      sets.filter((s) => ['Drizzle', 'Drought', 'Sand Stream', 'Snow Warning'].includes(s.ability))
        .length > 1
    )
      continue;
    for (let n = 5; n > 0; n--) {
      const j = Math.floor(random() * (n + 1));
      [sets[n], sets[j]] = [sets[j], sets[n]];
    }
    const t = { id, sets };
    if (seen.has(nums(t)) || !sets.every(legal)) continue;
    const issues = checker.validateTeam(
      sets.map((s) => ({ name: s.species, ...s, moves: [...s.moves], level: 50, evs: { ...s.points } })),
    );
    if (issues?.length) continue;
    seen.add(nums(t));
    return t;
  }
  throw Error(id);
}
for (const [file, n, key] of league ? [['challengers', 96, 'V']] : [
  ['train', 240, 'T'],
  ['evaluation', 128, 'E'],
]) {
  const ts = Array.from({ length: n }, (_, i) =>
    make(key + String(i + 1).padStart(3, '0'), key === 'E' ? Math.floor(i / 8) + 1 : 0),
  );
  const data = JSON.stringify(ts) + '\n',
    dest = path.join(__dirname, file + '.json');
  if (process.argv.includes('--check')) assert(fs.readFileSync(dest, 'utf8') === data);
  else fs.writeFileSync(dest, data);
  console.log(file, ts.length, new Set(ts.flatMap((t) => t.sets.map((s) => species(s).num))).size);
}
