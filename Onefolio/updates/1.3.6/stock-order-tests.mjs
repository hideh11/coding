import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const src=readFileSync(process.argv[2],"utf8");
const cut=(start,end)=>{let i=src.indexOf(start),j=src.indexOf(end,i);assert(i>=0&&j>i,start);return src.slice(i,j)};
const {lv,lw,nw}=new Function(cut("function fh(","async function rv(")+cut("async function lw(","async function rw(")+cut("async function nw(","async function ph(")+
'const J=x=>Number(x)||0,qs=x=>Array.isArray(x)?x:[],ft=x=>x,Us=()=>"20261221",dh=()=>"20261214",Kt=()=>"";return {lv,lw,nw}')();
const account={accountNumber:"00000000",environment:"real",productCode:"01"};
const kr={kind:"stock-kr",symbol:"123456",exchange:"KRX"},us={kind:"stock-us",symbol:"TEST",exchange:"NYSE"};
const common={ord_dt:"20261221",ord_tmd:"121500",odno:"000123",ord_gno_brno:"00001",sll_buy_dvsn_cd:"02"};
const k={...common,pdno:kr.symbol,ord_dvsn_cd:"00",ord_qty:"5",tot_ccld_qty:"2",ord_unpr:"5000",rmn_qty:"3",psbl_qty:"3",excg_id_dvsn_cd:"KRX"};
const u={...common,pdno:us.symbol,ft_ord_qty:"5",ft_ccld_qty:"2",ft_ord_unpr3:"45.13",nccs_qty:"3",ovrs_excg_cd:"NYSE"};
let calls=[],quote;
async function send(path,id,args,method="GET"){
 calls.push({path,id,args,method});
 if(method==="POST")return {output:{ODNO:"000777"}};
 if(id==="TTTC0081R")return {output1:[k]};
 if(id==="TTTS3035R")return {output:[u,{...u,ovrs_excg_cd:"AMEX",pdno:"XYZ"}]};
 return {output:[quote]};
}
const [dom]=await lw(account,{},send);
assert.equal(calls.at(-1).args.PDNO,"");assert.equal(calls.at(-1).args.EXCG_ID_DVSN_CD,"ALL");
const [foreign,amex]=await lw(account,{market:"US"},send);
assert.equal(calls.at(-1).args.OVRS_EXCG_CD,"NASD");assert.equal(calls.at(-1).args.PDNO,"%");assert.equal(amex.symbol,"XYZ");
assert.equal((await lw(account,{instrument:us},send)).length,1);
for(const [order,instrument,row,field,id] of [[dom,kr,k,"ORD_UNPR","TTTC0013U"],[foreign,us,u,"OVRS_ORD_UNPR","TTTT1004U"]]){
 quote=row;calls=[];
 assert.equal(order.status,"부분체결");assert.equal(order.remaining124,3);
 assert(order.canRevise124&&order.canCancel124&&order.priceOnly124);
 const args={order,instrument},rev=price=>nw(account,{...args,revision124:{price,quantity:3}},send);
 assert.equal((await rev(100)).status,"정정 요청 접수");
 assert.deepEqual(calls.map(c=>c.method),["GET","POST"]);
 assert.equal(calls.at(-1).id,id);assert.equal(calls.at(-1).args.RVSE_CNCL_DVSN_CD,"01");assert.equal(calls.at(-1).args[field],"100");assert.equal(calls.at(-1).args.ORD_QTY,"3");
 await nw(account,args,send);assert.equal(calls.at(-1).args.RVSE_CNCL_DVSN_CD,"02");assert.equal(calls.at(-1).args[field],"0");
 calls=[];
 for(const price of [0,-1,1.1234,NaN,order.price])await assert.rejects(rev(price));
 await assert.rejects(nw(account,{...args,revision124:{price:100,quantity:4}},send));
 quote={...row,psbl_qty:"2",nccs_qty:"2"};
 await assert.rejects(rev(123));
 quote={...row,pdno:"OTHER"};await assert.rejects(nw(account,args,send));
 assert(!calls.some(c=>c.method==="POST"));
}
const filled={...k,tot_ccld_qty:"5",rmn_qty:"0",infm_tmd:"121530"};
assert.equal(lv(filled).completed124,null);assert.equal(lv(filled).notice124,"2026-12-21 12:15:30");
assert.equal(lv({...filled,ccld_dt:"20261221",ccld_tmd:"121519"}).completed124,"2026-12-21 12:15:19");
for(const r of [filled,{...k,cncl_yn:"Y"},{...k,rjct_qty:"3"},{...k,rmn_qty:""}])assert(!lv(r).canCancel124&&!lv(r).canRevise124);
assert.equal(lv({...u,prcs_stat_name:"취소완료"},true).canRevise124,false);
console.log("PASS KIS stock history, exact timestamps only, revision, cancellation and preflight revalidation");
