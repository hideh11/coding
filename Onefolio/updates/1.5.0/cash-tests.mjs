import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync(process.argv[2],'utf8');
const start=src.indexOf('async function dw(e,a,t)'),end=src.indexOf('async function sv(',start);
assert(start>0&&end>start);
const dw=new Function(src.slice(start,end)+`
const hh=x=>x.instrument,ca=e=>({ACNT_PRDT_CD:e.productCode}),mt=()=>'20300102',Ml=()=>'time',
 da=x=>Array.isArray(x)?x[0]??{}:x??{},Da=x=>x!=null&&String(x).trim()&&Number.isFinite(Number(x))?Number(x):null;
return dw;`)();
const calls=[];
async function check(kind='option-us',price=20,raw='123.25',currency='USD',side='buy',fail='',won='178000',wonCode='TKR',usdCode='TUS'){
 const foreign=kind.endsWith('us');
 calls.length=0;
 return dw({productCode:foreign?'08':'03',environment:'real'},
 {instrument:{kind,currency:foreign?'USD':'KRW',symbol:'TEST'},side,price},
 async (path,trId,params)=>{
  calls.push({path,trId,params});
  if(fail&&path.endsWith(fail))throw Error('mock rejection');
  assert.equal(params.ACNT_PRDT_CD,foreign?'08':'03');
  if(path.endsWith('inquire-deposit')){
   assert.equal(trId,'OTFM1411R');assert(['TUS','TKR','USD'].includes(params.CRCY_CD));
   if(params.CRCY_CD===fail)throw Error('unavailable');
   if(params.CRCY_CD==='TKR')return {output:{crcy_cd:wonCode,fm_dnca_rmnd:won,fm_ord_psbl_amt:123456}};
   if(params.CRCY_CD==='TUS')return {output:[{crcy_cd:usdCode,fm_dnca_rmnd:raw,fm_ord_psbl_amt:300}]};
   return {output:[{crcy_cd:currency,fm_dnca_rmnd:'12.50',fm_ord_psbl_amt:'80',fm_opt_icld_asst_evlu_amt:'901'}]};
  }
  if(path.endsWith('inquire-balance')){
   assert.equal(trId,'CTFO6118R');
   return {output2:{dnca_cash:raw,ord_psbl_cash:'1100',dnca_sbst:'4500',prsm_dpast_amt:'9300'}};
  }
  assert(['OTFM3304R','TTTO5105R'].includes(trId));
  assert.equal(params.SLL_BUY_DVSN_CD,side==='sell'?'01':'02');
  return {output:foreign?{fm_tot_ord_psbl_qty:'2'}:{tot_psbl_qty:'3'}};
 });
}
const us=await check();
assert.equal(us.amount,123.25);assert.equal(us.brokerLimit119,80);assert.equal(us.quantity,2);
assert.equal(us.currency,'USD');assert.equal(us.cashBasis119,true);
const kr=await check('option-kr',200,'1,250','KRW','sell');
assert.equal(kr.amount,1250);assert.equal(kr.brokerLimit119,1100);assert.equal(kr.quantity,3);
assert.equal(kr.currency,'KRW');
for(const [value,expected] of [['0',0],['-32',0],[null,null],['',null],['1,23',null],['NaN',null]]){
 const result=await check('option-us',5,value);
 assert.equal(result.amount,expected);assert.equal(result.brokerLimit119,80);
}
assert.equal((await check('future-us')).amount,80);
assert.equal((await check('future-kr')).amount,1100);
const empty=await check('option-us',null);
assert.equal(empty.amount,123.25);assert.equal(empty.quantity,undefined);
assert.deepEqual(calls.map(x=>x.params.CRCY_CD),['USD','TUS','TKR']);
assert(calls.every(x=>x.trId==='OTFM1411R'&&x.params.INQR_DT==='20300102'));
assert.equal(us.cashWon123,178000);
assert(!('cashWon123' in kr));
const combined=await check('option-us',20,'125','USD','buy','','177,000','KRW','USD');
assert.equal(combined.amount,125);assert.equal(combined.cashWon123,177000);assert.equal(combined.brokerLimit119,80);
const missing=await check('option-us',20,'125','USD','buy','TUS');
assert.equal(missing.amount,null);assert.equal(missing.cashWon123,178000);
const wrong=await check('option-us',20,'125','USD','buy','','9000','USD','TKR');
assert.equal(wrong.amount,null);assert.equal(wrong.cashWon123,null);
const noLimit=await check('option-us',20,'125','USD','buy','USD');
assert.equal(noLimit.amount,125);assert.equal(noLimit.brokerLimit119,null);
const noWon=await check('option-us',20,'125','USD','buy','TKR');
assert.equal(noWon.cashWon123,null);assert.equal(noWon.amount,125);
assert(src.includes('주문가능금액 · 원화 포함')&&src.includes('원화 환산 미확인'));
await assert.rejects(check('option-us',5,'40','TKR'),/통화/);
await assert.rejects(check('future-us',null),/지정가/);
assert.equal((await check('option-us',20,'12','USD','buy','inquire-psamount')).amount,12);
const fail=await check('option-us',20,'12','USD','buy','inquire-deposit');
assert.equal(fail.amount,null);assert.equal(fail.quantity,2);
assert(src.includes('주문가능금액 · 현금 기준')&&!src.includes('증권사 한도 '));
assert(src.includes('if(e.action==="placeOrder")')&&src.includes('if(typeof a.price!="number"||!Number.isFinite(a.price)||a.price<=0||a.price>1e9)'));
console.log('PASS cash-only option budget, broker limits, missing cash, currency checks and futures separation');
