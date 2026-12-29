// Stock order summary 153. A connected account can contribute at most
// once, and simulations never enter the live holdings.
function stockAccounts153(accounts,selected){
 const ids=new Set(),unique=new Map();
 for(const a of Sd(accounts,"stock-kr")){
   if(!a.id||ids.has(a.id))continue;
   ids.add(a.id);
   // Broker identities are local deduplication keys only. Never emit them
   // to React's markup or send an identifier to another broker.
   let identity="";
   if(a.broker==="kis"&&a.accountNumber){
     try{identity=lh(a.accountNumber,a.productCode).accountNumber}catch{}
   }else if(a.broker==="toss")identity=String(a.accountSeq??"").trim();
   const key=identity?JSON.stringify([a.broker,a.environment,identity]):"id:"+a.id;
   if(!unique.has(key)||a.id===selected)unique.set(key,a);
 }
 return [...unique.values()];
}
function shares153(quantity){
 if(!Number.isFinite(quantity))return "—";
 const n=Number(quantity.toPrecision(15))||0;
 return new Intl.NumberFormat("ko-KR",{maximumFractionDigits:20}).format(n)+"주";
}
function holdingTotals153(stock,accounts,balances,latest=[]){
 const currency=stock.kind==="stock-kr"?"KRW":"USD";
 const code=s=>String(s??"").trim().toUpperCase();
 const key=code(stock.symbol);
 const valid=n=>Number.isFinite(n);
 const fresh=p=>p&&p.allocationType!=="derivative"&&Array.isArray(p.holdings)&&
    !p.estimated127&&!p.cached129&&!p.stale133&&!p.missing129;
 let shares=0,gain=0,cost=0,hasValue=false,missingGain=false,missingCost=false;
 const gaps=new Set();
 const list=stockAccounts153(accounts);
 for(const a of list){
   const local=balances[a.id]?.balance;
   // A background refresh after a fill may be newer than this panel's own
   // response. Never use a previous session's cache or an estimated balance.
   const newer=latest.filter(p=>p.accountId===a.id&&fresh(p)&&
     Date.parse(p.asOf)>Date.parse(local?.asOf));
   const b=newer.length===1?newer[0]:local;
   if(!fresh(b)||b.accountId!==a.id){gaps.add(a.id);continue}
   const rows=b.holdings.filter(p=>p?.kind===stock.kind&&key&&code(p.symbol)===key);
   const read=b.stockRead153?.[currency];
   const partial=read===false||read==null&&(b.incomplete133||b.partial&&a.broker!=="toss");
   const pending=currency==="USD"&&b.pending143?.some(p=>code(p.symbol)===key);
   if(partial||pending)gaps.add(a.id);
   if(!rows.length){
     if(!partial&&!pending)hasValue=true;
     continue;
   }
   // Stock ledgers are summarized by instrument. Duplicate rows, stale
   // snapshots and conflicting denominations cannot be summed reliably.
   const p=rows[0];
   if(rows.length!==1||p.currency!==currency||p.estimated127||!valid(p.quantity)){
     gaps.add(a.id);continue;
   }
   if(p.quantity===0){
     if(!partial&&!pending)hasValue=true;
     continue;
   }
   hasValue=true;
   shares+=p.quantity;
   const basis=valid(p.averagePrice)&&p.averagePrice>0?p.quantity*p.averagePrice:null;
   const value=valid(p.marketValue)&&p.marketValue>=0?p.marketValue:null;
   const profit=p.valuationUnavailable?null:valid(p.profit)?p.profit:
     value!=null&&valid(basis)?value-basis:null;
   if(!valid(profit)){missingGain=true;continue}
   gain+=profit;
   const original=valid(basis)?basis:value!=null?value-profit:null;
   if(valid(original)&&original>0)cost+=original;
   else missingCost=true;
 }
 const quantity=hasValue&&valid(shares)?shares:null;
 const profit=quantity!==null&&!missingGain&&valid(gain)?gain:null;
 const pct=profit!=null&&!missingCost&&cost>0?100*profit/cost:null;
 return {currency,quantity,profit,pct:valid(pct)?pct:null,gaps};
}
function powerAmount153(value,currency){
 return value?.currency===currency&&Number.isFinite(value.amount)&&value.amount>=0?value.amount:null;
}
async function readOtherPower153(accounts,selected,stock,price,read,active,report){
 if(!Number.isFinite(price)||price<=0||price>1e9||!Be(stock))return;
 await Promise.all(stockAccounts153(accounts,selected).map(async a=>{
   if(a.id===selected||!active())return;
   let response=null;
   try{response=await read("buyingPower",{instrument:stock,price,side:"buy"},a)}catch{}
   if(active())report(a.id,response);
 }));
}
function StockSummary153({accounts,stock,selected,balances,latest,loading,current,powerKey,revision,
                           orderPrice,read,refresh,settings}){
 const h=A.createElement,reader=A.useRef(read);
 reader.current=read;
 const [seen,update]=A.useState(null);
 const list=A.useMemo(()=>stockAccounts153(accounts,selected),[accounts,selected]);
 const price=Number(orderPrice);
 const ready=!!selected&&Number.isFinite(price)&&price>0&&price<=1e9;
 const signature=JSON.stringify([powerKey,revision]);
 const powers=seen?.key===signature&&seen.owner===accounts?seen.values:null;
 A.useEffect(()=>{
   if(!ready||list.length<2)return;
   let live=true;
   const timer=setTimeout(()=>{
     const report=(id,response)=>{
       if(!live)return;
       update(previous=>{
         const map=previous?.key===signature&&previous.owner===accounts?previous.values:null;
         return {key:signature,owner:accounts,values:{...map,[id]:response}};
       });
     };
     readOtherPower153(list,selected,stock,price,reader.current,()=>live,report);
   },425);
   return ()=>{live=false;clearTimeout(timer)};
 },[signature,accounts,ready]);
 const sections=["real","paper"].map(env=>list.filter(a=>a.environment===env)).filter(g=>g.length);
 const amount=(v,c,plus=false)=>{
   if(!Number.isFinite(v))return "—";
   const n=Number(v.toFixed(c==="KRW"?0:2))||0;
   return (plus&&n>0?"+":"")+re(n,c)+(c==="KRW"?"원":" USD");
 };
 const metric=(label,value,attr)=>h("div",{"data-holding":attr},
   h("span",null,label),h("strong",null,value));
 const render=group=>{
   const paper=group[0].environment==="paper";
   const {currency,quantity,profit,pct,gaps}=holdingTotals153(stock,group,balances,latest);
   const partial=!!gaps.size&&!loading;
   const gain=profit==null?"—":amount(profit,currency,true);
   const ratio=pct==null?"":Es(Number(pct.toFixed(2))||0)+"%";
   const title=paper?"모의투자":sections.length>1?"실전":"";
   return h("div",{className:"group153",key:group[0].environment},
     title&&h("strong",{className:"env153"},title),
     h("div",{className:"hold153","aria-live":"polite"},
       metric("총 보유량",loading?"조회 중…":shares153(quantity),"quantity"),
       metric("평가손익",loading?"조회 중…":gain,"profit"),
       !loading&&ratio&&h("small",{"data-holding":"rate"},ratio)),
     partial&&h("div",{className:"gap153"},quantity==null?"보유량 미확인":"잔고 일부 미확인 · 확인분만 합산"),
     h("div",{className:"cap153"},"계좌별 주문가능금액"),
     group.map(a=>{
       const chosen=a.id===selected;
       const entry=chosen?current?.data:powers?.[a.id];
       const waiting=ready&&(chosen?(!current||current.loading):!Object.hasOwn(powers||{},a.id));
       const money=powerAmount153(entry,currency);
       const text=!ready?"가격 입력 필요":waiting?"조회 중…":amount(money,currency);
       const failed=balances[a.id]?.error||ready&&!waiting&&money==null;
       return h("div",{key:a.id,className:"acct153"+(chosen?" chosen153":"")},
         h("div",null,h("strong",null,a.name),h("small",null,
           (a.broker==="kis"?"한국투자증권":"토스증권")+(chosen?" · 선택":"")+
           (!loading&&gaps.has(a.id)?" · 잔고 확인 필요":""))),
         h("div",null,h("strong",{"data-power":currency},text),
           failed&&h("button",{type:"button",className:"text-button",onClick:()=>settings(a.id)},"계좌 설정 확인")));
     }));
 };
 return h("section",{className:"order-account-summary stock153","aria-label":"종목별 보유 현황"},
   h("div",{className:"order-summary-heading"},h("strong",null,stock.symbol+" · 계좌 합산"),
     h("button",{className:"icon-button",type:"button","aria-label":"보유량 및 주문가능금액 새로고침",
       onClick:refresh,disabled:loading||!list.length},h(ut,{size:15,className:loading?"spin":""}))),
   sections.length?sections.map(render):h("div",{className:"gap153"},"연결된 주식 계좌가 없습니다."));
}
// End stock order summary 153.
