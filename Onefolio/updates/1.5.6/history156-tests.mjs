// Replay local fixtures through the chart loader and its real normalization path.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const src=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.invalid/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("no network");
new Function(src.split("yv();var Sv=")[0]+
 'yv();globalThis.test156={stockChart156,normalize156,sessions156,usDay156,visible141,chartDay149,tossRead156,reset:()=>Bu()};})();')();
const {stockChart156:load,normalize156:normalize,sessions156:stats,usDay156,visible141,chartDay149,tossRead156,reset}=test156;
const us={kind:"stock-us",exchange:"NASD",currency:"USD",symbol:"DEMO"};
const kr={kind:"stock-kr",exchange:"KRX",currency:"KRW",symbol:"000000"};
const row=(time,i=1)=>({time,open:i,high:i+1,low:i,close:i+.5,volume:10});
const kis={broker:"kis",environment:"real",productCode:"01"};
const toss={broker:"toss",environment:"real"};
const config={item:us,period:"1m",selected:kis,accounts:[kis,toss],pause:async()=>{},external:async()=>[]};
let now=Date.parse("2026-12-29T20:00:00-05:00");
Date.now=()=>now;
const data=Array.from({length:1440},(_,i)=>row(new Date(now-(1439-i)*60000).toISOString(),i+1));
const wire=r=>({timestamp:r.time,currency:"USD",openPrice:String(r.open),closePrice:String(r.close),
 highPrice:String(r.high),lowPrice:String(r.low),volume:String(r.volume)});
let calls=0,early=0;
async function read(action,p,account){
 assert.equal(action,"candles");assert.equal(account,toss);
 assert.equal(p.interval,"1m");assert.equal(p.count,200);
 assert.equal(p.instrument,us);assert.equal(p.chart156,true);
 calls++;
 return tossRead156(p,async(path,q)=>{
  assert.equal(path,"/api/v1/candles");
  const page=data.filter(r=>!q.before||r.time<=q.before).slice(-200);
  return {candles:page.map(wire).reverse(),nextBefore:page[0].time===data[0].time?null:page[0].time};
 });
}
const full=await load({...config,read,progress:r=>{early=r.bars.length}});
assert.equal(full.provider,"toss");
assert.equal(calls,8);assert.equal(early,200);
assert.equal(full.bars.length,1440);
assert.equal(full.bars[0].time,"2026-12-28T20:00");
assert.equal(full.bars.at(-1).time,"2026-12-29T19:59");
assert.deepEqual(full.sessions,{day:480,pre:330,date:"2026-12-29"});
for(const [period,count] of [["1m",1440],["5m",288],["30m",48],["60m",25]]){
 const out=await load({...config,read,period});
 assert.equal(out.bars.length,count);
 assert.equal(out.bars.reduce((a,b)=>a+b.volume,0),14400);
 assert.deepEqual(out.sessions,full.sessions);
 if(period==="60m"){
  const open=out.bars.find(r=>r.time.endsWith("T09:30"));
  assert.equal(open.open,811);assert.equal(open.volume,600);
  assert.equal(out.bars.find(r=>r.time.endsWith("T09:00")).volume,300);
  assert.equal(out.bars.find(r=>r.time.endsWith("T15:30")).volume,300);
  assert.equal(out.bars.find(r=>r.time.endsWith("T16:00")).volume,600);
 }
}
assert.equal(calls,8);
const incomplete=await load({...config,read:async(...args)=>{
 if(args[1].before)throw Error("unavailable");
 return read(...args);
},force:true});
assert(incomplete.partial);
assert.deepEqual(incomplete.bars,full.bars);
const open=Date.parse("2026-12-28T20:00:00-05:00");
assert.equal(usDay156("2026-12-31T20:00"),"2027-01-01");
assert.equal(usDay156("2026-12-31T19:59"),"2026-12-31");
const stamps=["2026-12-29T10:00:00+09:00","2026-12-29T10:01:00+09:00",
 "2026-12-29T18:00:00+09:00","2026-12-29T18:01:00+09:00",
 "2026-12-29T23:30:00+09:00","2026-12-29T23:31:00+09:00"];
const sparse=normalize(stamps.map(s=>row(s)),us,true,now);
assert.deepEqual(sparse.map(r=>r.time.slice(11)),["19:59","20:00","03:59","04:00","09:29","09:30"]);
assert.deepEqual(stats(sparse),{date:"2026-12-29",day:2,pre:2});
assert.equal(stats(sparse.map(r=>({...r,volume:0}))).pre,0);
assert.equal(visible141(sparse,"2026-12-29",false,true).length,5);
assert.equal(visible141(sparse,"2026-12-29",false,false).length,4);
now=open;
assert.equal(chartDay149({...us,toss156:true},"America/New_York"),"2026-12-29");
assert.equal(chartDay149(us,"America/New_York"),"2026-12-28");
assert.equal(normalize(stamps.map(s=>row(s)),us,true,now).length,2);
now=Date.parse("2026-12-30T12:00:00Z");
assert.equal(normalize([row("2026-07-07T09:01:00+09:00")],us,true,now)[0].time,"2026-07-06T20:00");
assert.equal(normalize([row("2026-07-07T17:01:00+09:00")],us,true,now)[0].time,"2026-07-07T04:00");
assert.equal(normalize([row("2026-07-07T13:00:00+09:00")],us,false,now)[0].time,"2026-07-07");
assert.equal(normalize([row("2026-12-29T14:00:00+09:00")],us,false,now)[0].time,"2026-12-29");
assert.equal(normalize([row("2026-12-29T08:01:00+09:00")],kr,true,now)[0].time,"2026-12-29T08:00");
assert.deepEqual(normalize([row("broken"),row("2027-01-01T00:00:00Z"),row("2026-12-26T11:55:31Z")],us,true,now),[]);
for(const item of [kr,us]){
 const day=item===kr?"T00:00:00+09:00":"T14:00:00+09:00";
 const rows=["11-30","12-01","12-04","12-28","12-29"].map((x,i)=>row("2026-"+x+day,i+1));
 for(const [period,count] of [["1D",5],["1W",2],["1M",2]]){
  const result=await load({...config,item,period,force:true,read:async(action,p,account)=>{
   assert.equal(p.interval,"1d");assert.equal(account,toss);
   return {rows,nextBefore:null};
  }});
  assert.equal(result.provider,"toss");assert.equal(result.bars.length,count);
  assert.equal(result.bars.at(-1).time,period==="1D"?"2026-12-29":period==="1W"?"2026-12-28":"2026-12-01");
  assert.equal(result.bars.at(-1).close,5.5);
  assert.equal(result.bars.reduce((v,r)=>v+r.volume,0),50);
 }
}
for(const period of ["1m","5m","30m","60m"]){
 const result=await load({...config,item:kr,period,force:true,read:async(_,p)=>{
  assert.equal(p.interval,"1m");
  return {rows:[{...row("2026-12-29T08:01:00+09:00"),volume:0},row("2026-12-29T08:02:00+09:00")]};
 }});
 assert.equal(result.provider,"toss");assert.equal(result.sessions,null);
 assert.equal(result.bars[0].time,"2026-12-29T08:00");
 assert.equal(result.bars.length,period==="1m"?2:1);
}
const backup=[row("2026-12-29T15:59")];
for(const provider of ["kis","public","empty"]){
 const visits=[];
 const res=await load({...config,force:true,read:async(action,p,a)=>{
  visits.push(a.broker);
  if(a===toss){if(provider==="kis")return {rows:[]};throw Error("no feed")}
  return provider==="kis"?backup:[];
 },external:async()=>{visits.push("public");return provider==="public"?backup:[]}});
 assert.equal(res.provider,provider);
 assert.deepEqual(visits,provider==="kis"?["toss","kis"]:["toss","kis","public"]);
 assert.deepEqual(res.bars,provider==="empty"?[]:backup);
}
let visits=0;
assert.equal(await load({...config,item:{kind:"option-us"},read:async()=>{visits++}}),null);
assert.equal(visits,0);
const old=await load({...config,force:true,read:async()=>{visits++;reset();return {rows:data}}});
assert.equal(old,null);assert.equal(visits,1);
let active=true;
assert.equal(await load({...config,valid:()=>active,read,pause:async()=>{active=false}}),null);
console.log("PASS 1,440 US minutes via 8 overlapping pages, session boundaries, DST, KR, all 7 periods, fallback, partial history and cancelled reads");
