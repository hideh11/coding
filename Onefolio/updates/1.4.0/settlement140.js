// KIS 2710. D+1 includes option trade cash flows, cleared futures P/L and fees.
// A missing field is never a zero. The current balance is retained for inspection.
function futuresCash140(r,positions){
  const unit=String(r.crcy_cd??"").trim();
  if(unit&&unit!=="TKR"&&unit!=="KRW")return {cashKRW:null};
  const today=decimal139(r.fm_dnca_rmnd),next=decimal139(r.fm_nxdy_dncl_amt);
  const premium=decimal139(r.fm_opt_tr_chgs),closed=decimal139(r.fm_lqd_pfls_amt);
  const fee=decimal139(r.fm_fee),due=decimal139(r.fm_rcvb_amt);
  const full=[today,closed,premium,fee].every(Number.isFinite);
  const flows=full?Math.round(today+closed+premium-Math.abs(fee)):null;
  const hasFutures=positions.some(d=>d.kind==="future-us");
  const reported=decimal139(r.fm_opt_icld_asst_evlu_amt);
  const option=decimal139(r.fm_opt_evlu_amt);
  const matches=n=>!hasFutures&&Number.isFinite(n)&&reported!==null&&
    (!positions.length||option!==null)&&Math.abs(reported-n-(option??0))<=1;
  // The reported total only validates independently supplied amounts.
  const source=next!==null?"next":matches(flows)?"flows":matches(today)?"today":"unknown";
  const value=source==="next"?next:source==="flows"?flows:source==="today"?today:null;
  return {cashKRW:value,ledger140:{type:"future",today,next,premium,closed,fee,due,source}};
}
// KIS 0839. Use the won response for unsettled sales and purchases.
// Never mix currency rows with the broker's aggregate of the same deposits.
function stockCash140(domestic,won,foreign,rate,stocks,total){
  const deposit=deposits139(domestic,won,foreign,rate);
  const today=deposit.cashKRW;
  const summary=ft(won?.output3)??{};
  const buy=decimal139(summary.ustl_buy_amt_smtl),sell=decimal139(summary.ustl_sll_amt_smtl);
  const stated=buy!==null&&sell!==null&&buy>=0&&sell>=0;
  const net=stated&&today!==null?Math.round(today+sell-buy):null;
  const agrees=n=>[n,stocks,total].every(Number.isFinite)&&Math.abs(n+stocks-total)<=1;
  // Some ledgers already include these trades. Never post them twice.
  const useNet=net!==null&&(!agrees(today)||agrees(net));
  const value=useNet?net:today;
  return {...deposit,cashKRW:value,ledger140:{type:"stock",today,buy,sell,
    source:value===null?"unknown":useNet?"net":"today"}};
}
// Prices can move between the USD and KRW requests. The won reply contains the
// account total and a contemporaneous valuation. Accept the latter only after
// matching all symbols, quantities, currencies and the independently read cash.
function ledgerValue140(won,usd,domestic,stocks,total,cash){
  if(!usd.length||![domestic,stocks,total,cash].every(Number.isFinite)||
     Math.abs(total-(stocks+cash))<=1||won?.__more)return stocks;
  const wanted=new Map(usd.map(item=>[item.pdno,item]));
  let value=domestic;
  for(const item of qs(won?.output1)){
    const qty=decimal139(item?.cblc_qty13);
    if(qty===0)continue;
    const symbol=String(item?.pdno??"").trim().toUpperCase();
    const held=wanted.get(symbol);
    const amount=decimal139(item?.frcr_evlu_amt2);
    if(!held||qty!==held.cblc_qty13||!(amount>0)||
       String(item?.buy_crcy_cd??item?.crcy_cd??"").trim().toUpperCase()!=="USD")return stocks;
    wanted.delete(symbol);value+=amount;
  }
  const krw=Math.round(value);
  return !wanted.size&&Math.abs(krw+cash-total)<=1&&
    Math.abs(krw-stocks)<=Math.max(2,Math.abs(stocks-domestic)*.005)?krw:stocks;
}
