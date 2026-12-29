// Independent ticket/IV test with a deliberately misleading last price.
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
const src=read(process.argv[2],'utf8');
globalThis.window=globalThis;
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.location=new URL("https://onefolio.local/");
globalThis.localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
new Function(src.split("yv();var Sv=")[0]+'yv();globalThis.api={optionTicket151,risk149};})();')();
const {optionTicket151:ticket,risk149:risk}=api;
const now=Date.parse('2026-12-29T15:30Z');
const bad={price:917.45,last:918,change:725,changePercent:1132.4};
for(const kind of ['stock','future']){
 const item={symbol:kind==='stock'?'AAPLZ26 C100':'5EBZ26 C100',optionUnderlyingType:kind,kind:'option-us',
     currency:'USD',expiryMs:now+30*86400000,side:'call',strike:100,multiplier:100};
 const q={...bad,symbol:item.symbol,bid:2.1,ask:2.15,volume:12,days123:30,observedMs:now};
 const book={symbol:item.symbol,bids:[{price:1.8,quantity:5},{price:2.15,quantity:3}],
      asks:[{price:2.40,quantity:2},{price:2.30,quantity:4}]};
 const t=ticket(item,q,book);
 assert.equal(t.view.price,2.225);assert.equal(t.view.days123,30);assert.equal(t.view.volume,12);
 for(const k of ['last','change','changePercent'])assert.equal(t.view[k],undefined);
 assert.equal(t.book,book);assert.equal(t.verified,true);
 const quoteOnly=ticket(item,q,null).view;
 assert.equal(quoteOnly.price,2.125);
 assert.equal(ticket(item,q,{...book,bids:[]}).view.price,2.125);
 assert.equal(ticket(item,q,{...book,symbol:'OTHER'}).book,null);
 assert.equal(ticket(item,null,book).view.price,2.225);
 assert.equal(ticket(item,null,book).verified,false);
 assert.equal(ticket(item,null,null).view,null);
 assert.equal(ticket(item,{...q,symbol:"OTHER"},{...book,currency:"EUR"}).view,null);
 const market={price:100,rate:.04,vol:.23,future:kind==='future',ms:now};
 const a=risk(item,market,q,now);
 assert.equal(a.mid,2.125);assert(a.iv>0&&a.iv<1);
 assert.equal(a.iv,risk(item,market,{...q,price:1e4,last:2e4},now).iv);
 for(const invalid of [{bid:0},{ask:0},{bid:undefined},{ask:null},{bid:2.2},{ask:Infinity},{bid:NaN}]){
   const z={...q,...invalid};
   const result=ticket(item,z,{...book,asks:[]});
   assert.equal(result.view?.price,undefined);
   const info=risk(item,market,z,now);
   assert.equal(info.mid,null);assert.equal(info.iv,null);
   assert.equal(info.gamma,a.gamma);assert.equal(info.theory,a.theory);
 }
 // Never construct a quote out of separate responses with opposing missing legs.
 assert.equal(ticket(item,{...q,bid:null},{...book,asks:[]}).view?.price,undefined);
}
console.log('PASS option order book priority, quote-only fallback, no last/change or cross-response merge, missing IV and unaffected Greeks');
