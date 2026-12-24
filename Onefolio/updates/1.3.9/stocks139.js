// Parse KIS amount fields, including fractional shares and sub-cent prices.
// A misplaced separator has no safe implicit scaling rule.
function decimal139(raw){
  if(typeof raw==="number")return Number.isFinite(raw)?raw:null;
  if(typeof raw!=="string")return null;
  const text=raw.trim();
  if(!/^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?|\.\d+)$/.test(text))return null;
  const n=Number(text.replaceAll(",",""));
  return Number.isFinite(n)?n:null;
}
function deposits139(domestic,won,foreign,fx){
  const summary=ft(won?.output3)??{};
  // Do not sum domestic and consolidated KRW deposit fields.
  let krw=decimal139(domestic?.dnca_tot_amt)??decimal139(summary.dncl_amt);
  const rows=foreign?.output2;
  const values=[],seen=new Set();
  const result=cashKRW=>({cashKRW,cashDetail139:{krw,values}});
  if(!Array.isArray(rows)&&(!rows||typeof rows!=="object"||!rows.crcy_cd))return result(null);
  if(foreign?.__more)return result(null);
  let converted=0;
  for(const row of qs(rows)){
    const code=String(row?.crcy_cd??"").trim().toUpperCase();
    if(code==="KRW")continue;
    if(!/^[A-Z]{3}$/.test(code)||seen.has(code))return result(null);
    seen.add(code);
    const amount=decimal139(row.frcr_dncl_amt_2);
    if(amount===null)return result(null);
    const rate=one118FxNumber(row.frst_bltn_exrt)??(code==="USD"?fx:null);
    values.push({code,amount,rate});
    if(amount===0)continue;
    // Conversion units for other currencies cannot be inferred from a USD quote.
    if(code!=="USD"||!(rate>0))return result(null);
    converted+=amount*rate;
  }
  if(!seen.size&&decimal139(summary.frcr_evlu_tota))return result(null);
  // The consolidated deposit has ambiguous coverage when FX cash exists.
  if(krw===null&&values.every(d=>d.amount===0))krw=decimal139(summary.tot_dncl_amt);
  const total=krw===null?null:Math.round(krw+converted);
  return result(Number.isSafeInteger(total)?total:null);
}
function stockUnit139(unitInput,amountInput,qty){
  const unit=decimal139(unitInput),amount=decimal139(amountInput);
  const fromAmount=amount>0&&qty>0?amount/qty:null;
  if(unit>0&&fromAmount>0&&Math.abs(unit*qty-amount)>Math.max(.011,amount*.03)){
    // Conflicting units require independent USD evidence.
    return null;
  }
  const value=unit>0?unit:fromAmount;
  return value>0&&Number.isFinite(value)?value:null;
}
function reconcile139(row,detail,fx,accountKRW){
  const qty=decimal139(row.cblc_qty13);
  const primary=stockUnit139(row.ovrs_now_pric1,row.frcr_evlu_amt2,qty);
  const avg=stockUnit139(row.avg_unpr3,row.frcr_pchs_amt,qty);
  // TTTS3012R is explicitly in USD. A delayed quantity must not replace a
  // newer fill. Its per-share quote is still useful for the same instrument.
  const moreQty=decimal139(detail?.ovrs_cblc_qty);
  const quote=detail?stockUnit139(detail.now_pric2,detail.ovrs_stck_evlu_amt,moreQty):null;
  const moreAvg=detail&&qty===moreQty?stockUnit139(detail.pchs_avg_pric,detail.frcr_pchs_amt1,moreQty):null;
  const mixed=(a,b)=>a>0&&b>0&&(a/b>10||b/a>10);
  const rate=one118FxNumber(row.bass_exrt)??fx;
  const unconfirmed=primary>0&&!quote&&rate>0&&accountKRW>0&&primary*qty*rate>100*accountKRW;
  const price=unconfirmed?null:mixed(primary,quote)?quote:primary??quote;
  let average=mixed(avg,moreAvg)?moreAvg:avg??moreAvg;
  if(!moreAvg&&(unconfirmed||(mixed(primary,quote)&&mixed(avg,quote))))average=null;
  // Retain the exact decimal prices. Round only at the KRW portfolio boundary.
  const product=n=>n!==null&&Number.isFinite(n*qty)?n*qty:null;
  row.cblc_qty13=qty;
  row.ovrs_now_pric1=price;
  row.avg_unpr3=average;
  row.frcr_evlu_amt2=product(price);
  row.frcr_pchs_amt=product(average);
  row.evlu_pfls_amt2=null;
  row.ovrs_excg_cd=row.ovrs_excg_cd||detail?.ovrs_excg_cd;
}
