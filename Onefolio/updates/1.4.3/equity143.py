"""Reconcile executed US stock positions across KIS present/foreign ledgers."""

HELPERS=r'''
// A trade may already be in the current balance. Never sum fills blindly or
// substitute the orderable quantity (it can exclude pending sell orders).
function qty143(row,detail){
 const base=decimal139(row?.cblc_qty13), executions=decimal139(row?.ccld_qty_smtl1);
 // KIS CTRP6504R reports the current position after executions in
 // ccld_qty_smtl1. A real zero is authoritative even if a settled lot remains.
 if(executions!==null)return executions>=0?executions:null;
 const other=decimal139(detail?.ovrs_cblc_qty);
 const buy=decimal139(row?.thdt_buy_ccld_qty1)??0,sell=decimal139(row?.thdt_sll_ccld_qty1)??0;
 if(base<0||buy<0||sell<0)return null;
 const net=Number((buy-sell).toFixed(10));
 const after=base!==null?Number((base+net).toFixed(10)):null;
 const supports=q=>{
   if(!(q>0))return false;
   for(const [u,m] of [[row?.ovrs_now_pric1,row?.frcr_evlu_amt2],[row?.avg_unpr3,row?.frcr_pchs_amt]]){
     const unit=decimal139(u),value=decimal139(m);
     if(unit>0&&value>0&&Math.abs(unit*q-value)<=Math.max(.011,value*.0001))return true
   }
   return false
 };
 // Explicit liquidation takes precedence over a stale secondary row.
 if(base===0&&net<=0)return 0;

 if(base===null||base===0){
   if(net>0&&supports(net))return net;
   if(other>0)return other;
   if(net>0&&base===0&&buy>0&&decimal139(row.thdt_buy_ccld_frcr_amt)>0)return net;
   return base
 }
 if(after>0&&net!==0&&after!==base){
   if(supports(after)&&!supports(base))return after;
   if(other===after&&!supports(base))return after
 }
 if(other>0&&other!==base&&supports(other)&&!supports(base))return other;
 return base
}
async function present143(a,tr,query){
 // CTRP6504R continues on the same query via the tr_cont header, without
 // the FK/NK cursors used for TTTS3012R. Bound loops and keep partial flags.
 let result=null;
 const pages=new Set();
 for(let i=0;i<10;i++){
   let part;
   try{part=await a("/uapi/overseas-stock/v1/trading/inquire-present-balance",tr,query,"GET",false,false,i>0)}
   catch{return result}
   if(!part)return result;
   const signature=JSON.stringify([part.output1,part.output2,part.output3]);
   if(pages.has(signature))return result;
   pages.add(signature);
   const more=["F","M"].includes(String(part.__tr_cont??"").trim().toUpperCase());
   if(!result)result={...part};
   else {
     if(part.output1!=null)result.output1=[...qs(result.output1),...qs(part.output1)];
     if(part.output2!=null){
       const deposits=qs(result.output2).slice();
       for(const value of qs(part.output2))if(!deposits.some(prev=>JSON.stringify(prev)===JSON.stringify(value)))deposits.push(value);
       result.output2=deposits;
     }
     if(ft(part.output3)?.tot_asst_amt!=null)result.output3=part.output3;
   }
   result.__tr_cont=part.__tr_cont;
   result.__more=!!(part.__more||more);
   if(!more)return result
 }
 return result
}
'''

ROWS=r'''
 const symbol=value=>String(value??"").trim().toUpperCase();
 const usd=[],seen=new Set(),sold=new Set(),details=new Map();
 const hasRows=Array.isArray(c?.output1)||!!(c?.output1&&typeof c.output1==="object"&&c.output1.pdno);
 let incomplete=false,morePartial=false;
 const same143=row=>(!symbol(row?.cano)||symbol(row.cano)===symbol(t.CANO))&&
   (!symbol(row?.acnt_prdt_cd)||symbol(row.acnt_prdt_cd)===symbol(t.ACNT_PRDT_CD));
 if(e.environment==="real"){
   try{
     const more=await mh(a,"/uapi/overseas-stock/v1/trading/inquire-balance","TTTS3012R",
       {...t,OVRS_EXCG_CD:"NASD",TR_CRCY_CD:"USD",CTX_AREA_FK200:"",CTX_AREA_NK200:""},"output1",200);
     morePartial=!!(more.partial||more.result?.__more||["F","M"].includes(more.result?.__tr_cont));
     for(const row of more.rows){
       const code=symbol(row?.ovrs_pdno),qty=decimal139(row?.ovrs_cblc_qty);
       if(!code||!(qty>0)||!same143(row)||symbol(row.tr_crcy_cd)!=="USD")continue;
       if(!details.has(code))details.set(code,row);
     }
   }catch{/* Only use independent validated ledgers when the supplement fails. */}
 }
 function normalize143(item){
   const row=item??{},pdno=symbol(row.pdno||row.ovrs_pdno),detail=details.get(pdno);
   const currency=symbol(row.buy_crcy_cd)||symbol(row.crcy_cd)||symbol(row.tr_crcy_cd);
   const us=["NASD","NAS","NYSE","NYS","AMEX","AMS"].includes(symbol(row.ovrs_excg_cd||row.item_lnkg_excg_cd));
   return {...row,pdno,settled143:decimal139(row.cblc_qty13),cblc_qty13:qty143(row,detail),buy_crcy_cd:currency||(detail||us?"USD":"")}
 }
 const positions=qs(c?.output1).filter(same143).map(normalize143);
 for(const row of positions){
   if(row.buy_crcy_cd!=="USD")continue;
   const qty=row.cblc_qty13;
   if(qty===null)continue;
   if(qty===0){
     if(decimal139(row.ccld_qty_smtl1)===0||J(row.thdt_sll_ccld_qty1)>J(row.thdt_buy_ccld_qty1))sold.add(row.pdno);
     continue;
   }
   const bought=decimal139(row.thdt_buy_ccld_qty1);
   const paid=decimal139(row.thdt_buy_ccld_frcr_amt);
   // A newly opened position can have no average in either balance response.
   if(bought===qty&&!(J(row.thdt_sll_ccld_qty1)>0)&&paid>0&&
      !(decimal139(row.avg_unpr3)>0)&&!(decimal139(row.frcr_pchs_amt)>0)&&
      !(decimal139(details.get(row.pdno)?.pchs_avg_pric)>0)){
     row.frcr_pchs_amt=paid
   }
   if(!seen.has(row.pdno)){usd.push(row);seen.add(row.pdno)}
 }
 // The KRW inquiry arrives after the foreign-currency response. A missing
 // instrument can be identified there, but never copy KRW amounts as USD.
 for(const raw of qs(won?.output1).filter(same143)){
   const row=normalize143(raw),code=row.pdno;
   if(!code||row.buy_crcy_cd!=="USD")continue;
   const confirmed=decimal139(row.ccld_qty_smtl1);
   const backup=decimal139(details.get(code)?.ovrs_cblc_qty);
   const previous=usd.findIndex(d=>d.pdno===code);
   if(confirmed>0&&backup===confirmed&&
      (sold.has(code)||previous>=0&&usd[previous].cblc_qty13!==confirmed)){
     // The second ledger and a separate USD inquiry agree. Rebuild from
     // the latter rather than retaining monetary fields of the old lot.
     sold.delete(code);
     if(previous>=0){usd.splice(previous,1);seen.delete(code)}
   }
   if(sold.has(code))continue;
   if(row.cblc_qty13===0&&(decimal139(row.ccld_qty_smtl1)===0||J(row.thdt_sll_ccld_qty1)>J(row.thdt_buy_ccld_qty1))){
     sold.add(code);
     if(seen.delete(code))usd.splice(usd.findIndex(item=>item.pdno===code),1);
     continue;
   }
   if(!(row.cblc_qty13>0)||seen.has(code))continue;
   usd.push({pdno:code,prdt_name:row.prdt_name||code,buy_crcy_cd:"USD",cblc_qty13:row.cblc_qty13,
      ovrs_excg_cd:row.ovrs_excg_cd||row.item_lnkg_excg_cd,bass_exrt:row.bass_exrt,
      settled143:row.settled143,thdt_buy_ccld_qty1:row.thdt_buy_ccld_qty1,thdt_sll_ccld_qty1:row.thdt_sll_ccld_qty1});
   seen.add(code);incomplete=true;
 }
 for(const [code,row] of details){
   if(seen.has(code)||sold.has(code))continue;
   usd.push({pdno:code,prdt_name:row.ovrs_item_name||row.prdt_name||code,
     ovrs_excg_cd:row.ovrs_excg_cd,buy_crcy_cd:"USD",cblc_qty13:decimal139(row.ovrs_cblc_qty)});
   seen.add(code);incomplete=true;
 }

'''

def patch(s):
    def once(old,new):
        nonlocal s
        assert s.count(old)==1, old
        s=s.replace(old,new,1)
    once('let n=async(i,m,p,f="GET",refreshed=false,marketRetry=false)=>{',
         'let n=async(i,m,p,f="GET",refreshed=false,marketRetry=false,next143=false)=>{')
    once('...Object.entries(p).some(([T,y])=>T.startsWith("CTX_AREA_NK")',
         '...(next143&&f==="GET"&&i.endsWith("/inquire-present-balance"))||Object.entries(p).some(([T,y])=>T.startsWith("CTX_AREA_NK")')
    once('return n(i,m,p,f,true,marketRetry)','return n(i,m,p,f,true,marketRetry,next143)')
    once('async function tw(e,a){',HELPERS+'async function tw(e,a){')
    i=s.index(' const present=async mode=>{',s.index('async function tw(e,a){'))
    j=s.index(' c=await present("02");',i)
    s=s[:i]+''' const present=mode=>present143(a,br(e,"CTRP6504R"),
       {...t,WCRC_FRCR_DVSN_CD:mode,NATN_CD:"000",TR_MKET_CD:"00",INQR_DVSN_CD:"00"});
'''+s[j:]
    i=s.index(' const symbol=value=>',s.index('async function tw(e,a){'))
    j=s.index(' if(!c&&!won&&l.failed',i)
    return s[:i]+ROWS+s[j:]
