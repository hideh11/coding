// Offline CME master, KIS best quotes and selector tests. No external requests.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const app=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.invalid/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("offline only");
const api=Function("exports",app.split("yv();var Sv=")[0]+
  "yv();watchSlot140=async(_,active)=>active();"+
  "Object.assign(exports,{strike157,selectCall157,optionBook148,optionScale148,lock:()=>Bu(),master:fn=>{$c=fn}});})();return exports")({});
const now=Date.parse("2026-12-29T16:30:00Z");
Date.now=()=>now;
const user={broker:"kis",environment:"real",productCode:"08"};
const fixed=(width,fields)=>{
  const row=Buffer.alloc(width,32);
  for(const [offset,text] of Object.entries(fields))row.write(String(text),Number(offset),"ascii");
  return row;
};
const future=root=>fixed(223,{0:root+"H27",132:"CME",142:root,217:"11NN50"});
function opt(strike,root="ES",day=29,extra={}){
  const prefix=day===31?root+"MZ26":"5"+root[0]+(day===29?"B":"C")+"Z26";
  return fixed(344,{0:prefix+" C"+strike,35:"50",37:"202612"+day,82:"CME call",132:"CME",
    142:prefix.slice(0,3),152:"4",155:"2",160:"-2",165:"0.05",193:root==="ES"?"50":"20",
    217:"C",218:strike,238:root,248:root+"H27",280:root+"H27",336:"202612",342:"I1",...extra});
}
const calls=[opt(6000),opt(5980),opt(6020),opt(5990),opt(6010),opt(6040),opt(5950),
  opt(6000,"ES",30),opt(6000,"ES",31),opt(22250,"NQ"),opt(22500,"NQ"),opt(22300,"NQ",31),
  opt(22200,"NQ",29,{248:"NQM27"}),opt(22300,"NQ",29,{217:"P"}),opt(22300,"NQ",30,{132:"OTHER"})];
let files=0;
api.master(async name=>{
  files++;
  const rows=name==="ffcode.mst"?[future("ES"),future("NQ")]:calls;
  const buffer=Buffer.concat(rows.flatMap(row=>[row,Buffer.from("\r\n")]));
  return {at:now,expectedBytes:buffer.length,stream:new ReadableStream({start(c){c.enqueue(buffer);c.close()}})};
});
let seen=[];
const payload=(data={},meta={})=>({output1:{quot_date:"20261230",quot_time:"012958",last_price:"9999999",...meta},
  output2:[{bid_price:"147400",bid_qntt:"20",ask_price:"147500",ask_qntt:"4",...data}]});
const empty=()=>payload({ask_qntt:"0"});
async function get(root="ES",s=7484.29,reply=()=>payload(),accounts=[user],active=()=>true){
  seen=[];
  return api.selectCall157({root},s,accounts,async(action,params,account)=>{
    seen.push({action,params,account});
    const item=params.instrument;
    return api.optionBook148(item,reply(item,seen.length),api.optionScale148(item));
  },now,active);
}
assert.equal(api.strike157("ES",7484.29),6000);
assert.equal(api.strike157("ES",7437.5),6000);
assert.equal(api.strike157("NQ",27924.635),22300);
assert.equal(api.strike157("NQ",28020.65),22400);
for(const bad of [NaN,0,-1,Infinity,null])assert.equal(await get("ES",bad),null);
for(const a of [{...user,environment:"paper"},{...user,productCode:"01"},{broker:"toss"}])
  assert.equal(await get("ES",7484,undefined,[a]),null);
assert.equal(await get("MES"),null);
assert.equal(files,0);
const es=await get("ES",7484.29,()=>payload());
assert.equal(files,2);
assert.equal(es.symbol,"5EBZ26 C6000");assert.equal(es.frontSymbol,"ESH27");
assert.equal(es.expiryMs,Date.parse("2026-12-29T21:00Z"));
assert.equal(es.target,6000);assert.equal(es.strike,6000);
assert.equal(es.time,now-2000);assert.equal(es.mid,1474.5);assert.equal(es.strike+es.mid,7474.5);
assert.equal(seen.length,1);assert.equal(seen[0].account,user);assert.equal(seen[0].action,"book");
assert.deepEqual(seen[0].params,{instrument:es.contract,option148:true});
const nq=await get("NQ",27924.635,()=>payload({bid_price:"553800",ask_price:"554100"}));
assert.equal(nq.symbol,"NQMZ26 C22300");assert.equal(nq.frontSymbol,"NQH27");
assert.equal(nq.target,22300);assert.equal(nq.strike+nq.mid,27839.5);
const other=await get("ES",7484.29,(_,count)=>count===1?empty():payload());
assert.equal(other.symbol,"5ECZ26 C6000");
const nearby=await get("ES",7484.29,item=>item.strike===6000?empty():payload());
assert.equal(nearby.target,6000);assert.equal(nearby.strike,5990);
assert.equal(nearby.strike+nearby.mid,7464.5);
const missing=await get("NQ",28020.65,()=>payload());
assert.equal(missing.symbol,"5NBZ26 C22500");assert.equal(missing.target,22400);
assert.equal(await get("ES",5000),null);assert.equal(seen.length,0);
for(const bad of [empty(),payload({bid_price:"0"}),payload({bid_qntt:"0"}),
  payload({bid_price:"147501"}),payload({}, {quot_time:"011459"}),payload({}, {quot_time:"013020"})]){
  assert.equal(await get("ES",7484,()=>bad),null);assert.equal(seen.length,6);
}
assert.equal(await get("ES",7484,()=>payload({}, {srs_cd:"wrong"})),null);assert.equal(seen.length,1);
assert.equal(await get("ES",7484,()=>{throw Error("busy")}),null);assert.equal(seen.length,1);
let alive=true;
assert.equal(await get("ES",7484,()=>{alive=false;return payload()},[user],()=>alive),null);
assert.equal(await get("ES",7484,()=>{api.lock();return payload()}),null);
console.log("PASS ES/NQ rounding, nearest exact expiry, bounded ITM substitutions, KIS two-sided scale, freshness and session isolation");
