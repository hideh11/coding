// Offline fixtures. Usage: node inputs157-tests.mjs /path/to/app.js
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.invalid/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("network disabled");
const source=readFileSync(process.argv[2],"utf8").split("yv();var Sv=")[0];
new Function(source+
  'yv();globalThis.testInputs={cash157,etf157,cutoff157,indexFutures148,Ok,reset:()=>Bu(),inject:(raw,http)=>{recentFeeds148.clear();yL=raw;ld=http}};})();')();
const {cash157,etf157,cutoff157,Ok,reset,inject}=testInputs;
const parse=Date.parse,minute=60000;
const es={root:"ES",spot:"SPX"},nq={root:"NQ",spot:"NDX"};
let now=parse("2026-12-29T15:03:29Z");
Date.now=()=>now;
const cutoff=parse("2026-12-28T21:00:00Z");
const trade=(time,close)=>({time,open:close-.25,high:close+1,low:close-1,close,volume:10});
function feed(item,step,rows,extra={}){
  const quote=Object.fromEntries(["open","high","low","close","volume"].map(x=>[x,rows.map(r=>r[x])]));
  return {meta:{symbol:Ok(item),dataGranularity:step,currency:"USD",...extra},
    timestamp:rows.map(r=>r.time/1000),indicators:{quote:[quote]}};
}
const offline=async()=>{throw Error("Unavailable")};
const noRead=async()=>assert.fail("broker read");

// Published NYSE regular hours, half-days, holidays, weekends and DST.
for(const [time,end] of [
  ["2026-12-29T20:59:59Z","2026-12-28T21:00Z"],
  ["2026-12-29T21:00:00Z","2026-12-29T21:00Z"],
  ["2026-12-27T17:00:00Z","2026-12-24T18:00Z"],
  ["2026-11-27T17:59:59Z","2026-11-25T21:00Z"],
  ["2026-11-27T18:00:00Z","2026-11-27T18:00Z"],
  ["2026-07-04T18:00:00Z","2026-07-02T20:00Z"],
  ["2026-04-03T21:00:00Z","2026-04-02T20:00Z"],
  ["2026-03-09T19:59:59Z","2026-03-06T21:00Z"],
  ["2026-03-09T20:00:00Z","2026-03-09T20:00Z"],
  ["2027-01-04T16:00:00Z","2026-12-31T21:00Z"],
  ["2028-07-03T17:00:00Z","2028-07-03T17:00Z"]
]) assert.equal(cutoff157(parse(time)),parse(end),time);

for(const [spec,price] of [[es,7450.03],[nq,28500.125]]){
  inject(async(item,step,range)=>{
    assert.equal(item.symbol,spec.spot);
    if(step==="1d")return feed(item,step,[trade(cutoff-390*minute,price),trade(now-minute,price+50)]);
    if(step==="1m"&&range==="5d")return feed(item,step,[
      trade(cutoff-2*minute,price-3),trade(cutoff-minute,price-1),trade(cutoff,price-.01),
      trade(cutoff+minute,price+100),trade(now-minute,price+50)
    ]);
    return feed(item,step,[trade(cutoff-10*minute,price-10),trade(cutoff-5*minute,price-8)]);
  },offline);
  const result=await cash157(spec,[],noRead);
  assert.equal(result.close,price);
  assert.equal(result.cutoff,cutoff);
  assert.deepEqual(result.rows.map(r=>[(cutoff-r.time)/minute,r.width]),[[10,5],[2,1],[1,1]]);
  assert.equal(result.rows.at(-1).close,price);
  assert(result.rows.every(r=>r.time<cutoff&&r.high>=r.close&&r.low<=r.close));
}
// A revised close can be published at 16:36 ET but still belongs to 16:00.
inject(async(item,step)=>feed(item,step,[trade(cutoff-minute,7381)],{
  regularMarketTime:cutoff/1000+2160,regularMarketPrice:7382.04
}),offline);
assert.equal((await cash157(es,[],noRead)).close,7382.04);
inject(async(item,step)=>feed(item,step,[trade(now-minute,9000)]),offline);
assert.equal(await cash157(es,[],noRead),null,"incomplete current day cannot become prior close");
assert.equal(await cash157({root:"ES",spot:"NDX"},[],noRead),null);
assert.equal(await cash157(nq,[],noRead,now,()=>false),null);

inject(offline,offline);
const toss=()=>({broker:"toss",environment:"real"});
const kis={broker:"kis",environment:"real",productCode:"01"};
for(const spec of [es,nq]){
  const account=toss(),symbol=spec.root==="ES"?"SPY":"QQQ";
  const stamp=v=>new Date(v).toISOString();
  const calls=[];
  const reply=async(action,p,a)=>{
    calls.push([action,p.interval,p.instrument.symbol,a.broker]);
    if(action==="quote")return {symbol,price:609.15,asOf:stamp(now-1000)};
    if(p.interval==="1d")return {rows:[
      trade("2026-12-28T14:00:00+09:00",602),trade("2026-12-29T14:00:00+09:00",900)
    ]};
    if(p.before)return {rows:[trade(stamp(cutoff),605),trade(stamp(cutoff+minute),606),trade(stamp(cutoff+2*minute),607)]};
    return {rows:[trade(stamp(cutoff+2*minute),607.5),trade(stamp(now-29000),608)],nextBefore:stamp(cutoff+2*minute)};
  };
  const value=await etf157(spec,cutoff,[kis,account],reply);
  assert.deepEqual(value.rows.map(r=>r.time),[cutoff,cutoff+minute,now-89000]);
  assert.deepEqual(value.rows.map(r=>r.close),[606,607.5,608]);
  assert.deepEqual([value.price,value.time,value.base],[609.15,now-1000,602]);
  assert.equal(calls.length,4);
  assert(calls.every(c=>c[2]===symbol&&c[3]==="toss"));
}
const early=now;
const whileLoading=await etf157(es,cutoff,[toss()],async(action,p)=>{
  if(action==="quote"){
    now+=2200;
    return {symbol:"SPY",price:611.50,asOf:new Date(now-100).toISOString()};
  }
  return {rows:p.interval==="1d"?[trade("2026-12-28T14:00:00+09:00",600)]:[trade(new Date(early-29000).toISOString(),610)]};
});
assert.equal(whileLoading.time,early+2100);
assert.equal(whileLoading.price,611.50);
now=early;
const after=await etf157(es,cutoff,[kis],async(_,p)=>
 p.interval==="1d"?[trade("2026-12-28",601)]:[trade("2026-12-28T16:01",605)]);
assert.deepEqual([after.time,after.base,after.price],[cutoff+2*minute,601,605]);
const invalid=await etf157(es,cutoff,[toss()],async(action,p)=>{
 if(action==="quote")return {symbol:"QQQ",asOf:new Date(now).toISOString(),price:100};
 return {rows:p.interval==="1d"?[trade("2026-12-28T14:00:00+09:00",701)]:[trade(new Date(cutoff).toISOString(),700)]};
});
assert.deepEqual(invalid,{price:null,time:null,rows:[],base:701});
assert.equal(await etf157(es,cutoff-minute,[toss()],noRead),null);
assert.equal(await etf157(es,cutoff,[toss()],noRead,now,()=>false),null);
assert.equal(await etf157(es,cutoff,[toss()],async()=>{reset();return {rows:[]}}),null);

// Weekend: retain the real last postmarket bucket and never use a polling
// timestamp to make that historical trade look current.
now=parse("2026-12-27T17:00:00Z");
const halfDay=parse("2026-12-24T18:00:00Z");
const last=parse("2026-12-24T20:59:00Z");
const weekend=await etf157(es,halfDay,[toss()],async(action,p)=>{
 if(action==="quote")return {symbol:"SPY",provider153:"kis",price:900,asOf:new Date(now).toISOString()};
 return {rows:p.interval==="1d"?[trade("2026-12-24T14:00:00+09:00",702)]:[
  trade(new Date(last+minute).toISOString(),707)
 ]};
});
assert.deepEqual([weekend.price,weekend.time,weekend.base],[707,last+minute,702]);
const item={symbol:"QQQ",kind:"stock-us",currency:"USD"};
inject(async(_,step)=>feed(item,step,[trade(halfDay-210*minute,509)]),async url=>{
  assert.match(url,/QQQ\?interval=1m&range=5d&includePrePost=true/);
  return {chart:{result:[feed(item,"1m",[trade(last,511)])]}};
});
const fallback=await etf157(nq,halfDay,[],noRead);
assert.deepEqual([fallback.time,fallback.base,fallback.price],[last+minute,509,511]);
console.log("PASS US completed sessions, cash cutoff, close updates, ETF feeds, gaps, page overlap, early close, DST, weekend and cancellation");
