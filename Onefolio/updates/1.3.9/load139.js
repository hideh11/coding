 // Keep the currency of the account summary independent of the currency of
 // the individual holdings. Both GETs use the existing KIS ledger queue.
 const present=async mode=>{
   try{
     return await a("/uapi/overseas-stock/v1/trading/inquire-present-balance",br(e,"CTRP6504R"),
       {...t,WCRC_FRCR_DVSN_CD:mode,NATN_CD:"000",TR_MKET_CD:"00",INQR_DVSN_CD:"00"});
   }catch{return null}
 };
 c=await present("02");
 const won=await present("01");
 const all=ft(won?.output3)??{},total=decimal139(all.tot_asst_amt);
 const symbol=value=>String(value??"").trim().toUpperCase();
 const usd=[],seen=new Set(),sold=new Set(),details=new Map();
 const hasRows=Array.isArray(c?.output1)||!!(c?.output1&&typeof c.output1==="object"&&c.output1.pdno);
 const positions=qs(c?.output1).map(item=>item??{}).map(row=>({...row,pdno:symbol(row.pdno),
    cblc_qty13:decimal139(row.cblc_qty13),
    buy_crcy_cd:symbol(row.buy_crcy_cd)||symbol(row.crcy_cd)}));
 let incomplete=false,morePartial=false;
 for(const row of positions){
   if(row.buy_crcy_cd!=="USD")continue;
   const qty=row.cblc_qty13;
   if(qty===null)continue;
   if(qty===0){
     if(!(J(row.thdt_buy_ccld_qty1)>J(row.thdt_sll_ccld_qty1)))sold.add(row.pdno);
     continue;
   }
   if(!seen.has(row.pdno)){usd.push(row);seen.add(row.pdno)}
 }
 if(e.environment==="real"){
   try{
     const more=await mh(a,"/uapi/overseas-stock/v1/trading/inquire-balance","TTTS3012R",
       {...t,OVRS_EXCG_CD:"NASD",TR_CRCY_CD:"USD",CTX_AREA_FK200:"",CTX_AREA_NK200:""},"output1",200);
     morePartial=!!more.partial;
     for(const row of more.rows){
       const code=symbol(row.ovrs_pdno),qty=decimal139(row.ovrs_cblc_qty);
       if(!code||!(qty>0)||sold.has(code)||symbol(row.tr_crcy_cd)!=="USD")continue;
       if(row.cano&&String(row.cano).trim()!==String(t.CANO))continue;
       if(row.acnt_prdt_cd&&String(row.acnt_prdt_cd).trim()!==String(t.ACNT_PRDT_CD))continue;
       if(!details.has(code))details.set(code,row);
       if(seen.has(code))continue;
       usd.push({pdno:code,prdt_name:row.ovrs_item_name||row.prdt_name||code,
         ovrs_excg_cd:row.ovrs_excg_cd,buy_crcy_cd:"USD",cblc_qty13:qty});
       seen.add(code);incomplete=true;
     }
   }catch{/* Use only the validated foreign-currency response. */}
 }
 if(!c&&!won&&l.failed&&!usd.length)throw new Error("국내 및 해외 주식 잔고 조회에 실패했습니다.");
 const fx=(c?one118StockFx({...c,output1:positions}):null)??(won?one118StockFx(won):null)??
     (c||won||usd.length?await one118QuoteFx(e,a):null);
 for(const row of usd){
   reconcile139(row,details.get(row.pdno),fx,total);
   const quantity=row.cblc_qty13,cost=row.frcr_pchs_amt,marketValue=row.frcr_evlu_amt2;
   r.push({symbol:row.pdno,last129:row.ovrs_now_pric1,exchange:row.ovrs_excg_cd||row.item_lnkg_excg_cd,
     name:row.prdt_name||row.pdno,quantity,averagePrice:row.avg_unpr3,price:row.ovrs_now_pric1,
     marketValue,profit:marketValue!==null&&cost!==null?marketValue-cost:null,
     currency:"USD",kind:"stock-us"})
 }
 const summaries=l.failed?{}:{...s};
 if(c||usd.length)summaries.USD={marketValue:Xu(usd,av),costBasis:Xu(usd,ev),
   profit:Xu(usd,row=>{const value=av(row),cost=ev(row);
     return value!==null&&cost!==null?value-cost:null})};
 const domestic=u.length?Xu(u,localValue125):s.KRW.marketValue;
 const unknown=positions.some(p=>p.cblc_qty13!==0&&(p.buy_crcy_cd!=="USD"||p.cblc_qty13===null));
 const stockValue=unknown||l.failed||(!hasRows&&!usd.length)||usd.some(p=>!av(p))?null:
    one115StockValue(domestic,usd.map(p=>({...p,bass_exrt:one118FxNumber(p.bass_exrt)??fx})),[]);
 const deposit=deposits139(n,won,c,fx),cash=deposit.cashKRW;
 // A pending fill can already be in the total. Never add it twice.
 const matches=stockValue!==null&&cash!==null&&total!==null&&Math.abs(total-cash-stockValue)<=1;
 const incomplete133=!!(l.partial||morePartial||c?.__more||won?.__more||unknown||!hasRows);
 const partial=!!(incomplete133||total===null||stockValue===null||
    (incomplete&&!matches)||(stockValue>0&&total===0));
 const note=l.failed?"국내 주식 잔고 미확인":!c?"해외 주식 외화 잔고 미확인":!won?"원화 총자산 미확인":
   incomplete&&partial?"미국 주식 잔고 보완 조회 · 총자산 반영 대기":partial?"일부 주식 잔고 미확인":"";
 return {accountId:e.id,totalKRW:partial?null:total,usdKrw118:fx,incomplete133,
   brokerTotal129:total,...deposit,allocationType:"equity",stockValueKRW:stockValue,
   holdings:r,stockSummary:Bs(r,summaries),asOf:Kt(),currency:"KRW",partial,note}
}
