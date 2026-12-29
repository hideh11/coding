function deposits139(domestic,won,foreign,fx){
  const summary=ft(won?.output3)??{};
  // Today's KRW deposit and the USD deposit are separate statements. A
  // consolidated amount is an alternative, never another item in the sum.
  let krw=decimal139(domestic?.dnca_tot_amt)??decimal139(summary.dncl_amt);
  const combined=decimal139(summary.tot_dncl_amt);
  const values=[],rows=qs(foreign?.output2);
  const dollars=rows.filter(d=>String(d?.crcy_cd??"").trim().toUpperCase()==="USD");
  const usd=dollars.length===1&&!foreign?.__more?dollars[0]:null;
  const amount=decimal139(usd?.frcr_dncl_amt_2);
  const rate=one118FxNumber(usd?.frst_bltn_exrt)??one118FxNumber(fx);
  const converted=amount===0?0:amount!==null&&rate!==null?amount*rate:null;
  if(amount!==null)values.push({code:"USD",amount,rate});
  const uncertain=rows.some(d=>{
    const code=String(d?.crcy_cd??"").trim().toUpperCase();
    return code!=="USD"&&code!=="KRW"&&decimal139(d?.frcr_dncl_amt_2)!==0;
  });
  let cashKRW=null,aggregate=false;
  if(krw===null&&combined!==null&&(amount===null||amount===0)){
    cashKRW=combined;
    aggregate=true;
  }else{
    const items=[krw,converted].filter(Number.isFinite);
    if(items.length)cashKRW=Math.round(items.reduce((a,b)=>a+b,0));
  }
  if(!Number.isSafeInteger(cashKRW))cashKRW=null;
  return {cashKRW,cashDetail139:{krw,values,aggregate},
    depositPartial143:!aggregate&&(uncertain||krw===null||!Number.isFinite(converted))};
}
