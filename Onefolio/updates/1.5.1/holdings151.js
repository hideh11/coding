// One book, one instrument. Rebuild the displayed premium and P/L even
// when the account was restored with prices from an earlier version.
function holding151(position,quote){
  const {last,balancePrice127,cachedLast127,cachedAt127,usedLast127,
         bids,asks,bidSize,askSize,bid_qntt,ask_qntt,...row}=position;
  const same=quote&&quote.symbol===position.symbol&&
    (!quote.currency||!position.currency||quote.currency===position.currency);
  const pair=same&&!row.valuationUnavailable?pair151(quote):null;
  row.bid=pair?.bid??null;
  row.ask=pair?.ask??null;
  row.quoteAsOf=pair?quote.quoteAsOf??quote.asOf:null;
  if(same&&quote!==position&&(quote.expiry||quote.lastTrade)){
    row.optionDates117={symbol:position.symbol,expiry:quote.expiry,lastTrade:quote.lastTrade};
  }
  return {...row,...LL(row)};
}
function marked118(rows){
 const live=rows.filter(r=>!r.estimated127);
 return rows.map(r=>{
   if(partial129(r))return equity129(r,fxRate118(live));
   const value=markRow127([r],fxRate118(live)??r.usdKrw118)[0];
   if(!r.estimated127)return value;
   const stamp=" · 잔고 "+new Date(r.asOf).toLocaleString("ko-KR");
   return {...value,stale133:true,estimated127:true,partial:true,
     note:(value.totalKRW==null?"일부 평가 불가":"이전 잔고 기준")+stamp}
 })
}
function markRow127(rows,fx){
 return rows.map(row=>{
   const holdings=(row.holdings??[]).filter(d=>row.allocationType!=="derivative"||d.quantity!==0)
     .map(d=>isOption118(d)?holding151(d,d):{...d,...LL(d)});
   if(row.allocationType==="derivative"&&!Array.isArray(row.holdings))
      return {...row,holdings,totalKRW:null,partial:true,note:"미결제 계약 미확인"};
   const options=holdings.filter(isOption118);
   const fail=()=>({...row,holdings,totalKRW:null,partial:true,note:"옵션 평가 불가 · 시세, 환율 또는 잔고 확인 필요"});
   if(row.method118&&holdings.some(d=>d.valuationUnavailable&&!d.kind))return fail();
   if(!options.length)return row.brokerOptions118?fail():{...row,holdings};
   const domestic=row.method118==="pnl";
   if(row.partial||!row.method118||!Number.isFinite(row.totalKRW)||!Number.isFinite(row.brokerOptions118))return fail();
   // Derive the non-option component once. Repricing a marked balance
   // should never add its previous premium a second time.
   const prior=Number.isFinite(row.markedOptionKRW139)?row.markedOptionKRW139:row.brokerOptions118;
   const base=row.totalKRW-prior;
   if(!domestic){
     if(Number.isFinite(row.exOptions118)&&Math.abs(base-row.exOptions118)>1)return fail();
     if(options.every(d=>d.side==="short")&&row.brokerOptions118>0)return fail();
     if(options.every(d=>d.side==="long")&&row.brokerOptions118<0)return fail();
   }
   let total=base;
   for(const d of options){
     const rate=d.currency==="KRW"?1:d.currency==="USD"?fx:null;
     const mark=domestic?d.profit:d.marketValue;
     if(!rate||!Number.isFinite(mark)||!d.quantity||d.badSide118)return fail();
     total+=mark*rate
   }
   return Number.isFinite(total)?{...row,holdings,markedOptionKRW139:Math.round(total-base),totalKRW:Math.round(total)}:fail()
 })
}
