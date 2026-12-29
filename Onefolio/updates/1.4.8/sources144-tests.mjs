// Synthetic KRW deposit reconciliation fixtures for Onefolio 1.4.4.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const js=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=()=>assert.fail("No live network");
new Function(js.split("yv();var Sv=")[0]+
 'yv();globalThis.cash144={cashMatches144,stockCash140,stockCash143,verifiedCash140,futuresCash140,tw,marked118};})();')();
const {cashMatches144:accept,stockCash140,stockCash143,verifiedCash140:cash,futuresCash140,tw,marked118}=cash144;
for(const n of [-1000000,1000000])for(const sign of [-1,1]){
  assert(accept(n,n+sign*5000));assert(!accept(n,n+sign*5001))
}
for(const n of [NaN,null,Infinity,undefined,"20000"]){
  assert(!accept(n,100));assert(!accept(100,n))
}
assert(accept(0,1));assert(!accept(0,2));
const kr={dnca_tot_amt:"100000",evlu_amt_smtl_amt:"0"};
const usd={crcy_cd:"USD",frst_bltn_exrt:"1250",frcr_dncl_amt_2:"16"};
const won={output3:{ustl_buy_amt_smtl:"2000",ustl_sll_amt_smtl:"0"}};
const stock=total=>stockCash140(kr,won,{output2:[usd]},1250,880000,total);
assert.equal(stock(1000000).cashKRW,120000);
assert.equal(stock(998000).cashKRW,118000);
assert.equal(stock(997999).cashKRW,118000);
assert.equal(stock(999999).cashKRW,120000);
const choose=(total,amount)=>stockCash143(kr,won,{output2:[{...usd,frcr_buy_amt_smtl:amount,frcr_sll_amt_smtl:0}]},1250,880000,total,[],0);
assert.equal(choose(996000,3.2).cashKRW,116000);
assert.equal(choose(995900,3.2).cashKRW,116000);
assert.equal(choose(997999,3.2).cashKRW,118000);
const option={kind:"option-us",quantity:1};
const deposit={crcy_cd:"TKR",fm_opt_evlu_amt:880000,fm_opt_icld_asst_evlu_amt:1000000,
  fm_dnca_rmnd:125000,fm_lqd_pfls_amt:0,fm_opt_tr_chgs:-2000,fm_fee:0};
const derivative=extra=>futuresCash140({...deposit,...extra},[option]);
assert.equal(derivative({}).cashKRW,123000);
assert.equal(derivative({fm_dnca_rmnd:120000}).cashKRW,120000);
assert.equal(derivative({fm_fee:""}).cashKRW,125000);
assert.equal(derivative({fm_fee:"",fm_dnca_rmnd:125001}).cashKRW,null);
assert.equal(derivative({fm_nxdy_dncl_amt:115000}).cashKRW,115000);
assert.equal(derivative({fm_nxdy_dncl_amt:0}).cashKRW,0);
assert.equal(derivative({fm_nxdy_dncl_amt:126000,fm_rcvb_amt:3000}).cashKRW,123000);
const read=async balance=>tw({id:"fixture",environment:"real",productCode:"01",accountNumber:"00000000"},
 async(path,tr,params,method="GET")=>{
   assert.equal(method,"GET");
   if(tr==="TTTC8434R")return {output1:[],output2:[{...kr,dnca_tot_amt:balance}]};
   if(tr==="CTRP6504R")return {output1:[],output2:[usd],output3:{tot_asst_amt:1000000}};
   if(tr==="TTTS3012R")return {output1:[{ovrs_pdno:"MOCK",ovrs_excg_cd:"NASD",tr_crcy_cd:"USD",ovrs_cblc_qty:8,now_pric2:"88",pchs_avg_pric:"82"}]};
   throw Error("unexpected request");
 });
for(const delta of [5000,-5000,5001,-5001]){
 const balance=await read(100000+delta);
 assert.equal(balance.stockValueKRW,880000);
 assert.equal(balance.partial,Math.abs(delta)>5000);
 const view=marked118([balance],"last")[0];
 assert.equal(view.totalKRW,1000000);
 assert.equal(cash(view),Math.abs(delta)<=5000?120000+delta:null);
}
console.log("PASS nearest independent stock cash, option settlements, supplemental stock balance at ±0.5% and one won beyond");
