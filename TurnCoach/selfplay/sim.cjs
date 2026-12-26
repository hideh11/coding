'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const { Battle, Dex, toID } = require(process.env.PS_ROOT || 'pokemon-showdown');
const fmt = 'gen9championsbssregmd';
const teams = Object.fromEntries(require('./teams.json').map((t) => [t.id, t]));
const exact = !!process.env.FULL_CALC;
// Opt in without changing the historical training adapter.
const itemRules=process.env.TURNCOACH_ITEMS==='1';
const tracked = itemRules || process.env.TURNCOACH_TRACKING === '1';
global.window = global;
for (const n of ['data', 'engine.bundle', 'prior', 'coach', 'rl']) {
  let code = fs.readFileSync(path.join(__dirname, '../web/' + n + '.js'), 'utf8');
  if (!exact && n === 'engine.bundle') {
    // Skip display strings, repeated learnset checks and multi-turn KO descriptions.
    // Use the app's own damage distribution for the immediate KO calculation.
    const anchor = 'let B=[...Da(i).warnings,...Da(e).warnings,...p.notes]';
    if (code.split(anchor).length !== 2) throw Error('Unexpected calculator. Use FULL_CALC=1.');
    code = code.replace(
      anchor,
      '{const dist=l0(u.damage);return {min:d[0],max:d[1],minPercent:Math.floor(d[0]/S*1e3)/10,maxPercent:Math.floor(d[1]/S*1e3)/10,maxHP:S,currentHP:y,immediateKOChance:dist.reduce((m,z)=>m+(z.damage>=y?z.probability:0),0),move:{hits:u.move.hits,priority:u.move.priority}};}' +
        anchor,
    );
  }
  vm.runInThisContext(code, { filename: n + '.js' });
}
const B = BattleEngine,
  data = CHAMPIONS_DATA;
B.setData(data);
if(itemRules)require('../web/replacement.js');
const lookup = (list) => new Map(list.map((x) => [toID(x.name), x]));
const species = lookup(data.species),
  mons = lookup(data.moves),
  items = lookup(data.items),
  abilities = lookup(data.abilities);
function key(p) {
  return [
    p.species,
    p.ability,
    p.item,
    p.nature,
    p.points,
    p.hpPercent,
    p.currentHP,
    p.boosts,
    p.status,
    p.firstTurn,
  ];
}
function fkey(f, move) {
  return [
    f.weather,
    f.terrain,
    f.isTrickRoom,
    ...(tracked ? [f.isGravity, f.isMagicRoom] : []),
    f.attackerSide,
    f.defenderSide,
    move === 'Beat Up' ? f.beatUpParty : null,
  ];
}
if (!exact) {
  for (const [name, make] of Object.entries({
    calculate: (a, b, m, f) => [key(a), key(b), m, fkey(f, m)],
    battleSpeeds: (a, b, f) => [key(a), key(b), fkey(f)],
    priorityContext: (a, f) => [key(a), fkey(f)],
    validatePokemon: (p) => [key(p), p.moves],
  })) {
    let cache = new Map(),
      fn = B[name];
    B[name] = (...args) => {
      const k = JSON.stringify(make(...args));
      if (cache.has(k)) return cache.get(k);
      if (cache.size > 35000) cache.clear();
      const r = fn(...args);
      cache.set(k, r);
      return r;
    };
  }
}
function random(text) {
  let state = 2166136261;
  for (const c of text) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function toSet(s) {
  return {
    name: s.species,
    species: s.species,
    level: 50,
    item: s.item,
    ability: s.ability,
    nature: s.nature,
    moves: s.moves.slice(),
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...s.points },
  };
}
function preview(team, opp, rng, flavor) {
  if (['123', '213', '312'].includes(flavor)) return flavor;
  // Only species on the opposing preview are visible.
  if (flavor === 'core') return '123';
  const foe = opp.sets.map((p) => species.get(toID(p.species)));
  const val = team.sets.map((s, i) => {
    const me = species.get(toID(s.species));
    const attacks = s.moves.map((m) => mons.get(toID(m))).filter((m) => m.category !== 'Status');
    const values = foe.map((f) => {
      const best = Math.max(
        0,
        ...attacks.map(
          (m) =>
            Math.min(1.35, (m.basePower || 75) / 90) *
            (me.types.includes(m.type) ? 1.3 : 1) *
            Math.min(2, B.effectiveness(m.type, f.types)),
        ),
      );
      const risk = Math.max(...f.types.map((t) => Math.min(2, B.effectiveness(t, me.types))));
      return best - 0.72 * risk;
    });
    return {
      i,
      values,
      tempo: me.baseStats.spe / 190 + (s.item === 'Focus Sash' || s.item === 'Choice Scarf' ? 0.22 : 0),
      bonus: i < 3 ? 0.22 : 0,
    };
  });
  let best = -Infinity,
    selection;
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 5; j++)
      for (let k = j + 1; k < 6; k++) {
        const trio = [val[i], val[j], val[k]];
        let v = trio.reduce((t, c) => t + c.bonus, 0);
        for (let h = 0; h < 6; h++) {
          const vs = trio.map((c) => c.values[h]);
          v += (Math.max(...vs) + vs.reduce((a, b) => a + b, 0) * 0.25) / 6;
        }
        v += (rng() - 0.5) * (flavor === 'wide' ? 1.6 : 0.74);
        if (v > best) {
          best = v;
          selection = trio;
        }
      }
  const ranked = selection
    .map((c) => ({
      idx: c.i + 1,
      score: c.values.reduce((a, b) => a + b, 0) / 6 + c.tempo + (c.i === 0 ? 0.32 : 0) + rng() * 0.68,
    }))
    .sort((a, b) => b.score - a.score);
  return [
    ranked[0].idx,
    ...ranked
      .slice(1)
      .map((x) => x.idx)
      .sort(),
  ].join('');
}
const sideData = (s) => ({
  isTailwind: !!s.tailwind,
  isSR: !!s.stealthrock,
  isReflect: !!s.reflect,
  isLightScreen: !!s.lightscreen,
  spikes: s.spikes?.layers || 0,
  isAuroraVeil: !!s.auroraveil,
  ...(tracked ? { toxicSpikes: s.toxicspikes?.layers || 0, isStickyWeb: !!s.stickyweb } : {}),
});
const weather = { sunnyday: 'Sun', raindance: 'Rain', snow: 'Snow', sandstorm: 'Sand' };
if (tracked) weather.snowscape = 'Snow';
const terrain = {
  grassyterrain: 'Grassy',
  electricterrain: 'Electric',
  mistyterrain: 'Misty',
  psychicterrain: 'Psychic',
};
function mon(p, own) {
  const s = species.get(p.species.id) || species.get(toID(p.set.species));
  const pct = p.hp > 0 ? Math.max(1, Math.round((100 * p.hp) / p.maxhp)) : 0;
  const boosts = {};
  for (const k of ['atk', 'def', 'spa', 'spd', 'spe']) if (p.boosts[k]) boosts[k] = p.boosts[k];
  if (tracked) {
    for (const k of ['accuracy', 'evasion']) if (p.boosts[k]) boosts[k] = p.boosts[k];
  }
  const base = { species: s.name, hpPercent: pct, boosts, status: p.status === 'fnt' ? '' : p.status };
  if (!own) return { ...base, moves: [], ability: '', item: '' };
  const ab = abilities.get(p.ability)?.name;
  return {
    ...base,
    selected: true,
    moves: p.set.moves.map((m) => mons.get(toID(m))?.name || m),
    ability: ab && s.abilities.includes(ab) ? ab : s.abilities[0],
    nature: p.set.nature,
    item: items.get(p.item)?.name || '',
    points: p.set.evs,
    firstTurn: p.activeMoveActions === 0,
    taunted: !!p.volatiles.taunt,
    ...(itemRules ? {
       choiceMove: p.getItem().isChoice ? mons.get(p.volatiles.choicelock?.move)?.name || '' : '',
       itemConsumed: !p.item && !!p.set.item,
       abilityState: p.volatiles.gastroacid ? 'suppressed' : '',
    }:{}),
  };
}
function observation(side) {
  const b = side.battle,
    f = b.field;
  const team = side.pokemon.map((p) => mon(p, true));
  const a = side.activeRequest.active?.[0];
  if (a) {
    team[0].trapped = !!a.trapped;
    const ids = new Set(a.moves.filter((m) => !m.disabled && m.pp !== 0).map((m) => m.id));
    team[0].disabledMoves = team[0].moves.filter((m) => !ids.has(toID(m)));
  }
  return {
    team,
    active: 0,
    foe: mon(side.foe.active[0], false),
    field: {
      weather: weather[f.weather] || '',
      terrain: terrain[f.terrain] || '',
      isTrickRoom: !!f.pseudoWeather.trickroom,
      ...(tracked ? { isMagicRoom: !!f.pseudoWeather.magicroom, isGravity: !!f.pseudoWeather.gravity } : {}),
      attackerSide: sideData(side.sideConditions),
      defenderSide: sideData(side.foe.sideConditions),
    },
  };
}
const scoresCache = new Map();
function actions(side, control) {
  const ctx = control?.ctx || observation(side),
    switchOnly = side.requestState === 'switch',
    req = side.activeRequest.active?.[0];
  const k = JSON.stringify([ctx, switchOnly, req?.moves.map((m) => m.id)]);
  if (!exact && scoresCache.has(k)) return scoresCache.get(k);
  const ranked = control?.ranked || (itemRules ? Replacement.rank(ctx) : Coach.rank(ctx));
  const rows = [];
  for (const act of ranked.actions) {
    const sw = act.kind === 'switch';
    if (sw && (!side.pokemon[act.index]?.hp || req?.trapped)) continue;
    if (!sw && switchOnly) continue;
    const slot = sw
      ? act.index
      : req?.moves.findIndex((m) => m.id === toID(act.name) && !m.disabled && m.pp !== 0);
    if (slot === undefined || slot < 0) continue;
    // A simultaneous KO may lack a known matchup. Rank likely entries
    // but never train on features made up for an unknown next opponent.
    const x = act.features ? TurnRL.features(act, ctx) : null;
    if (ctx.team[0].choiceMove && !sw && !Coach.canUseMove(ctx.team[0],act.name,ctx.field)) throw Error('Choice violation');
    rows.push({ score: act.score, x, command: (sw ? 'switch ' : 'move ') + (slot + 1) });
  }
  if (scoresCache.size > 18000) scoresCache.clear();
  if (!exact) scoresCache.set(k, rows);
  return rows;
}
function choice(side, player, record, override) {
  if (!side.requestState) return;
  const control=typeof override==='object' && override ? override : null;
  const rows = actions(side,control),
    req = side.activeRequest.active?.[0];
  let best = -Infinity,
    chosen = null;
  for (const a of rows) {
    let score = a.score;
    if (!a.x){if(score>best){chosen=a;best=score}continue}
    if (player.model && player.strength > 0)
      score =
        Math.round(
          (score +
            Math.round(0.4 * player.strength * Math.tanh(TurnRL.score(player.model, a.x)) * 100) / 100) *
            100,
        ) / 100;
    if (player.style === 'rush') score += a.x[0] * 22 + a.x[4] * 9 - a.x[1] * 10;
    if (player.style === 'safe') score -= a.x[7] * 22;
    if (player.style === 'varied') score += player.rng() * 24;
    if (score > best) {
      chosen = a;
      best = score;
    }
  }
  if (player.eps && rows.length > 1 && player.rng() < player.eps) {
    const pool = rows.filter((a) => a.score >= rows[0].score - 55);
    const options = player.rng() < 0.2 ? rows : pool;
    chosen = options[Math.floor(player.rng() * options.length)];
  }
  if (override) chosen = rows.find((r) => r.command === (control?.override||override)) || chosen;
  let command = chosen?.command;
  if (command?.startsWith('move ') && req?.canMegaEvo) command += ' mega';
  if (!command || !side.choose(command)) {
    // Simultaneous fainting and unsupported situations can lack a visible opponent.
    player.fallback++;
    side.clearChoice();
    side.autoChoose();
    if (!side.isChoiceDone()) throw Error('Invalid default action');
    return;
  }
  if (record && chosen.x) {
    const me=control?.ctx?.team[0];
    const tags= itemRules ? {item:me?.item || '', lock:!!(me?.choiceMove && Coach.itemActive(me,control.ctx.field)), forced:!!chosen.x[12]}:{};
    player.history.push({ x: chosen.x, options: rows.map((a) => a.x), ...tags });
  }
}
function simulate(config) {
  const {
    t,
    o,
    seed,
    side = 1,
    style = 'base',
    record = false,
    model = null,
    strength = 0,
    eps = 0,
    previewMode = 'match',
    otherMode = 'match',
  } = config;
  const ours = teams[t],
    opp = teams[o],
    salt = [t, o, seed].join('-');
  const pr = random(salt + 'field');
  const b = new Battle({
    formatid: fmt,
    seed: Array.from({ length: 4 }, () => Math.floor(pr() * 65536)),
    send: () => {},
  });
  const pp = (team, other, tag, mode, myStyle, model, strength) => ({
    // An explicit three-slot order is used for matched lineup experiments.
    pick: typeof mode === 'string' && /^[1-6]{3}$/.test(mode) && new Set(mode).size === 3
      ? mode : preview(team, other, random(salt + tag), mode),
    opts: { name: tag, team: team.sets.map(toSet) },
    rng: random(salt + 'choice' + tag),
    model,
    strength,
    style: myStyle,
    eps,
    history: [],
    fallback: 0,
  });
  const a = pp(ours, opp, 'A', previewMode, 'base', model, strength),
    z = pp(opp, ours, 'B', otherMode, style, record ? model : null, record ? strength : 0);
  const players = side === 1 ? [a, z] : [z, a];
  b.setPlayer('p1', players[0].opts);
  b.setPlayer('p2', players[1].opts);
  if (b.requestState !== 'teampreview' || b.p1.activeRequest.maxChosenTeamSize !== 3)
    throw Error('Expected BSS preview');
  b.makeChoices(...players.map((p) => 'team ' + p.pick));
  let steps = 0;
  while (!b.ended && b.turn <= 60 && steps++ < 140) {
    const controls = config.observer?.start(b.sides);
    for (let i = 0; i < 2; i++) choice(b.sides[i], players[i], record, controls?.[i]);
    if (!b.allChoicesDone()) throw Error('choice incomplete');
    config.observer?.labels(b.sides);
    b.commitChoices();
  }
  const cap = Number(!b.ended);
  const outcome = b.winner === 'A' ? 'W' : b.winner === 'B' ? 'L' : 'D';
  const out = {
    pick: a.pick,
    opick: z.pick,
    outcome,
    turns: b.turn,
    cap,
    fallback: a.fallback + z.fallback,
  };
  if (record) {
    out.sides = [a, z].map((p, i) => ({
      reward: (outcome === 'W' ? 1 : outcome === 'L' ? -1 : 0) * (i ? -1 : 1),
      history: p.history,
      fallback: p.fallback,
    }));
  }
  if (config.trace) out.trace = b.log.filter((x) => /^\|(turn|move|switch|faint|win|-mega)\|/.test(x));
  b.destroy();
  return out;
}
module.exports = { simulate, teams, preview, random, toSet, fmt, observation, actions, mon };
if (require.main === module) {
  const n = +(process.argv[2] || 10),
    start = Date.now();
  let total = 0,
    f = 0;
  for (let i = 0; i < n; i++) {
    let r = simulate({ t: 'C01', o: 'C0' + (2 + (i % 4)), seed: i, eps: 0.18, record: true, trace: !i });
    if (!i) console.log(r.trace);
    f += r.fallback;
    total += r.turns;
  }
  console.log({ n, ms: Date.now() - start, total, f, mem: Math.round(process.memoryUsage().rss / 1e6) });
}
