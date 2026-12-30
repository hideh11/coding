// Run on the final APK's app.js. Positions, identities and rates are synthetic.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const app=readFileSync(process.argv[2],"utf8"),stop=app.indexOf("yv();var Sv=");
assert(stop>0);
const {combine,sections,rate,stock,meta}=new Function(app.slice(0,stop)+
  "globalThis.holdCheck={combine:holdings1513,sections:one114Groups,rate:return118,stock:holdingStock151,meta:stockMeta1513};})();return globalThis.holdCheck")();
const acc=(id,extra={})=>({id,environment:"real",productCode:"01",broker:"kis",...extra});
const accounts=[acc("first"),acc("next",{broker:"toss",accountSeq:"x1"}),acc("other"),acc("fx",{productCode:"08"})];
const position=(symbol,q,p,c,extra={})=>({name:"Synthetic",kind:"stock-us",symbol,quantity:q,
 averagePrice:c,price:p,marketValue:q*p,currency:"USD",profit:q*(p-c),...extra});
const sheet=(accountId,holdings,asOf="2026-02-12T17:30:00Z",extra={})=>
 ({accountId,holdings,asOf,allocationType:"equity",...extra});
const raw=[sheet("first",[position(" tEst ",6,21,18,{profit:17.8}),position("UNIT",1,1,2)]),
           sheet("next",[position("TEST",4,22,13,{profit:35.8})],"2026-02-12T17:33:00Z")];
const unchanged=structuredClone(raw);
const [t,u]=combine(raw,accounts,"next");
assert.equal(t.symbol,"TEST");assert.equal(t.count1513,2);assert.equal(t.quantity,10);
assert.equal(t.price,22);assert.equal(t.averagePrice,16);assert.equal(t.marketValue,214);
assert(Math.abs(t.profit-53.6)<1e-9);assert.equal(rate(t)," (+33.50%)");
assert.equal(meta(t),"USD · 계좌 2개");assert.equal(meta(u),"USD");
assert.equal(t.order1513.quantity,4);assert.equal(t.order1513.accountId,"next");
assert.equal(stock(t.order1513,[]).quantity,undefined);
assert.equal(combine(raw,accounts,"other")[0].order1513.accountId,"first");
assert.deepEqual(raw,unchanged);
assert.equal(combine(raw.slice().reverse(),accounts,"next")[0].key1513,t.key1513);
const pair=(a,b,options={})=>combine([sheet("first",[a]),sheet("next",[b],undefined,options)],accounts);
const local=(q,c)=>position("005930",q,80000,c,{currency:"KRW",kind:"stock-kr"});
const [localRow]=pair(local(2,74000),local(6,78000));
assert.equal(localRow.averagePrice,77000);
assert.equal(localRow.marketValue,640000);
assert.equal(localRow.profit,24000);
assert.equal(localRow.symbol,"005930");
assert.equal(pair(local(1,4),position("005930",1,2,4)).length,2);
assert.equal(pair(position("BRK.A",1,10,8),position("BRK.B",4,12,1)).length,2);
const named=position("BRK.B",0.25,20,12);
const nested={...position("BRK.B",0.75,20,16),symbol:undefined,kind:undefined,
  instrument:{kind:"stock-us",symbol:"BRK.B",currency:"USD"}};
const [mixed]=pair(named,nested);
assert.equal(mixed.quantity,1);assert.equal(mixed.averagePrice,15);assert.equal(mixed.profit,5);
const missing=pair(named,{...nested,valuationUnavailable:true})[0];
assert.equal(missing.marketValue,null);assert.equal(missing.profit,null);assert.equal(rate(missing),"");
assert.equal(missing.quantity,1);assert.equal(missing.price,20);
assert.equal(pair(named,{...nested,profit:null})[0].profit,5);
const noBasis=pair(named,{...nested,averagePrice:null})[0];
assert.equal(noBasis.averagePrice,null);assert.equal(rate(noBasis),"");
const [stale]=pair(named,nested,{cached129:true});
assert.match(meta(stale),/이전 잔고/);
const duplicate=[...raw,sheet("next",[position("TEST",4,99,12)],"2026-02-12T17:23:00Z")];
assert.equal(combine(duplicate,accounts)[0].quantity,10);
assert.equal(combine(duplicate,accounts)[0].price,22);
const aliases=[accounts[1],{...accounts[1],id:"alias"}];
assert.equal(combine([raw[1],{...raw[1],accountId:"alias"}],aliases,"alias")[0].quantity,4);
assert.equal(combine([raw[1],{...raw[1],accountId:"alias"}],aliases,"alias").length,1);
const realAndPaper=combine(raw,[accounts[0],acc("next",{environment:"paper"})]);
assert.equal(realAndPaper.length,3);
const option={kind:"option-us",symbol:"TEST",quantity:1,price:2.5};
const future={kind:"future-us",symbol:"TEST",quantity:2};
const other=sheet("fx",[option,option,future,{symbol:"TEST",quantity:3}],undefined,{allocationType:"derivative"});
const result=sections(combine([...raw,other],accounts));
assert.deepEqual(result.map(([key,rows])=>[key,rows.length]),[["옵션",2],["선물",1],["주식",2],["미분류 파생상품",1]]);
console.log("PASS ticker aggregation, prices, weighted cost, reported P/L, precision, classes, stale and missing data, duplicate and separate accounts");
