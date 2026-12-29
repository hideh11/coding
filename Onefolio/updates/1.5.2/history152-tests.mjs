// Standalone or bundled script. Set CHROMIUM_PATH for a real IndexedDB round trip.
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const src=readFileSync(process.argv[2]||new URL("history152.js",import.meta.url),"utf8");
const start=src.indexOf("// Local option history 152.");
const end=src.indexOf("// End local option history 152.",start);
assert(start>=0&&end>start);
const fragment=src.slice(start,end);
const {save,read,series,evict}=Function(fragment+
 "\nreturn {save:saveHistory152,read:readHistory152,series:historySeries152,evict:historyEvict152}")();
const base={root:"SPY",expiry:"2027-06-18"};
const option=(strike,c,p,v,w)=>({strike,call:{oi:c,volume:v},put:{oi:p,volume:w}});
const shot=(day,close,rows,other={})=>({...base,day:"2026-12-"+day,close,rows,...other});
const a=shot(21,100,[option(97,90,12),option(100,145,185),option(105,0,50)]);
const b=shot(23,null,[option(100,165,170,978,122),option(105,5,55),option(115,90,99)]);
const c=shot(24,103,[option(100,166,null,120,null),option(105,5,55),option(115,90,99)]);
let records=await save(a);
assert(records.temporary);
assert.equal(records.length,1);
let s=series(records);
assert.equal(s[0].total,482);
assert.equal(s[0].pcr,247/235);
for(const k of ["change","priceChange","pricePct","volume","priorTotal","commonTotal","prevDay"])
 assert.equal(s[0][k],null);
records=await save(b);
s=series(records);
assert.equal(s[1].call,260);
assert.equal(s[1].put,324);
assert.equal(s[1].total,584);
assert.equal(s[1].matched,4);
assert.equal(s[1].contracts,6);
assert.equal(s[1].priorContracts,6);
assert.equal(s[1].priorTotal,380);
assert.equal(s[1].commonTotal,395);
assert.equal(s[1].change,15);
assert.equal(s[1].callChange,25);
assert.equal(s[1].putChange,-10);
assert.equal(s[1].changePct,1500/380);
assert(!s[1].comparable&&s[1].complete);
assert.equal(s[1].priceChange,null);
assert.equal(s[1].volume,1100);
assert.equal(s[1].prevDay,"2026-12-21");
assert.equal(series(records,97)[1].change,null);
assert.equal(series(records,115)[1].pricePct,null);
records=await save({...b,close:103,closeDay:"2026-12-21"});
assert.equal(records[1].close,null);
records=await save({...b,close:102,rows:[option(100,167,null)]});
assert.equal(records.length,2);
s=series(records,100);
assert.equal(s[1].pricePct,2);
assert.equal(s[1].call,167);
assert.equal(s[1].put,170);
assert.equal(s[1].change,7);
assert.equal(s[1].callVolume,978);
assert.equal(s[1].putVolume,122);
assert(s[1].comparable);
records=await save(c);
s=series(records,100);
assert.equal(s[2].pcr,null);
assert.equal(s[2].change,-1);
assert.equal(s[2].putChange,null);
assert.equal(s[2].priceChange,1);
assert.equal(s[2].matched,1);
assert.equal(s[2].complete,false);
assert.equal(s[2].comparable,false);
assert.equal(series(records,105)[0].pcr,null);
assert.equal(series(records,105)[0].call,0);
records=await save(shot(28,109,[{strike:100,call:{oi:0,volume:60,volumeDay:"2026-12-24"},put:{oi:0}}]));
assert.equal(series(records)[3].volume,null);
assert.equal(series(records)[3].total,0);
assert.equal(series(records)[3].pcr,null);
for(const bad of [{day:"2026-02-29"},{day:"2029-01-01"},{rows:[]},{rows:[option(101,-1,1.3)]},
 {rows:[{...option(99,11,22),expiry:"2027-09-17"}]}]){
 assert.equal((await save(shot(29,100,[option(100,0,0)],bad))).length,4);
}
assert.equal((await save({...a,root:"QQQ"})).length,1);
const first={...a,root:"IWM",rows:[option(99,13,14,15,16),option(100,10,11,12,13)]};
await save(first);
const replaced=await save({...first,close:null,replaceChain:true,rows:[option(100,20,null,null,99),option(111,0,0)]});
assert.equal(replaced.length,1);
assert.equal(replaced[0].close,100);
assert.deepEqual(replaced[0].rows,[[100,20,null,12,99],[111,0,0,null,null]]);
assert.equal(series(replaced,100)[0].put,null);
assert.equal(series(replaced,99)[0].total,null);
assert.equal((await read("SPY","2027-09-17")).length,0);
assert.equal((await read("SPY",base.expiry)).length,4);
assert.deepEqual(evict([{key:"a",count:210000,at:1},{key:"b",count:50000,at:2}],"x",[]),["a"]);
const dates=Array.from({length:120},(_,i)=>new Date(Date.UTC(2026,0,1+i)))
 .filter(x=>x.getUTCDay()!==6&&x.getUTCDay()!==0).map(x=>x.toISOString().slice(0,10));
for(const day of dates.slice().reverse())records=await save({...a,day,root:"AAPL"});
assert.deepEqual(records.map(x=>x.day),dates.slice(-60));
if(process.env.CHROMIUM_PATH){
 const {chromium}=createRequire(import.meta.url)("playwright");
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
   const page=await browser.newPage({serviceWorkers:"block"});
   const errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",route=>route.fulfill({contentType:"text/html",body:"<html></html>"}));
   await page.addInitScript({content:fragment+"\nObject.assign(globalThis,{saveHistory152,readHistory152,historySeries152})"});
   await page.goto("https://onefolio.local/");
   const durable=await page.evaluate(async data=>{
     const ans=await Promise.all(data.map(saveHistory152));
     return !ans.some(x=>x.temporary);
   },[a,c,b,{...b,close:102}]);
   assert(durable);
   await page.reload();
   const loaded=await page.evaluate(async key=>historySeries152(await readHistory152(key.root,key.expiry),100),base);
   assert.equal(loaded.length,3);
   assert.deepEqual(loaded.map(p=>p.day),[a.day,b.day,c.day]);
   assert.equal(loaded[1].priceChange,2);
   assert.equal(loaded[1].change,5);
   assert.equal(loaded[2].change,1);
   const unavailable=await page.evaluate(async data=>{
     const original=IDBObjectStore.prototype.put;
     IDBObjectStore.prototype.put=function(...args){
       if(this.name==="series"){this.transaction.abort();return}
       return original.apply(this,args);
     };
     const v=await saveHistory152(data);
     IDBObjectStore.prototype.put=original;
     const after=await readHistory152(data.root,data.expiry);
     return [!!v.temporary,v.length,after.length,!!after.temporary];
   },shot(28,104,[option(100,3,4)]));
   assert.deepEqual(unavailable,[true,4,4,false]);
   const revised=await page.evaluate(async data=>{
     await saveHistory152({...data,replaceChain:true,close:null,rows:[{strike:100,call:{oi:127}}]});
     return readHistory152(data.root,data.expiry);
   },b);
   assert.deepEqual(revised[1].rows,[[100,127,null,978,122]]);
   assert.equal(revised[1].close,102);
   assert.deepEqual(errors,[]);
   console.log("PASS IndexedDB concurrent writes, restart, aborted transaction and retry");
 }finally{await browser.close()}
}
console.log("PASS OI history, partial legs, price alignment, revisions, volume, expiry isolation and bounded retention");
