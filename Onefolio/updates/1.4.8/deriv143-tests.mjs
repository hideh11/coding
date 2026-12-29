import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(process.argv[2],"utf8");
globalThis.location=new URL("https://onefolio.local/");
globalThis.window=globalThis;
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
new Function(source.split('yv();var Sv=')[0]+
  'yv();globalThis.deriv143={futuresCash140,fw,marked118,one115Parts};})();')();
const {futuresCash140:cash,fw,marked118:mark,one115Parts:parts}=deriv143;
const option={kind:"option-us",symbol:"EXAMPLE",side:"long",currency:"USD",multiplier:10,
  quantity:2,averagePrice:11,bid:13,ask:15,last:12};
const future={kind:"future-us",symbol:"MOCK",quantity:-1,side:"short",currency:"USD"};
const row={crcy_cd:"TKR",fm_dnca_rmnd:"410,000",fm_opt_tr_chgs:"-264000",fm_fee:"1000",
  fm_lqd_pfls_amt:"0",fm_nxdy_dncl_amt:"145000",fm_rcvb_amt:"4000",
  fm_opt_evlu_amt:"336000",fm_tot_asst_evlu_amt:"141000",fm_opt_icld_asst_evlu_amt:"477000",
  fm_ord_psbl_amt:"2000",fm_brkg_mgn_amt:"10000",fm_drwg_psbl_amt:"5000"};
const onBook=cash(row,[option]);
assert.equal(onBook.cashKRW,141000);
assert.equal(onBook.ledger140.candidate,145000);
assert.equal(onBook.ledger140.adjustment,-4000);
assert.equal(onBook.ledger140.source,"next");
for(const [basis,amount] of [["last",288000],["mid",336000],["ask",360000]]){
 const repriced=mark([{accountId:"b",method118:"value",allocationType:"derivative",currency:"KRW",
   holdings:[option],totalKRW:477000,brokerOptions118:336000,exOptions118:141000,usdKrw118:1200,...onBook}],basis)[0];
 assert.equal(repriced.totalKRW,141000+amount);
 assert.deepEqual(parts(repriced),{derivatives:amount,stocks:0,cash:141000});
}
assert.equal(cash({...row,fm_opt_icld_asst_evlu_amt:"481000"},[option]).cashKRW,145000);
assert.equal(cash({...row,fm_rcvb_amt:""},[option]).cashKRW,145000);
const noNext={...row,fm_nxdy_dncl_amt:""};
assert.equal(cash(noNext,[option]).cashKRW,141000);
assert.equal(cash(noNext,[option]).ledger140.source,"flows");
assert.equal(cash({...noNext,fm_fee:""},[option]).cashKRW,null);
assert.equal(cash({...noNext,fm_rcvb_amt:""},[option]).cashKRW,null);
const f={...noNext,fm_opt_evlu_amt:"0",fm_fuop_evlu_pfls_amt:"-5000",fm_opt_icld_asst_evlu_amt:"136000"};
assert.equal(cash(f,[future]).cashKRW,141000);
assert.equal(cash({...f,fm_fuop_evlu_pfls_amt:""},[future]).cashKRW,null);
assert.equal(cash({...f,fm_fee:"",fm_nxdy_dncl_amt:"0",fm_opt_icld_asst_evlu_amt:"-9000"},[future]).cashKRW,-4000);
const aggregate={crcy_cd:"TKR",fm_opt_icld_asst_evlu_amt:"63500",fm_nxdy_dncl_amt:"63500",fm_opt_evlu_amt:0};
const component={crcy_cd:"KRW",fm_opt_icld_asst_evlu_amt:"14500",fm_nxdy_dncl_amt:"14500",fm_opt_evlu_amt:0};
const load=output=>fw({productCode:"08",id:"mock"},async(path,tr,query)=>{
  if(path.endsWith("/inquire-deposit")){
    assert.equal(tr,"OTFM1411R");assert.equal(query.CRCY_CD,"TKR");return {output}
  }
  if(path.endsWith("/inquire-unpd"))return {output:[]};
  if(path.endsWith("/price-detail"))return {output:{curr:"USD",t_rate:"1200"}};
  assert.fail("Unexpected request")
});
for(const output of [aggregate,[aggregate],[component,aggregate],[aggregate,component]]){
  const account=await load(output);
  assert.equal(account.totalKRW,63500);
  assert.equal(account.cashKRW,63500);
}
for(const output of [[aggregate,aggregate],[component],[{...component,crcy_cd:"USD"}],[]]){
 const account=await load(output);
 assert.equal(account.cashKRW,null);assert.equal(account.partial,true)
}
console.log("PASS consolidated TKR selection, confirmed D+1, outstanding debt, missing fields, futures P/L and option repricing");
