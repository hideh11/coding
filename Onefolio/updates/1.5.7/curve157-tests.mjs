// Run against an extracted 1.5.7 bundle with no network or broker connection.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.invalid/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("unexpected network request");
const src=readFileSync(process.argv[2],"utf8");
assert(!src.includes("function callAnchor148("));
assert(!src.includes("function theory150("));
assert(!src.includes('tick154:true'));
new Function(src.split('yv();var Sv=')[0]+
  'yv();globalThis.curve={build157,indexCandles149,indexFutures148,tradeBase149,front148,cutoff157,loadIndex148,inject:(a,b,c)=>{cash157=a;etf157=b;selectCall157=c;cachedFeed148=async()=>null},reset:()=>Bu()};})();')();
const {build157:build,indexCandles149:bars,indexFutures148:specs,tradeBase149:underlying,
 front148:front,cutoff157:cut,loadIndex148:load,inject,reset}=curve;
const closeTo=(a,b)=>assert(Math.abs(a-b)<1e-7,a+" != "+b);
const parse=Date.parse,min=60000,day=86400000;
const now=parse("2026-12-29T16:12:34Z"),end=cut(now),current=Math.floor(now/min)*min;
Date.now=()=>now;
function row(time,close,width=1){return {time,open:close-.75,high:close+1,low:close-1,close,width}}
function quote(spec,at,strike,mid){
 return {strike,bid:mid-.25,ask:mid+.25,mid:123,last:456,frontSymbol:front(spec.root,at).symbol,
   expiryMs:at+2*3600000,time:at};
}
for(const fixed of ["2026-06-18T13:30Z","2026-12-18T14:30Z","2027-03-19T13:30Z"]){
 const d=parse(fixed);
 for(const {root} of specs)assert.notEqual(front(root,d-1).symbol,front(root,d).symbol);
}
for(const spec of specs){
 const es=spec.root==="ES";
 const [s,k,mid,base,spot]=es?[7484.29,6000,1531,740,750]:[27924.635,22300,5601,705,700];
 const f=k+mid,link=f*base/spot;
 const cash={cutoff:end,close:s,rows:[
   row(end-8*day,s-1000),row(end-6*min,s-35,5),row(end-min,s),row(end,s+500),row(current,s+999)
 ]};
 const proxy={price:spot,base,time:now,rows:[
   row(end-min,base+90),row(end,base+1),row(end+2*3600000,base+2),row(end+8*3600000,base+3),
   row(current,spot-.25),row(current+min,spot+120)
 ]};
 const call=quote(spec,now,k,mid);
 const model=build(spec,cash,proxy,call,now,.05);
 assert.equal(model.price,f);assert.equal(model.ms,now);
 assert.equal(model.rows.length,6);
 closeTo(model.changePercent,100*(spot/base-1));
 const chain={root:spec.root,underlyingSymbol:model.contract.symbol,expiryMs:now+3600000};
 assert.equal(underlying(chain,model,now,.05).price,f);
 assert.equal(underlying(chain,model,now+900001,.05).price,undefined);
 const {rows}=model.chart149;
 for(const [index,r,factor] of [[0,cash.rows[1],link/s],[1,cash.rows[2],link/s],[2,proxy.rows[1],f/spot],[4,proxy.rows[3],f/spot]]){
  for(const field of ["open","high","low","close"])closeTo(rows[index][field],r[field]*factor);
 }
 closeTo(rows[1].close,link);
 assert.equal(rows.at(-1).close,f);
 assert.equal(rows[2].start,end);
 assert.equal(rows[1].proxy,false);
 for(const period of ["1m","5m","30m","60m","1D","1W","1M"]){
  const all=bars(spec,model,null,period),today=bars(spec,model,null,period,true);
  for(const span of [all,today]){
   assert.equal(span.at(-1).close,f);
   assert(span.every(b=>b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)));
  }
  if(period.endsWith("m")){
   assert.equal(today[0].time,"2026-12-28T16:00");
   assert.equal(today.length,4);
   assert.equal(all.length,period==="1m"?5:period==="5m"?6:5);
  }else assert.deepEqual(all,today);
 }
 const changed=build(spec,{...cash,rows:cash.rows.slice(0,3)},proxy,call,now,.15);
 assert.deepEqual(model.rows,changed.rows);
 const withoutETF=build(spec,cash,null,call,now,null);
 assert.equal(withoutETF.price,f);
 assert.equal(withoutETF.rows.length,1);
 assert.equal(withoutETF.changePercent,undefined);
 const noBase=build(spec,cash,{...proxy,base:null},call,now,null);
 assert.equal(noBase.rows.length,4);
 assert.equal(noBase.price,f);
 // A candle ending exactly at the quote time must not create a fake next candle.
 const onBoundary=build(spec,cash,{...proxy,time:current,rows:[row(current-min,spot)]},
  {...call,time:current},now,null);
 assert.equal(onBoundary.rows.at(-1).ms,current-min);
 const gap=build(spec,cash,{...proxy,time:current-10*min,rows:[row(current-11*min,spot)]},call,now,null);
 assert.equal(gap.rows.at(-1).ms,current);
 assert.equal(gap.rows.at(-2).ms,current-11*min);
 for(const invalid of [null,{bid:null},{ask:0},{ask:mid-2},{time:now+1},{time:now-900001},
  {frontSymbol:"other"},{expiryMs:now},{strike:k*.9}]){
  const bad=build(spec,cash,proxy,invalid&&{...call,...invalid},now,.05);
  assert.equal(bad.price,undefined);assert.equal(bad.rows.length,0);
 }
 assert.equal(build(spec,{...cash,cutoff:end-day},proxy,call,now,.05).price,undefined);
 const near=build(spec,cash,proxy,{...call,strike:k+10},now,.05);
 assert.equal(near.price,k+10+mid);
 // A valid two-sided quote still sets the headline if interest data is missing.
 inject(async()=>cash,async()=>proxy,async()=>call);
 const account={broker:"kis",productCode:"08",environment:"real"};
 let seen=[];
 const run=()=>load(spec,[account],()=>assert.fail("unexpected read"),()=>true,x=>seen.push(x));
 await run();assert.equal(seen.length,1);assert.equal(seen[0].price,f);
 inject(async()=>cash,async()=>proxy,async()=>null);
 await run();assert.equal(seen.at(-1).price,undefined);
 inject(async()=>cash,async()=>{reset();return proxy},async()=>call);
 await run();assert.equal(seen.length,2);
 let stamp=parse("2026-12-29T20:59:59Z");
 Date.now=()=>stamp;
 inject(async()=>cash,async()=>{stamp+=2000;return proxy},async()=>call);
 await run();assert.equal(seen.length,3);assert.equal(seen.at(-1).price,undefined);
 Date.now=()=>now;
}
for(const stamp of ["2026-12-24T18:05Z","2028-07-03T17:05Z"]){
 const t=parse(stamp),e=cut(t);
 const half=build(specs[0],{close:7500,cutoff:e,rows:[row(e-min,7500)]},
   {base:745,price:747,time:t,rows:[row(e,746),row(t-min,747)]},quote(specs[0],t,6000,1501),t,null);
 assert.deepEqual(bars(specs[0],half,null,"60m").map(b=>b.time.slice(11)),["12:30","13:00"]);
 assert.equal(bars(specs[0],half,null,"60m",true)[0].time.slice(11),"13:00");
}
console.log("PASS quote midpoint, ETF and cash ratios, seven periods, half days, invalid inputs, roll and session changes, underlying price routing");
