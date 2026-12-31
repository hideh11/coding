'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
global.window = global;
for (const mod of ['data', 'engine.bundle', 'prior', 'coach', 'damage-check', 'forecast-data',
                   'state-features', 'forecast', 'rival-actions']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../web/' + mod + '.js'), 'utf8'),
    { filename: mod + '.js' });
}
BattleEngine.setData(CHAMPIONS_DATA);
const dex = new Map(CHAMPIONS_DATA.species.map(s => [s.name,s]));
const moves = new Map(CHAMPIONS_DATA.moves.map(m => [m.name,m]));
const own = { species:'Rillaboom', selected:true, hpPercent:100, nature:'Adamant',
  points:{ hp:28, atk:32, spe:6 }, item:'none', ability:'Grassy Surge', moves:['Wood Hammer'] };
const raw = {species:'Gyarados',hpPercent:100};
function run(foe, me = own, more = {}, adjust = () => {}) {
  const ctx = { team:[me], active:0, foe, field:{}, ...more };
  const ranked = TurnForecast.apply(Coach.rank(ctx),ctx);
  adjust(ranked);
  const input = JSON.stringify([ranked,ctx]);
  const result = RivalActions.predict(ranked,ctx);
  assert.equal(JSON.stringify([ranked,ctx]), input, 'forecasts cannot change observations');
  assert.ok(result.rows.length <= 4);
  for (const row of result.rows) {
    assert.ok(['attack','status','pivot','swap'].includes(row.kind));
    assert.ok(row.reason && row.source && !/[<>]/.test(row.reason));
    if (row.kind !== 'swap') assert.ok(dex.get(ranked.opponent.species).moves.includes(row.name), row.name);
    assert.ok(!('prob' in row || 'score' in row), 'do not expose uncalibrated move odds');
  }
  return result;
}
const get = (result,name) => result.rows.find(row=>row.name===name);
const attacks = result => result.rows.filter(r=>r.kind!=='swap');
const list = result => attacks(result).map(r=>r.name);
const tentative = run({...raw, lastUsed:{name:'Waterfall'}, liveFit:{
  species:raw.species,likelyRepeat:'Waterfall',best:{points:{atk:32,spe:32},nature:'Jolly',item:'Choice Scarf'},used:2}},
  own,{}, r => { r.actions=[{kind:'switch'}];r.forecast={p:0,attack:1}; });
assert.equal(tentative.rows[0].name,'Waterfall');
assert.match(tentative.rows[0].reason,/구애 도구라면 반복/);
assert.match(get(tentative,'Avalanche').reason,/일반 공격보다 후공/);
assert.ok(tentative.rows.length>1);
const locked = { ...raw, item:'Choice Scarf', choiceMove:'Waterfall', moves:['Waterfall','Power Whip'] };
const stay = run(locked);
assert.deepEqual(list(stay), ['Waterfall']);
assert.equal(stay.threat.source, '기술 고정');
assert.match(stay.threat.reason,/상대 선공/);
assert.match(run(locked, own, {field:{isTrickRoom:true}}).threat.reason,/트릭룸 상대 후공/);
assert.equal(run({...locked,disabledMoves:['Waterfall']}).threat, undefined);
assert.ok(get(run(locked, own, {field:{isMagicRoom:true}}), 'Power Whip'));
assert.ok(get(run({...locked,itemState:'removed'}),'Power Whip'));
assert.equal(get(run({...raw,moves:['Dragon Dance'],taunted:true}),'Dragon Dance'), undefined);
assert.equal(get(run({...raw,moves:['Dragon Dance'],item:'Assault Vest'}),'Dragon Dance'), undefined);
assert.deepEqual(list(run({...raw,moves:['Waterfall']},own,{observedMoves:['Ice Fang']})),['Waterfall']);
assert.equal(get(run({...raw,moves:['Waterfall']}),'Waterfall').source, '직접 입력');
const observed = run(raw,own,{observedMoves:['Crunch','Ice Fang','Waterfall','Dragon Dance']});
assert.ok(attacks(observed).every(x=>x.source==='이번 대전'));
assert.ok(get(observed,'Ice Fang'));
assert.ok(!get(observed,'Power Whip'));
// Only the confirmed observed or entered exception can override form priors.
for (const species of ['Salamence','Salamence-Mega']) {
  const result=run({species,hpPercent:100});
  assert.ok(result.threat && !get(result,'Hurricane'));
}
const chomp = {species:'Garchomp-Mega-Z',hpPercent:100};
const special=run(chomp);
assert.ok(special.threat);
assert.ok(attacks(special).every(r=>moves.get(r.name).category!=='Physical'));
assert.ok(get(run({...chomp,moves:['Earthquake']}),'Earthquake'));
// A projected speed/item/point adjustment must affect the action details.
const waterfall = {...raw,moves:['Waterfall'],item:'none',points:{},nature:'Serious'};
const slow = run(waterfall);
const fast = run(waterfall,own,{},r=>{
  r.opponent={...r.opponent,points:{atk:32,spe:32},nature:'Jolly',item:'Choice Scarf'};
});
assert.match(slow.threat.reason,/상대 후공/);
assert.match(fast.threat.reason,/상대 선공/);
assert.notEqual(slow.threat.damage,fast.threat.damage);
const faster = run({species:'Dragonite',hpPercent:100,moves:['Extreme Speed']});
assert.match(faster.threat.reason,/상대 우선도 우위/);
const psychic = run({species:'Dragonite',hpPercent:100,moves:['Extreme Speed']}, own, {field:{terrain:'Psychic'}});
assert.equal(psychic.threat,undefined);
const ground = {species:'Garchomp',hpPercent:100,ability:'Rough Skin',nature:'Jolly',
  item:'none',points:{},moves:['Earthquake'],selected:true};
const immunity = run({species:'Rotom-Heat',hpPercent:100,item:'Choice Specs',choiceMove:'Volt Switch'},ground);
assert.equal(immunity.threat,undefined);
assert.equal(get(immunity,'Volt Switch').damage,'예상 피해 0%');
const incoming = {species:'Rotom-Heat',hpPercent:100,moves:['Overheat']};
const capped = run(incoming,{...own,hpPercent:5});
assert.equal(capped.threat.damage,'예상 피해 5%');
const sash = run({...incoming,boosts:{spa:5}},{...own,item:'Focus Sash'});
assert.match(sash.threat.reason,/1타 생존/);
assert.notEqual(sash.threat.damage,'예상 피해 100%');
const screen = run(incoming, own, {field:{attackerSide:{isLightScreen:true}}});
const opposite = run(incoming, own, {field:{defenderSide:{isLightScreen:true}}});
assert.notEqual(screen.threat.damage,opposite.threat.damage);
assert.equal(opposite.threat.damage,run(incoming).threat.damage);
const calm = {species:'Floette-Mega',moves:['Calm Mind','Moonblast'],hpPercent:100};
assert.ok(get(run(calm),'Calm Mind'));
assert.ok(!get(run({...calm,boosts:{spa:6,spd:6}}),'Calm Mind'));
const ice = {species:'Ninetales-Alola',hpPercent:100,moves:['Aurora Veil']};
assert.ok(!get(run(ice),'Aurora Veil'));
assert.ok(get(run(ice,own,{field:{weather:'Snow'}}),'Aurora Veil'));
assert.ok(!get(run(ice,own,{field:{weather:'Snow',defenderSide:{isAuroraVeil:true}}}),'Aurora Veil'));
// Class forecast and most dangerous damaging move are separate decisions.
const context = {preview:['Gyarados','Gengar','Dragonite','Rillaboom','Garchomp','Umbreon']};
const preferSwap = r=>{
  Object.assign(r.forecast,{p:0.96,attack:0.04,pivot:0,status:0});
};
const swap = run(waterfall,own,context,preferSwap);
assert.equal(swap.rows[0].kind,'swap');
assert.ok(context.preview.slice(1).includes(swap.rows[0].name));
assert.equal(swap.threat.name,'Waterfall');
assert.equal(run(waterfall,own,{},preferSwap).rows[0].name,'');
assert.ok(!run({...waterfall,trapped:true},own,context).rows.some(r=>r.kind==='swap'));
const pivot = {species:'Rotom-Heat',moves:['Volt Switch'],hpPercent:100};
assert.equal(get(run(pivot),'Volt Switch').kind,'pivot');
const down = {seen:{Gengar:{species:'Gengar',hpPercent:0},Dragonite:{species:'Dragonite',fainted:true}}};
const alone = run(pivot,own,down);
assert.equal(alone.rows.length,1);
assert.equal(alone.rows[0].kind,'attack');
assert.deepEqual(run({...waterfall,hpPercent:0}).rows,[]);
assert.deepEqual(run(waterfall,{...own,hpPercent:0}).rows,[]);
assert.deepEqual(run(waterfall,own,{},r=>r.forcedReplacement=true).rows,[]);
assert.deepEqual(RivalActions.predict(null,null).rows,[]);
console.log('Rival actions OK: move sources, restrictions, real engine damage, order, screens, status moves and switches');
