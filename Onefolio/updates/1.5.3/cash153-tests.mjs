// Offline limits. The test never reads a broker profile or sends an order.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("No network");
new Function(source.split("yv();var Sv=")[0]+
 "yv();globalThis.cash153={belongs153,stockPower153,orderCash153,one115Parts,futuresCash140,verifiedCash140};})();")();
const {stockPower153:limit,orderCash153:cash,one115Parts:parts,futuresCash140:future,verifiedCash140:verified}=cash153;
assert(source.includes('return tw(a,l,t?.positionsOnly153===true)'));
assert(source.includes("await orderCash153(e,t,a,fx,positionsOnly153)"));
assert(source.includes("주문가능금액 · 삼성전자 / QQQ 기준"));
assert(cash153.belongs153({pdno:"005930"},{}));
assert(!cash153.belongs153({acnt_prdt_cd:"08"},{ACNT_PRDT_CD:"01"}));
assert(!cash153.belongs153({ACNT_PRDT_CD:"08"},{ACNT_PRDT_CD:"01"}));
assert(source.indexOf("if(!l.rows.every(same143)")>0);
assert(source.indexOf("if(!l.rows.every(same143)")<source.indexOf("let r=l.rows.filter(L=>J(L.hldg_qty)!==0).map"));
assert(!source.includes("예수금 별도 표시"));
const kr={nrcvb_buy_amt:"12,345",nrcvb_buy_qty:3,max_buy_amt:75000,ruse_psbl_amt:9000,dnca_tot_amt:40000};
const usd={tr_crcy_cd:"USD",ord_psbl_frcr_amt:"12.50",ord_psbl_qty:"1",echm_af_ord_psbl_amt:"999",ovrs_ord_psbl_amt:"1000",exrt:"1300"};
const calls=[];
function reply(local,foreign){
  return async(path,id,q,method)=>{
    calls.push({path,id,q,method});
    const value=path.endsWith("/inquire-psamount")?foreign:local;
    if(value instanceof Error)throw value;
    return {output:value};
  };
}
const env={environment:"real"};
const read=(local,foreign,fx)=>cash(env,{},reply(local,foreign),fx);
const row=await read(kr,usd,1250);
assert.equal(row.cashKRW,27970);
assert(!row.depositPartial143);
assert.deepEqual(row.cashDetail139.values,[{code:"USD",amount:12.5,rate:1250}]);
assert.equal(calls.length,2);
assert.equal(calls[0].id,"TTTC8908R");
assert.equal(calls[0].q.PDNO,"005930");
assert.equal(calls[0].q.ORD_DVSN,"01");
assert.equal(calls[0].q.OVRS_ICLD_YN,"N");
assert.equal(calls[1].id,"TTTS3007R");
assert.equal(calls[1].q.ITEM_CD,"QQQ");
assert.equal(calls[1].q.OVRS_EXCG_CD,"NASD");
assert.deepEqual(parts({...row,totalKRW:200000,currency:"KRW",allocationType:"equity",stockValueKRW:50000}),
    {derivatives:0,stocks:50000,cash:27970});
assert.equal(verified({...row,currency:"KRW",stale133:true}),null);
assert.equal((await read([kr],[usd],null)).cashKRW,28595);
assert.equal((await read(kr,{...usd,exrt:""},null)).cashKRW,12345);
assert.equal((await read(kr,{...usd,tr_crcy_cd:"JPY"},1300)).cashKRW,12345);
assert.equal((await read(kr,{...usd,item_cd:"SPY"},1300)).cashKRW,12345);
assert.equal((await read(kr,{...usd,ovrs_ord_unpr:"9"},1300)).cashKRW,12345);
assert.equal((await read({...kr,pdno:"000660"},usd,1300)).cashKRW,16250);
assert.equal((await read([kr,kr],[usd,usd],1300)).cashKRW,null);
assert.equal((await read(new Error("closed"),new Error("closed"),1300)).cashKRW,null);
assert.equal((await read(new Error("closed"),usd,1300)).cashKRW,16250);
for(const bad of ["",null,-1,"1,00",Infinity,"NaN",false]){
 const value=await read({...kr,nrcvb_buy_amt:bad},{...usd,ord_psbl_frcr_amt:bad},1250);
 assert.equal(value.cashKRW,null);
 assert(value.depositPartial143);
}
const zero=await read({...kr,nrcvb_buy_amt:"0"},{...usd,ord_psbl_frcr_amt:"0",exrt:null},null);
assert.equal(zero.cashKRW,0);
assert(!zero.depositPartial143);
const old=calls.length;
assert.equal((await cash(env,{},reply(kr,usd),1300,true)).cashKRW,null);
assert.equal(calls.length,old);
const selected=await limit({environment:"paper"},{},reply(kr,usd),"SPY",620.75,"AMEX");
assert.equal(selected.amount,12.5);
assert.equal(selected.quantity,1);
assert.equal(calls.at(-1).id,"VTTS3007R");
assert.equal(calls.at(-1).q.ITEM_CD,"SPY");
assert.equal(calls.at(-1).q.OVRS_ORD_UNPR,"620.75");
assert.equal(calls.at(-1).q.OVRS_EXCG_CD,"AMEX");
await assert.rejects(limit(env,{},reply(kr,usd),"SPY",0,"AMEX"));
assert(calls.every(c=>c.method==="GET"&&/\/inquire-(?:psbl-order|psamount)$/.test(c.path)));
assert.equal(future({crcy_cd:"TKR",fm_nxdy_dncl_amt:6700,fm_dnca_rmnd:12000}).cashKRW,6700);
console.log("PASS non-credit buying power, selected vs reference ticker, currencies, no duplicate conversion or sale proceeds, partial amounts and zero");
