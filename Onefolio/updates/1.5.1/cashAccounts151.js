function one115Parts(row){
  if(!row||row.partial||row.currency!=="KRW"||!Number.isFinite(row.totalKRW))return null;
  const cash=verifiedCash140(row);
  const result=(derivatives,stocks)=>({derivatives,stocks,cash});
  if(row.allocationType==="equity"){
    return Number.isFinite(row.stockValueKRW)?result(0,row.stockValueKRW):null;
  }
  if(row.allocationType!=="derivative"||!Array.isArray(row.holdings)||
     row.holdings.some(d=>!Number.isFinite(d?.quantity)))return null;
  const open=row.holdings.filter(d=>d.quantity!==0);
  if(!open.length)return row.brokerOptions118?null:result(0,0);
  const options=open.filter(d=>(d.kind??d.instrument?.kind??"").includes("option"));
  if(options.length&&!Number.isFinite(row.markedOptionKRW139))return null;
  const premium=options.length?row.markedOptionKRW139:0;
  if(open.length===options.length)return result(premium,0);
  // Net futures exposure uses broker P/L, never contract notional.
  const futures=open.filter(d=>(d.kind??d.instrument?.kind??"").includes("future"));
  if(futures.length+options.length!==open.length)return result(null,0);
  let pnl=row.ledger140?.pnl;
  if(!Number.isFinite(pnl)){
    pnl=0;
    for(const f of futures){
      const rate=f.currency==="KRW"?1:f.currency==="USD"?row.usdKrw118:null;
      if(!Number.isFinite(f.profit)||!Number.isFinite(rate)||rate<=0)return result(null,0);
      pnl+=f.profit*rate;
    }
  }
  return result(Number.isFinite(pnl)?premium+Math.round(pnl):null,0);
}
// For stock valuation cross-checks only. A discrepancy cannot change cash.
function cashMatches144(total,components){
 return Number.isFinite(total)&&Number.isFinite(components)&&
   Math.abs(components-total)<=Math.max(1,Math.abs(total)/200)
}
function verifiedCash140(row){
  if(!row||row.stale133||row.cached129||row.currency!=="KRW")return null;
  return Number.isFinite(row.cashKRW)?row.cashKRW:null;
}
function sumCash140(accounts,rows){
  const ids=new Set(accounts.map(a=>a.id)),values=[];
  for(const id of ids){
    const current=rows.filter(row=>row?.accountId===id);
    if(current.length!==1)continue;
    const amount=verifiedCash140(current[0]);
    if(Number.isFinite(amount))values.push(amount);
  }
  if(!values.length)return null;
  const total=values.reduce((s,v)=>s+v,0);
  return Number.isFinite(total)?total:null;
}
