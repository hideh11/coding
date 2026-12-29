// Offline only. Both order and listing fixtures are synthetic.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=()=>{throw Error("offline")};
new Function(src.split("yv();var Sv=")[0]+
 'yv();globalThis.api={ww,pw,hw,yh,mt,derivativeOrder124,can124,tradePrice149,tradeBase149,otherQuote149,otherListing149,otherDays149,front148,inject:fn=>{$c=fn}};})();')();
const {ww,pw,hw,yh,mt,derivativeOrder124,can124,tradePrice149:price,tradeBase149:base,otherQuote149,otherListing149,otherDays149,front148}=api;
const near=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,a+" vs "+b);
const now=Date.parse("2026-12-29T16:30Z"),day=86400000;
for(const root of ["ES","NQ"]){
  const front=front148(root,now),next=front148(root,front.expiryMs);
  const strike=root==="ES"?7200:25000;
  const row={root,underlyingSymbol:front.symbol,expiryMs:now+2*day};
  const data={contract:front,price:strike+4,ms:now-60_000,rate:.045,vol:.22};
  const current=base(row,data,now,data.rate);
  assert.equal(current.price,data.price);assert(!current.roll);
  const roll=base({...row,underlyingSymbol:next.symbol,expiryMs:front.expiryMs+day},data,now,data.rate);
  assert(roll.roll);
  near(roll.price,data.price*Math.exp((data.rate-(root==="ES"?.012:.006))*(next.expiryMs-front.expiryMs)/(365*day)));
  for(const invalid of [{expiryMs:now},{expiryMs:front.expiryMs+1},{underlyingSymbol:"MESH27"},{underlyingSymbol:"ESF27"},{underlyingSymbol:root+"Z26"}])
    assert.equal(base({...row,...invalid},data,now,data.rate),null);
  for(const invalid of [{ms:now+1},{ms:now-4*day-1},{price:-50},{contract:next},{contract:{...front,expiryMs:now}}])
    assert.equal(base(row,{...data,...invalid},now,data.rate).price,undefined);
  const call={optionType:"call",strike},put={...call,optionType:"put"};
  const p=(item,F=data.price,D=2,V=22,R=4.5)=>price(item,F,D,V,R).theory;
  near(p(call)-p(put),4*Math.exp(-.045*2/365));
  for(const item of [call,put]){
    const {greeks:g}=price(item,data.price,2,22,4.5),h=.02,f=data.price;
    near(g.delta,(p(item,f+h)-p(item,f-h))/(2*h));
    near(g.gamma,(p(item,f+h)+p(item,f-h)-2*p(item))/(h*h),1e-6);
    near(g.vega,(p(item,f,2,22+.001)-p(item,f,2,22-.001))/.002);
    near(g.rho,(p(item,f,2,22,4.501)-p(item,f,2,22,4.499))/.002);
    near(g.theta,(p(item,f,2-.0001)-p(item,f,2+.0001))/.0002);
    for(const args of [[f,0,20,0],[f,1,NaN,4],[f,1,"",4],[f,1,20,""],[-5,1,20,4]])assert.equal(price(item,...args),null);
  }
}
near(price({optionType:"call",strike:100},100,365,20,5).theory,7.57708214642728);
console.log("PASS Black-76, five Greeks, put-call parity, exact underlying, carry and expiry checks");
for(const us of [true,false]){
 const id=crypto.randomUUID(),kind=us?"future-us":"future-kr",symbol=us?"ESH27":"101ZA";
 const credentials={id,name:"Offline",productCode:us?"08":"03",broker:"kis",environment:"real",accountNumber:"00000000",appKey:"example-key-simulation",appSecret:"example-secret-simulation"};
 const instrument={symbol,kind,name:"Test",currency:us?"USD":"KRW",exchange:us?"CME":"KRX",verified:true};
 const raw={odno:"00000123",sll_buy_dvsn_cd:"02",ord_dt:mt(),ord_tmd:"110011",
   ...us?{fm_ord_qty:"3",fm_ccld_qty:"1",fm_ord_rmn_qty:"2",fm_ord_pric:"40",ovrs_futr_fx_pdno:symbol,pric_dvsn_cd:"1",cplx_ord_dvsn_cd:"0"}:
   {pdno:symbol,ord_qty:"3",tot_ccld_qty:"1",qty:"2",ord_idx:"40",nmpr_type_cd:"01"}};
 const order=derivativeOrder124(raw,us);
 assert.equal(order.cancelInfo.kind,kind);
 assert(!order.canRevise124&&order.canCancel124);
 assert(!can124({...order,canRevise124:true},true));
 assert(can124(order,false));
 const actions=[],intents=[],sent=[];
 const send=async(...args)=>{sent.push(args);return {output:{odno:"124"}}};
 const gate=ww(async op=>{intents.push(op);return {status:"claimed"}},async req=>{actions.push(req.action);return {data:req.action==="orders"?[order]:{id:"124"}}});
 const draft={accountId:id,instrument,side:"buy",type:"limit",quantity:2,price:41};
 for(const operation of ["prepare","submit"]){
   const result=await gate("/api/orders","POST",{operation,credentials,draft,intentId:crypto.randomUUID()});
   assert.match((await result.json()).error,/선물 신규 주문/);
 }
 const revision124={quantity:2,price:42};
 const payload={credentials,instrument,orderId:order.id,expectedCreatedAt:order.createdAt,expectedOrdDate:order.cancelInfo.ordDate,expectedSide124:order.side,
   expectedQty124:3,expectedFilled124:1,expectedLeft124:2,expectedPrice124:40,confirmation:"revise",revision124,requestId:crypto.randomUUID()};
 const res=await gate("/api/cancellations","POST",payload);
 assert.match((await res.json()).error,/취소만/);
 await assert.rejects(pw(credentials,draft,send),/선물 신규 주문/);
 await assert.rejects(yh({credentials,action:"placeOrder",params:draft}),/선물 신규 주문/);
 for(const params of [{order,instrument,revision124},{order,instrument:{...instrument,kind:"option-us"},revision124}]){
   await assert.rejects(hw(credentials,params,send),/취소만/);
   await assert.rejects(yh({credentials,action:"cancelOrder",params}),/취소만/);
 }
 assert(!intents.length&&!actions.length&&!sent.length);
 const cancel=await gate("/api/cancellations","POST",{...payload,confirmation:"cancel",revision124:undefined});
 assert.equal(cancel.status,200,JSON.stringify(await cancel.json()));
 assert.deepEqual(actions,["orders","cancelOrder"]);
 assert.deepEqual(intents,["intentPrepare","intentClaim","intentFinish"]);
 await hw(credentials,{instrument,order},send);
 assert.equal(sent.length,1);assert.equal(sent[0][1],us?"OTFM3003U":"TTTO1103U");
 if(!us)assert.equal(sent[0][2].RVSE_CNCL_DVSN_CD,"02");
 const option={...instrument,kind:us?"option-us":"option-kr",symbol:us?"OESH27 C7000":"201ZA"};
 const ok=await gate("/api/orders","POST",{operation:"prepare",credentials,draft:{...draft,instrument:option}});
 assert.equal(ok.status,200,JSON.stringify(await ok.json()));
}
assert(!src.includes("segmented overseas-kind-switch"));
assert.match(src,/selected117&&f.kind==="future-us"\?o.jsx\("section"/);
assert.match(src,/f.kind==="option-us"&&f.optionUnderlyingType==="future"\?o.jsx\(futureTheory149/);
console.log("PASS no futures prepare, submit or revision, US and domestic cancellation preserved, option prepare allowed");
function raw(size,fields){
 const b=Buffer.alloc(size,32);for(const [p,v] of Object.entries(fields))b.write(String(v),Number(p),"ascii");
 return Buffer.concat([b,Buffer.from("\r\n")]);
}
for(const [root,other,expiry,strike] of [["GC","GCM27","20270525",5000],["CL","CLM27","20270517",75]]){
 const symbol="O"+root+"M27 C"+strike;
 const item={symbol,underlying:root,optionType:"call",strike,currency:"USD",kind:"option-us",exchange:"CME",optionUnderlyingType:"future"};
 const option={0:symbol,37:expiry,82:"Offline",132:"CME",142:"O"+root,152:"4",160:"-2",193:100,217:"C",218:strike,238:root,248:other,280:other,336:"202706"};
 let target=other;
 api.inject(async filename=>{
   const bytes=filename==="ffcode.mst"?raw(223,{0:other,82:"Test",132:"CME",142:root,217:"11NN50"}):raw(344,{...option,280:target});
   return {at:Date.now(),expectedBytes:bytes.length,stream:new ReadableStream({start(c){c.enqueue(bytes);c.close()}})};
 });
 const row=await otherListing149(item,()=>true);
 assert.equal(row.instrument.symbol,other);assert.equal(row.expiry,"2027-05-"+expiry.slice(6));
 assert.equal(otherDays149(row,row.civil+12*3600000),"");
 assert.equal(otherDays149(row,row.civil-2*day+12*3600000),2);
 const read=async(action,{instrument})=>{assert.equal(action,"quote");assert.equal(instrument.symbol,other);return {symbol:other,price:strike+1}};
 const account={id:"fixture",broker:"kis",productCode:"08",environment:"real"};
 const sample={...row,expiryMs:Date.now()+1000};
 assert.equal((await otherQuote149(sample,account,read)).price,strike+1);
 assert.equal(await otherQuote149(sample,null,read),null);
 assert.equal(await otherQuote149(sample,account,async()=>({symbol:"OTHER",price:5000})),null);
 target=root+"Z27";
 assert.equal((await otherListing149(item,()=>true)).instrument,undefined);
}
console.log("PASS gold and oil use exact listed futures, calendar days, account/quote guards and manual fallback");
