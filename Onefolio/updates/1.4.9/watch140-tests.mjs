import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const source=readFileSync(process.argv[2],'utf8');
const start=source.indexOf('function watchPrice140(');
const stop=source.indexOf('function index114(',start);
assert(start>0&&stop>start);
const jsx=(type,props)=>({type,props});
const render=new Function("o","one114Title","one114Meta","re","Es",source.slice(start,stop)+
  "return {watchResult140,watchPair140,watchRead140,marketLine114};")(
  {jsx,jsxs:jsx},d=>d.name,d=>d.symbol,v=>v==null?"—":String(v),v=>v.toFixed(2));
const {watchResult140:mark,watchPair140:pair,watchRead140:run,marketLine114:line}=render;
const decode=n=>Array.isArray(n)?n.map(decode).join(" "):n?.props?decode(n.props.children):String(n??"");
const item={kind:"stock-us",symbol:"XYZ",name:"Example",currency:"USD"};
const quote={price:121,change:21,changePercent:21,symbol:"XYZ",expiry:"20271215",delayed:true};
const book={asks:[{price:132},{price:"123.02"},{price:0}],bids:[{price:118},{price:123.01}]};
const shown=mark(item,quote,book);
assert.equal(shown.basis140,"mid");
assert(Math.abs(shown.price-123.015)<1e-9);
assert(Math.abs(shown.changePercent-23.015)<1e-9);
assert.equal(shown.expiry,quote.expiry);
assert.equal(quote.price,121);
assert.equal(book.bids[0].price,118);
assert.doesNotMatch(decode(line(item,shown)),/호가 중간값|지연 가능/);
assert(!source.includes("marketLine114(d,(d.symbol===f.symbol"));
assert(source.includes("marketLine114(d,Bh[d.symbol]"));
assert(source.includes("xd(c,m,d.kind,Be(d)?undefined:\"kis\")"));
assert.equal(mark(item,{...quote,change:undefined},book).changePercent,null);
assert.equal(mark(item,{...quote,price:0},book).basis140,"mid");
assert.equal(mark(item,{...quote,watchBid140:98,watchAsk140:101}).price,99.5);
assert.equal(mark(item,{...quote,bid:100,ask:100}).price,100);
assert.equal(mark(item,quote,{...book,symbol:"Y"}).basis140,"last");
assert.equal(mark(item,quote,{...book,currency:"KRW"}).basis140,"last");
assert.equal(mark(item,{...quote,symbol:"OTHER"},null),null);
assert.equal(mark(item,{...quote,currency:"KRW"},null),null);
assert.equal(mark(item,{...quote,bid:110},{asks:[{price:120}]}).basis140,"last");
for(const n of [null,"",0,-5,Infinity,"1,00",NaN,"1e5",false]){
 assert.equal(pair({bid:n,ask:100}),null);
 assert.equal(pair({ask:n,bid:90}),null)
}
assert.equal(pair({bid:112,ask:111}),null);
assert.equal(pair({bid:"1,001.5",ask:"1,002"}).price,1001.75);
const index={...item,kind:"index"};
assert.equal(mark(index,quote,book),quote);
assert.doesNotMatch(decode(line(index,quote)),/호가 중간값|체결가/);
assert.match(decode(line(item,mark(item,quote,{asks:book.asks}))),/체결가/);
assert.match(decode(line(item,null)),/미확인/);

const always=()=>true;
for(const [kind,broker] of [["stock-us","toss"],["stock-kr","toss"],["stock-kr","kis"],["stock-us","kis"],
  ["future-us","kis"],["future-kr","kis"],["option-kr","kis"],["option-us","kis"]]){
 const d={...item,kind,currency:kind.endsWith("us")?"USD":"KRW"};
 const acct={id:"mock",broker};
 let calls=[],slots=0;
 const send=async(action,params,account)=>{
   assert.equal(account,acct);assert.equal(params.instrument,d);
   assert(["quote","book"].includes(action));calls.push(action);
   return action==="quote"?quote:book
 };
 const v=await run(d,acct,send,()=>assert.fail(),always,async()=>{slots++;return true});
 assert.equal(v.basis140,"mid");assert.equal(v.price,shown.price);
 assert.deepEqual(calls,kind==="option-us"?["quote","book"]:["book","quote"]);
 assert.equal(slots,calls.length);
}
const opt={...item,kind:"option-us"};
const one=[];
// An overseas option that already includes both sides should require one request.
const result=await run(opt,{},async action=>{one.push(action);return {...quote,ask:111,bid:105}},null,always,always);
assert.deepEqual(one,["quote"]);assert.equal(result.price,108);assert.equal(result.changePercent,8);
const last=await run(opt,{},async action=>{if(action==="book")throw Error();return quote},null,always,always);
assert.equal(last.basis140,"last");assert.equal(last.price,121);
const publicOnly=await run(item,null,()=>assert.fail(),async()=>({...quote,bid:100,ask:101}),always,always);
assert.equal(publicOnly.price,100.5);
assert.equal((await run(item,null,null,async()=>quote,always,always)).basis140,"last");
const noLast=await run(opt,{},async action=>{if(action==="quote")throw Error();return book},null,always,always);
assert.equal(noLast.price,shown.price);assert.equal(noLast.changePercent,null);
let requests=0;
assert.equal(await run(item,{},async()=>{requests++;return book},null,()=>false,always),null);
assert.equal(requests,0);
assert.equal(await run(opt,{},async()=>{requests++;return quote},null,always,()=>false),null);
assert.equal(requests,0);
console.log("PASS best-level watch midpoints, previous-close returns, watch-only scope, source labels, book failure, public data, cancelled reads");
