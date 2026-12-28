// Screen-only amounts. Do not turn a partial deposit into a cash allocation,
// or combine a pre-settlement deposit and a verified post-settlement balance.
function preview143(rows){
 if(!rows?.length)return null;
 const eligible=rows.filter(row=>row&&!row.cached129&&!row.stale133);
 const verified=eligible.map(row=>verifiedCash140(row)).filter(Number.isFinite);
 if(verified.length===rows.length)return null;
 const sum=values=>values.reduce((a,b)=>a+b,0);
 if(verified.length){
   const other=eligible.filter(r=>!r.depositPartial143&&verifiedCash140(r)===null)
     .map(r=>r.ledger140?.today).filter(Number.isFinite);
   return {label:"현금 일부",value:sum(verified),
     note:other.length?"합산에서 제외한 당일 예수금 "+sum(other).toLocaleString("ko-KR")+"원 · 결제 반영액 확인 대기":
       "결제 반영액이 확인된 계좌만 합산했습니다. 계좌별 예수금은 자산 상세에서 확인하세요."};
 }
 const raw=eligible.filter(r=>!r.depositPartial143).map(r=>r.ledger140?.today).filter(Number.isFinite);
 if(raw.length)return {raw:true,label:raw.length===rows.length?"예수금":"예수금 일부",value:sum(raw),
   note:(raw.length===rows.length?"":"일부 계좌의 ")+"당일 예수금입니다. 미결제 거래가 포함될 수 있어 비중에서 제외했습니다."};
 return null;
}
