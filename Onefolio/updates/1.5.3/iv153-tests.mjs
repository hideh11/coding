import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync(process.argv[2],'utf8');
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail('offline');
new Function(src.split("yv();var Sv=")[0]+
 'yv();globalThis.model153={modelIv153,saveIv153,compareIv153,ivPair153,xL,stockCache149};})();')();
const {modelIv153:calc,saveIv153:save,compareIv153:compare,ivPair153:load,xL,stockCache149}=model153;
const now=Date.parse("2026-12-29T16:00:00Z"),expiry="2027-01-15",expiryMs=Date.parse(expiry+"T21:00:00Z");
Date.now=()=>now;
const market={root:"DEMO",price:101,rate:.042,ms:now};
const options=["call","put"].map(side=>({root:"DEMO",strike:100,symbol:side==="call"?"DEMOF27 C100":"DEMOF27 P100",
 kind:"stock",side,expiry,expiryMs,exchange:"OPRA",multiplier:100,priceScale:1}));
const data=(item,ms=now,volatility=.235)=>{
 const price=xL({strike:100,spot:101,riskFreeRate:market.rate,dividendYield:0,timeToExpiryYears:(expiryMs-ms)/(365*86400000),optionType:item.side,volatility});
 return {bid:price-.02,ask:price+.02,price:9876,last:8888,symbol:item.symbol,observedMs:ms};
};
for(const o of options){
 const q=data(o),actual=calc(o,market,q);
 assert(Math.abs(actual.iv-23.5)<1e-7);
 assert(actual.spread>0&&actual.spread<10);
 assert.equal(actual.day,'2026-12-29');
 for(const bad of [{bid:0},{ask:0},{bid:1000},{symbol:'WRONG'},{observedMs:null},{observedMs:now-901000},{observedMs:now+3000}])
    assert.equal(calc(o,market,{...q,...bad}),null);
 for(const bad of [{price:-1},{root:'WRONG'},{rate:null},{ms:now-901000}])
    assert.equal(calc(o,{...market,...bad},q),null);
 assert.equal(calc({...o,multiplier:10},market,q),null);
}
const map=new Map();
const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
const saveDay=(date,vol)=>{
 const ms=Date.parse(date+"T16:00Z");
 return save("DEMO",expiry,100,{call:calc(options[0],{...market,ms},data(options[0],ms,vol),ms)},storage);
};
saveDay("2026-12-24",.20);saveDay("2026-12-28",.22);
const rows=saveDay("2026-12-29",.21);
assert.equal(rows.length,3);
assert(Math.abs(compare(rows,"call","2026-12-28").delta-2)<1e-6);
assert(Math.abs(compare(rows,"call","2026-12-29").delta+1)<1e-6);
assert.equal(compare(rows,"put","2026-12-29").delta,null);
assert.equal(save("OTHER",expiry,100,{},storage).length,0);
assert.equal(save("DEMO",expiry,101,{},storage).length,0);
assert.equal(save("DEMO","2027-02-19",100,{},storage).length,0);
stockCache149.set("DEMO",{at:now,rows:options,contracts:new Map(options.map(x=>[x.symbol,x]))});
const seen=[];
const pair=await load({root:"DEMO",expiry,strike:100,account:{broker:"kis",environment:"real",productCode:"08"},
 read:async(action,params)=>{
  assert.equal(action,"quote");assert(params.chain149);
  const item=options.find(x=>x.symbol===params.instrument.symbol);seen.push(item.side);return data(item);
 },market,active:()=>true});
assert.deepEqual(seen,["call","put"]);
for(const side of seen)assert(Math.abs(pair[side].iv-23.5)<1e-7);
console.log("PASS call and put midpoint IV, quote ages, broker listing, gaps, holiday, same-date OI alignment and contract isolation");
