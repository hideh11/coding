// All inputs are synthetic. The fixture only permits read requests.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const source=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
new Function(source.split("yv();var Sv=")[0]+"yv();globalThis.eq143={tw,qty143,present143};})();")();
const {tw,qty143,present143}=globalThis.eq143;
const account={id:"test",accountNumber:"00000000",productCode:"01",environment:"real"};
const primary={pdno:"DEMO",prdt_name:"Fixture",ovrs_excg_cd:"NYSE",buy_crcy_cd:"USD",cblc_qty13:"0",
 ccld_qty_smtl1:"3",thdt_buy_ccld_qty1:"3",thdt_sll_ccld_qty1:"0",ord_psbl_qty1:"2",
 thdt_buy_ccld_frcr_amt:"300.375",avg_unpr3:"100.125",frcr_pchs_amt:"300.375",
 ovrs_now_pric1:"125.500",frcr_evlu_amt2:"376.50",bass_exrt:"1200"};
const secondary={ovrs_pdno:"DEMO",ovrs_excg_cd:"NYSE",ovrs_cblc_qty:"1",tr_crcy_cd:"USD",
 pchs_avg_pric:"70",frcr_pchs_amt1:"70",now_pric2:"125.500",ovrs_stck_evlu_amt:"125.50"};
const calls=[];
async function load({first=[primary],won=first,more=[],pages=false,total=501800}={}){
 calls.length=0;
 return tw(account,async (path,tr,params,method="GET",auth,retry,next)=>{
   assert.equal(method,"GET");calls.push([tr,params.WCRC_FRCR_DVSN_CD,!!next]);
   if(tr==="TTTC8434R")return {output1:[],output2:[{evlu_amt_smtl_amt:"0",dnca_tot_amt:"50000"}]};
   if(tr==="TTTS3012R")return {output1:more};
   if(tr==="CTRP6504R"){
     const rows=params.WCRC_FRCR_DVSN_CD==="01"?won:first;
     return {
      output1:pages?rows.slice(next?1:0,next?2:1):rows,
      output2:{crcy_cd:"USD",frcr_dncl_amt_2:"0",frst_bltn_exrt:"1200"},
      output3:[{tot_asst_amt:String(total),ustl_buy_amt_smtl:"0",ustl_sll_amt_smtl:"0"}],
      __tr_cont:pages&&!next?"F":"D",__more:!!(pages&&!next)
     }
   }
   return {output:[]}
 })
}
function position(result,qty){
 const h=result.holdings.find(x=>x.symbol==="DEMO");
 assert.equal(result.holdings.filter(x=>x.symbol==="DEMO").length,1);
 assert.equal(h.quantity,qty);
 assert.equal(h.price,125.5);
 assert.equal(h.averagePrice,100.125);
 assert.equal(h.marketValue,125.5*qty);
 assert.equal(h.profit,25.375*qty)
}
const first=await load();
position(first,3);
assert.equal(first.stockValueKRW,451800);
assert.equal(first.totalKRW,501800);
position(await load({first:{...primary,cblc_qty13:"1",thdt_buy_ccld_qty1:"2"},more:[secondary]}),3);
position(await load({first:[{...primary,cblc_qty13:"3",ord_psbl_qty1:"0"}]}),3);
position(await load({first:[{...primary,cblc_qty13:null,avg_unpr3:"",frcr_pchs_amt:""}]}),3);
position(await load({first:[{...primary,buy_crcy_cd:"",ccld_qty_smtl1:"",cblc_qty13:0}]}),3);
const fractional={...primary,cblc_qty13:0,ccld_qty_smtl1:"0.25",thdt_buy_ccld_qty1:"0.25",
 frcr_pchs_amt:"25.03125",frcr_evlu_amt2:"31.375"};
position(await load({first:[fractional],total:87650}),.25);
const sold={...primary,cblc_qty13:"3",ccld_qty_smtl1:"0.000",thdt_buy_ccld_qty1:"0",thdt_sll_ccld_qty1:"3"};
assert.equal((await load({first:[sold],more:[secondary],total:50000})).holdings.length,0);
assert.equal((await load({first:[primary],won:[sold],more:[secondary],total:50000})).holdings.length,0);
assert.equal(qty143({...primary,cblc_qty13:"2",thdt_buy_ccld_qty1:"1",ccld_qty_smtl1:"3"}),3);
assert.equal(qty143({...primary,cblc_qty13:"3",thdt_buy_ccld_qty1:"1",ccld_qty_smtl1:""}),3);
assert.equal(qty143({...primary,cblc_qty13:"4",thdt_buy_ccld_qty1:"0",thdt_sll_ccld_qty1:"1",ccld_qty_smtl1:""}),3);
assert.equal(qty143({cblc_qty13:0,ord_psbl_qty1:"7"}),0);
const delayed=await load({first:[],won:[{...primary,ovrs_now_pric1:"150600",avg_unpr3:"120150",frcr_evlu_amt2:"451800"}],
 more:[{...secondary,ovrs_cblc_qty:3,ovrs_stck_evlu_amt:"376.5",frcr_pchs_amt1:"300.375",pchs_avg_pric:"100.125"}]});
position(delayed,3);
const updated={...secondary,ovrs_cblc_qty:3,ovrs_stck_evlu_amt:"376.5",frcr_pchs_amt1:"300.375",pchs_avg_pric:"100.125"};
position(await load({first:[{...primary,ccld_qty_smtl1:"1"}],won:[primary],more:[updated]}),3);
position(await load({first:[sold],won:[primary],more:[updated]}),3);
const wonOnly=await load({first:[],won:[{...primary,ovrs_now_pric1:"150600",frcr_evlu_amt2:"451800"}]});
assert.equal(wonOnly.holdings[0].quantity,3);
assert.equal(wonOnly.holdings[0].price,null);
assert.equal((await load({first:[{...primary,cano:"other"}],more:[{...secondary,cano:"other"}]})).holdings.length,0);
const paged=await load({first:[primary,{...primary,pdno:"MORE"}],pages:true,total:953600});
assert.deepEqual(paged.holdings.map(x=>x.symbol),["DEMO","MORE"]);
assert.equal(paged.stockValueKRW,903600);
assert.equal(calls.filter(([tr,mode,next])=>tr==="CTRP6504R"&&next).length,2);
assert.equal(paged.incomplete133,false);
let repeats=0;
const truncated=await present143(async()=>{repeats++;return {output1:[primary],__tr_cont:"M"}},"CTRP6504R",{});
assert.equal(repeats,2);assert.equal(truncated.__more,true);assert.equal(truncated.output1.length,1);
const partial=await present143(async(p,t,q,m,u,r,next)=>{if(next)throw Error("mock");return {output1:[primary],__tr_cont:"M"}},"CTRP6504R",{});
assert.equal(partial.__more,true);
console.log("PASS current vs settled quantities, same-day trades, sold securities, KRW-only supplements, deduplication and CTRP6504R continuation");
