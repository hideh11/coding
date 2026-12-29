// Run against an extracted, unmodified Onefolio WebView bundle.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv[2],'utf8');
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.local/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
new Function(src.split('yv();var Sv=')[0]+
 'yv();globalThis.c149={raw150,theory150,chartDay149,tradingDay149,visible141,indexBars149,indexCandles149,toInterval149,front148,indexFutures148,rate148};})();')();
const {indexBars149:parse,indexCandles149:bars,toInterval149:group,front148:front,indexFutures148:specs,rate148:rate}=c149;
const [spec]=specs,now=Date.parse('2026-12-28T16:00:30Z'),minute=60000,day=86400000;
const t=Date.parse('2026-12-28T15:00Z'),contract=front('ES',now);
function feed(step,rows){
  const q={};
  for(const [j,k] of ['timestamp','open','high','low','close'].entries())q[k]=rows.map(x=>x[j]);
  return {meta:{dataGranularity:step+'m'},timestamp:q.timestamp.map(x=>x/1000),indicators:{quote:[q]}};
}
const history=feed(5,[
  [t-7*day,100,120,90,110], [t-2*day,100,120,90,110], // outside week, Saturday
  [Date.parse('2026-12-24T18:00Z'),100,130,80,120], // after early close
  [t-35*minute,90,100,85,99], // before regular hours
  [t-30*minute,100,125,95,112], [t-25*minute,112,120,108,110],
  [t-20*minute,110,null,100,104], [t-15*minute,120,119,100,104],
  [t,123,130,105,121], [t+59*minute,100,115,99,112], // misaligned
  [t+60*minute,100,125,95,110] // not complete
]);
const byTime=new Map();
parse(history,5,now,byTime);
assert.equal(byTime.size,3);
assert.equal(byTime.get(t).time,'2026-12-28T10:00');
assert.equal(byTime.get(t).ms,t+5*minute);
const mismatch=new Map();parse(history,1,now,mismatch);
assert.equal(mismatch.size,0);
const rates=[{ms:t-day,price:4.15}];
const live=feed(1,[[t,123,124,109,120],[t+minute,120,121,117,118],[t+2*minute,118,120,117,119]]);
const theory=c149.theory150(spec,contract,c149.raw150(history,live,now),rates);
const data={contract,bias:0,chart149:{theory,live,rates,now}};
const empty={contract,bias:0,chart149:{...data.chart149,theory:[],live:null}};
assert.deepEqual(bars(spec,empty,null,'5m'),[]);
assert.deepEqual(bars(spec,{...data,chart149:{...data.chart149,live:null}},null,'1m'),[]);
const five=bars(spec,data,null,'5m');
assert.equal(five.length,3);
const last=five.at(-1),factor=Math.exp((rate(rates,t)-spec.yieldGuess)*(contract.expiryMs-t-5*minute)/(365*day));
for(const [key,value] of Object.entries({open:123,high:130,low:105,close:121})){
  assert(Math.abs(last[key]-factor*value)<1e-8,key);
}
const shifted=bars(spec,{...data,bias:2},null,'5m');
for(const key of ['open','high','low','close']){
  assert(Math.abs(shifted.at(-1)[key]-last[key]-2)<1e-8);
  assert.equal(shifted[0][key],five[0][key]+2);
}
assert.equal(bars(spec,data,null,'1m').length,3);
const extra=feed(1,[[t-minute,92,105,90,92],[t,90,91,85,90]]);
const one=bars(spec,data,extra,'1m');
assert.equal(one.length,4);
assert(one[1].open>120,'newer 1d data must replace older 5d rows');
const rows=group(five,'60m');
assert.equal(rows.length,1);
assert.deepEqual(rows[0],{time:'2026-12-28T09:30',open:five[0].open,high:last.high,low:five[0].low,close:last.close});
assert.equal(group(five,'30m').length,2);
for(const period of ['1D','1W','1M']){
  const points=bars(spec,data,null,period);
  assert.deepEqual(points,[{...rows[0],time:'2026-12-28'}]);
}
const rollover=['2026-12-24T12:55','2026-12-28T10:00','2027-01-04T09:30'].map(time=>({...last,time}));
assert.equal(group(rollover,'1M').length,2);
assert.equal(group(rollover,'1W').length,3);
assert.equal(group(rollover,'1D').length,3);
// A premium or a legacy anchor cannot create any bars outside the cash session.
const overnight={...empty,bias:5,chart149:{...empty.chart149,anchors:[{ms:now,price:6102.5}]}};
for(const period of ['1m','5m','30m','60m','1D','1W','1M']){
 assert.deepEqual(bars(spec,overnight,null,period),[]);
 const before=bars(spec,data,null,period),after=bars(spec,{...data,bias:-3.12},null,period);
 assert.equal(before.length,after.length);
 for(let i=0;i<after.length;i++){
   assert.equal(before[i].time,after[i].time);
   for(const k of ['open','high','low','close'])assert(Math.abs(before[i][k]-after[i][k]-3.12)<1e-8);
 }
}
Date.now=()=>Date.parse('2026-12-29T06:25Z');
const zone='America/New_York';
const selectedDay=c149.chartDay149({derived149:true,cashDay150:'2026-12-28'},zone);
assert.equal(selectedDay,'2026-12-28');
assert.equal(c149.chartDay149({derived149:false,cashDay150:'2026-12-28'},zone),'2026-12-29');
assert.deepEqual(c149.visible141(five,selectedDay,true),five);
assert.deepEqual(c149.visible141(five,'2026-12-29',true),[]);
assert.equal(c149.tradingDay149('2026-12-27T17:59'),'2026-12-27');
assert.equal(c149.tradingDay149('2026-12-27T18:00'),'2026-12-28');
assert.equal(c149.tradingDay149('2026-12-24T18:00'),'2026-12-24');
assert.equal(c149.tradingDay149('2026-12-25T18:00'),'2026-12-25');
assert.equal(c149.tradingDay149('2026-07-05T18:00'),'2026-07-06');
assert(!src.includes('function plot148('));
console.log('PASS observed OHLC, invalid and incomplete bars, 1m fallback, 5m/30m/hour/day/week/month aggregation, constant shift, overnight cash day, ET sessions and calendar boundaries');
