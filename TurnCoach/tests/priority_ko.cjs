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
assert.equal(start.top.name,'Extreme Speed');
assert.equal(start.top.choice,'spread');
assert.match(start.top.reason,/공격형이면 1타 가능.*23.8~28.3%/);
assert.match(start.top.detail,/HP 2·방어 0/);
assert.equal(start.calc.koBase,0);
assert.equal(start.calc.alternative.ko,1);
assert.equal(check({hpPercent:36}).calc.alternative.ko,11/16);
assert.equal(check({hpPercent:39}).top.choice,'counter');
assert.equal(check({hpPercent:39}).calc.alternative.ko,2/16);
for(const confirmed of [{points:actual},{evs:actual},{currentHP:67},{nature:'Impish'}]) {
  const known=check(confirmed);
  assert(!known.calc.alternative);
  assert.equal(known.top.choice,'counter');
}
assert.equal(check({points:lean,nature:'Adamant'}).top.choice,'finish');
assert.equal(check({boosts:{spe:1,def:2}}).top.choice,'counter');
assert.equal(check({},{defenderSide:{isReflect:true}}).top.choice,'counter');
assert(!check({},{}, {...me,disabledMoves:['Extreme Speed']}).row);
assert(!check({},{}, {...me,item:'Choice Band',choiceMove:'Ice Spinner'}).row);
assert.notEqual(check({},{},{...me,status:'slp'}).row.choice,'spread');
assert.equal(check({item:'Rocky Helmet'},{},{...me,hpPercent:2}).top.choice,'counter');
assert.equal(check({item:'Rocky Helmet'},{isMagicRoom:true},{...me,hpPercent:2}).top.choice,'spread');
const target=Coach.opponent(foe).foe;
const best={points:actual,nature:target.nature,item:target.item};
const liveFit={best,stats:['hp','def'],species:foe.species,used:1,samples:[best],closest:[best]};
assert(!check({liveFit}).calc.alternative);
const other={...best,points:lean};
const alt=check({liveFit:{...liveFit,samples:[best,other],closest:[best,other]}});
assert.equal(alt.top.choice,'spread');
assert.match(alt.top.reason,/배분에 따라/);
assert.equal(alt.calc.alternative.label,'다른 관측 후보');
const mid={...best,points:{hp:18,def:6}};
const multi=check({liveFit:{...liveFit,samples:[best,mid,other],closest:[best,mid,other]}});
assert.equal(multi.top.choice,'spread');
assert.equal(multi.calc.alternative.ko,1);
const speed={...liveFit,stats:['spe']};
const v=Coach.offensiveAlternative({...foe,liveFit:speed},target,'def');
assert.equal(v.points.spe,target.points.spe);
assert(BattleEngine.validatePokemon(v).valid);
assert(Object.values(v.points).reduce((a,b)=>a+b,0)<=66);
// Never bypass a grounded target's priority immunity or higher priority.
assert(!check({species:'Garchomp'},{terrain:'Psychic'}).row);
assert(!check({species:'Farigiraf',ability:'Armor Tail'}).row);
const rilla=mon('Rillaboom',['Grassy Glide','Knock Off'],{ability:'Grassy Surge',points:{hp:28,atk:32,spe:6},
  nature:'Adamant',item:'Choice Band',hpPercent:20});
const glide=check({hpPercent:66},{terrain:'Grassy'},rilla);
assert.equal(glide.top.choice,'spread');
assert.equal(glide.top.name,'Grassy Glide');
assert.notEqual(check({hpPercent:66},{},rilla).row.choice,'spread');
assert.notEqual(check({species:'Dragonite',moves:['Extreme Speed'],hpPercent:14},
  {terrain:'Grassy'},rilla).row.choice,'spread');
console.log('Priority KO: baseline, alternative, observed matches, speed, screens, immunity, lock and low roll passed.');
