import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(process.argv[2],"utf8");
const section=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const bars=Array.from({length:21},(_,i)=>({close:100*Math.exp((i%2)*0.01)}));
let fail=false,late;
const {term123,volatility123,useTheory123}=new Function("Jp","Eu","rd","yL",section("function one114Class(","function one114Groups(")+section("function volatility123(","function ih()")+"return {term123,volatility123,useTheory123}")(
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
render();await flush();
assert.equal(values.vol,"16.29");assert.equal(values.rate,"4.125");assert.equal(values.spot,"110");assert.equal(values.yield,"0");
render().change("term","7");render(item,{symbol:item.symbol,expiry:"20270310"});assert.equal(values.term,"7");
render({...item,symbol:"OTHER",underlying:"WAIT"});await flush();
fail=true;render();await flush();late({symbol:"WAIT",price:990});await flush();
assert.equal(values.spot,"110");assert.equal(values.vol,"20");assert.equal(values.rate,"0");assert(render().label("rate","금리").includes("가정"));
fail=false;render().reset();render().change("spot","123");await flush();assert.equal(values.spot,"123");assert.equal(values.rate,"4.125");
assert(!/auto123|\bco\b|\bWs\b|\bJs\b/.test(section("qv=async()=>",",Uv=async()=>")));
console.log("PASS theory defaults, delayed results, override, reset, order separation");
