'use strict';
// Regression for a single bulky set masking a live priority finish.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
global.window = global;
for (const name of ['data', 'engine.bundle', 'prior', 'coach', 'damage-check', 'order-check', 'battle-review']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web', name+'.js'), 'utf8'),{filename:name});
}
BattleEngine.setData(CHAMPIONS_DATA);
const mon = (species,moves,opts={}) => ({
  species,moves,hpPercent:100,selected:true,points:{},nature:'Serious',item:'none',
  ability:CHAMPIONS_DATA.species.find(s=>s.name===species).abilities[0],...opts,
});
const me = mon('Dragonite',['Extreme Speed','Ice Spinner'],{
  ability:'Multiscale',points:{atk:32,spe:32},hpPercent:20,
});
const slow = mon('Snorlax',['Body Slam']), ghost = mon('Gengar',['Shadow Ball']);
const foe = {species:'Gyarados',hpPercent:33,boosts:{spe:1}};
const actual = {hp:31,atk:15,def:20};
const lean = {hp:2,atk:32,spe:32};
function check(changes={},field={},own=me) {
  const ctx={team:[own,slow,ghost],foe:{...foe,...changes},field,active:0};
  const snapshot=JSON.stringify(ctx);
  const r=Coach.rank(ctx);
  assert(r.actions.length>0,r.threat);
  const key=own.moves[0];
  const base=r.actions.find(x=>x.name===key);
  const calc=DamageCheck.assess(ctx,r).get(base);
  const result=BattleReview.refine(ctx,r);
  assert.equal(JSON.stringify(ctx),snapshot);
  assert(!result.actions.some(a=>/재검토 불가|undefined|NaN/.test(a.detail+a.reason)));
  return {top:result.actions[0],row:result.actions.find(x=>x.name===key),calc};
}
const start=check();
assert.equal(start.top.name,'Snorlax');
assert.equal(start.top.choice,'counter');
assert.equal(start.calc.reference,'23.8~28.3%');
assert.match(start.row.detail,/내구 기준 · 사용률 1위 배분/);
assert.equal(start.calc.koBase,0);
assert.equal(start.calc.koCeiling,0);
assert.equal(check({hpPercent:23}).top.choice,'finish');
assert.equal(check({hpPercent:26}).top.choice,'chance');
assert.equal(check({hpPercent:26}).calc.koBase,9/16);
assert.equal(check({hpPercent:39}).top.choice,'counter');
for(const confirmed of [{points:actual},{evs:actual},{currentHP:67},{nature:'Impish'}]) {
  const known=check(confirmed);
  assert.equal(known.calc.koCeiling,0);
  assert.equal(known.top.choice,'counter');
}
assert.equal(check({points:lean,nature:'Adamant'}).top.choice,'finish');
assert.equal(check({boosts:{spe:1,def:2}}).top.choice,'counter');
assert.equal(check({},{defenderSide:{isReflect:true}}).top.choice,'counter');
assert(!check({},{}, {...me,disabledMoves:['Extreme Speed']}).row);
assert(!check({},{}, {...me,item:'Choice Band',choiceMove:'Ice Spinner'}).row);
assert.equal(check({hpPercent:23},{},{...me,status:'slp'}).row.choice,'');
assert.equal(check({item:'Rocky Helmet'},{},{...me,hpPercent:2}).top.choice,'counter');
assert.equal(check({item:'Rocky Helmet',hpPercent:23},{isMagicRoom:true},{...me,hpPercent:2}).top.choice,'finish');
const target=Coach.opponent(foe).foe;
const best={points:actual,nature:target.nature,item:target.item};
const liveFit={best,stats:['hp','def'],species:foe.species,used:1,samples:[best]};
assert.equal(check({liveFit}).top.choice,'counter');
const other={...best,points:lean};
// Outliers in either direction must not change the representative.
const alt=check({liveFit:{...liveFit,samples:[best,other]}});
assert.equal(alt.top.choice,'counter');
assert.equal(alt.calc.koCeiling,0);
const fitted=check({liveFit:{...liveFit,best:other,samples:[best,other]}});
assert.equal(fitted.top.name,'Extreme Speed');
assert.equal(fitted.top.choice,'finish');
assert.equal(fitted.calc.koFloor,1);
assert.match(fitted.top.detail,/관측 1건 반영/);
assert.equal(check({liveFit:{...liveFit,best:other,species:'Gyarados-Mega'}}).top.choice,'counter');
assert.equal(check({liveFit:{...liveFit,stats:['spe']}}).top.choice,'counter');
// Never bypass a grounded target's priority immunity or higher priority.
assert(!check({species:'Garchomp'},{terrain:'Psychic'}).row);
assert(!check({species:'Farigiraf',ability:'Armor Tail'}).row);
const rilla=mon('Rillaboom',['Grassy Glide','Knock Off'],{ability:'Grassy Surge',points:{hp:28,atk:32,spe:6},
  nature:'Adamant',item:'Choice Band',hpPercent:20});
assert.equal(check({hpPercent:66},{terrain:'Grassy'},rilla).top.choice,'counter');
const glide=check({hpPercent:49},{terrain:'Grassy'},rilla);
assert.equal(glide.top.choice,'finish');
assert.equal(glide.top.name,'Grassy Glide');
assert.equal(check({hpPercent:49},{},rilla).row.choice,'');
assert.equal(check({species:'Dragonite',moves:['Extreme Speed'],hpPercent:14},
  {terrain:'Grassy'},rilla).row.choice,'');
console.log('Priority KO: usage prior, observed matches, speed, screens, immunity, lock and low roll passed.');
