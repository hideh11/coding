// Dashboard cash must be a broker deposit. Never fill a gap with a settlement,
// margin, withdrawable balance, order limit or the value left after marking.
function one115Parts(row){
  if(!row||row.partial||row.currency!=="KRW"||!Number.isFinite(row.totalKRW))return null;
  const cash=Number.isFinite(row.cashKRW)&&!row.cached129&&!row.stale133?row.cashKRW:null;
  if(row.allocationType==="equity"){
    const stocks=row.stockValueKRW;
    return Number.isFinite(stocks)?{derivatives:0,stocks,cash}:null;
  }
  if(row.allocationType!=="derivative"||!Array.isArray(row.holdings)||
     row.holdings.some(d=>!Number.isFinite(d?.quantity)))return null;
  const open=row.holdings.filter(d=>d.quantity!==0);
  if(!open.length)return row.brokerOptions118?null:{derivatives:0,stocks:0,cash};
  // Option-only accounts use the actual marked premium, excluding settlement.
  if(row.method118==="value"&&open.every(d=>d.kind==="option-us")){
    const derivatives=row.markedOptionKRW139??row.brokerOptions118;
    if(Number.isFinite(derivatives))return {derivatives,stocks:0,cash};
  }
  // Futures notional is not portfolio value. Retain the net non-cash exposure.
  if(cash===null)return {derivatives:null,stocks:0,cash};
  if(!Number.isFinite(row.totalKRW-cash))return null;
  return {derivatives:row.totalKRW-cash,stocks:0,cash};
}
