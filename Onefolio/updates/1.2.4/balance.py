"""Reconcile same-account US positions without adding overlapping cash or totals."""
def patch(s):
    i=s.index('async function tw(e,a)')
    j=s.index('async function lw(e,a,t)',i)
    old=s[i:j]
    assert 'CTRP6504R' in old and 'TTTC8434R' in old
    # Keep domestic KIS request and stock summary logic. A failed domestic
    # request must not suppress separately available US holdings.
    dom=old[:old.index('c;try{c=await a(')]
    dom=dom.replace('let t=ju(e),l=await mh(', 'let t=ju(e),l;try{l=await mh(')
    dom=dom.replace(',"output1",100),r=l.rows', ',"output1",100)}catch{l={result:{},rows:[],partial:true,failed:true}}let r=l.rows')
    dom=dom.replace('symbol:String(L.pdno)','symbol:String(L.pdno).trim()')
    return s[:i]+dom+'''c;
 try{
   c=await a("/uapi/overseas-stock/v1/trading/inquire-present-balance",br(e,"CTRP6504R"),
     {...t,WCRC_FRCR_DVSN_CD:"01",NATN_CD:"000",TR_MKET_CD:"00",INQR_DVSN_CD:"00"});
 }catch{c=null}
 const symbol=value=>String(value??"").trim().toUpperCase();
 const usd=[],seen=new Set(),sold=new Set();
 const positions=qs(c?.output1).map(row=>({...row,pdno:symbol(row.pdno),
    buy_crcy_cd:symbol(row.buy_crcy_cd)||symbol(row.crcy_cd)}));
 let incomplete=false;
 for(const row of positions){
   if(row.buy_crcy_cd!=="USD")continue;
   const qty=qe(row.cblc_qty13);
   if(qty===null)continue;
   if(qty===0){
     // Never restore a position closed by a same-day sale.
     if(!(J(row.thdt_buy_ccld_qty1)>J(row.thdt_sll_ccld_qty1)))sold.add(row.pdno);
     continue;
   }
   usd.push(row);seen.add(row.pdno)
 }
 // TTTS3012R with NASD covers all US exchanges for real accounts.
 // Take only positions absent from the first response, never sum the two.
 if(e.environment==="real"){
   try{
     const more=await mh(a,"/uapi/overseas-stock/v1/trading/inquire-balance","TTTS3012R",
       {...t,OVRS_EXCG_CD:"NASD",TR_CRCY_CD:"USD",CTX_AREA_FK200:"",CTX_AREA_NK200:""},"output1",200);
     for(const row of more.rows){
       const code=symbol(row.ovrs_pdno),qty=qe(row.ovrs_cblc_qty);
       if(!code||!qty||seen.has(code)||sold.has(code)||symbol(row.tr_crcy_cd)!=="USD")continue;
       if(row.cano&&String(row.cano).trim()!==String(t.CANO))continue;
       if(row.acnt_prdt_cd&&String(row.acnt_prdt_cd).trim()!==String(t.ACNT_PRDT_CD))continue;
       usd.push({pdno:code,prdt_name:row.ovrs_item_name||row.prdt_name||code,
         buy_crcy_cd:"USD",cblc_qty13:qty,avg_unpr3:row.pchs_avg_pric,
         frcr_pchs_amt:row.frcr_pchs_amt1,frcr_evlu_amt2:row.ovrs_stck_evlu_amt,
         ovrs_now_pric1:row.now_pric2,evlu_pfls_amt2:row.frcr_evlu_pfls_amt});
       seen.add(code);incomplete=true
     }
   }catch{/* A validated primary response remains usable if reconciliation fails. */}
 }
 if(!c&&l.failed&&!usd.length)throw new Error("국내 및 해외 주식 잔고 조회에 실패했습니다.");
 for(const row of usd){
   const quantity=qe(row.cblc_qty13),cost=ev(row),marketValue=av(row);
   r.push({symbol:row.pdno,name:row.prdt_name||row.pdno,quantity,
     averagePrice:cost===null?null:cost/quantity,price:marketValue===null?null:marketValue/quantity,
     marketValue,profit:marketValue!==null&&cost!==null?marketValue-cost:qe(row.evlu_pfls_amt2),
     currency:"USD",kind:"stock-us"})
 }
 const summaries=l.failed?{}:{...s};
 if(c||usd.length)summaries.USD={marketValue:Xu(usd,av),costBasis:Xu(usd,ev),
   profit:Xu(usd,row=>{const value=av(row),cost=ev(row);
     return value!==null&&cost!==null?value-cost:qe(row.evlu_pfls_amt2)})};
 const all=ft(c?.output3),total=qe(all.tot_asst_amt);
 const partial=!!(l.partial||c?.__more||total===null||incomplete);
 const note=l.failed?"국내 주식 잔고 미확인":!c?"해외 체결기준 총자산 미확인":
   incomplete?"미국 주식 잔고 보완 조회 · 총자산 반영 대기":partial?"일부 주식 잔고 미확인":"";
 return {accountId:e.id,totalKRW:partial?null:total,
   usdKrw118:c?one118StockFx({...c,output1:positions})??await one118QuoteFx(e,a):null,
   cashKRW:c?qe(all.tot_dncl_amt):null,allocationType:"equity",
   stockValueKRW:partial?null:one115StockValue(s.KRW.marketValue,positions,qs(c.output2)),
   holdings:r,stockSummary:Bs(r,summaries),asOf:Kt(),currency:"KRW",partial,note}
}
'''+s[j:]
