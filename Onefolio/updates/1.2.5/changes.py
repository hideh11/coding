"""Keep validated account totals separate from the visible holdings subtotal."""
def patch(s):
    def change(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,a
        s=s.replace(a,b)
    change('if(!Number.isFinite(totalKRW)||!accounts.some(a=>a.parts!=null))','if(!Number.isFinite(totalKRW)||!accounts.every(a=>a.parts!=null))')
    change('marketValue:J(L.evlu_amt),profit:J(L.evlu_pfls_amt),currency:"KRW",kind:"stock-kr"', 'marketValue:localValue125(L),profit:J(L.evlu_pfls_amt),currency:"KRW",kind:"stock-kr"')
    change('async function tw(e,a){','''function localValue125(row){
 const value=qe(row.evlu_amt),price=qe(row.prpr);
 return value || (price>0?price*J(row.hldg_qty):null)
}
async function tw(e,a){''')
    change('let incomplete=false;\n for(const row of positions)', 'let incomplete=false,morePartial=false;\n for(const row of positions)')
    change('for(const row of more.rows){\n       const code=symbol', 'morePartial=!!more.partial;\n     for(const row of more.rows){\n       const code=symbol')
    change('usd.push(row);seen.add(row.pdno)', 'if(!seen.has(row.pdno)){usd.push(row);seen.add(row.pdno)}')
    change('const partial=!!(l.partial||c?.__more||total===null||incomplete);','''const fx=(c?one118StockFx({...c,output1:positions}):null)??(c||usd.length?await one118QuoteFx(e,a):null);
 const domestic=u.length?Xu(u,localValue125):s.KRW.marketValue;
 const unknown=positions.some(p=>qe(p.cblc_qty13)!==0&&(p.buy_crcy_cd!=="USD"||qe(p.cblc_qty13)===null));
 const stockValue=unknown||l.failed||usd.some(p=>!av(p))?null:
    one115StockValue(domestic,usd.map(p=>({...p,bass_exrt:one118FxNumber(p.bass_exrt)??fx})),[]);
 const cash=qe(all.tot_dncl_amt);
 // Supplemental positions can already be in the total. Never add them twice.
 const matches=stockValue!==null&&cash!==null&&total!==null&&Math.abs(total-cash-stockValue)<=1;
 const partial=!!(l.partial||morePartial||c?.__more||total===null||stockValue===null||
    (incomplete&&!matches)||(stockValue>0&&total===0));''')
    change('incomplete?"미국 주식 잔고 보완 조회','incomplete&&partial?"미국 주식 잔고 보완 조회')
    change('usdKrw118:c?one118StockFx({...c,output1:positions})??await one118QuoteFx(e,a):null','usdKrw118:fx')
    change('stockValueKRW:partial?null:one115StockValue(s.KRW.marketValue,positions,qs(c.output2))','stockValueKRW:stockValue')
    change('const assetKinds115=', '''function liveAssets125(history,rows,ids,blocked){
 if(blocked||!rows.length||rows.map(x=>x.accountId).sort().join("|")!==ids)return history;
 const accounts=rows.map(x=>({id:x.accountId,totalKRW:x.totalKRW,parts:one115Parts(x)}));
 const at=Math.max(...rows.map(x=>Date.parse(x.asOf)));
 if(!accounts.every(a=>a.parts)||!Number.isFinite(at))return history;
 const totalKRW=accounts.reduce((sum,a)=>sum+a.totalKRW,0);
 const point={id:"now125",timestamp:new Date(at).toISOString(),live125:true,accounts,totalKRW};
 // Records are stamped after the last response. Replace that point only on screen.
 const last=history.at(-1),gap=Date.parse(last?.timestamp)-at;
 if(gap>=0&&gap<60000&&last.totalKRW===totalKRW&&
    parts115(last)?.every((v,i)=>v===parts115(point)[i]))return [...history.slice(0,-1),{...point,timestamp:last.timestamp}];
 return gap>0?history:[...history,point]
}
function stockLine125(rows,rate,partial){
 let won=0,dollars=0,missing=false,found=false;
 for(const row of rows){
   const stocks=(row.holdings??[]).filter(d=>d.kind==="stock-us"||d.kind==="stock-kr");
   if(!stocks.length&&!row.stockValueKRW)continue;
   found=true;
   if(Number.isFinite(row.stockValueKRW)){won+=row.stockValueKRW;continue}
   for(const d of stocks){
     const fx=row.usdKrw118||rate;
     if(!Number.isFinite(d.marketValue))missing=true;
     else if(d.currency==="KRW")won+=d.marketValue;
     else if(d.currency==="USD"&&fx>0)won+=fx*d.marketValue;
     else if(d.currency==="USD")dollars+=d.marketValue;
     else missing=true;
   }
 }
 if(!found)return null;
 const label=[won?Math.round(won).toLocaleString("ko-KR")+"원":"",dollars?dollars.toLocaleString("en-US",{maximumFractionDigits:2})+" USD":""].filter(Boolean).join(" + ");
 return V.jsxs("div",{className:"holdings125",children:[
   V.jsx("span",{children:partial||missing?"현재 보유 주식 · 확인분":"현재 보유 주식"}),
   V.jsx("strong",{children:label||"평가 대기"})]})
}
const assetKinds115=''')
    change('mo=t.accounts.filter(d=>d.environment==="real"),Zh=', '''series125=liveAssets125(jh,Mn,Bv,Gd),partial125=Gd||Mn.map(x=>x.accountId).sort().join("|")!==Bv,
 summary125=stockLine125(Mn,rate118,partial125),mo=t.accounts.filter(d=>d.environment==="real"),Zh=''')
    change('(0,o.jsx)("div",{className:"hero-chart",children:(0,o.jsx)(oh,{snapshots:jh,height:120}', 'summary125,(0,o.jsx)("div",{className:"hero-chart",children:(0,o.jsx)(oh,{snapshots:series125,height:120,incomplete:partial125&&!!Bv}')
    change('(0,o.jsx)(oh,{snapshots:jh,height:225,incomplete:Gd&&Zt.length>0}', 'summary125,(0,o.jsx)(oh,{snapshots:series125,height:225,incomplete:partial125&&!!Bv}')
    change('일부 계좌 조회 불완전 · 기록 보류','일부 자산 미확인 · 현재 기록 보류')
    change('for(const row of usd){\n   const quantity=',"""for(const row of usd){
   if(!av(row)&&qe(row.ovrs_now_pric1)>0)row.frcr_evlu_amt2=qe(row.ovrs_now_pric1)*qe(row.cblc_qty13);
   const quantity=""")
    return s
