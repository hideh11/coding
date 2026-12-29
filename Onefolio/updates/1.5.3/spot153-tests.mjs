import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const src=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail('offline');
new Function(src.split("yv();var Sv=")[0]+
 'yv();globalThis.price153={readSpot153,optionalSpot153,accept153,stockWatch153,reset:()=>Bu()};})();')();
const {readSpot153:route,optionalSpot153:opt,accept153:accept,stockWatch153:watch}=price153;
const now=Date.parse('2026-12-29T16:00Z');
Date.now=()=>now;
const time=new Date(now).toISOString();
const kis={broker:"kis",environment:"real",productCode:"01"};
const toss={broker:"toss",environment:"real"};
const paper={...toss,environment:"paper"};
const deriv={...kis,productCode:"08"};
const us={kind:"stock-us",symbol:"SPY",currency:"USD"};
const kr={kind:"stock-kr",symbol:"005930",currency:"KRW"};
const ok={symbol:"SPY",price:735,asOf:time};
const list=[deriv,kis,paper,toss],hits=[];
const read=async(action,{instrument},a)=>{
 hits.push([action,a]);
 assert.notEqual(a,paper);
 if(action==='book')return {bids:[{price:730}],asks:[{price:738}]};
 if(action!=='quote'||a===deriv)return 'untouched';
 return {...ok,symbol:instrument.symbol,price:a===toss?735:718};
};
for(const item of [us,kr]){
 const result=await route(list,read,"quote",{instrument:item},kis);
 assert(result.external153&&result.provider153==="toss"&&result.price===735);
 assert.equal(result.symbol,item.symbol);
}
assert.deepEqual(hits,[["quote",toss],["quote",toss]]);
assert.equal((await route(list,read,'quote',{instrument:us},toss)).external153,false);
assert.equal((await opt(list,(...a)=>route(list,read,...a),us)).price,735);
assert.equal(await opt([kis],read,us),null);
for(const action of ['balance','buyingPower','candles','symbols','orders']){
 assert.equal(await route(list,read,action,{instrument:us},kis),"untouched");
 assert.deepEqual(hits.at(-1),[action,kis]);
}
for(const kind of ['option-us','future-us','option-kr','index']){
 assert.equal(await route(list,read,'quote',{instrument:{kind}},deriv),"untouched");
 assert.deepEqual(hits.at(-1),['quote',deriv]);
}
for(const bad of [null,{symbol:"QQQ"},{price:0},{price:NaN},{currency:'KRW'},{asOf:"bad"},
  {asOf:"2026-12-15T17:59Z"},{asOf:"2027-01-10T16:00Z"}]){
 const request=[],a={...toss};
 const out=await route([kis,a],async(action,p,who)=>{
   request.push(who);
   if(who===a){if(!bad)throw Error("offline");return {...ok,...bad}}
   return {...ok,price:718};
 },"quote",{instrument:us},kis);
 assert.deepEqual(request,[a,kis]);
 assert.equal(out.provider153,"kis");assert(!out.external153);
}
assert(!accept(us,{...ok,price:Infinity}));
const watchResult=await watch(us,kis,list,(...a)=>route(list,read,...a),read,assert.fail,()=>true);
assert.equal(watchResult.price,734);assert.equal(watchResult.basis140,"mid");
assert.deepEqual(hits.at(-1),["book",toss]);
let release,calls=0;
const current={...toss};
const pending=()=>route([current,kis],async()=>{calls++;return new Promise(r=>release=r)},"quote",{instrument:us},kis);
const a=pending(),b=pending();
assert.equal(calls,1);
price153.reset();release(ok);
for(const out of await Promise.allSettled([a,b]))assert.equal(out.status,"rejected");
assert(src.includes('if(equity153(f)&&v.external153)'));
assert(src.includes('await direct153("quote",{instrument:f},W)'));
console.log("PASS Toss-first KR and US quotes, selected order account, midpoint watchlist, fallback, coalescing and session change");
