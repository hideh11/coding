// Exercise the same board all the way from a cold start to observed bulk,
// a correction, and a fresh opponent. All HP data is synthetic.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
global.window = global;
for (const name of ['data','engine.bundle','prior','coach','opponent-fit','damage-check',
                    'order-check','battle-review','forecast']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../web',name+'.js'),'utf8'),{filename:name});
}
BattleEngine.setData(CHAMPIONS_DATA);
const before = JSON.stringify(TURN_PRIOR);
const entries = Object.entries(TURN_PRIOR);
assert.equal(entries.length,315);
for (const [species,profile] of entries) {
  // Explicitly lock the current form, including popular pre-evolutions.
  const {foe,spreadSource} = Coach.opponent({species,item:'none',hpPercent:100});
  assert.equal(foe.species,species);
  assert.deepEqual(foe.points,profile.points,species);
  assert.notEqual(foe.points,profile.points);
  assert.equal(foe.nature,profile.nature);
  assert.equal(spreadSource,'사용률 1위 배분');
  assert.equal(Object.keys(foe.points).length,6);
  assert(Object.values(foe.points).every(p=>Number.isInteger(p)&&p>=0&&p<=32));
  assert(Object.values(foe.points).reduce((a,b)=>a+b,0)<=66);
}
const mence = {species:'Salamence',hpPercent:100};
assert.deepEqual(Coach.opponent(mence).foe.points,TURN_PRIOR['Salamence-Mega'].points);
const confirmed = Coach.opponent({...mence,ability:'Intimidate'}).foe;
assert.equal(confirmed.species,'Salamence');
assert.deepEqual(confirmed.points,TURN_PRIOR.Salamence.points);
assert.equal(confirmed.nature,TURN_PRIOR.Salamence.nature);
assert.deepEqual(Coach.topSpread('Aegislash-Blade'),TURN_PRIOR['Aegislash-Shield']);
const noData = Coach.opponent({species:'Flygon',item:'none',hpPercent:100});
assert.match(noData.spreadSource,/통계 없음/);
assert.deepEqual(noData.foe.points,{});
const me = {species:'Garchomp',ability:'Rough Skin',item:'none',nature:'Jolly',
  points:{hp:2,atk:32,spe:32},hpPercent:100};
const raw = {species:'Gyarados',hpPercent:100};
const damage = {kind:'damage',foe:raw,me,move:'Dragon Claw',field:{},side:'own',before:100,after:48};
const order = {kind:'order',foe:raw,me,field:{},first:'foe',ownMove:'Dragon Claw',foeMove:'Waterfall'};
const mon = (species,moves,extra={}) => ({
  species,moves,selected:true,nature:'Serious',item:'none',hpPercent:100,points:{},
  ability:CHAMPIONS_DATA.species.find(x=>x.name===species).abilities[0],...extra,
});
const team = [mon('Dragonite',['Extreme Speed','Ice Spinner'],{ability:'Multiscale',hpPercent:20,
  points:{atk:32,spe:32}}), mon('Snorlax',['Body Slam']), mon('Gengar',['Shadow Ball'])];
function decide(rows, extra={}) {
  const foe = {...raw,hpPercent:33,boosts:{spe:1},...extra};
  const result = OpponentFit.solve(foe,{}, {},rows);
  if (result.best) foe.liveFit = {...result,species:raw.species,samples:result.extremes};
  const ctx = {team,active:0,foe,field:{}};
  const data = JSON.stringify(ctx);
  const ranked = Coach.rank(ctx);
  const hit = DamageCheck.assess(ctx,ranked).get(ranked.actions.find(a=>a.name==='Extreme Speed'));
  const top = BattleReview.refine(ctx,ranked).actions[0];
  assert.equal(JSON.stringify(ctx),data);
  const {opponent:p,spreadSource} = ranked;
  const r = BattleEngine.calculate(Coach.effective(team[0]),Coach.effective(p),'Extreme Speed',{});
  assert.equal(hit.rawLow,r.minPercent);
  assert.equal(hit.rawHigh,r.maxPercent);
  assert.equal(hit.koBase,r.immediateKOChance);
  assert.equal(hit.koFloor,hit.koCeiling);
  assert.equal(hit.koFloor,hit.koBase);
  return {top,hit,p,spreadSource,result};
}
const initial = decide([]);
assert.deepEqual(initial.p.points,TURN_PRIOR.Gyarados.points);
assert.equal(initial.hit.koBase,0);
assert.equal(initial.top.choice,'counter');
const fast = decide([order]);
assert.equal(fast.p.item,'Choice Scarf');
for(const k of ['hp','def','spd']) assert.equal(fast.p.points[k],initial.p.points[k]);
assert.equal(fast.hit.reference,initial.hit.reference);
const updated = decide([damage]);
assert.deepEqual(updated.p.points,updated.result.best.points);
assert.equal(updated.spreadSource,'관측 1건 반영');
assert(updated.hit.rawLow>initial.hit.rawLow);
assert(updated.hit.koBase>0 && updated.hit.koBase<1);
assert.equal(updated.top.name,'Extreme Speed');
assert.equal(updated.top.choice,'chance');
// Dragon Claw's 84 HP roll first appears at Defence 19. A coarse grid
// would reduce 20 points to 16 or change unrelated stats.
const full = {...raw,item:'none',nature:'Adamant'};
const exact = OpponentFit.solve(full,{},{},[{...damage,foe:full,beforeHP:201,afterHP:117}]);
assert.deepEqual(exact.best.points,{...TURN_PRIOR.Gyarados.points,def:19});
const actual = {hp:31,atk:15,def:20};
for(const points of [{points:actual},{evs:actual}]) {
  const manual = decide([damage],{...points,nature:'Adamant'});
  assert.equal(manual.spreadSource,'직접 입력');
  assert.deepEqual(manual.p.points,actual);
  assert.equal(manual.top.choice,'counter');
}
for(const rejected of [{critical:true},{ambiguous:true},{foe:{species:'Gyarados-Mega'}}])
  assert.deepEqual(decide([{...damage,...rejected}]).p.points,initial.p.points);
const conflicting = decide([damage,{...damage,after:94}]);
assert(conflicting.result.conflicts>0);
assert.equal(conflicting.spreadSource,initial.spreadSource);
assert.deepEqual(conflicting.p.points,initial.p.points);
const seen = {Gyarados:{...raw,points:actual,nature:'Adamant'}};
assert(!TurnForecast.roster({seen}).targets[0].points);
assert.deepEqual(TurnForecast.roster({seen,liveRoster:true}).targets[0].points,actual);
assert.deepEqual(decide([]).p.points,initial.p.points);
assert.equal(JSON.stringify(TURN_PRIOR),before);
console.log('315 initial profiles, exact forms, missing prior, observed damage/order, overrides and resets OK');
console.log(initial.hit.reference,'=>',updated.hit.rawLow,updated.hit.rawHigh,updated.hit.koBase);
