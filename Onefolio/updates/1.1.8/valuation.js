function fxRate118(rows){
 const valid=r=>Number.isFinite(r.usdKrw118)&&r.usdKrw118>0;
 return (rows.find(r=>valid(r)&&r.allocationType==="equity")??rows.find(valid))?.usdKrw118??null
}
function marked118(rows,basis){
 const fx=fxRate118(rows);
 return rows.map(row=>{
   const holdings=(row.holdings??[]).map(d=>{
     const v=LL(d,["last","mid","ask"].includes(basis)?basis:"last");
     if(!Number.isFinite(d.averagePrice)&&isOption118(d))v.profit=null;
     return {...d,...v}
   });
   const options=holdings.filter(isOption118);
   const fail=()=>({...row,holdings,totalKRW:null,partial:true,note:"옵션 평가 불가 · 시세, 환율 또는 잔고 확인 필요"});
   if(row.method118&&holdings.some(d=>d.valuationUnavailable&&!d.kind))return fail();
   if(!options.length)return row.brokerOptions118&&!row.partial?fail():{...row,holdings};
   const domestic=row.method118==="pnl";
   if(row.partial||!row.method118||!Number.isFinite(row.totalKRW)||!Number.isFinite(row.brokerOptions118))return fail();
   let base=row.totalKRW-row.brokerOptions118;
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
   return Number.isFinite(total)?{...row,holdings,totalKRW:Math.round(total)}:fail()
 })
}
function isOption118(d){return (d.kind??d.instrument?.kind??"").includes("option")}
function return118(d){
 const k=d.multiplier??d.instrument?.multiplier??((d.kind??"").startsWith("future")||isOption118(d)?null:1);
 const cost=Math.abs(d.averagePrice*d.quantity*k);
 if(!(k>0&&cost>0&&Number.isFinite(cost)&&Number.isFinite(d.profit)))return "";
 const r=d.profit/cost*100;
 return Number.isFinite(r)?" ("+(r>0?"+":"")+r.toFixed(2)+"%)":""
}
function money118(n,unit){
 return Number.isFinite(n)?n.toLocaleString("ko-KR",{minimumFractionDigits:unit==="USD"?2:0,maximumFractionDigits:unit==="USD"?2:0}):"—"
}
function amount118(d,key,view){
 const alternate=view.fx&&view.flags?.[key],usd=d.currency==="USD",unit=alternate?(usd?"KRW":"USD"):d.currency;
 const convert=v=>Number.isFinite(v)?v*(alternate?(usd?view.fx:1/view.fx):1):null;
 const value=convert(d.marketValue),gain=convert(d.profit);
 const toggle=view.fx&&Number.isFinite(value)&&["KRW","USD"].includes(unit);
 return [o.jsxs("button",{type:"button",className:"amount118","aria-label":toggle?"평가금액 "+(unit==="USD"?"원화":"달러")+"로 전환":"평가금액",onClick:e=>{e.stopPropagation();if(toggle)view.flip(key)},children:[money118(value,unit),o.jsx("em",{children:unit}),toggle?" ⇄":null]}),
 o.jsxs("span",{className:"gain118",children:[(gain>0?"+":"")+money118(gain,unit),o.jsx("small",{children:return118(d)})]})]
}
function rateLabel118(fx){
 return o.jsx("div",{className:"fx118",children:"환산 기준환율 · 1 USD = "+(fx?fx.toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:4})+"원":"—")})
}
