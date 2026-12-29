// Check app code against independent payouts on irregular strike grids.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync(process.argv[2],'utf8');
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.local/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
new Function(source.split('yv();var Sv=')[0]+'yv();globalThis.study={pain152,signals152,previousDay152,phase152,flow152,increases152,seriesSymbol152};})();')();
const {pain152:pain,signals152:levels,previousDay152:previous,phase152:phase,flow152:flow,increases152:increases,seriesSymbol152:symbol}=study;
const row=(strike,c,p,ce=c,pe=p)=>({strike,call:{oi:c,exposure:ce},put:{oi:p,exposure:pe},gex:ce-pe});
let seed=501;
const random=max=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%max};
for(let sample=0;sample<2500;sample++){
 let k=70000;
 const rows=Array.from({length:2+random(30)},()=>row((k+=1+random(1100))/1000,random(10000),random(10000)));
 const costs=rows.map(r=>rows.reduce((v,t)=>{
   const gap=Math.round((r.strike-t.strike)*1000);
   return v+(gap>0?t.call.oi*gap:-t.put.oi*gap);
 },0));
 const lo=Math.min(...costs);
 assert.deepEqual(pain([...rows].reverse()),{low:rows[costs.indexOf(lo)].strike,high:rows[costs.lastIndexOf(lo)].strike});
}
assert.equal(pain([row(12,1,null),row(20,2,1)]),null);
assert.equal(pain([row(8,0,0)]),null);
assert.deepEqual(pain([row(100,2,0),row(110,0,2)]),{low:100,high:110});
const options=[row(90,0,5000),row(97,1,5),row(98,1,55,2,16),row(99,2,55,2,13),
 row(100,999,999),row(101,12,0,110,0),row(102,20,0),row(104,47,1),row(108,2000,2)];
const a=levels(options,100);
assert.equal(a.support,99);
assert.equal(a.resistance,104);
assert.equal(a.squeezeUp,101);
assert.equal(a.squeezeDown,null);
assert.equal(levels(options,100,2).squeezeUp,null);
assert.equal(levels(options,100,10).support,90);
assert.equal(levels(options,null).resistance,null);
assert.equal(levels([row(99,1,0)],100).support,null);
for(const [priceChange,change,title] of [[1,1,'가격 상승 · OI 증가'],[1,-1,'가격 상승 · OI 감소'],[-1,1,'가격 하락 · OI 증가'],[-1,-1,'가격 하락 · OI 감소'],[0,1,'종가 보합'],[1,0,'OI 보합'],[null,-1,'비교 자료 대기']]){
 assert.equal(phase({priceChange,change}).title,title);
}
assert.equal(previous('2026-12-28'),'2026-12-24');
assert.equal(previous('2026-12-29'),'2026-12-28');
assert.equal(symbol('SPY','2026-12-29',740,'call'),'SPY261229C00740000');
assert.equal(symbol('SPY','2026-02-29',740,'call'),'');
const first={day:'2026-12-24',close:99,rows:[[95,3,90],[105,500,35],[100,100,40]]};
const last={day:'2026-12-28',close:100,rows:[[95,0,240],[105,600,34],[100,9000,40]]};
const vol=[16,17,18,21,22,24].map(d=>({day:'2026-12-'+d,volume:d===24?150:50}));
const history=[first,last];
assert.deepEqual(increases(history).map(x=>x.strike),[95,105]);
assert.equal(flow(history,105,'call',vol).flag,true);
assert.equal(flow(history,95,'put',vol).flag,true);
assert.equal(flow(history,105,'call',vol.slice(1)).flag,false);
assert.equal(flow(history,100,'call',vol).flag,false);
assert.equal(flow(history,95,'put',vol.slice(0,5)).volume,null);
assert.equal(flow([first,{...last,day:'2026-12-29'}],105,'call',vol).change,null);
const mismatch=flow([first,{...last,rows:[[95,0,250]]}],95,'put',vol);
assert(mismatch.mismatch&&!mismatch.flag);
const zero={...first,rows:[[95,0,0]]};
assert(flow([zero,{...last,rows:[[95,0,130]]}],95,'put',vol).flag);
assert(!flow([first,{...last,rows:[[105,599,0]]}],105,'call',vol).flag);
console.log('PASS 2500 exhaustive payout comparisons, tie bands, levels, four price/OI cases, holiday alignment, OTM and volume thresholds');
