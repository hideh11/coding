import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(process.argv[2],"utf8");
const section=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const now126=Date.parse("2026-03-31T22:00:00Z");
Date.now=()=>now126;
const bars=Array.from({length:21},(_,i)=>({time:new Date(now126-(20-i)*86400000).toISOString(),close:100*Math.exp((i%2)*0.01)}));
let fail=false,late;
const {term123,volatility123,useTheory123,xL}=new Function("Jp","Eu","rd","yL",section("function nd(e){if(e===1/0","var $p=")+section("function one114Class(","function one114Groups(")+section("function volatility123(","function ih()")+"return {term123,volatility123,useTheory123,xL}")(
 async()=>fail?[]:bars,async i=>i.symbol==="WAIT"?new Promise(r=>late=r):{symbol:i.symbol,price:110},
 async()=>[],async()=>({meta:{regularMarketPrice:4.125,regularMarketTime:fail?0:Date.now()/1000}})
);
const item={kind:"option-us",optionUnderlyingType:"stock",symbol:"ABCM27C100",underlying:"ABC",expiry:"2027-03",optionCycle118:"monthly"};
const now=Date.parse("2027-03-01T18:00:00Z");
assert.deepEqual(term123(item,null,now),["18","추정"]);
assert.deepEqual(term123(item,{symbol:item.symbol,days123:12},now),["12","한투"]);
assert.deepEqual(term123(item,{symbol:"other",days123:5},now),["18","추정"]);
assert.deepEqual(term123({...item,optionCycle118:"weekly"},null,now),["","미확인"]);
assert.equal(volatility123(bars),16.29);
const state=[],values={};let i=0;
const hooks={useState(x){const n=i++;return [state[n]??x,v=>state[n]=typeof v==="function"?v(state[n]??x):v]},
 useRef(v){return state[i++]??={current:v}},
 useEffect(fn,deps){const n=i++,key=JSON.stringify(deps);if(state[n]?.key!==key){state[n]?.cleanup?.();state[n]={key,cleanup:fn()}}}};
const edit=Object.fromEntries(["spot","term","vol","rate","yield"].map(k=>[k,x=>values[k]=x]));
function render(f=item,v=null){i=0;return useTheory123(hooks,f,v,edit)}
const flush=()=>new Promise(r=>setImmediate(r));
render();await flush();render();
assert.equal(render().label("term","잔존 만기"),"잔존 만기");
assert.equal(values.vol,"16.29");assert.equal(values.rate,"4.125");assert.equal(values.spot,"110");assert.equal(values.yield,"0");
render().change("term","7");render(item,{symbol:item.symbol,expiry:"20270310"});assert.equal(values.term,"7");
render({...item,symbol:"OTHER",underlying:"WAIT"});await flush();
fail=true;render();await flush();render();late({symbol:"WAIT",price:990});await flush();
assert.equal(values.spot,"110");assert.equal(values.vol,"");assert.equal(values.rate,"0");assert(render().label("rate","금리").includes("가정"));
fail=false;render().reset();render().change("spot","123");await flush();assert.equal(values.spot,"123");assert.equal(values.rate,"4.125");
assert(!/auto123|\bco\b|\bWs\b|\bJs\b/.test(section("qv=async()=>",",Uv=async()=>")));
console.log("PASS theory defaults, delayed results, override, reset, order separation");
const testItem={...item,symbol:"SAMPLE",optionType:"call",strike:100,expiry:"2026-04-30"};
const calls=bars.map(({time,close},i)=>({time:time.slice(0,10),volume:15,close:xL({spot:close,strike:100,timeToExpiryYears:(50-i)/365,volatility:.35,riskFreeRate:.04125,dividendYield:0,optionType:"call"})}));
function daily(rows){i=0;return useTheory123(hooks,testItem,null,edit,rows,"4.125","0")}
daily(calls);await flush();daily(calls);
assert.equal(values.vol,"35");
assert.match(daily(calls).label("vol","연 변동성"),/30일 평균 IV · 21일/);
daily(calls).change("vol","23");daily([]);assert.equal(values.vol,"23");
daily(calls).reset();daily(calls);await flush();daily(calls);assert.equal(values.vol,"35");
console.log("PASS selected contract 30-day IV priority, sample size, override and reset");
