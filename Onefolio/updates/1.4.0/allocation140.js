function one115Parts(row){
  if(!row||row.partial||row.currency!=="KRW"||!Number.isFinite(row.totalKRW))return null;
  const cash=Number.isFinite(row.cashKRW)&&!row.cached129&&!row.stale133&&!row.incomplete133&&!row.missing129&&!row.cashSeparate139?row.cashKRW:null;
  // Verify each account separately. Discrepancies in different accounts may cancel.
  const result=(derivatives,stocks)=>{
    const ok=cash!==null&&Number.isFinite(derivatives)&&
       Math.abs(row.totalKRW-(stocks+derivatives+cash))<=1;
    return {derivatives,stocks,cash:ok?cash:null};
  };
  if(row.allocationType==="equity"){
    return Number.isFinite(row.stockValueKRW)?result(0,row.stockValueKRW):null;
  }
  if(row.allocationType!=="derivative"||!Array.isArray(row.holdings)||
     row.holdings.some(d=>!Number.isFinite(d?.quantity)))return null;
  const open=row.holdings.filter(d=>d.quantity!==0);
  if(!open.length)return row.brokerOptions118?null:result(0,0);
  // Selected option marks are already converted to KRW. Do not apply FX here.
  if(row.method118==="value"&&open.every(d=>d.kind==="option-us")){
    const premium=row.markedOptionKRW139??row.brokerOptions118;
    return result(Number.isFinite(premium)?premium:null,0);
  }
  // For futures the position value is the net exposure, not contract notional.
  if(cash===null||!Number.isFinite(row.totalKRW-cash))return result(null,0);
  return result(row.totalKRW-cash,0);
}
function verifiedCash140(row){
  if(!row||row.stale133||row.cached129||row.incomplete133||row.missing129)return null;
  return one115Parts(row.estimated127?{...row,partial:false}:row)?.cash??null;
}
function sumCash140(accounts,rows){
  if(!accounts.length||accounts.length!==rows.length)return null;
  const amounts=accounts.map(a=>verifiedCash140(rows.find(r=>r.accountId===a.id)));
  return amounts.every(Number.isFinite)?amounts.reduce((s,v)=>s+v,0):null;
}
