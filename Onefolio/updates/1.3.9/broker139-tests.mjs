import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const js=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
new Function(js.split("yv();var Sv=")[0]+
 "yv();globalThis.fixture139={tw,fw,one115Parts,marked118,recover127,decimal139,deposits139};})();")();
const api=globalThis.fixture139;
const {tw,one115Parts:parts,marked118,decimal139:read}=api;
for(const [v,n] of [["123.456",123.456],["123,456.789",123456.789],[" -1,100.75 ",-1100.75],[".001",.001],["0.00",0],[0,0],[123456,123456]])assert.equal(read(v),n);
for(const v of ["123,45",",2","1..2","1e3",null,true,NaN,Infinity,{},[],""])assert.equal(read(v),null);
const account={id:"mock",accountNumber:"00000000",productCode:"01",environment:"real"};
const primary={pdno:"DEMO",buy_crcy_cd:"USD",ovrs_excg_cd:"NASD",cblc_qty13:"2",avg_unpr3:"120.125",
  frcr_pchs_amt:"240.25",ovrs_now_pric1:"123.456",frcr_evlu_amt2:"246.912",bass_exrt:"1,250.00"};
const usd={crcy_cd:"USD",frcr_dncl_amt_2:"12.50",frst_bltn_exrt:"1250",frcr_drwg_psbl_amt_1:"999",frcr_evlu_amt2:"888"};
const us={ovrs_pdno:"DEMO",ovrs_cblc_qty:"2",tr_crcy_cd:"USD",pchs_avg_pric:"120.125",now_pric2:"123.456",
  ovrs_stck_evlu_amt:"246.912",frcr_pchs_amt1:"240.25"};
const summary={tot_asst_amt:"450000",tot_dncl_amt:"41000",frcr_evlu_tota:"99999"};
const krw={dnca_tot_amt:"41,000",evlu_amt_smtl_amt:"0",tot_evlu_amt:"999999",prvs_rcdl_excc_amt:"75000"};
async function load({row=primary,detail=us,local=krw,forex=[usd],all=summary,fail=null,more=false}={}){
  const calls=[];
  const value=await tw(account,async(path,tr,params,method="GET")=>{
    calls.push([tr,params.WCRC_FRCR_DVSN_CD,method]);
    if(tr==="TTTC8434R")return {output1:[],output2:[local]};
    if(tr==="TTTS3012R"){
      assert.equal(params.TR_CRCY_CD,"USD");
      return {output1:detail?[detail]:[]};
    }
    if(tr==="CTRP6504R"){
      const mode=params.WCRC_FRCR_DVSN_CD;
      if(fail===mode)throw Error("Synthetic failure");
      if(mode==="02")return {output1:row?[row]:[],output2:forex,output3:{tot_asst_amt:"123.45"},__more:more};
      if(mode==="01")return {output1:[{...primary,ovrs_now_pric1:154320,frcr_evlu_amt2:308640,
          avg_unpr3:150156.25,frcr_pchs_amt:300312.5}],output2:forex,output3:all};
    }
    throw Error("Unexpected request")
  });
  assert.deepEqual(calls.map(([tr,mode])=>mode||tr),["TTTC8434R","02","01","TTTS3012R"]);
  assert(calls.every(([, ,method])=>method==="GET"));
  return value;
}
function check(r){
  assert.equal(r.holdings.length,1);
  const h=r.holdings[0];
  assert.equal(h.price,123.456);assert.equal(h.averagePrice,120.125);
  assert.equal(h.marketValue,246.912);assert(Math.abs(h.profit-6.662)<1e-8);
  assert.equal(r.stockSummary.find(x=>x.currency==="USD").marketValue,246.912);
  assert.equal(r.totalKRW,450000);assert.equal(r.cashKRW,56625);
  assert.deepEqual(parts(r),{derivatives:0,stocks:308640,cash:56625});
}
check(await load());
check(await load({detail:null}));
check(await load({row:{...primary,avg_unpr3:120125,ovrs_now_pric1:123456,frcr_pchs_amt:240250,frcr_evlu_amt2:246912}}));
check(await load({row:{...primary,frcr_pchs_amt:240250,frcr_evlu_amt2:246912}}));
check(await load({row:{...primary,ovrs_now_pric1:null,avg_unpr3:null}}));
check(await load({detail:{...us,cano:"00000001",pchs_avg_pric:"1000000",now_pric2:"1000000"}}));
const bad=await load({row:{...primary,avg_unpr3:120125,ovrs_now_pric1:123456,frcr_pchs_amt:240250,frcr_evlu_amt2:246912},detail:null});
assert.equal(bad.stockValueKRW,null);assert.equal(bad.holdings[0].price,null);assert.equal(bad.holdings[0].averagePrice,null);
assert.equal(marked118([bad],"last")[0].totalKRW,null);
const expensive={...primary,ovrs_now_pric1:"123,456.50",frcr_evlu_amt2:"246,913.00",avg_unpr3:"100,000",frcr_pchs_amt:"200,000"};
const high=await load({row:expensive,detail:null,all:{...summary,tot_asst_amt:"310000000"}});
assert.equal(high.holdings[0].price,123456.5);
assert.equal(high.stockValueKRW,308641250);
const fractional=await load({row:{...primary,cblc_qty13:"0.125",frcr_evlu_amt2:"15.432",frcr_pchs_amt:"15.015625"},detail:null});
assert.equal(fractional.stockValueKRW,19290);assert.equal(fractional.holdings[0].price,123.456);
assert.equal((await load({local:{...krw,dnca_tot_amt:"200"}})).cashKRW,15825);
assert.equal((await load({local:{},all:{...summary,dncl_amt:"41000"}})).cashKRW,56625);
assert.equal((await load({local:{}})).cashKRW,null);
assert.equal((await load({fail:"02"})).cashKRW,null);
assert.equal((await load({forex:null})).cashKRW,null);
for(const [amount,expected] of [["0",41000],["-12.50",25375],["",null],[null,null],["1,23",null]]){
  const row=await load({forex:[{...usd,frcr_dncl_amt_2:amount}]});
  assert.equal(row.cashKRW,expected);assert.equal(parts(row).cash,expected);
  assert.equal(row.totalKRW,450000);
}
assert.equal((await load({local:{dnca_tot_amt:"0"},forex:[{...usd,frcr_dncl_amt_2:"0"}]})).cashKRW,0);
assert.equal((await load({local:{},all:{tot_asst_amt:"450000"}})).cashKRW,null);
assert.equal((await load({forex:[usd,usd]})).cashKRW,null);
assert.equal((await load({forex:[{...usd,crcy_cd:"JPY"}]})).cashKRW,null);
assert.equal((await load({more:true})).cashKRW,null);
const lost=await load({fail:"01"});
assert.equal(lost.totalKRW,null);assert.equal(lost.stockValueKRW,308640);assert.equal(lost.cashKRW,56625);
const old={...await load(),asOf:new Date(1000).toISOString()};
const fallback=await api.recover127([account],[{status:"rejected"}],[old],async()=>{throw Error("Offline")},()=>true,2000);
const stale=marked118(fallback,"last")[0];
assert(stale.stale133);
assert.equal(parts({...stale,partial:false}).cash,null);
console.log("PASS separate KRW summary and USD units, independent cross-checks, fractional shares, real zero, failed and stale deposits");
