import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv[2]??'app.js','utf8');
const slice=(a,b)=>{
  const start=src.indexOf(a),end=src.indexOf(b,start);
  assert(start>=0&&end>start,a);
  return src.slice(start,end);
};
const build=()=>new Function(
  slice('function J(e,a=0)','function ch(e,a)')+
  slice('var qe=e=>','Us=kd,').replace(/,$/,';')+
  slice('function one115StockValue(','async function lw(e,a,t)')+
  slice('async function fw(e,a)','async function mw(e,a,t)')+
  `
  const ju=()=>({}),ca=ju,br=()=>'',ft=x=>Array.isArray(x)?x[0]:x,da=ft,
    qs=x=>Array.isArray(x)?x:x?[x]:[],bn=qs,Da=qe,mt=()=>'',X=J,Kt=()=>'',Ml=Kt,
    Bs=()=>({}),sv=async()=>{},mh=async()=>({rows:[],result:{output2:[{evlu_amt_smtl_amt:0}]}}); 
  return {tw,fw,one118QuoteFx};`)();
const fx={buy_crcy_cd:'USD',bass_exrt:'1,321.50',cblc_qty13:'0'};
const stock=async(output1,output2)=>{
  const api=build();
  let calls=0;
  const result=await api.tw({id:'s'},async path=>{
    calls++;
    if(path.endsWith('price-detail'))return {output:{curr:'USD',t_rate:'1322'}};
    return {output1,output2,output3:{tot_asst_amt:'1000',tot_dncl_amt:'1000'}};
  });
  return [result.usdKrw118,calls];
};
const rates=[{crcy_cd:'JPY',frst_bltn_exrt:'900'},{crcy_cd:'USD',frst_bltn_exrt:'1320'}];
assert.deepEqual(await stock([{...fx,buy_crcy_cd:'JPY',bass_exrt:999},fx],rates),[1321.5,1]);
assert.deepEqual(await stock([{...fx,bass_exrt:'0'}],rates),[1320,1]);
assert.deepEqual(await stock([],[]),[1322,2]);
const api=build();
let quoteCount=0;
const derive=async(productCode,environment='live')=>api.fw({id:'d',productCode,environment},async(path,id,args)=>{
  if(path.endsWith('inquire-deposit'))return {output:{crcy_cd:'TKR',fm_opt_icld_asst_evlu_amt:'12000',fm_dnca_rmnd:'1000'}};
  if(path.endsWith('inquire-unpd'))return {output:[]};
  if(path.endsWith('inquire-balance'))return {output1:[],output2:{prsm_dpast_amt:'12000',dnca_cash:'1000'}};
  quoteCount++;
  assert.equal(path,'/uapi/overseas-price/v1/quotations/price-detail');
  assert.equal(id,'HHDFS76200200');
  assert.deepEqual(args,{AUTH:'',EXCD:'NAS',SYMB:'TSLA'});
  return {output:{curr:'USD ',t_rate:'1,411.25',p_rate:'1234',last:'200'}};
});
assert.equal((await derive('08')).usdKrw118,1411.25);
assert.equal((await derive('03')).usdKrw118,1411.25);
assert.equal(quoteCount,1);
await derive('03','paper');
assert.equal(quoteCount,2);
api.one118QuoteFx.live.at-=31_000;
await derive('08');
assert.equal(quoteCount,3);
for(const t_rate of [undefined,null,'',0,-1,'1,32','Infinity','NaN','1e7']){
  assert.equal(await build().one118QuoteFx({},async()=>({output:{curr:'USD',t_rate,p_rate:1000}})),null);
}
assert.equal(await build().one118QuoteFx({},async()=>({output:{curr:'JPY',t_rate:'998'}})),null);
assert.equal(await build().one118QuoteFx({},async()=>{throw Error('offline')}),null);
console.log('PASS 1.1.8 KIS USD/KRW stock basis, first notice, derivatives quote, cache, isolation and missing rates');
