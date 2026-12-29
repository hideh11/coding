// Offline regressions of the packaged KIS read dispatcher. No network or auth.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const js=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("unexpected network access");
const t=Date.parse;
let now=t("2026-12-29T17:00:00Z");
Date.now=()=>now;
new Function(js.split("yv();var Sv=")[0]+
 'yv();globalThis.api={ov,market142,tickTime154,optionQuote151,Bu,set:listing=>listing148=listing};})();')();

const info={broker:"kis",environment:"real",productCode:"08"};
const contract=Object.freeze({kind:"option-us",underlying:"ES",symbol:"5EBZ26 C7450",
  optionType:"call",optionUnderlyingType:"future",strike:7450,exchange:"CME",currency:"USD",
  expiry:"2026-12",priceScale:.01,verified:true,broker:"kis"});
const expiry=t("2026-12-29T21:00:00Z");
function install(item=contract,front="ESH27",expiryMs=expiry){
  const list={session:api.market142().from,at:now,options:new Map([[item.symbol,item]]),
    front:new Map([[item.underlying,front]]),chains:new Map([[front,[{instrument:item,expiryMs}]]])};
  api.set(list);
  return list;
}
install();
const row={data_date:"20261230",data_time:"014012",last_qntt:"6",last_price:"7525",vol:"343"};
const meta={last_n_cnt:"0001",srs_cd:contract.symbol,exch_cd:"CME",crc_cd:"USD",expr_date:"20261229"};
const expected={symbol:contract.symbol,observedMs:t("2026-12-29T16:40:12Z"),tradePrice:75.25};
function request(rows=[row],header=meta,item=contract,account=info,beforeReply=()=>{}){
  return api.ov({action:"candles",params:{instrument:item,tick154:true},credentials:account},
    async(path,tr,params,method="GET")=>{
      assert.equal(method,"GET");
      assert.equal(path,"/uapi/overseas-futureoption/v1/quotations/opt-tick-ccnl");
      assert.equal(tr,"HHDFO55020200");
      assert.deepEqual(params,{SRS_CD:item.symbol,EXCH_CD:"CME",QRY_CNT:"40",START_DATE_TIME:"",
        CLOSE_DATE_TIME:"",QRY_TP:"Q",QRY_GAP:"",INDEX_KEY:""});
      beforeReply();
      return {output1:header,output2:rows};
    });
}
assert.deepEqual(await request(),expected);
assert.deepEqual(await request([row],[meta],{...contract,priceScale:100}),expected);
assert.deepEqual(await request([row,{...row,data_time:"013010",last_price:"100"}]),expected);
assert.deepEqual(await request([row,{...row,last_price:"7550"}]),{...expected,tradePrice:75.5});
assert.deepEqual(await request([{...row,data_date:"20261229",data_time:"050000"}]),
  {...expected,observedMs:t("2026-12-28T20:00:00Z")}); // Previous CME session
assert.deepEqual(await request([{...row,data_date:"20261223",data_time:"020000"}]),
  {...expected,observedMs:t("2026-12-22T17:00:00Z")});
for(const bad of [
  {data_time:"020001"},{data_time:"020060"},{data_time:"240000"},{data_time:"0140"},
  {data_date:"20261227"},{data_date:"20261226"},{data_date:"20261223",data_time:"015959"},
  {data_date:"20261229",data_time:"073000"},{data_date:"20261159"},{data_date:"20261232"},
  {data_date:null},{data_time:null},{time_zone:"unknown"},{utc_offset:"+14:01"},
  {last_qntt:"0"},{last_qntt:null},{last_qntt:undefined},{last_qntt:"1.2"},
  {last_price:"-1"},{last_price:"0"},{last_price:"x"},{last_price:"1e3"},
  {last_price:null,bid_price:"7524",ask_price:"7526",prpr:"7525"},{expr_date:"20261228"}
])assert.equal(await request([{...row,...bad}]),null,JSON.stringify(bad));
assert.equal(await request([]),null);
assert.equal(await request([row],{...meta,last_n_cnt:"0002"}),null);
assert.equal(await request([{...row,data_time:"",last_price:"123"} ,{...row,last_price:""}]),null);
assert.deepEqual(await request([{...row,data_date:"20261229",data_time:"104012",utc_offset:"-06:00"}]),expected);
assert.deepEqual(await request([{...row,data_date:"20261229",data_time:"164012"}],{time_zone:"UTC"}),expected);
assert.equal(await request([{...row,time_zone:"KST"}],{utc_offset:"+00:00"}),null);
// The actual KIS OESU24 example is stamped on Saturday in Seoul, Friday at CME.
const sample=api.tickTime154({data_date:"20240824",data_time:"024037"},{});
assert.equal(sample,t("2024-08-23T17:40:37Z"));
assert(api.market142(sample).until>sample);
for(const mixup of [{srs_cd:"5EBZ26 P7450"},{exch_cd:"OPRA"},{crc_cd:"KRW"}]){
  await assert.rejects(request([row],{...meta,...mixup}),/불일치/);
  await assert.rejects(request([{...row,...mixup}]),/불일치/);
}
for(const item of [{optionType:"put"},{underlying:"NQ"},{strike:7400},{expiry:"2026-11"},
  {kind:"future-us"},{exchange:"ICE"},{symbol:"UNKNOWN"},{optionUnderlyingType:"stock"}]){
  await assert.rejects(request([row],meta,{...contract,...item}),/불가/);
}
for(const other of [{environment:"paper"},{productCode:"01"},{broker:"other"}]){
  await assert.rejects(request([row],meta,contract,{...info,...other}),/불가|실전 API/);
}
assert.equal(await request([row],meta,contract,info,()=>api.Bu()),null);
assert.equal(await request([row],meta,contract,info,()=>install()),null);
install().at-=3600000;
await assert.rejects(request(),/불가/);
install().front.set("ES","ESM27");
await assert.rejects(request(),/불가/);
install();
assert.equal(await request([row],meta,contract,info,()=>now=expiry),null);
install();
await assert.rejects(request(),/불가/);
now=t("2026-06-16T15:00:00Z");
const nq={...contract,underlying:"NQ",symbol:"3NBM26 C27500",strike:27500,expiry:"2026-06"};
install(nq,"NQM26",t("2026-06-16T20:00:00Z"));
assert.deepEqual(await request([{...row,data_date:"20260616",data_time:"233333"}],{},nq),
   {symbol:nq.symbol,observedMs:t("2026-06-16T14:33:33Z"),tradePrice:75.25});
// New execution observations do not leak into the option quote.
const quote=await api.optionQuote151(nq,async()=>({output1:{srs_cd:nq.symbol,
  bid_price:"7500",ask_price:"7600",last_price:"7525"}}),.01);
assert.equal(quote.price,75.5);
console.log("PASS tick154 · KIS tick routing, KST/offsets, execution pairs, sessions, master scale, identity, quote isolation");
