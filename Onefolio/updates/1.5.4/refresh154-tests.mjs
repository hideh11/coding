// Exercise sequential dashboard refreshes without connecting to any provider.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync(process.argv[2],'utf8').split('yv();var Sv=')[0];
const minute=60000,day=86400000,year=365*day,start=Date.parse('2026-12-29T14:30Z');
const at=n=>start+n*minute;
let now=at(3),seen=1,tick=null,failure=false;
Date.now=()=>now;
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.local/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.fetch=async()=>assert.fail('unexpected network access');
const rate=-Math.log1p(-.04*91/360)*365/91;
function snapshot(symbol,interval,range) {
  if(symbol==='IRX')return {timestamp:[(start-day)/1000],indicators:{quote:[{close:[4]}]}};
  if(range!=='1d')return null;
  const closes=Array.from({length:seen},(_,i)=>7400+3*i);
  return {meta:{dataGranularity:interval},timestamp:closes.map((_,i)=>at(i)/1000),
          indicators:{quote:[{open:closes,high:closes,low:closes,close:closes}]}};
}
const api=Function('snapshot',src+`yv();
yL=async(x,i,r)=>snapshot(x.symbol,i,r);
option148=async(root,key,account,read,alive,t,usable)=>{
  const point=await read();
  if(alive()&&point&&usable(point))return point;
  return null;
};
globalThis.refreshApi={indexFutures148,front148,loadIndex148,Bu};
})();`+'return globalThis.refreshApi;')(snapshot);
const spec=api.indexFutures148[0],front=api.front148('ES',now);
function cost(n){return (7400+3*(n-1))*Math.exp((rate-spec.yieldGuess)*(front.expiryMs-at(n))/year)}
function execution(n,bias){
  const observedMs=at(n)+30000,expiryMs=at(390),strike=5000;
  return {symbol:'ES fixture',frontSymbol:front.symbol,strike,expiryMs,observedMs,
          tradePrice:(cost(n)+bias-strike)*Math.exp(-rate*(expiryMs-observedMs)/year)};
}
const account={},read=async()=>{if(failure)throw Error('temporary outage');return tick};
async function refresh(n,count,expected,who=account){
  now=at(n);seen=count;
  const result=[];
  await api.loadIndex148(spec,who,read,()=>true,v=>result.push(v));
  const last=result.at(-1);
  assert(last);
  assert(Math.abs(last.bias-expected)<1e-6,'Offset '+last.bias+' expected '+expected);
  assert(Math.abs(last.price-cost(count)-expected)<1e-6);
  assert.equal(last.ms,Math.max(at(count),expected===0?0:tick?.observedMs??0));
  return result;
}
tick=execution(2,9.25);
await refresh(3,1,cost(2)+9.25-cost(1));
failure=true;
await refresh(4,4,9.25); // delayed spot at the trade time just arrived
await refresh(25,25,9.25); // stale trade and a data outage
await refresh(26,26,0,{}); // no other account can inherit the pair
failure=false;
await refresh(27,27,9.25);
tick=execution(26,-7);
await refresh(28,28,-7);
tick=execution(2,9.25);
await refresh(29,29,-7); // an older response cannot roll the match back
api.Bu();
failure=true;
await refresh(30,30,0); // authentication state reset
failure=false;
tick=execution(29,3.5);
await refresh(31,31,3.5);
failure=true;
await refresh(390,390,0); // expiry
console.log('PASS delayed minute, outage, repeated and older ticks, new trade, account isolation, reset and expiry');
