function parts115(record){
  if(record.direct139!==true||record.partial||!Number.isFinite(record.totalKRW)||
     !Array.isArray(record.accounts)||!record.accounts.length)return null;
  const sums=[0,0,null];
  let accountTotal=0;
  for(const a of record.accounts){
    if(!Number.isFinite(a?.totalKRW)||!a.parts)return null;
    accountTotal+=a.totalKRW;
    const {derivatives,stocks,cash}=a.parts;
    if(!Number.isFinite(stocks)||(derivatives!==null&&!Number.isFinite(derivatives))||
       (cash!==null&&!Number.isFinite(cash)))return null;
    sums[1]+=stocks;
    if(derivatives===null)sums[0]=null;
    else if(sums[0]!==null)sums[0]+=derivatives;
    // Earlier records cannot distinguish an API deposit from a reconstructed
    // settlement balance. Keep their original stock and derivative amounts.
    if(record.cash151===true&&cash!==null)sums[2]=(sums[2]??0)+cash;
  }
  if(!sums.every(v=>v===null||Number.isFinite(v))||Math.abs(accountTotal-record.totalKRW)>.01)return null;
  return sums;
}
function basisCash151(record,parts){
  if(!parts||record.cash151!==true)return null;
  const base=parts.reduce((sum,v)=>v===null?sum:sum+v,0);
  return Number.isFinite(base)&&base>0?base:null;
}
function missingCash151(row){
  return row.partialCash151===true||row.accounts.some(a=>a.parts?.cash===null);
}
function allocationNotice139(row,p){
  if(row.direct139!==true)return "이전 버전 기록 · 총액만 표시";
  if(!p)return "구성 내역 없음";
  if(row.cash151!==true)return "이전 기록 · 현금과 비중 미표시";
  const notes=[];
  if(p[0]===null)notes.push("파생상품 순평가액 미확인");
  if(p[2]===null)notes.push("현금 미확인");
  else if(missingCash151(row))notes.push("일부 현금 미확인");
  const basis=basisCash151(row,p);
  if(basis&&(notes.length||Math.abs(basis-row.totalKRW)>.01)){
    notes.push("비중 기준 "+basis.toLocaleString("ko-KR")+"원");
  }
  return notes.join(" · ");
}
