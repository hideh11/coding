'use strict';
// Numerical checks for the live opponent estimator. All rows are synthetic.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
global.window = global;
for (const name of ['data','engine.bundle','prior','coach','opponent-fit']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web', name+'.js'),'utf8'),{filename:name+'.js'});
}
const B = BattleEngine, C = Coach;
B.setData(CHAMPIONS_DATA);
const me = { species:'Garchomp', nature:'Jolly', ability:'Rough Skin', item:'none',
  points:{hp:2,atk:32,spe:32}, hpPercent:100 };
const raw = { species:'Gyarados', hpPercent:100 };
const foe = { ...raw, ability:'Moxie', nature:'Adamant', points:{atk:32,spe:32,hp:2}, item:'Choice Scarf' };
const order = { kind:'order', me, foe:raw, field:{}, first:'foe', ownMove:'Dragon Claw', foeMove:'Waterfall' };
const outgoing = { kind:'damage', me, foe:raw, field:{}, side:'own', move:'Dragon Claw', before:100, after:48 };
const incoming = { kind:'damage', me, foe:raw, field:{}, side:'foe', move:'Waterfall', beforeHP:185, afterHP:101 };
function run(rows, known = raw) {
  const source = JSON.stringify([rows,known]);
  const r = OpponentFit.solve(known, {}, {}, rows);
  assert.equal(JSON.stringify([rows,known]),source);
  assert.equal(r.used+r.ignored,rows.length);
  assert.ok(r.tested >= r.matched && r.matched >= r.candidates.length);
  assert.ok(r.candidates.length<=5 && r.extremes.length<=12);
  for (const x of [...r.candidates, ...r.extremes]) {
    assert.ok(B.validatePokemon(C.effective({...known,...x})).valid);
    assert.deepEqual(Object.keys(x.points),['hp','atk','def','spa','spd','spe']);
    assert.ok(r.items.includes(x.item) && r.natures.includes(x.nature));
    if (known.item) assert.equal(x.item,known.item);
    if (known.nature) assert.equal(x.nature,known.nature);
    if (known.points) for (const [k,v] of Object.entries(known.points)) assert.equal(x.points[k],v);
  }
  if (r.best) assert.deepEqual(r.candidates[0],r.best);
  return r;
}
assert.equal(run([]).best,null);
const scarf = run([order]);
assert.deepEqual(scarf.items,['Choice Scarf']);
assert.equal(scarf.best.item,'Choice Scarf');
assert.deepEqual(scarf.stats,['spe']);
// A 13-point Scarf Gyarados already moves first. Rounding Speed up to 16
// and funding it out of HP used to drop the usage spread's 31 HP to 15.
assert.equal(scarf.best.points.spe,13);
for (const k of ['hp','def','spd'])
  assert.equal(scarf.best.points[k],TURN_PRIOR.Gyarados.points[k]);
// More Speed without an item requires a +Speed nature here. Of the
// equivalent natures, preserve the prior's defences and -SpA modifier.
const fast = run([{...order,me:{...me,nature:'Serious',points:{spe:22}}}],{...raw,item:'none'});
assert.equal(fast.best.nature,'Jolly');
// Receiving a powerful attack tests the foe's Attack. Spending its spare
// Speed on Attack fits this hit without changing any defensive point.
const bird = {species:'Staraptor',item:'none',ability:'Intimidate',nature:'Jolly',hpPercent:100};
const braver = run([{...incoming,foe:bird,move:'Brave Bird',afterHP:65}],bird);
assert.equal(braver.best.points.atk,32);
assert.equal(braver.best.points.hp,TURN_PRIOR.Staraptor.points.hp);
assert.deepEqual(braver.stats,['atk']);
const all = run([outgoing, incoming, order]);
assert.equal(all.used,3);
assert.ok(all.best);
assert.deepEqual(all.items,['Choice Scarf']);
assert.equal(all.conflicts,0);
for (const c of [all.best,...all.extremes]) {
  const p = {...raw,...c,ability:'Intimidate'};
  const speed = B.battleSpeeds(C.effective(me),p);
  assert.ok(speed.defender>=speed.attacker);
  assert.ok(B.calculate(p,C.effective(me),'Waterfall').rolls.includes(84));
  const r = B.calculate(C.effective(me),p,'Dragon Claw');
  assert.ok(r.rolls.some(d => Math.abs(100*d/r.maxHP-52)<=2));
}
const band = {...incoming,afterHP:49};
const high = run([band]);
assert.deepEqual(high.items,['Choice Band']);
assert.deepEqual(high.ranges.atk,[32,32]);
assert.ok(high.natures.every(n => CHAMPIONS_DATA.natures.find(t=>t.name===n).plus==='atk'));
const conflict = run([band,order]);
assert.ok(conflict.conflicts && !conflict.best && !conflict.matched);
// The same high damage is possible without a band at +1. Do not
// retroactively apply a current boost to an earlier observation.
const boosted = run([{...band,foe:{...raw,boosts:{atk:1}}}],{...raw,item:'none'});
assert.ok(boosted.best);
assert.equal(run([band],{...raw,item:'none',boosts:{atk:1}}).best,null);
const special = {...me,nature:'Modest',points:{hp:2,spa:32,spe:32}};
const meteor = {...outgoing,me:special,move:'Draco Meteor',after:79};
const vest = run([meteor]);
assert.deepEqual(vest.items,['Assault Vest']);
assert.deepEqual(vest.stats,['hp','spd']);
assert.ok(vest.ranges.spd[0]>=16);
assert.equal(run([meteor],{...raw,observedMoves:['Protect']}).best,null);
assert.equal(run([order],{...raw,choiceHint:null}).best,null);
assert.ok(run([{...order,field:{isTrickRoom:true}}],{...raw,item:'none'}).best);
assert.ok(run([{...order,field:{defenderSide:{isTailwind:true}}}],{...raw,item:'none'}).best);
assert.equal(run([{...order,field:{isMagicRoom:true}}]).best,null);
assert.equal(run([order],{...raw,item:'Quick Claw'}).used,0);
const tied = { ...order,me:foe,foe,ownMove:'Waterfall' };
assert.ok(run([tied,{...tied,first:'own'}],foe).best);
// Neutral Garchomp with five speed points and neutral Gyarados
// with 26 both have 127 Speed. A coarse grid alone misses this tie.
const offGrid = { ...order, me:{...me, nature:'Serious', points:{spe:5}} };
const equal = run([offGrid,{...offGrid,first:'own'}],{...raw,item:'none',nature:'Serious'});
assert.deepEqual(equal.ranges.spe,[26,26]);
// The tie also has to work with a change in bulk. Testing 26 Speed only
// against the old defence yielded no matching spread for a 50% hit.
const tieRows = [offGrid,{...offGrid,first:'own'},{...outgoing,after:50}];
const tiedFoe = {...raw,item:'none',nature:'Serious'};
const joint = run(tieRows,tiedFoe);
assert.deepEqual(joint.ranges.spe,[26,26]);
assert.ok(joint.best.points.def < TURN_PRIOR.Gyarados.points.def);
assert.deepEqual(run([...tieRows].reverse(),tiedFoe).best,joint.best);
for (const c of [joint.best,...joint.extremes]) {
  const hit = B.calculate(C.effective(me),C.effective({...tiedFoe,...c,ability:'Intimidate'}),'Dragon Claw');
  assert.ok(hit.rolls.some(d=>Math.abs(100*d/hit.maxHP-50)<=2));
}
assert.equal(run(tieRows,{...tiedFoe,evs:TURN_PRIOR.Gyarados.points}).best,null);
// A lower speed cap or a weak hit does not establish that the remaining
// points went into HP and defence. The old fit turned HP 2 into 32 here.
const shark = {species:'Garchomp', nature:'Jolly', ability:'Rough Skin', item:'none', hpPercent:100};
const speedCap = {...order, me:{...me,points:{spe:8}}, foe:shark, foeMove:'Dragon Claw', first:'own'};
const slower = run([speedCap],shark);
assert.ok(slower.best.points.spe <= 8);
const weakHit = {...incoming, foe:shark, move:'Earthquake', beforeHP:185, afterHP:110};
const weaker = run([weakHit],shark);
assert.equal(weaker.best.points.atk,0);
for (const measured of [slower,weaker,run([speedCap,weakHit],shark)]) {
  assert.ok(measured.best);
  for (const k of ['hp','def','spd']) {
    const v = TURN_PRIOR.Garchomp.points[k];
    assert.deepEqual(measured.ranges[k],[v,v]);
  }
}
const scizor = {species:'Scizor',ability:'Technician',nature:'Adamant',points:{hp:32,atk:32,spd:2},hpPercent:100};
const punch = estimate => B.calculate(scizor,C.effective({...shark,...estimate,hpPercent:31}),'Bullet Punch');
assert.equal(punch(slower.best).immediateKOChance,1);
const bulky = {...shark,points:{hp:32,atk:32,def:2}};
const confirmed = run([speedCap],bulky);
assert.ok(punch(confirmed.best).immediateKOChance < 1);
assert.equal(confirmed.best.points.hp,32);
// One ordinary low roll does not outweigh the prior. Keep compatible bulky
// alternatives, and use roll frequencies when the same defence is tested
// more than once. Dropping one observation must restore the single-hit fit.
const dragon = {species:'Dragonite',ability:'Inner Focus',nature:'Adamant',item:'none',hpPercent:100};
const slide = {...outgoing,foe:dragon,move:'Rock Slide',after:46};
const normal = B.calculate(C.effective(me),C.effective({...dragon,points:TURN_PRIOR.Dragonite.points}),'Rock Slide');
assert.equal(Math.round(normal.min*100/normal.maxHP),54);
const initial = run([slide],dragon);
assert.deepEqual(initial.best.points,TURN_PRIOR.Dragonite.points);
assert.ok(initial.ranges.def[1] > 0);
const unrelated = {...order,foe:dragon,foeMove:'Dragon Claw',first:'own'};
assert.deepEqual(run([slide,unrelated],dragon).best,initial.best);
const repeated = run([slide,{...slide,before:84,after:30}],dragon);
assert.ok(repeated.best.points.def > 0 || repeated.best.points.hp > initial.best.points.hp);
assert.deepEqual(run([slide],dragon).best,initial.best);
const tank = run([{...slide,after:64}],dragon);
assert.ok(tank.best.points.hp >= 16 && tank.best.points.def >= 16);
// An exact HP reading above the default max HP requires a legal lower
// bound on HP investment. It does not justify assuming 32 HP points.
const exactSlide = {...slide,beforeHP:183,afterHP:93};
const higherHP = run([exactSlide],dragon);
assert.equal(higherHP.best.points.hp,17);
assert.equal(run([exactSlide],{...dragon,points:TURN_PRIOR.Dragonite.points}).best,null);
// An exact 168 HP can be a full bar or 168/169. These require different
// damage distributions, even with identical defence and nature.
const scale = {...dragon,ability:'Multiscale'};
for (const [beforeHP,damage,hp] of [[166,72,0],[168,72,2],[168,144,3],[197,144,32]]) {
  const observed = {...outgoing,foe:scale,beforeHP,afterHP:beforeHP-damage};
  const result = run([observed],scale);
  assert.equal(result.best.points.hp,hp);
  for (const c of [result.best,...result.extremes]) {
    const target = C.effective({...scale,...c,currentHP:beforeHP});
    const hit = B.calculate(C.effective(me),target,observed.move);
    assert.ok(hit.maxHP>=beforeHP && hit.rolls.includes(damage));
  }
}
const glide = {...order,me:{species:'Rillaboom',nature:'Adamant',hpPercent:100},
  ownMove:'Grassy Glide',field:{terrain:'Grassy'}};
const ignored = [
  glide, {...order,ownMove:'Protect'}, {...order,first:'ally'}, {...order,foeMove:'Avalanche'},
  {...order,foe:{...raw,species:'Gyarados-Mega'}}, {...incoming,afterHP:0}, {...incoming,afterHP:186},
  {...incoming,critical:true}, {...incoming,indirect:true}, {...incoming,hits:2}, {...outgoing,after:0},
  {...outgoing,move:'Scale Shot'}, {...outgoing,move:'Protect'}, {...outgoing,move:'unknown'},
  {...outgoing,after:101}, {...incoming,move:'Dragon Claw'}, null, {}
];
assert.equal(run(ignored).used,0);
assert.equal(run([...ignored,order]).used,1);
// Exact current HP requires an actual damage roll, not just its two bounds.
const fixed = {...foe,item:'Choice Band'};
const roll = B.calculate(fixed,C.effective(me),'Waterfall');
for (const hit of new Set(roll.rolls)) {
  const r = run([{...incoming,foe:fixed,beforeHP:roll.maxHP,afterHP:roll.maxHP-hit}],fixed);
  assert.ok(r.best && r.matched===1);
}
const hole = Array.from({length:roll.max-roll.min},(_,i)=>i+roll.min).find(d=>!roll.rolls.includes(d));
assert.ok(hole);
assert.equal(run([{...incoming,foe:fixed,afterHP:185-hole}],fixed).best,null);
// A mutable manual observation must invalidate its earlier cached evidence.
const revised = {...incoming};
assert.notEqual(run([revised]).best.item,'Choice Band');
revised.afterHP=49;
assert.equal(run([revised]).best.item,'Choice Band');
revised.field={attackerSide:{isReflect:true}};
assert.equal(run([revised]).best,null);
const screen = {attackerSide:{isReflect:true}};
const blocked = B.calculate(fixed,C.effective(me),'Waterfall',{defenderSide:{isReflect:true}});
assert.ok(run([{...incoming,foe:fixed,field:screen,afterHP:185-blocked.min}],fixed).best);
assert.equal(run([{...incoming,foe:fixed,field:screen,afterHP:185-roll.max}],fixed).best,null);
const z = {species:'Garchomp-Mega-Z',hpPercent:100};
const matchZ = run([{...order,foe:z,foeMove:'Draco Meteor'}],z);
assert.ok(matchZ.best && matchZ.items.length===1 && matchZ.best.item==='Garchompite Z');
assert.equal(run([{...order,foe:z,foeMove:'Draco Meteor'}],{...z,item:'Choice Scarf'}).best,null);
assert.equal(run([order],{...raw,points:{spe:33}}).best,null);
console.log('Opponent fit passed: damage rolls, single and repeated hits, priority KO, observed stages, screens, speed ties, order, items and fixed forms.');
