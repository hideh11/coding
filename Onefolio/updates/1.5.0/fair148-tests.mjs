// The financial functions under test come from the APK. No network or account needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv[2],'utf8');
const storage=new Map();
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
new Function(src.split("yv();var Sv=")[0]+
 'yv();globalThis.model={billRows148,front148,rate148,vol148,callAnchor148,raw150,theory150,build150,indexFutures148,xL};})();')();
const {front148:front,rate148:rate,vol148:vol,callAnchor148:anchor,indexFutures148:specs,xL,raw150:cash,theory150:fair,build150:build}=model;
const ms=Date.parse,min=60000,day=86400000,week=7*day;
const nearly=(price,target,epsilon=1e-7)=>assert(Math.abs(price-target)<epsilon,price+" vs "+target);
const now=ms("2026-12-29T16:30Z");
for(const [stamp,before,after] of [
  ["2026-06-18T13:30Z","M26","U26"],["2026-12-18T14:30Z","Z26","H27"],
  ["2027-03-19T13:30Z","H27","M27"],["2027-06-17T13:30Z","M27","U27"]
]){
  for(const root of ["ES","NQ"]){
    assert.equal(front(root,ms(stamp)-1).symbol,root+before);
    assert.equal(front(root,ms(stamp)).symbol,root+after);
  }
}
const es=front("ES",now),nq=front("NQ",now);
assert(!src.includes('function matchedRows148(')&&!src.includes('onefolio.market148.'));
const feed=(stamps,closes)=>({meta:{},timestamp:stamps.map(t=>t/1000),indicators:{quote:[{open:closes,high:closes,low:closes,close:closes}]}});
const end=ms("2026-12-24T18:00Z");
const bills=feed([now-day-2*60*min,now-2*60*min],[4,6]);
const closeTime=ms("2026-12-29T20:00Z");
bills.meta={regularMarketTime:closeTime/1000,regularMarketPrice:6};
assert.deepEqual(model.billRows148(bills,now),[{ms:ms("2026-12-29T06:00Z"),price:4}]);
assert.equal(model.billRows148(bills,closeTime).at(-1).price,6);
assert.equal(rate(model.billRows148(bills,closeTime),now),rate([{ms:now-day,price:4}],now));
const values=cash(feed([now-week-1, end-5*min,end,end+5*min,now-5*min,now,now+min],[1,2,3,4,5,6,7]),null,now);
assert.deepEqual(values.map(({ms,close})=>[ms,close]),[[end,3],[now,5]]);
assert.equal(values[0].high,3);
const base={ms:now,price:7480},rates=[{ms:now-day,price:4.25},{ms:now+day,price:7}];
const r=rate(rates,now);
nearly(r,-365/91*Math.log(1-0.0425*91/360));
assert.equal(rate(rates,now-week),null);
const spot=[{ms:now-5*min,price:7400},{ms:now,price:7405}];
const raw=spot.map(p=>({ms:p.ms,open:p.price,high:p.price+2,low:p.price-2,close:p.price}));
const series=fair(specs[0],es,raw,rates);
nearly(series[0].close,7400*Math.exp((r-.012)*(es.expiryMs-spot[0].ms)/(365*day)));
nearly(series[1].close,7405*Math.exp((r-.012)*(es.expiryMs-now)/(365*day)));
assert.deepEqual(fair(specs[0],es,raw,[]),[]);
assert.equal(vol(spot,now),.20);
const expiry=ms("2026-12-29T21:00Z");
const book={strike:100,frontSymbol:"ESH27",observedMs:now,bid:7382,ask:7384,expiryMs:expiry};
const adj=anchor(book,es,base,r,.2,now);
nearly(adj.price,100+7383*Math.exp(r*(expiry-now)/(365*day)));
nearly(adj.bias,adj.price-7480);
for(const update of [{frontSymbol:"ESM27"},{observedMs:now+1},{expiryMs:now},{expiryMs:now+8*day},{bid:7386},{bid:-1},{ask:7800},{bid:7870,ask:7872}])
 assert.equal(anchor({...book,...update},es,base,r,.2,now),null);
const seven=ms("2027-01-05T21:00Z");
for(const strike of [100,7200,7460]){
  const mid=xL({spot:7484,strike,timeToExpiryYears:(seven-now)/(365*day),volatility:.21,riskFreeRate:r,dividendYield:r,optionType:"call"});
  nearly(anchor({...book,strike,expiryMs:seven,bid:mid-.25,ask:mid+.25},es,base,r,.21,now).price,7484);
}
const nqmid=9700;
const nqPrice=anchor({...book,frontSymbol:"NQH27",strike:18500,bid:nqmid-.5,ask:nqmid+.5},nq,{...base,price:28200},r,.18,now);
nearly(nqPrice.price,18500+nqmid*Math.exp(r*(expiry-now)/(365*day)));
const overnight=ms("2026-12-29T06:25Z"),close=ms("2026-12-28T21:00Z");
const night=anchor({...book,observedMs:overnight},es,{ms:close,price:7400},r,.2,overnight);
nearly(night.bias,night.price-7400);
const marks=feed([end-5*min,end,close-10*min,close-5*min,close],[7399,7400,7412,7415,7416]);
const rateFeed=feed([ms("2026-12-23T14:30Z"),ms("2026-12-28T14:30Z")],[4.25,4.25]);
const quote={...book,observedMs:overnight};
const run=(q,t=overnight)=>build(specs[0],es,marks,null,rateFeed,q,t);
const original=run(null),a=run(quote);
assert.equal(a.rows.length,3);
assert.equal(a.ms,overnight);
assert.equal(a.rows.at(-1).ms,close);
nearly(a.price,night.price);
nearly(a.bias,night.price-original.price);
nearly(a.changePercent,100*(a.price/original.price-1));
for(const shift of [0,10,-80,0]){
 const changed=run({...quote,bid:quote.bid+shift,ask:quote.ask+shift});
 assert.equal(changed.rows.length,a.rows.length);
 nearly(changed.price,night.price+shift*Math.exp(r*(expiry-overnight)/(365*day)));
 for(let i=0;i<changed.rows.length;i++){
   const row=changed.rows[i];
   assert.equal(row.ms,original.rows[i].ms);
   nearly(row.price-original.rows[i].price,changed.bias);
 }
}
for(const diff of [{frontSymbol:"NQM27"},{observedMs:overnight-901000},{bid:7900},{expiryMs:overnight}]){
 const stale=run({...quote,...diff});
 assert.equal(stale.bias,0);
 assert.deepEqual(stale.rows,original.rows);
}
assert.equal(run(quote,overnight+15*min+1).bias,0);
assert.equal(run(quote,close+4*day+1).rows.length,0);
assert.equal(build(specs[0],es,null,null,rateFeed,quote,overnight).rows.length,0);
assert.equal(build(specs[0],es,marks,null,null,quote,overnight).rows.length,0);
console.log("PASS front roll, 0DTE through 7 days, holiday, Black-76 inversion, official close, full-curve correction, replacement without drift, invalid quotes, no look-ahead or isolated prices");
