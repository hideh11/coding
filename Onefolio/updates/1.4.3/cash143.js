// Only direct cash ledgers and the broker's settlement items are candidates.
// An account total is used solely for reconciliation, never to infer a deposit.
function stockCash143(local,won,foreign,fx,stocks,total,usd,domestic){
 const raw=stockCash140(local,won,foreign,fx,stocks,total);
 const book=raw.ledger140;
 if(![stocks,total].every(Number.isFinite)||won?.__more||foreign?.__more)return raw;
 const ok=cash=>Number.isSafeInteger(cash)&&
    Math.abs(ledgerValue140(won,usd,domestic,stocks,total,cash)+cash-total)<=1;
 if(ok(raw.cashKRW))return raw;
 const summary=ft(won?.output3)??{};
 const krw=decimal139(summary.dncl_amt),combined=decimal139(summary.tot_dncl_amt);
 const foreignValue=decimal139(summary.frcr_evlu_tota);
 const foreignUnit=qs(foreign?.output2).filter(d=>String(d?.crcy_cd??"").trim().toUpperCase()!=="KRW");
 const onlyUSD=foreignUnit.filter(d=>String(d?.crcy_cd??"").trim().toUpperCase()==="USD");
 const dollar=onlyUSD.length===1&&foreignUnit.every(d=>d===onlyUSD[0]||decimal139(d?.frcr_dncl_amt_2)===0)?onlyUSD[0]:null;
 const rate=one118FxNumber(dollar?.frst_bltn_exrt)??fx;
 const balance=decimal139(dollar?.frcr_dncl_amt_2);
 const converted=balance!==null&&rate>0?balance*rate:null;
 const buy=decimal139(dollar?.frcr_buy_amt_smtl),sell=decimal139(dollar?.frcr_sll_amt_smtl);
 const choices=[];
 const put=(v,source,settlement)=>{if(Number.isFinite(v))choices.push({value:Math.round(v),source,settlement})};
 function add(before,source){
   if(before===null)return;
   put(before,source,"today");
   if(book.buy!==null&&book.sell!==null&&book.buy>=0&&book.sell>=0)
      put(before+book.sell-book.buy,source,"net");
 }
 add(book.today,"deposit");
 const bases=new Set([raw.cashDetail139.krw,krw]);
 // A consolidated deposit can include the foreign component. Treat it as
 // a separate KRW base only when another broker cash field proves the split.
 const combinedCash=decimal139(summary.tot_frcr_cblc_smtl);
 if(combined!==null&&foreignValue!==null&&combinedCash!==null&&
    Math.abs(combined+foreignValue-combinedCash)<=1)bases.add(combined);
 for(const base of bases){
   if(base===null)continue;
   if(converted!==null){
     add(base+converted,"converted");
     if(buy!==null&&sell!==null&&buy>=0&&sell>=0)
        put(base+(balance+sell-buy)*rate,"usd","trades");
   }
   if(foreignValue!==null)add(base+foreignValue,"foreignKRW");
 }
 // Combined KRW deposit may already cover every currency.
 if(combined!==null&&(!(Math.abs(converted)>0||Math.abs(foreignValue)>0)||combined===combinedCash))
    add(combined,"combined");
 // D+1 and D+2 KRW balances are alternatives, never summed with today's KRW.
 if(converted!==null){
   for(const [source,field] of [["next",local?.nxdy_excc_amt],["d2",local?.prvs_rcdl_excc_amt]]){
     const amount=decimal139(field);
     if(amount!==null)put(amount+converted,source,"scheduled");
   }
 }
 const hit=choices.find(x=>ok(x.value));
 if(!hit)return raw;
 return {...raw,cashKRW:hit.value,ledger140:{...book,source:hit.source,settlement143:hit.settlement,
   ...(hit.source==="usd"?{buyUSD:buy,sellUSD:sell}:{})}};
}
