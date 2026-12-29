import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(process.argv[2],"utf8");
globalThis.location=new URL("https://onefolio.local/");
globalThis.window=globalThis;
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
new Function(source.split('yv();var Sv=')[0]+
  'yv();globalThis.check140={ledgerValue140,futuresCash140,stockCash140,one115Parts,parts115,verifiedCash140,sumCash140,allocationCsv115,marked118,stack115};})();')();
const {futuresCash140:future,stockCash140:stock,one115Parts:parts,parts115:chart,verifiedCash140:cash,
  sumCash140:sum,allocationCsv115:csv,marked118:mark,stack115:stack}=check140;
const option={symbol:"TEST",kind:"option-us",quantity:1,currency:"USD",multiplier:10,averagePrice:25,side:"long",bid:28,ask:32,last:29};
const raw={crcy_cd:"TKR",fm_dnca_rmnd:"500,000",fm_nxdy_dncl_amt:"199,000",fm_opt_tr_chgs:"-300000",
  fm_fee:"1000",fm_lqd_pfls_amt:"0",fm_opt_icld_asst_evlu_amt:"559000",fm_opt_evlu_amt:"360000",
  fm_brkg_mgn_amt:"99999",fm_ord_psbl_amt:"11111",fm_drwg_psbl_amt:"22222"};
const derivative=(extra={},holdings=[option])=>({accountId:"b",allocationType:"derivative",method118:"value",
    totalKRW:559000,currency:"KRW",holdings,brokerOptions118:360000,exOptions118:199000,usdKrw118:1200,
    ...future({...raw,...extra},holdings)});
const contract=derivative();
assert.equal(contract.ledger140.today,500000);
assert.equal(contract.ledger140.next,199000);
for(const [basis,premium] of [["last",348000],["mid",360000],["ask",384000]]){
  const row=mark([contract],basis)[0];
  assert.equal(row.totalKRW,premium+199000);
  assert.deepEqual(parts(row),{derivatives:premium,stocks:0,cash:199000});
}
const noNext={fm_nxdy_dncl_amt:undefined};
assert.equal(derivative(noNext).ledger140.source,"flows");
assert.equal(cash(derivative(noNext)),199000);
assert.equal(cash(derivative({...noNext,fm_fee:""})),null);
assert.equal(cash(derivative({...noNext,fm_fee:"",fm_dnca_rmnd:"199000"})),199000);
assert.equal(cash(derivative({fm_nxdy_dncl_amt:0})),null);
assert.equal(cash(derivative({fm_nxdy_dncl_amt:200000})),200000);
assert.equal(cash(derivative({fm_nxdy_dncl_amt:201795})),201795);
assert.equal(cash(derivative({fm_nxdy_dncl_amt:201796})),null);
assert.equal(cash(derivative({crcy_cd:"USD"})),null);
assert.equal(cash({...derivative({fm_nxdy_dncl_amt:0}),totalKRW:360000}),0);
assert.equal(cash({...derivative({fm_nxdy_dncl_amt:-300}),totalKRW:359700}),-300);
assert.equal(future({...raw,...noNext,fm_dnca_rmnd:50000,fm_opt_tr_chgs:55000,fm_fee:-1000,
    fm_lqd_pfls_amt:-2000,fm_opt_evlu_amt:0,fm_opt_icld_asst_evlu_amt:102000},[]).cashKRW,102000);
const stocks=(buy,sell,total=527000)=>({accountId:"a",currency:"KRW",allocationType:"equity",stockValueKRW:452000,totalKRW:total,
   ...stock({dnca_tot_amt:"50000"},{output3:{ustl_buy_amt_smtl:buy,ustl_sll_amt_smtl:sell}},
    {output2:[{crcy_cd:"USD",frcr_dncl_amt_2:"100",frst_bltn_exrt:"1200"}]},1200,452000,total)});
const equity=stocks("100000","5000");
assert.equal(cash(equity),75000);assert.equal(equity.ledger140.today,170000);
assert.equal(cash(stocks("100000","5000",622000)),170000);
assert.equal(cash(stocks("0","25000",647000)),195000);
for(const x of [stocks("100000",null),stocks("-10","0"),stocks("1,00","0"),stocks(0,0),{...equity,cached129:true}]){
  assert.equal(cash(x),null);
}
const accounts=[{id:"a"},{id:"b"}];
assert.equal(sum(accounts,[contract,equity]),274000);
assert.equal(sum(accounts,[equity]),null);
const point={id:"new",source:"live",direct139:true,totalKRW:1086000,timestamp:new Date(0).toISOString(),
    accounts:[equity,contract].map(r=>({totalKRW:r.totalKRW,id:r.accountId,parts:parts(r)}))};
assert.deepEqual(chart(point),[360000,452000,274000]);
assert.equal(stack([point],true).hi,100);
const legacy=structuredClone(point);
legacy.accounts[1].parts.cash=500000;
assert.deepEqual(chart(legacy),[360000,452000,null]);
assert.equal(csv([legacy]).split("\r\n")[1].split(",")[4],"");
assert.equal(stack([legacy],false).hi,1086000);
legacy.accounts[0].parts.cash-=301000;
assert.equal(chart(legacy)[2],null); // Mismatches in different accounts must not cancel.
assert.equal(legacy.accounts[1].parts.cash,500000);
console.log("PASS KIS D+1 cash, fees, sales, same-day fills, no double credit and account-level verification");

const ledger=(extra={},total=552150)=>check140.ledgerValue140(
 {output1:[{pdno:"AAA",cblc_qty13:2,buy_crcy_cd:"USD",frcr_evlu_amt2:452150,...extra}]},
 [{pdno:"AAA",cblc_qty13:2}],0,452000,total,100000);
assert.equal(ledger(),452150);
assert.equal(ledger({pdno:"BBB"}),452000);
assert.equal(ledger({cblc_qty13:1}),452000);
assert.equal(ledger({buy_crcy_cd:"JPY"}),452000);
assert.equal(ledger({frcr_evlu_amt2:360},100360),452000);
assert.equal(ledger({},552125),452000);
