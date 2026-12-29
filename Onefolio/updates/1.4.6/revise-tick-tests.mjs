import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const js=readFileSync(process.argv[2],'utf8');
const i=js.indexOf('function derivativeCompleted124('), j=js.indexOf('var gw="https://openapi.tossinvest.com"',i);
assert(i>=0&&j>i);
const {mw,hw}=new Function(js.slice(js.indexOf("function bands131("),js.indexOf("function ih()"))+js.slice(i,j)+`
const ca=()=>({}),mt=()=>"20261202",uv=x=>x,X=x=>+x||0,bn=x=>x,da=x=>x,hh=a=>a.instrument,
usTick=kind=>kind==="option-us"?0.1:0.25,td=async(symbol,kind)=>({symbol,kind,currency:kind.endsWith("us")?"USD":"KRW",tickSize:usTick(kind),optionUnderlyingType:"future",underlying:"ES",exchange:"CME"});
return {mw,hw}`)();
for(const us of [true,false]){
 const e={productCode:us?"08":"03",environment:"real"},instrument={kind:us?"option-us":"future-kr",symbol:us?"4EBZ27C7000":"101ZA"};
 const raw={odno:"00000123",sll_buy_dvsn_cd:"02",ord_dt:"20261202",ord_tmd:"110011",
  ...us?{fm_ord_qty:"3",fm_ccld_qty:"1",fm_ord_rmn_qty:"2",fm_ord_pric:"40",ovrs_futr_fx_pdno:instrument.symbol,pric_dvsn_cd:"1",cplx_ord_dvsn_cd:"0",rcit_dtl_dtime:"20261202110011",ccld_dtl_dtime:"20261202110122811"}:
   {pdno:instrument.symbol,ord_qty:"3",tot_ccld_qty:"1",qty:"2",ord_idx:"40",nmpr_type_cd:"01"}};
 const orders=async overrides=>(await mw(e,{},async()=>({[us?"output":"output1"]:[{...raw,...overrides}]})))[0];
 const order=await orders({});
 assert.equal(order.status,"부분체결");
 assert.equal(order.remaining124,2);assert(order.canRevise124&&order.canCancel124&&order.priceOnly124);
 assert.equal(order.completed124,null);assert.equal(order.cancelInfo.kind,instrument.kind);
 const calls=[];
 const act=(order,revision124)=>hw(e,{order,instrument,revision124},async(...x)=>{calls.push(x);return {output:{odno:"00000124"}}});
 const rev={price:29.25,quantity:2};
 await assert.rejects(act(order,{...rev,quantity:3}));
 await assert.rejects(act(order,{...rev,quantity:1}));
 await assert.rejects(act(order,{...rev,price:29.1}));
 await assert.rejects(act(order,null));
 const filled=await orders(us?{fm_ccld_qty:"3",fm_ord_rmn_qty:"0"}:{tot_ccld_qty:"3",qty:"0"});
 assert.equal(filled.completed124,us?"2026-12-02 11:01:22":null);
 assert(!filled.canCancel124&&!filled.canRevise124);
 await assert.rejects(act(filled,rev));await assert.rejects(act(filled));
 const market=await orders(us?{pric_dvsn_cd:"2"}:{nmpr_type_cd:"02"});
 assert(!market.canRevise124);await assert.rejects(act(market,rev));
 assert.equal(calls.length,0);
 assert.equal((await act(order,rev)).id,"00000124");
 await act(order);
 assert.equal(calls.length,2);
 for(const [n,[path,tr,params,method]] of calls.entries()){
  assert.equal(method,'POST');assert(path.endsWith('/order-rvsecncl'));
  assert.equal(params.ORGN_ODNO,raw.odno);assert.equal(tr,us?(n?"OTFM3003U":"OTFM3002U"):"TTTO1103U");
  if(us){assert.equal(params.FM_LIMIT_ORD_PRIC,n?"":"29.25");assert.notEqual(params.FM_MKPR_CVSN_YN,"Y")}
  else{assert.equal(params.RVSE_CNCL_DVSN_CD,n?"02":"01");assert.equal(params.UNIT_PRICE,n?"0":"29.25");assert.equal(params.RMN_QTY_YN,"Y")}
 }
}
console.log("PASS derivative remaining quantity, explicit fill times, price-only revision and cancellation");
