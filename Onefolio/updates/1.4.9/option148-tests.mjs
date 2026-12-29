// Offline verification of the app's real master reader, KIS dispatch and call selector.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const app=readFileSync(process.argv[2],"utf8");
function slice(begin,end){
 const i=app.indexOf(begin),j=app.indexOf(end,i+begin.length);
 assert(i>=0 && j>i,begin+" ... "+end);
 return app.slice(i,j);
}
const code = slice("var Ik=","function fL(") + slice("const special142=", "function reopen142(") +
 slice("// CME ES/NQ calls.", "// End of CME options 148.") + slice("function hh(", "async function dw(");
assert.match(code,/optionBook148\(n,i,c\)/);
assert.match(code,/optionScale148\(n\)/);

function fixed(width,fields){
 const b=Buffer.alloc(width,32);
 for(const [pos,value] of Object.entries(fields))b.write(String(value),Number(pos),"ascii");
 return b;
}
function future(root="ES",symbol=root+"H27",extra={}){
 return fixed(223,{0:symbol,132:"CME",142:root,217:"11NN50",...extra});
}
function call(strike=100,prefix="5EBZ26",date="20261229",root="ES",extra={}){
 return fixed(344,{0:prefix+" C"+strike,35:"50",37:date,82:"Test",132:"CME",142:prefix.slice(0,3),
   152:"4",155:"2",160:"-2",165:"0.05",193:root==="ES"?"50":"20",217:"C",218:strike,238:root,
   248:root+"H27",280:root+"H27",336:date.slice(0,6),342:"I1",...extra});
}
const synthetic=()=>({broker:"kis",productCode:"08",environment:"real",id:"test"});
const open=()=>true;
const now=Date.parse("2026-12-29T16:30:00Z");
const level={bid_qntt:"3",ask_qntt:"2",bid_price:"737510",ask_price:"737600"};
const meta={quot_date:"20261230",quot_time:"013000"};
const book=(fields={},rows=[level])=>({output1:{...meta,...fields},output2:rows});
function fixture(calls=[call()],futures=[future(),future("NQ")]){
 let epoch=1,loads=0;
 const api=Function("tn","bn","watchSlot140",code+
   "\n;return {option148, optionScale148, observed148, expiry148, ov, inject:fn=>{$c=fn}}")
    (()=>epoch,rows=>rows,async(account,active)=>active());
 api.inject(async filename=>{
   loads++;
   const bytes=Buffer.concat((filename==="ffcode.mst"?futures:calls).flatMap(r=>[r,Buffer.from("\r\n")]));
   return {at:Date.now(),expectedBytes:bytes.length,stream:new ReadableStream({start(c){c.enqueue(bytes);c.close()}})};
 });
 const seen=[],account=synthetic();
 const fetch=(reply=()=>book(),t=now,root="ES",symbol=root+"H27",acct=account,active=open,usable)=>
   api.option148(root,symbol,acct,async(action,params,credentials)=>{
     assert.equal(credentials,acct);assert.equal(action,"book");assert.equal(params.option148,true);
     return api.ov({action,params:JSON.parse(JSON.stringify(params)),credentials},(url,tr,query)=>{
       assert.equal(url,"/uapi/overseas-futureoption/v1/quotations/opt-asking-price");
       assert.equal(tr,"HHDFO86000000");assert.deepEqual(query,{SRS_CD:params.instrument.symbol});
       seen.push(query.SRS_CD);
       return reply(query.SRS_CD);
     });
   },active,t,usable);
 return {api,fetch,seen,account,loads:()=>loads,lock:()=>epoch++};
}
{
 const f=fixture();
 for(const bad of [null,{...f.account,productCode:"01"},{...f.account,environment:"paper"},{...f.account,broker:"toss"}])
   assert.equal(await f.fetch(undefined,now,"ES","ESH27",bad),null);
 for(const closed of ["2026-12-25T15:00Z","2026-12-26T17:00Z","2026-12-29T22:30Z","2026-12-24T18:25Z"])
   assert.equal(await f.fetch(undefined,Date.parse(closed)),null);
 assert.equal(await f.fetch(undefined,now,"MES"),null);
 assert.equal(await f.fetch(undefined,now,"ES","ESH27",f.account,()=>false),null);
 assert.equal(f.loads(),0);assert.deepEqual(f.seen,[]);
}
{
 const f=fixture([call(4200),call(2100),call(),call(18500,"5NBZ26","20261229","NQ"),
   call(10,"5EBZ26","20261229","ES",{132:"OPRA"}),call(20,"5EBZ26","20261229","ES",{152:"1"}),
   call(30,"5EBZ26","20261229","ES",{248:"ESM27"}),call(40,"5EBZ26","20261229","ES",{217:"P"}),
   call(50,"5EBZ26","20261228"),call(60,"5EBZ26","20261229","ES",{280:"NQH27"}),
   call(75,"5ECZ26","20261230")],
   [future("ES","ESM27",{217:"10NN50"}),future("ES","ESH27",{217:"01NN50"}),future("NQ")]);
 const [es,nq]=await Promise.all([f.fetch(),f.fetch(undefined,now,"NQ")]);
 assert.deepEqual(es,{symbol:"5EBZ26 C100",frontSymbol:"ESH27",strike:100,bid:7375.1,ask:7376,
     observedMs:now,expiryMs:Date.parse("2026-12-29T21:00Z")});
 assert.equal(nq.symbol,"5NBZ26 C18500");
 assert.equal(f.loads(),2);
 assert.deepEqual(await f.fetch(),es);assert.equal(f.seen.length,2);
 assert.equal(await f.fetch(undefined,now,"ES","ESM27"),null);
 assert.throws(()=>f.api.optionScale148({symbol:es.symbol,strike:99}));
}
{
 const f=fixture([call(300),call(200),call(100),call(20,"5ECZ26","20261230")]);
 const q=await f.fetch(sym=>sym.endsWith("100")?book({},[{...level,ask_qntt:"0"}]):
   sym.endsWith("200")?book({},[{...level,ask_price:"721000"}]):book({},[{...level,ask_price:"738000"},level]));
 assert.deepEqual(f.seen,["5EBZ26 C100","5EBZ26 C200","5EBZ26 C300"]);
 assert.equal(q.strike,300);assert.equal(q.ask,7376);
 assert.equal((await f.fetch(undefined,now+30000)).strike,100);
}
{
 const f=fixture([call(100),call(200),call(300)]);
 const best=await f.fetch(s=>s.endsWith("100")?book({},[{...level,ask_price:"747600"}]):book(),
   now,"ES","ESH27",f.account,open,q=>q.ask-q.bid<35);
 assert.equal(best.strike,200);assert.deepEqual(f.seen,["5EBZ26 C100","5EBZ26 C200"]);
}
{
 const f=fixture(Array.from({length:14},(_,i)=>call((i+1)*100)));
 const reply=sym=>sym.endsWith("C900")?book():book({},[]);
 assert.equal(await f.fetch(reply),null);assert.equal(f.seen.length,6);
 assert.equal(await f.fetch(reply,now+1000),null);assert.equal(f.seen.length,6);
 assert.equal((await f.fetch(reply,now+30000)).strike,900);
 assert.deepEqual(f.seen,[1,2,3,4,5,6,1,7,8,9].map(i=>"5EBZ26 C"+i*100));
 assert.equal((await f.fetch(reply,now+60000)).strike,900);
 assert.equal(f.seen.length,16);
 assert.equal((await f.fetch(undefined,now+90000)).strike,100);
 assert.equal((await f.fetch(undefined,now+120000)).strike,100);
}
{
 const f=fixture([call(),call(200)]);
 assert.equal(await f.fetch(()=>{throw Error("rate limit")}),null);
 assert.equal(await f.fetch(undefined,now+10000),null);
 assert.deepEqual(f.seen,["5EBZ26 C100"]);
 assert.equal((await f.fetch(undefined,now+30000)).strike,100);
 f.lock();assert.equal(await f.fetch(()=>{f.lock();return book()},now+30001),null);
 assert.equal(f.seen.length,3);
}
{
 for(const failure of [book({quot_time:"011459"}),book({quot_time:"013010"}),book({quot_date:"20261330"}),
   book({srs_cd:"5EBZ26 C200"}),book({exch_cd:"OPRA"}),book({crc_cd:"KRW"}),book({quot_time:""}),
   book({},[{...level,bid_qntt:"0"}]),book({},[{...level,ask_qntt:"-1"}]),book({},[{...level,bid_price:"1e4"}])]){
   const f=fixture();assert.equal(await f.fetch(()=>failure),null);
 }
 const f=fixture();
 assert.equal(f.api.observed148({date:"20261229",time:"103000555"},now+555),now+555);
 assert.equal(f.api.observed148({date:"20261230",time:"011500"},now),now-900000);
 assert.equal(f.api.observed148({date:"20261229",time:"163000"},now),now);
}
{
 const f=fixture([call(),call(50,"5ECZ26","20261230")]);
 assert.equal((await f.fetch(name=>name.endsWith("100")?book({},[]):book())).strike,50);
 const after=Date.parse("2026-12-29T21:00Z");
 const next=await f.fetch(()=>book({quot_date:"20261230",quot_time:"060000"}),after);
 assert.equal(next.symbol,"5ECZ26 C50");
 const seven=fixture([call(100,"1EBF27","20270105")]);
 assert.equal((await seven.fetch()).symbol,"1EBF27 C100");
 const eight=fixture([call(100,"1ECF27","20270106")]);
 assert.equal(await eight.fetch(),null);assert.equal(eight.seen.length,0);
}
{
 const {api}=fixture();
 for(const [prefix,date,expected] of [
   ["ESMZ26","20261231","2026-12-31T21:00Z"],["4EDZ26","20261224","2026-12-24T18:00Z"],
   ["3ESM27","20270617","2027-06-17T20:00Z"],["3ESF27","20270114",null],["OESH27","20270319","2027-03-19T13:30Z"],["OESM26","20260618","2026-06-18T13:30Z"],
   ["OESZ26","20261218","2026-12-18T14:30Z"],["1EAM27","20270607","2027-06-07T20:00Z"],
   ["1ESF27","20270101",null],["5EBZ26","20261230",null],["ESMZ26","20261224",null]
 ]){
   const row=call(100,prefix,date);
   assert.equal(api.expiry148(row,"ES",prefix+" C100",100),expected?Date.parse(expected):0,prefix);
 }
}
console.log("PASS CME ES/NQ nearest expiry, lowest tradable strike, KIS books, session clock, account isolation and pacing");
