// Verify the packaged valuation code in isolation. No external access.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv[2],'utf8');
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.invalid/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("Unexpected network request");
const api=Function(src.split("yv();var Sv=")[0]+
 'yv();globalThis.test1510={volume1510,shareDaily1510,estimate1510,endFuture1510,volatility123,tradePrice149,exactFuture1510,days126,mean126,history1510,futureHistory1510,replace(fn){Jp=fn}};})();return test1510')();
assert(!src.includes("vol148("));assert(!src.includes("변동성 자료 없음 · 연 20% 가정"));
const {endFuture1510:cut,estimate1510:estimate,volume1510:volume,tradePrice149:price}=api;
const item={kind:"option-us",optionUnderlyingType:"future",underlying:"ES",symbol:"TEST C7500",
 exchange:"CME",currency:"USD",optionType:"call",strike:7500,verified:true};
const instrument={kind:"future-us",underlying:"ES",symbol:"ESH27",exchange:"CME",currency:"USD",verified:true};
const row={symbol:item.symbol,underlyingSymbol:"ESH27",root:"ES",expiry:"2027-01-15",instrument};
const end=Date.parse('2026-12-28')/86400000;
const toDay=n=>new Date((end+n)*86400000).toISOString().slice(0,10);
const bar=(n,close,volume=10)=>({time:toDay(n),close,volume});
const account={broker:'kis',id:'a',environment:'real',productCode:'08'};
assert.equal(cut(item,Date.parse("2026-12-29T21:59:59Z")),end);
assert.equal(cut(item,Date.parse("2026-12-29T22:00:00Z")),end+1);
assert.equal(cut(item,Date.parse("2026-07-06T20:59:59Z")),Date.parse("2026-07-05")/86400000);
assert.equal(cut(item,Date.parse("2026-07-06T21:00:00Z")),Date.parse("2026-07-06")/86400000);
assert.equal(volume("1,581"),1581);
for(const raw of [undefined,"0",0,-2,"1,58","bad",null])assert.equal(volume(raw),0);
for(const side of ['call','put']){
 const test={...item,optionType:side};
 const ks=[-30,-29,-13,-11,-10,-3,0,1],sigmas=[61,18,95,43,28,87,32,82];
 const futures=ks.filter(n=>n!==-13).map(n=>bar(n,7500));
 const options=ks.map((n,i)=>bar(n,price(test,7500,18-n,sigmas[i],3.8).theory,[-11,-3].includes(n)?0:1));
 const h={options:[...options,options.at(-2)].reverse(),futures,hv:0,proxy:{value:65,symbol:"SPX"}};
 const result=estimate(test,row,h,end,3.8);
 assert.equal(result.value,26);assert.match(result.label,/3일/);
 const single={...h,options:[options.at(-2)]};
 assert.equal(estimate(test,row,{...single,hv:14.2},end,3.8).value,14.2);
 assert.equal(estimate(test,row,single,end,3.8).value,65);
 assert.equal(estimate(test,row,{...single,proxy:null},end,3.8).value,'');
}
const daily=[bar(-6,100),bar(-5,101),bar(-3,103),bar(0,100)];
const changes=[Math.log(1.01),Math.log(103/101),Math.log(100/103)];
const expected=Math.sqrt(252*changes.reduce((a,v)=>a+v*v,0)/2)*100;
assert.equal(api.volatility123([bar(-50,10),...daily,bar(1,212)],end),Number(expected.toFixed(2)));
assert.equal(await api.exactFuture1510(item,{...row,instrument:{...instrument,symbol:"ESM27"}}),null);
assert.equal(await api.exactFuture1510(item,{...row,instrument:{...instrument,verified:false}}),null);
let reads=0;
const options=[bar(-1,price(item,7500,19,20,4).theory),bar(0,price(item,7500,18,26,4).theory)];
const read=async(action,params,who)=>{
 reads++;assert.equal(action,'candles');assert.equal(params.interval,"1d");assert.equal(who,account);
 return params.instrument.kind==="future-us"?[bar(-1,7500),bar(0,7500)]:options;
};
let lookups=0;api.replace(async()=>{lookups++;return []});
const info=await api.futureHistory1510(item,row,account,read,end,()=>true,4);
assert.equal(estimate(item,row,info,end,4).value,23);
assert.equal(lookups,0);assert.equal(reads,2);
assert.deepEqual(await api.history1510(item,{...account,environment:"paper"},read,()=>true),[]);
assert.deepEqual(await api.history1510(item,account,read,()=>false),[]);
assert.equal(reads,2);
const p={instrument:item,interval:'1d',count:100};
let count=0;
const once=a=>api.shareDaily1510('candles',p,a,async()=>++count);
assert.deepEqual(await Promise.all([once(account),once(account),once({...account,id:'b'})]),[1,1,2]);
assert.equal(await once(account),3);
console.log("PASS 30-day window, same-day call/put matches, volume, fallback, contract identity, DST, account isolation and shared requests");
