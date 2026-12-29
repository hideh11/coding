// The overseas derivative statement reports alternative dated TKR balances.
// Keep the stated D+1 deposit when available. Do not post trades to either.
function futuresCash140(r,positions){
  const unit=String(r.crcy_cd??"").trim().toUpperCase();
  if(unit&&unit!=="TKR")return {cashKRW:null};
  const today=decimal139(r.fm_dnca_rmnd),next=decimal139(r.fm_nxdy_dncl_amt);
  const source=next!==null?"next":today!==null?"today":"unknown";
  return {cashKRW:next??today,ledger140:{type:"future",today,next,source,
    pnl:decimal139(r.fm_fuop_evlu_pfls_amt)}};
}
function stockCash140(domestic,won,foreign,rate){
  const deposit=deposits139(domestic,won,foreign,rate);
  return {...deposit,ledger140:{type:"stock",today:deposit.cashKRW,
    source:deposit.cashKRW===null?"unknown":deposit.cashDetail139.aggregate?"combined":"today"}};
}
function stockCash143(local,won,foreign,fx){
  return stockCash140(local,won,foreign,fx);
}
