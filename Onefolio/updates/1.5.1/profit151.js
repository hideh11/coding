// The display currency is converted once, after adding each account's open
// positions. No cash flows, historical gains, balances, or summary rows.
function profitSummary151(rows,accounts,rate){
 let total=0,count=0,partial=false;
 const valid=x=>Number.isFinite(x)&&x>0;
 for(const id of new Set(accounts.map(a=>a.id))){
   const row=rows.find(r=>r.accountId===id);
   if(!row||!Array.isArray(row.holdings)){partial=true;continue}
   if(row.stale133||row.estimated127||row.missing129||row.incomplete133||row.cached129||
      row.partial&&!row.holdings.length)partial=true;
   const usd=valid(row.usdKrw118)?row.usdKrw118:rate;
   for(const d of row.holdings){
     if(d.quantity===0)continue;
     const fx=d.currency==="KRW"?1:d.currency==="USD"?usd:null;
     let value=d.profit;
     if(!Number.isFinite(value)&&["stock-kr","stock-us"].includes(d.kind)&&
        valid(d.quantity)&&valid(d.averagePrice)&&Number.isFinite(d.marketValue)&&d.marketValue>=0)
       value=d.marketValue-d.quantity*d.averagePrice;
     if(d.valuationUnavailable||d.badSide118||!Number.isFinite(d.quantity)||!valid(fx)||
        !Number.isFinite(value)||!Number.isFinite(value*fx)){
       partial=true;continue;
     }
     total+=value*fx;count++;
   }
 }
 return {value:(!count&&(partial||!accounts.length))||!Number.isFinite(total)?null:total,partial};
}
function pnlLine151(summary,usd,rate){
 const h=A.createElement;
 const n=summary.value==null?null:usd?summary.value/rate:summary.value;
 const value=Number.isFinite(n)?Number(n.toFixed(usd?2:0))||0:null;
 const sign=value>0?"+":"";
 return h("div",{className:"pnl151"},
   h("span",null,"총 평가손익"),
   h("strong",{className:value>0?"up":value<0?"down":""},value==null?"—":sign+money118(value,usd?"USD":"KRW")+(usd?" USD":"원")),
   summary.partial&&value!=null&&h("small",null,"확인분"));
}
