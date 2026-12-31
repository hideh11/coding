/* Known knockouts must survive form aliases, partial HUD transitions, and
 * cached forecasts. A damaging pivot still deals damage without a reserve. */
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
global.window = global;
for (const name of ['data','engine.bundle','prior','coach','damage-check','forecast-data',
  'state-features','forecast','rival-actions','battle-state']) {
  vm.runInThisContext(fs.readFileSync(path.resolve(__dirname,'../web/'+name+'.js'),'utf8'), {filename:name});
}
BattleEngine.setData(CHAMPIONS_DATA);
const own = { species:'Rillaboom', selected:true, hpPercent:100, ability:'Grassy Surge', moves:['Wood Hammer'],
  nature:'Adamant', points:{ hp:28, atk:32, spe:6 }, item:'none' };
const foe = { species:'Rotom-Heat', hpPercent:100, moves:['Volt Switch'] };
const preview = ['Rotom-Wash','Gengar','Dragonite','Charizard','Lucario','Corviknight'];
const context = { team:[own], active:0, foe, preview, field:{} };
const faint = {species:'Gengar-Mega', hpPercent:0};
const alive = {species:'Dragonite',hpPercent:57};
function predict(extra) {
  const ctx = { ...context,...extra }, before = JSON.stringify(ctx);
  const ranked = TurnForecast.apply(Coach.rank(ctx),ctx,true);
  const actions = RivalActions.predict(ranked,ctx);
  assert.equal(JSON.stringify(ctx),before);
  const f = ranked.forecast;
  assert.ok(f);
  assert.ok(Math.abs(f.p+f.pivot+f.attack+f.status-1)<1e-10);
  assert.ok(!f.targets.length || Math.abs(f.targets.reduce((n,x)=>n+x.prob,0)-1)<1e-10);
  return {f,actions,ctx,ranked};
}
for (const mark of [{hpPercent:0},{currentHP:0},{fainted:true},{status:'fnt'}]) {
  const lastFoe = {...faint,hpPercent:81,...mark};
  const {f,ctx,ranked} = predict({lastFoe,seen:{alive, old:{species:'Gengar',hpPercent:100}}});
  assert.deepEqual(f.targets.map(x=>x.species),['Dragonite']);
  assert.equal(f.targets[0].prob,1);
  // A stale row, even if it claims 100% probability, cannot restore a faint.
  ranked.forecast = {...f,p:1,targets:[{...alive,prob:1,...mark},{species:'Gengar',prob:1}]};
  assert.ok(!RivalActions.predict(ranked,ctx).rows.some(r=>r.kind==='swap'));
  const alone = predict({lastFoe,seen:{other:{...alive,hpPercent:0}}});
  assert.equal(alone.f.p+alone.f.pivot,0);
  assert.deepEqual(alone.actions.rows.map(x=>[x.kind,x.name]),[['attack','Volt Switch']]);
}
const partial = predict({seen:{faint}});
assert.ok(partial.f.targets.length===4 && partial.f.targets.every(t=>TurnForecast.num(t.species)!==94));
assert.equal(predict({preview:[],seen:{faint}}).f.complete,false);
const pending = predict({seen:{faint,alive:{...alive,pendingFaint:true}}});
assert.equal(pending.f.p+pending.f.pivot,0);
const rocks = predict({seen:{faint,char:{species:'Charizard',hpPercent:4}},field:{defenderSide:{isSR:true}}});
assert.equal(rocks.f.p+rocks.f.pivot,0);
assert.deepEqual(rocks.actions.rows.map(x=>x.kind),['attack']);
const trapped = predict({foe:{...foe,trapped:true},seen:{alive,faint}});
assert.equal(trapped.f.p,0);
assert.ok(trapped.actions.rows.some(x=>x.kind==='pivot'));
const s = {...context,team:[{...own},{...alive,selected:true},{species:'Pikachu',selected:false,hpPercent:100}],
  foe:{...foe},seen:{Lucario:{species:'Lucario',hpPercent:68}}};
BattleState.init(s);
const event = {kind:'faint', side:'foe',species:'Lucario',value:true,bench:true};
for (const change of [{species:'Gengar'},{kind:'boost',key:'atk',value:1},{side:'own'},
    {side:'own',species:'Pikachu'},{side:'own',species:own.species}])
  assert.equal(BattleState.apply(s,{...event,...change}),false);
assert.ok(BattleState.apply(s,event));
assert.ok(!BattleState.apply(s,event));
assert.ok(BattleState.apply(s,{...event,side:'own',species:'Dragonite'}));
assert.equal(s.seen.Lucario.hpPercent,0);
assert.equal(s.team[1].hpPercent,0);
assert.equal(s.foe.hpPercent,100);
assert.equal(s.team[0].hpPercent,100);
console.log('Bench KOs, partial/full previews, form aliases, hazard and pivot masks, stale rows, and recipient checks passed.');
