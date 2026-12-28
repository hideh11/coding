import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(process.argv[2],'utf8');
function slice(begin,end){
 const a=source.indexOf(begin),b=source.indexOf(end,a);
 assert(a>=0&&b>a,begin);
 return source.slice(a,b);
}
const tw=new Function(slice("function Bs(","function kd(")+slice("function J(e,a=0)","function ch(e,a)")+
 slice("var qe=e=>","Us=kd,").replace(/,$/,";")+slice('async function mh(','async function rv(')+
 slice('function one115StockValue(','async function lw(e,a,t)')+
 `const ju=()=>({CANO:"mock",ACNT_PRDT_CD:"01"}),br=(e,tr)=>tr,qs=x=>Array.isArray(x)?x:x?[x]:[],
 ft=x=>qs(x)[0]??{},Kt=()=>"synthetic";return tw;`)();
const base={pdno:"ABC",cblc_qty13:3,frcr_pchs_amt:12,frcr_evlu_amt2:18,buy_crcy_cd:" USD ",bass_exrt:1300};
const extra={ovrs_pdno:"ABC",ovrs_cblc_qty:"3",now_pric2:"6",pchs_avg_pric:"4",tr_crcy_cd:"USD"};
const local={output1:[{pdno:"001234",hldg_qty:1,pchs_avg_pric:80,prpr:100,evlu_amt:100,evlu_pfls_amt:20}],output2:[{evlu_amt_smtl_amt:100}]};
let calls=[];
async function balance(rows=[],supplement=[extra],domestic=local,second=[],total=24500){
 calls=[];
 const out=await tw({id:"demo",environment:"real"},async(path,id,query)=>{
  calls.push([path,id,query]);
  if(id==="TTTC8434R"){if(!domestic)throw Error();return domestic}
  if(id==="CTRP6504R"){
   if(rows===null)throw Error();
   return {output1:rows,output2:[{crcy_cd:"USD",frst_bltn_exrt:"1300",frcr_dncl_amt_2:"0"}],output3:{tot_asst_amt:total,tot_dncl_amt:"1000"}}
  }
  if(id==="TTTS3012R"){
   if(!supplement)throw Error();
   if(query.CTX_AREA_NK200==="page2")return {output1:second};
   return {output1:supplement,...second.length?{__tr_cont:"M",ctx_area_nk200:"page2"}:{}}
  }
  throw Error("unexpected request")
 });
 assert.equal(calls[3][2].OVRS_EXCG_CD,"NASD");assert.equal(calls[3][2].TR_CRCY_CD,"USD");
 assert(calls.every(([path])=>path.endsWith("inquire-balance")||path.endsWith("inquire-present-balance")||path==="/uapi/overseas-price/v1/quotations/price-detail"));
 return out
}
const good=await balance([base]);
assert.equal(good.holdings.length,2);assert.equal(good.totalKRW,24500);
assert.equal(good.stockValueKRW,23500);assert.equal(good.partial,false);
assert.equal((await balance([base],null)).totalKRW,24500);
for(const rows of [[],null,[{...base,cblc_qty13:0,thdt_buy_ccld_qty1:3}]]){
 const after=await balance(rows);
 assert.equal(after.holdings.length,2);
 const added=after.holdings[1];
 assert.equal(added.symbol,"ABC");assert.equal(added.quantity,3);
 assert.equal(added.price,6);assert.equal(added.profit,6);
 assert.equal(after.stockSummary[1].returnPercent,50);
 if(rows===null){
   assert.equal(after.partial,true);assert.equal(after.totalKRW,null);
 }else{
   assert.equal(after.stockValueKRW,23500);assert.equal(after.totalKRW,24500);assert.equal(after.partial,false);
 }
}
assert.equal((await balance([{...base,cblc_qty13:0,thdt_sll_ccld_qty1:3}])).holdings.length,1);
assert.equal((await balance([], [{...extra,cano:"other"}])).holdings.length,1);
assert.equal((await balance([base],[],null)).holdings[0].symbol,"ABC");
const more=await balance([base],[extra],local,[{...extra,ovrs_pdno:"XYZ"}]);
assert.equal(more.holdings.length,3);assert.equal(more.holdings[2].symbol,"XYZ");assert.equal(calls.length,5);
assert.equal((await balance([],[],{...local,output1:[{pdno:"001234",hldg_qty:0}]})).holdings.length,0);
console.log("PASS confirmed domestic fills, US supplemental holdings, pagination, failed routes, sold rows and deduplication");
const pending=await balance([], [extra],local,[],1100);
assert.equal(pending.totalKRW,null);assert.equal(pending.stockValueKRW,23500);assert(pending.partial);
const corrected=await balance([base,base],[extra],{...local,output2:[{evlu_amt_smtl_amt:0}]});
assert.equal(corrected.stockValueKRW,23500);assert.equal(corrected.holdings.length,2);
const zero=await balance([],[{...extra,ovrs_stck_evlu_amt:0}]);
assert.equal(zero.stockValueKRW,23500);
const h=(type,props)=>({type,...props});
const api=Function("V",slice("function liveAssets125(","function allocationCsv115(")+slice("function one115Parts(","function localValue125(")+"return {stockLine125,liveAssets125,parts115}")({jsx:h,jsxs:h});
const row={...corrected,asOf:new Date(2000).toISOString()};
const prior=[{timestamp:new Date(1000).toISOString(),totalKRW:100,accounts:[{totalKRW:100,parts:{stocks:0,cash:100,derivatives:0}}]}];
const now=api.liveAssets125(prior,[row],"demo",false);
assert.deepEqual(api.parts115(now.at(-1)),[0,23500,1000]);assert.equal(prior.length,1);
assert.equal(api.liveAssets125(prior,[row],"other",false),prior);
assert.equal(api.liveAssets125(prior,[pending],"demo",true),prior);
assert.equal(api.stockLine125([pending],null,true).children[1].children,"23,500원");
assert.equal(api.stockLine125([{...pending,stockValueKRW:null,usdKrw118:null}],null,true).children[1].children,"100원 + 18 USD");
console.log("PASS merged position value, reconciliation without adding twice, isolated live chart, missing rate");
const late135=[{...prior[0],timestamp:new Date(2700).toISOString()}];
const updated135=api.liveAssets125(late135,[row],"demo",false);
assert.equal(updated135.at(-1).totalKRW,24500);
assert.equal(late135[0].totalKRW,100);
