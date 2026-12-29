// Regress refresh boundaries and compare the published valuation path against
// independent numerical integration. No credentials or external quotes.
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
const src=read(process.argv[2],'utf8');
const dt=Date.parse,day=86400000,min=60000;
const now=dt("2026-12-29T06:25Z"),end=dt("2026-12-28T21:00Z"),opening=dt("2026-12-29T14:30Z");
function feed(step,t,prices){
 const timestamp=prices.map((_,i)=>(t+i*step*min)/1000);
 const quote={open:prices,high:prices.map(p=>p+1),low:prices.map(p=>p-1),close:prices};
 return {meta:{dataGranularity:step+'m'},timestamp,indicators:{quote:[quote]}};
}
const rates=feed(1440,dt("2026-12-23T14:30Z"),[4.31]);
const r=-Math.log(1-.0431*91/360)*365/91;
globalThis.window=globalThis;
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.location=new URL("https://onefolio.local/");
globalThis.localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
Date.now=()=>now;
new Function(src.split("yv();var Sv=")[0]+'yv();globalThis.api={front148,build150,indexCandles149,indexFutures148,tradeBase149,tradePrice149,risk149,fetched150};})();')();
const {front148:front,build150:build,indexCandles149:bars,indexFutures148:specs}=api;
const es=specs[0],future=front("ES",now);
const recent=feed(5,opening,[7401]),one=feed(1,opening,[7401,7402,7403,7404,7405]);
const ahead=feed(1,opening,[7401,7402,7403,7404,7405,7410]);
const at=opening+6*min+15000;
for(const fromCache of [false,true]){
  if(fromCache)api.fetched150.set(recent,opening+4*min);
  const data=build(es,future,recent,one,rates,null,at);
  const minute=bars(es,data,ahead,"1m");
  assert.equal(minute.length,5);
  assert.equal(minute.at(-1).time,"2026-12-29T09:34");
  assert.equal(data.price,minute.at(-1).close);
  assert.equal(bars(es,data,null,"5m").length,1);
  assert(Math.abs(data.price-7405*Math.exp((r-es.yieldGuess)*(future.expiryMs-opening-5*min)/(365*day)))<1e-7);
  if(fromCache)assert.equal(build(es,future,recent,null,rates,null,at).rows.length,0);
}
const h=feed(5,end-5*min,[7419,7418]),m=feed(1,end-min,[7419]);
const data=build(es,future,h,m,rates,null,now);
const final=bars(es,data,null,'1m').at(-1);
assert.equal(final.close,data.price);
assert(final.low<=final.close&&final.close<=final.high);
const old=feed(1,end-2*min,[7420]);
const late=build(es,future,h,old,rates,null,now);
assert.equal(bars(es,late,null,'1m').at(-1).time,'2026-12-28T15:58');
assert.notEqual(bars(es,late,null,'1m').at(-1).close,late.price);
function gaussian(x){
 // Deterministic independent quadrature on the standard normal density.
 if(x>9)return 1;if(x<-9)return 0;
 const n=1000,h=x/n,f=t=>Math.exp(-t*t/2)/Math.sqrt(2*Math.PI);
 let sum=f(0)+f(x);
 for(let i=1;i<n;i++)sum+=(2+2*(i%2))*f(i*h);
 return .5+sum*h/3;
}
function call(F,K,d,sigma){
 const v=sigma*Math.sqrt(d),z=(Math.log(F/K)+v*v/2)/v;
 return Math.exp(-r*d)*(F*gaussian(z)-K*gaussian(z-v));
}
for(const [root,symbol] of [["ES","^GSPC"],["NQ","^NDX"]]){
 const spec=specs.find(row=>row.root===root),contract=front(root,now);
 const history=feed(5,end-5*min,root==='ES'?[7419,7418.97]:[27930,27924.63]),live=null;
 const run=option=>build(spec,contract,history,live,rates,option,now);
 const base=run(null),sigma=base.vol;
 console.log(root,"plain",base.price,"sigma",sigma,"rate",base.rate);
 let max=0,n=0;
 for(const days of [0,1,2,6,7]){
   const expiryMs=dt('2026-12-29T21:00Z')+days*day;
   for(const dy of [-.011,-.003,0,.001,.007]){
     const target=base.price*(1+dy);
     for(const distance of [.00005,.0005,.002,.01,.08]){
       const K=Math.floor(target*(1-distance)/5)*5;
       const premium=call(target,K,(expiryMs-now)/(365*day),sigma);
       const test=run({frontSymbol:contract.symbol,symbol:root+"Z26 C"+K,strike:K,observedMs:now,expiryMs,bid:premium-.10,ask:premium+.10});
       const row={root,underlyingSymbol:contract.symbol,optionType:"call",side:"call",symbol:root+"Z26 C"+K,expiryMs,strike:K,multiplier:root==="ES"?50:20};
       const valuation=api.tradeBase149(row,test,now,r),life=(expiryMs-now)/day;
       assert.equal(valuation.price,test.price);assert.equal(valuation.ms,now);
       const price=api.tradePrice149(row,valuation.price,life,sigma*100,r*100);
       const risk=api.risk149(row,{...test,future:true},{oi:100},now);
       assert(Math.abs(price.theory-premium)<.00001&&Math.abs(risk.theory-premium)<.00001);
       const d1=(Math.log(target/K)+.5*sigma**2*life/365)/(sigma*Math.sqrt(life/365));
       const expected=Math.exp(-d1*d1/2-r*life/365)/(target*sigma*Math.sqrt(life/365)*Math.sqrt(2*Math.PI));
       assert(Math.abs(expected-risk.gamma)<.00000001);
       const error=Math.abs(test.price-target);
       max=Math.max(error,max);n++;
       if(!(error<.01))console.log('Inverse mismatch',root,'days',days,'sigma',sigma,'target',target,'computed',test.price,'K',K,'premium',premium,'error',error);
     }
   }
 }
 console.log(root,n,"simulated option inversions. Largest absolute error",max);
 assert(max<.00001);
}
console.log('PASS cache timing, early and late 1m history, official close, 250 premium inversions, trading and analytics checks');
