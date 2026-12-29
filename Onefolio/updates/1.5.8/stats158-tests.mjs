// Local fixtures only. Read the shipped bundle, with timers and network isolated.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.invalid/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("offline");
const src=readFileSync(process.argv[2],"utf8");
new Function(src.split("yv();var Sv=")[0]+
 "yv();globalThis.test158={Nk,window158,statsDay158,cleanStats158,summarize158,useStats158,publicOpen158,frame156,reset:()=>Bu()};})();")();
const {statsDay158:session,cleanStats158:clean,summarize158:stats,useStats158:useStats,
  publicOpen158:publicOpen,frame156:frame,reset}=test158;
const us={kind:"stock-us",exchange:"NYS",symbol:"DEMO",currency:"USD"};
const kr={kind:"stock-kr",exchange:"KRX",symbol:"000000",currency:"KRW"};
const row=(time,p,v=10)=>({time,open:p,high:p+2,low:p-1,close:p+1,volume:v});
const stamp=Date.parse;
let now=stamp("2026-12-29T13:27:00Z");
Date.now=()=>now;
assert.deepEqual(session(us,now),{day:"2026-12-29",regular:false});
assert.deepEqual(session(us,stamp("2026-12-29T00:59:59Z")),{day:"2026-12-28",regular:true});
assert.deepEqual(session(us,stamp("2026-12-29T01:00:00Z")),{day:"2026-12-29",regular:false});
assert.deepEqual(session(us,stamp("2026-07-02T00:00:00Z")),{day:"2026-07-02",regular:false});
assert.deepEqual(session(us,stamp("2026-07-02T13:30:00Z")),{day:"2026-07-02",regular:true});
const minute=[row("2026-12-28T19:59",995,300),row("2026-12-28T20:00",100,45),
 row("2026-12-29T01:41",180,10),row("2026-12-29T01:41",97,16),row("2026-12-29T08:26",109,4)];
const expected={open:100,high:111,low:96,volume:65};
assert.deepEqual(clean(stats(minute,us,true)),expected);
for(const period of ["1m","5m","30m","60m"]){
 assert.deepEqual(clean(frame(minute,us,period).stats158),expected);
 assert.equal(frame(minute,us,period,true).stats158,null);
}
assert.equal(stats([row("2026-12-28",120)],us,false),null);
assert.equal(stats([row("2026-12-29",120)],us,false),null);
assert.deepEqual(clean(stats([
 row("2026-12-29T08:00",200,0),row("2026-12-29T08:02",99,10),row("2026-12-29T10:05",86,5)
],kr,true)),{open:99,high:101,low:85,volume:15});
assert.deepEqual(clean(stats([row("2026-12-29T08:00",200,0)],kr,true)),
  {open:null,high:null,low:null,volume:0});
assert.equal(clean(stats([{...row("2026-12-29T08:00",200),volume:null}],kr,true)).volume,null);
assert.equal(clean({open:0,high:0,low:0,volume:0}).volume,0);
assert.equal(clean({}).volume,null);
assert.deepEqual(publicOpen({meta:{dataGranularity:"1m",regularMarketTime:stamp("2026-12-28T17:00Z")/1000},
 timestamp:[stamp("2026-12-28T14:29Z")/1000,stamp("2026-12-28T14:30Z")/1000],indicators:{quote:[{open:[300,311]}]}},us),{open:311});

// Minimal hooks: render and run only those effects whose dependencies changed.
function create(){
 let saved=null,cleanup,deps;
 const A={useState:()=>[saved,up=>{saved=typeof up==="function"?up(saved):up}],
  useEffect:(cb,next)=>{
   if(!deps||deps.some((x,i)=>!Object.is(x,next[i]))){
    cleanup?.();deps=next;cleanup=cb();
   }
  }};
 return (...args)=>useStats(A,...args);
}
const readCount=[],accounts=[{broker:"toss",environment:"real"},{broker:"kis",environment:"real",productCode:"01"}];
const quote={symbol:"DEMO",price:110,asOf:new Date(now).toISOString(),provider153:"toss"};
const snapshot=async(action,p,account)=>{
 readCount.push([action,p.interval,p.instrument.symbol,account.broker]);
 return {rows:[row("2026-12-29T01:01Z",100,45),row("2026-12-29T06:42Z",97,16),row("2026-12-29T13:27Z",109,4)]};
};
const view=create(),wait=()=>new Promise(r=>setTimeout(r,0));
const old=frame([row("2026-12-28",100)],us,"1w");
assert.equal(view(true,us,accounts,snapshot,quote,old,0).volume,null);
await wait();
assert.deepEqual(view(true,us,accounts,snapshot,quote,old,0),expected);
for(let i=0;i<8;i++)assert.deepEqual(view(true,us,accounts,(...args)=>snapshot(...args),
 {...quote,price:100+i},{...old},0),expected);
assert.deepEqual(readCount,[["candles","1m","DEMO","toss"]]);
assert.deepEqual(view(true,us,accounts,snapshot,quote,frame(minute,us,"30m"),0),expected);
assert.equal(readCount.length,1);
assert.equal(view(true,{...us,symbol:"OTHER"},accounts,snapshot,quote,null,0).open,null);
const direct={symbol:"DEMO",open:200,high:201,low:191,volume:0};
assert.deepEqual(view(true,us,accounts,snapshot,direct,null,0),clean(direct));
assert.equal(view(false,us,accounts,snapshot,direct,null,0),direct);

now=stamp("2026-12-29T16:05:00Z");
const history=[row("2026-12-28",900,888),row("2026-12-29",100,5)];
for(const period of ["1d","1w","1mo"]){
 const daily=frame(history,us,period);
 assert.equal(daily.stats158.open,100);
 assert.equal(daily.stats158.volume,5);
 assert.deepEqual(view(true,us,accounts,snapshot,quote,daily,0),clean(history[1]));
}
assert.equal(readCount.length,1);
reset();
assert.equal(view(true,us,accounts,snapshot,quote,null,0).open,null);
// During regular hours the same official daily bar should win, even
// while an intraday view contains earlier overnight highs.
const intraday=frame(minute,us,"30m");
const sessionView=create(),regularQuote={...quote,asOf:new Date(now).toISOString()};
let dailyReads=0;
const readDaily=async(action,p)=>{
 assert.equal(action,"candles");assert.equal(p.interval,"1d");dailyReads++;
 return {rows:[row("2026-12-29T14:00:00+09:00",108,545)]};
};
sessionView(true,us,accounts,readDaily,regularQuote,intraday,0);
await wait();
const verified={open:108,high:110,low:107,volume:545};
for(let i=0;i<5;i++)assert.deepEqual(sessionView(true,us,accounts,readDaily,regularQuote,intraday,0),verified);
assert.equal(dailyReads,1);
assert.deepEqual(sessionView(true,us,accounts,readDaily,regularQuote,frame(minute,us,"5m"),0),verified);
assert.equal(dailyReads,1);

// KIS and public daily sources must not turn an unknown volume into zero.
const gapWeek=frame([row("2026-12-21",101,null),row("2026-12-22",102,9)],us,"1w").bars[0];
assert.equal(gapWeek.noVolume158,true);
assert.equal(frame([gapWeek],us,"1w").bars[0].noVolume158,true);
assert.equal(frame([row("2026-12-21",101,0)],us,"1w").bars[0].noVolume158,undefined);
const parsed=test158.Nk({timestamp:[now/1000],indicators:{quote:[{open:[10],high:[11],low:[9],close:[10]}]}},true);
assert.equal(parsed[0].volume,null);
const legacy=create(),withoutToss=[accounts[1]];
const partial={...regularQuote,provider153:"kis",high:111,low:102,volume:0};
const legacyChart={period:"1W",bars:[row("2026-12-28",806,501)]};
let reads=0;
const readKis=async(action,p,account)=>{
 assert.equal(action,"candles");assert.equal(p.interval,"1d");assert.equal(account,withoutToss[0]);reads++;
 return [row("2026-12-28",91,797),row("2026-12-29",106,101)];
};
legacy(true,us,withoutToss,readKis,partial,legacyChart,0);
await wait();
assert.deepEqual(legacy(true,us,withoutToss,readKis,partial,legacyChart,0),{open:106,high:111,low:102,volume:0});
assert.equal(reads,1);
assert.deepEqual(legacy(true,us,withoutToss,readKis,partial,{period:"1D",bars:[row("2026-12-29",105,375)]},0),
 {open:105,high:111,low:102,volume:0});
assert.equal(reads,1);
now=stamp("2026-12-27T18:00:00Z");
const closed=create(),closingQuote={...quote,asOf:"2026-12-24T18:00:00Z"};
const closedChart=frame([row("2026-12-24",99,787)],us,"1mo");
assert.deepEqual(closed(true,us,accounts,readDaily,closingQuote,closedChart,0),
 {open:99,high:101,low:98,volume:787});
const stale={...closingQuote,asOf:"2026-12-23T21:00:00Z"};
assert.equal(test158.window158(us,now,stale).day,"2026-12-27");
now=stamp("2026-12-28T01:10:00Z");
assert.deepEqual(test158.window158(us,now,closingQuote),{day:"2026-12-28",regular:false});
console.log("PASS regular and extended session OHLCV, KIS and public fallback, volume zero, DST, holiday, interval independence and symbol isolation");
