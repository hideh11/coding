// Offline contract, OI and KIS quote tests. No API keys, broker or remote data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(process.argv[2],"utf8");
function part(start,stop){
  const i=app.indexOf(start),j=app.indexOf(stop,i+start.length);
  assert(i>=0&&j>i,start);
  return app.slice(i,j);
}
const scripts=[part("var Ik=","function fL("),part("const special142=","function reopen142("),
  part("// CME ES/NQ calls.","// End of CME options 148."),part("// KIS chain 149.","// End KIS chain 149."),
  part("function hh(","async function dw(")].join("\n");
function raw(size,parts){
  const row=Buffer.alloc(size,32);
  for(const [k,v] of Object.entries(parts))row.write(String(v),+k,"ascii");
  return row;
}
const futures=(root,symbol=root+"H27",flags="11NN50")=>raw(223,{0:symbol,132:"CME",142:root,217:flags});
function row(root,series,side,strike,date,code,overrides={}){
  const stock=!["ES","NQ"].includes(root),prefix=series+" "+side+strike;
  return raw(344,{0:prefix,37:date,82:root==="AAPL"?"APPLE(5W) C123.5-202612":"TEST",
    132:stock?"OPRA":"CME",142:series.slice(0,-3),152:stock?5:4,160:stock?"0":"-2",
    193:stock?100:root==="ES"?50:20,217:side,218:strike,238:stock?"NAS":root,
    248:code,280:stock?"":code,336:date.slice(0,6),342:"A1",...overrides});
}
const masters={
 "ffcode.mst":[futures("ES","ESM27","10NN50"),futures("ES","ESH27","01NN50"),futures("NQ"),
    futures("ES","ESU27","00NN50")],
 "focode.mst":[row("ES","5EBZ26","C",7450,"20261229","ESH27"),row("ES","5EBZ26","P",7450,"20261229","ESH27"),
    row("ES","5EBZ26","C",7480,"20261229","ESH27",{132:"OPRA"}),
    row("ES","5EBZ26","C",7490,"20261229","ESH27",{280:"ESM27"}),
    row("ES","3ESH27","P",7450,"20270319","ESM27"),row("NQ","NQMZ26","C",28200,"20261231","NQH27"),
    row("ES","3ESM27","P",7450,"20270617","ESU27"),row("ES","3ESM27","C",7450,"20270617","ESU27"),
    row("ES","OESM27","C",7450,"20270617","ESM27"),row("ES","3ESK27","C",7490,"20270520","ESM27")],
 "fostkcode.mst":[row("AAPL","5AAPLZ26","C",123.5,"20261231","AAPL"),
    row("AAPL","5AAPLZ26","P",123.5,"20261231","AAPL"),row("AAPL","5AAPLZ26","C",125,"20261231","AAPL",{342:"I"}),
    row("AAPL","5AAPLZ26","C",120,"20261231","AAPL",{132:"HKEx"}),
    row("AAPL","5AAPLZ26","C",110,"20260231","AAPL"),row("AAPL","AAPL2Z26","C",100,"20261231","AAPL"),
    row("MCD","5McDZ26","P",260,"20261231","MCD"),row("MCD","5McDZ26","C",260,"20261231","MCD",{342:"I"}),
    row("JNJ","JNJF27","C",170,"20270115","JNJF27 C225.0"),row("BRK","BRKF27","C",450,"20270115","BRK/B")],
};
const head="Series Search Results for AAPL\r\nProductSymbol\tyear\tMonth\tDay\tInteger\tDec\tC/P\tCall\tPut\tPosition Limit\r\n";
const data=head+"AAPL \t\t2026\t12\t31\t123\t500\tC P \t0\t1500\t200000\r\n"+
 "AAPL \t\t2026\t12\t31\t125\t000\tC P \t\t250\t200000\r\n"+
 "AAPL1 \t\t2026\t12\t31\t123\t500\tC P \t300\t900\t200000\r\n";
let epoch=1,reads=0,network=0,active=true;
const now=Date.parse("2026-12-29T16:30:00Z");
class Clock extends Date {static now(){return now}}
const api=Function("Date","tn","watchSlot140","da","publicText145",scripts+
  "\n return {chain149,search149,quote149,equityBooks149,parseOcc149,ov,init:fn=>{$c=fn}}")(
   Clock,()=>epoch,async (account,valid)=>valid(),x=>x,async url=>{
     assert.equal(url,"https://marketdata.theocc.com/series-search?symbol=AAPL&symbolType=O&exchange=ALL&submit=Go");
     network++;return data;
   });
api.init(async filename=>{
  const body=Buffer.concat(masters[filename].flatMap(x=>[x,Buffer.from("\r\n")]));
  return {at:now,expectedBytes:body.length,stream:new ReadableStream({start(c){c.enqueue(body);c.close()}})};
});
const live=()=>active;
assert.deepEqual(await api.search149("",()=>false),[]);
assert.equal((await api.search149("apple"))[0].root,"AAPL");
assert.equal((await api.search149("nasdaq"))[0].root,"NQ");
assert.equal((await api.search149("mcd"))[0].root,"MCD");
assert.equal((await api.search149("BRKB"))[0].root,"BRK.B");
assert(!((await api.search149("JNJ")).length));
const stocks=await api.chain149("AAPL"),front=await api.chain149("ES"),all=await api.chain149("ES",live,now,true);
assert.deepEqual(stocks.map(x=>x.symbol),["5AAPLZ26 C123.5","5AAPLZ26 P123.5","5AAPLZ26 C125"]);
assert.equal(stocks[0].multiplier,100);
assert.equal(stocks[0].expiryMs,Date.parse("2026-12-31T21:00Z"));
assert.equal(front.length,2);assert.equal(all.length,6);
assert.equal(all[2].underlyingSymbol,"ESM27");assert.equal(front[0].underlyingSymbol,"ESH27");
// Juneteenth is observed on Friday 18 June 2027. Both the AM quarterly and
// the PM weekly mature on Thursday, but only the latter refers to September.
assert.deepEqual(all.slice(3).map(x=>[x.symbol,x.underlyingSymbol,x.expiryMs]),[
  ["OESM27 C7450","ESM27",Date.parse("2027-06-17T13:30Z")],
  ["3ESM27 C7450","ESU27",Date.parse("2027-06-17T20:00Z")],
  ["3ESM27 P7450","ESU27",Date.parse("2027-06-17T20:00Z")],
]);
assert(!all.some(x=>x.symbol==="3ESK27 C7490"));
assert.equal(front[1].side,"put");
assert.equal((await api.chain149("NQ"))[0].multiplier,20);
assert.deepEqual(await api.chain149("ES",live,Date.parse("2026-12-29T21:00Z")),[]);
assert.deepEqual(await api.chain149("AAPL",()=>false),[]);
const oi=await api.equityBooks149("AAPL",stocks,live);
assert.equal(oi.get(stocks[0].symbol).oi,0);
assert.equal(oi.get(stocks[1].symbol).oi,1500);
assert.equal(oi.get(stocks[1].symbol).iv,null);
assert.equal(oi.has(stocks[2].symbol),false);
assert.equal(api.parseOcc149("AAPL",data).get("2026-12-31|125000|put"),250);
assert.equal(api.parseOcc149("AAPL",data+"AAPL \t\t2026\t12\t31\t123\t500\tC P\t50\t1500\t200000").get("2026-12-31|123500|call"),null);
assert.equal(api.parseOcc149("MCD",data).size,0);
await api.equityBooks149("AAPL",stocks);await api.equityBooks149("ES",front);
assert.equal(network,1);
const account={broker:"kis",productCode:"08",environment:"real"};
const makeRead=(overrides={})=>async(action,params,credentials)=>{
  reads++;assert.equal(action,"quote");assert.equal(params.chain149,true);
  return api.ov({action,params:JSON.parse(JSON.stringify(params)),credentials},async (path,tr,query)=>{
    assert.equal(tr,"HHDFO55010000");assert.equal(path,"/uapi/overseas-futureoption/v1/quotations/opt-price");
    assert.deepEqual(query,{SRS_CD:params.instrument.symbol});
    return {output1:{bid_price:"100",ask_price:"110",last_price:"105",vol:"0",
      proc_date:"20261230",proc_time:"013000",expr_date:params.instrument.expiry.replaceAll("-",""),...overrides}};
  });
};
for(const rejected of [null,{...account,broker:"toss"},{...account,environment:"paper"},{...account,productCode:"01"}])
 assert.equal(await api.quote149(stocks[0],rejected,makeRead()),null);
assert.equal(await api.quote149({...stocks[0],strike:1},account,makeRead()),null);
assert.equal(await api.quote149(front[1],account,makeRead(),()=>false),null);
assert.equal(reads,0);
const [q0,q1]=await Promise.all([api.quote149(front[1],account,makeRead()),api.quote149(front[1],account,makeRead())]);
assert.equal(reads,1);assert.deepEqual(q0,q1);
assert.equal(q0.ask,1.1);assert.equal(q0.last,1.05);assert.equal(q0.volume,0);assert.equal(q0.observedMs,now);
assert.equal(q0.oi,null);assert.equal(q0.iv,null);
const q2=await api.quote149(stocks[0],account,makeRead({last_price:"",bid_price:"1.23",ask_price:"1.34"}));
assert.equal(q2.bid,1.23);assert.equal(q2.ask,1.34);assert.equal(q2.last,null);
epoch++;
for(const invalid of [{srs_cd:"wrong"},{crc_cd:"EUR"},{exch_cd:"CME"},{expr_date:"20270108"}])
 assert.equal(await api.quote149(stocks[0],{...account},makeRead(invalid)),null);
assert.equal(await api.quote149(stocks[0],account,async(...args)=>{active=false;return makeRead()(...args)},live),null);
console.log("PASS KIS 08 option chains, near/other underlying months, case-sensitive codes, quote scaling, account gating, OCC fractional strikes and missing OI");
