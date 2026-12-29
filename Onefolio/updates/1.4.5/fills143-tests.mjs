import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const js=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=()=>assert.fail("network disabled");
new Function(js.split("yv();var Sv=")[0]+js.slice(js.indexOf("function onefolioAssetFull("),js.indexOf("const assetBusy="))+"yv();globalThis.fixt143={fillDates143,filled143,lw,recover127,one115Parts,recordParts133,verifiedCash140};})();")();
const {fillDates143,filled143,lw,recover127,recordParts133,verifiedCash140}=fixt143;
const acct={id:"mock",broker:"kis",accountNumber:"00000000",productCode:"01",environment:"real"};
const who={CANO:acct.accountNumber,ACNT_PRDT_CD:acct.productCode};
const dates=fillDates143(Date.parse("2026-12-28T23:30:00Z"));
assert.deepEqual(dates,{start:"20261225",end:"20261228"});
assert.deepEqual(fillDates143(Date.parse("2026-07-07T02:31:00Z")),{start:"20260703",end:"20260706"});
const buy={ord_dt:dates.end,odno:"1",pdno:"DEMO",ovrs_excg_cd:"NYSE",sll_buy_dvsn_cd:"02",tr_crcy_cd:"USD",
  ft_ord_qty:"9",ft_ord_unpr3:"101",ft_ccld_qty:"2",ft_ccld_unpr3:"99.125",ft_ccld_amt3:"198.25",nccs_qty:"7"};
const add={...buy,odno:"2",ft_ccld_qty:"0.5",ft_ccld_amt3:"50.00"};
const sell={...buy,odno:"3",ft_ccld_qty:"1.5",sll_buy_dvsn_cd:"01"};
const pick=rows=>filled143(rows,who,dates).map(({symbol,net,average})=>({symbol,net,average}));
assert.deepEqual(pick([buy,buy,add]),[{symbol:"DEMO",net:2.5,average:99.3}]);
assert.deepEqual(pick([buy,add,sell]),[{symbol:"DEMO",net:1,average:null}]);
assert.deepEqual(pick([buy,{...sell,ft_ccld_qty:"2"}]),[]);
assert.deepEqual(pick([buy,{...sell,ft_ccld_qty:"3",ord_dt:dates.start}]),[{symbol:"DEMO",net:2,average:null}]);
assert.deepEqual(pick([buy,{...buy,ft_ccld_qty:"4"}]),[]);
for(const extra of [{ft_ccld_qty:"0"},{ft_ccld_qty:""},{ft_ccld_qty:"12"},{ord_dt:"20260105"},{sll_buy_dvsn_cd:"00"},
  {cano:"11111111"},{acnt_prdt_cd:"08"},{ovrs_excg_cd:"TKSE"},{tr_crcy_cd:"CAD"},{rvse_cncl_dvsn:"02"}]){
 assert.deepEqual(pick([{...buy,...extra}]),[])
}
let checked=0;
const read=async(action,params,account)=>{
 assert.equal(action,"orders");assert.equal(params.fills143,true);assert.equal(account,acct);
 return lw(acct,params,async(path,tr,p,method="GET")=>{
  assert.equal(method,"GET");assert(path.endsWith("/inquire-ccnl"));assert.equal(tr,"TTTS3035R");
  assert.equal(p.CCLD_NCCS_DVSN,"01");assert.equal(p.SLL_BUY_DVSN,"00");assert.equal(p.OVRS_EXCG_CD,"NASD");
  checked++;return {output:[{...buy,ord_dt:p.ORD_END_DT}]}
 })
};
const before={accountId:acct.id,holdings:[],totalKRW:123000,cashKRW:123000,stockValueKRW:0,ledger140:{type:"stock",today:123000},
  allocationType:"equity",asOf:new Date().toISOString(),currency:"KRW"};
const run=(value,previous=[],f=read,account=acct)=>recover127([account],[{status:"fulfilled",value}],previous,f,()=>true);
const [pending]=await run(before);
assert.equal(checked,1);
assert.deepEqual(pending.pending143,[{symbol:"DEMO",net:2,held:0,average:99.125}]);
assert.equal(pending.holdings.length,0);assert.equal(pending.totalKRW,123000);
assert.equal(recordParts133(pending),null);assert.equal(verifiedCash140(pending),null);
const after={...before,stockValueKRW:240000,cashKRW:63000,totalKRW:303000,
 holdings:[{kind:"stock-us",currency:"USD",symbol:"DEMO",quantity:2,opening143:0,buy143:2,sell143:0,price:100,averagePrice:null,marketValue:200}]};
const [posted]=await run(after,[pending]);
assert.equal(posted.pending143,undefined);assert.equal(posted.holdings.length,1);
assert.equal(posted.holdings[0].quantity,2);assert.equal(posted.holdings[0].averagePrice,99.125);
assert.equal(posted.holdings[0].profit,1.75);assert.equal(verifiedCash140(posted),63000);
assert.equal((await run(after,[],async()=>{throw Error("offline")}))[0].holdings[0].averagePrice,null);
await run(after,[],read,{...acct,broker:"toss"});await run(after,[],read,{...acct,environment:"paper"});
assert.equal(checked,2);
const prior={...after,holdings:[{...after.holdings[0],quantity:5,opening143:5,buy143:0}],recent143:[{symbol:"DEMO",todayBuy:1,todaySell:0,day:dates.end}]};
const readLater=async()=>filled143([buy],who,dates);
const waiting=(await run(prior,[prior],readLater))[0];
assert.equal(waiting.pending143[0].held,5);assert.equal(waiting.holdings[0].averagePrice,null);
const catchup=(await run({...after,holdings:[{...prior.holdings[0],quantity:6,buy143:2}]},[waiting],readLater))[0];
assert.equal(catchup.pending143,undefined);
const noProof=(await run({...after,holdings:[{...after.holdings[0],opening143:2}]},[],readLater))[0];
assert.equal(noProof.holdings[0].averagePrice,null);
console.log("PASS read-only US fill confirmation, deduplication, partial fills, complete sales, date boundaries, account isolation, pending to posted");
