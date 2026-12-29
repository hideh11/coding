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
 'yv();globalThis.model={billRows148,front148,monthMatches148,rate148,vol148,callAnchor148,corrected148,fair148,records148,cashRows148,matchedRows148,indexFutures148,xL};})();')();
const {front148:front,monthMatches148:matches,rate148:rate,vol148:vol,callAnchor148:anchor,corrected148:correct,fair148:fair,records148:records,cashRows148:cash,matchedRows148:reference,indexFutures148:specs,xL}=model;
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
const m={shortName:"E-Mini S&P 500 Mar 27",symbol:"ES=F",instrumentType:"FUTURE",currency:"USD"};
assert(matches(m,"ES",es));
for(const bad of [{shortName:"S&P 500 Jun 27"},{currency:"KRW"},{instrumentType:"INDEX"},{symbol:"NQ=F"},{shortName:""}])assert(!matches({...m,...bad},"ES",es));
const feed=(stamps,closes)=>({meta:m,timestamp:stamps.map(t=>t/1000),indicators:{quote:[{close:closes}]}});
const end=ms("2026-12-24T18:00Z");
const bills=feed([now-day-2*60*min,now-2*60*min],[4,6]);
const closeTime=ms("2026-12-29T20:00Z");
bills.meta={regularMarketTime:closeTime/1000,regularMarketPrice:6};
assert.deepEqual(model.billRows148(bills,now),[{ms:ms("2026-12-29T06:00Z"),price:4}]);
assert.equal(model.billRows148(bills,closeTime).at(-1).price,6);
assert.equal(rate(model.billRows148(bills,closeTime),now),rate([{ms:now-day,price:4}],now));
const values=cash(feed([now-week-1, end-5*min,end,end+5*min,now-5*min,now,now+min],[1,2,3,4,5,6,7]),null,now);
assert.deepEqual(values,[{ms:end,price:3},{ms:now,price:5}]);
const earlier=ms("2026-12-18T14:30Z");
assert.deepEqual(reference(feed([earlier-5*min,earlier,earlier+min],[40,55,80]),specs[0],es,earlier+10*min),[{ms:earlier+5*min,price:55}]);
const base={ms:now,price:7480},rates=[{ms:now-day,price:4.25},{ms:now+day,price:7}];
const r=rate(rates,now);
nearly(r,-365/91*Math.log(1-0.0425*91/360));
assert.equal(rate(rates,now-week),null);
const spot=[{ms:now-5*min,price:7400},{ms:now,price:7405}];
const future=[{ms:now,price:7480}];
const series=fair(specs[0],es,spot,future,rates,now);
nearly(series[0].price,7400*Math.exp((r-.012)*(es.expiryMs-spot[0].ms)/(365*day)));
nearly(series[1].price,7480);
assert.deepEqual(fair(specs[0],es,spot,[],[],now),[]);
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
const path=correct([{ms:now-week-1,price:6100},{ms:now-1000,price:7400},base,
 {ms:now+min,price:7482},{ms:now+31*min,price:7490}], [adj],now+31*min).rows;
assert.equal(path.length,4);
nearly(path[0].price,7400);nearly(path[1].price,adj.price);
nearly(path[2].price,7482+adj.bias);nearly(path[3].price,7490);
const overnight=ms("2026-12-28T23:30Z"),close=ms("2026-12-28T21:00Z");
const night=anchor({...book,observedMs:overnight},es,{ms:close,price:7400},r,.2,overnight);
assert.equal(night.bias,0);
const weekRows=correct([{ms:end,price:7000},{ms:close,price:7400}],[{...night,price:7500}],overnight);
nearly(weekRows.changePercent,100*(7500/7400-1));
assert.equal(weekRows.rows[1].price,7400);
assert.deepEqual(records(specs[0],es,now,adj),[adj]);
assert.deepEqual(records(specs[0],es,now+min,null),[adj]);
assert.deepEqual(records(specs[1],nq,now,null),[]);
assert.deepEqual(records(specs[0],{...es,symbol:"ESM27"},now,null),[]);
assert.deepEqual(records(specs[0],es,now+week+1,null),[]);
assert.deepEqual(records(specs[0],es,now,null),[]);
console.log("PASS front roll, 7-day and 0DTE, holiday, option inversion, correct contract, fallback, no look-ahead, stale or crossed books and local history");
