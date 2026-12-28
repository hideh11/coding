// Read-only cross-check. Use the last US trading dates, including the
// previous session when the local calendar rolls over. No raw orders leave
// the connector and neither order size nor open quantity is a fill.
function fillDates143(now=Date.now()){
 const local=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"2-digit",day:"2-digit",year:"numeric"});
 const [month,day,year]=local.format(new Date(now)).split("/");
 const dt=new Date(Date.UTC(+year,+month-1,+day));
 const fmt=()=>dt.toISOString().slice(0,10).replaceAll("-","");
 const end=fmt();
 do{dt.setUTCDate(dt.getUTCDate()-1)}while([0,6].includes(dt.getUTCDay()));
 return {start:fmt(),end}
}
function filled143(rows,account,dates){
 const str=x=>String(x??"").trim().toUpperCase();
 const seen=new Map(),invalid=new Set(),result=new Map();
 for(const row of rows){
   if(!row||str(row.cano)&&str(row.cano)!==str(account.CANO)||
      str(row.acnt_prdt_cd)&&str(row.acnt_prdt_cd)!==str(account.ACNT_PRDT_CD))continue;
   const symbol=str(row.pdno),id=str(row.odno),date=str(row.ord_dt),side=str(row.sll_buy_dvsn_cd);
   if(!symbol||!/^\d{8}$/.test(date)||date<dates.start||date>dates.end||
      !["NASD","NYSE","AMEX","NAS","NYS","AMS"].includes(str(row.ovrs_excg_cd))||
      (str(row.tr_crcy_cd)&&str(row.tr_crcy_cd)!=="USD"))continue;
   const amount=decimal139(row.ft_ccld_amt3),unit=decimal139(row.ft_ccld_unpr3);
   const qty=decimal139(row.ft_ccld_qty),ordered=decimal139(row.ft_ord_qty);
   if(qty===0||str(row.rvse_cncl_dvsn)==="02")continue;
   if(!(qty>0)||!["02","01"].includes(side)||!id||(ordered!==null&&ordered<qty)){
     invalid.add(symbol);continue;
   }
   const key=JSON.stringify([date,str(row.ord_gno_brno),id,symbol]);
   const paid=amount>0?amount:unit>0?unit*qty:null;
   const signature=JSON.stringify([side,qty,paid]);
   if(seen.has(key)){
     if(signature!==seen.get(key))invalid.add(symbol);
     continue
   }
   seen.set(key,signature);
   const pos=result.get(symbol)??{symbol,bought:0,sold:0,paid:0,todayBuy:0,todaySell:0};
   if(date===dates.end)pos[side==="01"?"todaySell":"todayBuy"]+=qty;
   if(side==="01")pos.sold+=qty;
   else {
     pos.bought+=qty;
     pos.paid=paid!==null&&pos.paid!==null?pos.paid+paid:null
   }
   result.set(symbol,pos)
 }
 return [...result.values()].filter(p=>!invalid.has(p.symbol)&&(p.bought>p.sold||p.todayBuy>p.todaySell))
   .map(p=>({symbol:p.symbol,net:Number(Math.max(p.bought-p.sold,p.todayBuy-p.todaySell).toFixed(10)),
     day:dates.end,todayBuy:p.todayBuy,todaySell:p.todaySell,
     average:p.sold===0&&p.paid>0?p.paid/p.bought:null}))
}
async function crosscheck143(fresh,account,read,valid,old){
 if(account.broker!=="kis"||account.productCode!=="01"||account.environment!=="real"||
    fresh.ledger140?.type!=="stock"||!valid())return fresh;
 let fills;
 try{fills=await read("orders",{market:"US",fills143:true},account)}
 catch{return fresh}
 if(!valid()||!Array.isArray(fills))return fresh;
 const pending143=[];
 const holdings=fresh.holdings.slice();
 for(const p of fills){
   if(!p?.symbol||!(p.net>0)||!Number.isFinite(p.net))continue;
   const index=holdings.findIndex(h=>h.kind==="stock-us"&&h.symbol===p.symbol&&h.currency==="USD");
   const h=holdings[index];
   const held=h?.quantity??0;
   // A recent net purchase is evidence of a fill, not necessarily the
   // account's entire holding. No synthetic position or cash is created.
   const prior=old?.holdings?.find(v=>v.symbol===p.symbol&&v.kind==="stock-us");
   const last=old?.recent143?.find(v=>v.symbol===p.symbol&&v.day===p.day);
   const before=old?.pending143?.find(v=>v.symbol===p.symbol);
   const unchanged=prior&&held===prior.quantity&&old?.accountId===fresh.accountId&&!old.cached129&&!old.stale133;
   const unposted=unchanged&&p.todaySell===0&&p.todayBuy>0&&(
      (last&&last.todaySell===0&&p.todayBuy>last.todayBuy&&h.buy143!==p.todayBuy)||
      (before&&last&&last.todayBuy===p.todayBuy));
   if(p.net>held+1e-9||unposted)pending143.push({symbol:p.symbol,net:p.net,held,average:p.average});
   else if(h&&h.opening143===0&&h.buy143===held&&h.sell143===0&&Math.abs(p.net-held)<1e-9&&!(h.averagePrice>0)&&p.average>0&&
     Number.isFinite(p.average)&&(!(h.price>0)||p.average/h.price<10&&p.average/h.price>.1)){
      holdings[index]={...h,averagePrice:p.average,fillBasis143:true,
        profit:Number.isFinite(h.marketValue)?h.marketValue-p.average*held:null}
   }
 }
 return {...fresh,holdings,recent143:fills.map(({symbol,day,todayBuy,todaySell})=>({symbol,day,todayBuy,todaySell})),...(pending143.length?{pending143,incomplete133:true}:{} )};
}
function pendingPanel143(rows){
 const items=rows.flatMap(r=>r.stale133||r.cached129?[]:(r.pending143??[]));
 if(!items.length)return null;
 return o.jsxs("div",{className:"pending143",role:"status",
   style:{padding:"12px 16px",fontSize:"13px",lineHeight:1.7,overflowWrap:"anywhere"},
   children:[o.jsx("strong",{children:"해외주식 매수 체결 · 잔고 반영 대기"}),
    ...items.map((item,i)=>o.jsx("div",{children:item.symbol+" · 최근 순매수 "+item.net+"주"+
        (item.average>0?" · 평균 "+Number(item.average.toFixed(6))+" USD":"")+
        (item.held>0?" · 현재 잔고 "+item.held+"주":"")},i)),
    o.jsx("small",{children:"잔고에 반영되면 보유 종목에 표시됩니다."})]})
}
