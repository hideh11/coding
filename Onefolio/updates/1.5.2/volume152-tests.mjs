// Synthetic local market data only. No external calls.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(process.argv[2],"utf8");
assert(source.includes('if(r==="candles"&&l.volume152===true)return volumeRequest152(n,t,a);'));
const now=Date.parse("2026-12-29T18:00:00Z");
Date.now=()=>now;
globalThis.window=globalThis;
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.location=new URL("https://onefolio.local/");
globalThis.fetch=async()=>assert.fail("unexpected request");
new Function(source.split("yv();var Sv=")[0]+
 'yv();globalThis.v152={volumes152,volumeRequest152,volumeRows152,stockCache149,reset:()=>Bu()};})();')();
const {volumes152,volumeRequest152,volumeRows152,stockCache149}=v152;
const expiry="2027-01-15",root="DEMO",strike=200;
const rows=["call","put"].map(side=>({root,strike,expiry,side,expiryMs:Date.parse(expiry+"T21:00:00Z"),
  kind:"stock",exchange:"OPRA",multiplier:100,priceScale:1,symbol:"DEMOF27 "+side[0].toUpperCase()+"200"}));
const put=(r=rows)=>stockCache149.set(root,{at:now,rows:r,contracts:new Map(r.map(x=>[x.symbol,x]))});
put();
const daily=[{data_date:"20261229",vol:"1,581"},{data_date:"20261228",vol:"620"},
  {data_date:"20261227",vol:"10"},{data_date:"20261225",vol:"33"},{data_date:"20261224",vol:"0"},
  {data_date:"20261223",vol:null},{data_date:"20261222",vol:"-1"},{data_date:"20261221",vol:"1.2"},
  {data_date:"20261218",vol:"11"},{data_date:"20261218",vol:"22"},
  {data_date:"20261216",vol:"7"},{data_date:"20261216",vol:"7"},
  {data_date:"20260231",vol:"40"},{data_date:"20261230",vol:"88"},{data_date:"20261215",vol:""}];
const wanted=[{day:"2026-12-16",volume:7},{day:"2026-12-24",volume:0},{day:"2026-12-28",volume:620},{day:"2026-12-29",volume:1581}];
assert.deepEqual(volumeRows152(daily,expiry),wanted);
const user={broker:"kis",environment:"real",productCode:"08"};
const traffic=[];
const read=async(action,params,who)=>{
 assert.equal(action,"candles");
 assert.equal(params.volume152,true);
 assert.equal(params.interval,"1d");
 assert.equal(params.instrument.exchange,"OPRA");
 return volumeRequest152(params.instrument,who,async(path,code,q)=>{
   assert.equal(path,"/uapi/overseas-futureoption/v1/quotations/opt-daily-ccnl");
   assert.equal(code,"HHDFO55020100");
   assert.equal(q.EXCH_CD,"OPRA");
   assert.equal(q.SRS_CD,params.instrument.symbol);
   traffic.push(q.SRS_CD);
   return {output2:daily};
 });
};
const ctx={root,expiry,strike,account:user,read};
const empty={call:[],put:[],source:"한국투자증권"};
for(const v of [{root:"ES"},{root:"NQ"},{strike:205},{expiry:"2027-01-16"},{active:()=>false},
  {account:null},{account:{...user,environment:"paper"}},{account:{...user,productCode:"01"}}])
 assert.deepEqual(await volumes152({...ctx,...v}),empty);
assert.equal(traffic.length,0);
const run=()=>volumes152(ctx);
const [a,b]=await Promise.all([run(),run()]);
assert.deepEqual(a,{call:wanted,put:wanted,source:"한국투자증권"});
assert.deepEqual(a,b);
assert.deepEqual(await run(),a);
assert.deepEqual(traffic,rows.map(x=>x.symbol));
put([...rows,{...rows[0],symbol:"DEMOALT C200"}]);
assert.deepEqual(await run(),{...empty,put:wanted});
put();
const changed=await volumes152({...ctx,account:{...user},read:async(action,p,u)=>{
  if(p.instrument.optionType==="call")return volumeRequest152(p.instrument,u,async()=>({output2:[{srs_cd:"DIFFERENT",vol:"10",data_date:"20261228"}]}));
  return read(action,p,u);
}});
assert.deepEqual(changed,{...empty,put:wanted});
let visible=true;
assert.deepEqual(await volumes152({...ctx,account:{...user},active:()=>visible,
  read:async()=>{visible=false;return wanted}}),empty);
assert.deepEqual(await volumes152({...ctx,account:{...user},read:async()=>{v152.reset();return wanted}}),empty);
console.log("PASS per-strike daily option volume, exact series, missing vs zero, ambiguous settlement, cache and cancellation");
