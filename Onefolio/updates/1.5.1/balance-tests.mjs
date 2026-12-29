import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync(process.argv[2],'utf8');
function between(x,y){
 const a=src.indexOf(x),b=src.indexOf(y,a);
 assert(a>=0&&b>a,x);
 return src.slice(a,b);
}
const api=new Function(
  between('function J(e,a=0)','function ch(e,a)')+
  between('var qe=e=>','Us=kd,').replace(/,$/,';')+
  between('function one115StockValue(','async function lw(e,a,t)')+
  between('async function fw(e,a)','async function mw(e,a,t)')+
  `
  const ju=()=>({}),ca=ju,br=()=>'',ft=x=>Array.isArray(x)?x[0]:x,da=ft,
    qs=x=>Array.isArray(x)?x:x?[x]:[],bn=qs,Da=qe,mt=()=>'',X=J,Kt=()=>'',Ml=Kt,
    Bs=()=>({}),sv=async()=>{},mh=async request=>request('domestic');
  return {tw,fw,parts:one115Parts};
  `)();
const stocks=async (positions=[],rates=[],domestic=4000,total=12000,cash=8000)=>
 api.tw({id:'mock'},async x=>x==='domestic'?
 {rows:[],result:{output2:[{evlu_amt_smtl_amt:domestic}]}}:
 {output1:positions,output2:rates,output3:{tot_asst_amt:total,tot_dncl_amt:cash}});
const d=await stocks();
assert.deepEqual(api.parts(d),{derivatives:0,stocks:4000,cash:8000});
const fx={buy_crcy_cd:'USD',cblc_qty13:'2',frcr_evlu_amt2:'3',bass_exrt:'1,300'};
assert.deepEqual(api.parts(await stocks([fx])),{derivatives:0,stocks:7900,cash:8000});
assert.deepEqual(api.parts(await stocks([{...fx,bass_exrt:''}],[{crcy_cd:'USD',frst_bltn_exrt:1300,frcr_dncl_amt_2:'0'}])),{derivatives:0,stocks:7900,cash:8000});
assert.equal(api.parts(await stocks([{...fx,bass_exrt:''}])),null);
assert.equal(api.parts(await stocks([{...fx,buy_crcy_cd:'JPY'}])),null);
assert.deepEqual(api.parts(await stocks([],[],0,100,100)),{derivatives:0,stocks:0,cash:100});
assert.equal(api.parts({...d,partial:true}),null);
assert.equal(api.parts({...d,currency:'USD'}),null);
assert.equal(api.parts({...d,totalKRW:null}),null);
assert.equal(api.parts({totalKRW:100,currency:'KRW',partial:true,cashKRW:null}),null);
const domestic=async extra=>api.fw({id:'d',productCode:'03'},async()=>({output2:{dnca_cash:'7000',prsm_dpast_amt:'6600',cash_mgna:'5000',...extra},output1:[{evlu_amt:'50000000',cblc_qty:'1'}]}));
assert.deepEqual(api.parts(await domestic({})),{derivatives:null,stocks:0,cash:7000});
assert.equal(api.parts(await domestic({dnca_sbst:4000})),null);
const overseas=async extra=>api.fw({id:'f',productCode:'08'},async(path,id,params)=>{
 if(path.endsWith('inquire-deposit')){
  assert.equal(params.CRCY_CD,'TKR');
  return {output:{fm_opt_icld_asst_evlu_amt:'9500',fm_dnca_rmnd:'8000',fm_brkg_mgn_amt:'4000',fm_opt_evlu_amt:'1300',...extra}};
 }
 return {output:[{crcy_cd:'USD',fuop_dvsn:'02',fm_ustl_qty:'1',fm_opt_evlu_amt:'1300'}]};
});
for(const change of [{},{fm_dnca_rmnd:''}]){
 const unpriced=await overseas(change);
 assert.equal(unpriced.brokerOptions118,1300);
 assert.equal(unpriced.totalKRW,9500);
 assert.equal(unpriced.holdings[0].price,null);
 // A broker asset summary alone cannot value this option.
 assert.equal(api.parts(unpriced),null);
 assert.deepEqual(api.parts({...unpriced,markedOptionKRW139:1275,totalKRW:9475}),
   {derivatives:1275,stocks:0,cash:change.fm_dnca_rmnd===""?null:8000});
}
assert.equal(api.parts(await overseas({crcy_cd:'USD'})),null);
console.log('PASS KIS equity, FX, deposits, margin, long/short net derivatives and missing data');
for(const us of [true,false]){
 const key=us?"fm_ustl_qty":"cblc_qty";
 const load=(rows,more=false,optionValue=0)=>api.fw({id:"flat",productCode:us?"08":"03"},async path=>{
   if(path.endsWith("inquire-deposit"))return {output:{fm_opt_icld_asst_evlu_amt:"72000",fm_dnca_rmnd:"12000",fm_opt_evlu_amt:optionValue}};
   if(path.endsWith("price-detail"))return {};
   return us?{output:rows,__more:more}:{output1:rows,__more:more,output2:{prsm_dpast_amt:"72000",dnca_cash:"12000",opt_evlu_pfls_amt:optionValue}};
 });
 const row={crcy_cd:"USD",fuop_dvsn:"01",sll_buy_dvsn_cd:"01",sll_buy_dvsn_name:"매도",ovrs_futr_fx_pdno:"DEMO",pdno:"DEMO"};
 for(const rows of [[],[{...row,[key]:"0"}],[{...row,[key]:"0.00"},{...row,[key]:0}]]){
   const result=await load(rows);
   assert.equal(result.holdings.length,0);
   assert.equal(result.cashKRW,12000);
   assert.deepEqual(api.parts(result),{derivatives:0,stocks:0,cash:12000});
 }
 const open=await load([{...row,[key]:0},{...row,[key]:1}]);
 assert.equal(open.holdings.length,1);assert.equal(open.holdings[0].quantity,-1);
 assert.equal(api.parts(open).derivatives,null);
 for(const missing of [undefined,null,[{}],[{...row,[key]:""}],[{...row,[key]:"bad"}]])assert.equal(api.parts(await load(missing)),null);
 assert.equal(api.parts(await load([],true)),null);
 assert.equal(api.parts(await load([],false,400)),null);
}
console.log("PASS domestic and overseas empty, closed, mixed and short contracts, partial responses and inconsistent marks");
