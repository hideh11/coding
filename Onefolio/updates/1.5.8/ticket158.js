// Buying power belongs to an account, security and limit, not the highlighted
// order row. Use one request per account and preserve in-flight reads on taps.
function usePowers158(A,enabled,accounts,list,item,limit,revision,seq,read,epoch){
 const [seen,store]=A.useState(null);
 const price=Number(limit),auth=tn(),session=epoch.current;
 const ready=enabled&&list.length>0&&Number.isFinite(price)&&price>0&&price<=1e9;
 const key=ready?JSON.stringify([auth,session,seq,item.kind,item.exchange,item.symbol,item.currency,
    price,list.map(a=>[a.id,a.environment])]):"";
 const same=x=>x?.owner===accounts&&x.key===key;
 A.useEffect(()=>{
   if(!ready){store(null);return}
   let live=true;
   const valid=()=>live&&auth===tn()&&epoch.current===session;
   const timer=window.setTimeout(()=>{
     if(!valid())return;
     for(const a of list){
       (async()=>{
         let entry;
         try{
           const data=await read("buyingPower",{instrument:item,price,side:"buy"},a);
           entry={data};
         }catch(err){entry={error:err?.message||"주문가능금액을 조회하지 못했습니다."}}
         if(!valid())return;
         store(prev=>({owner:accounts,key,entries:{...(same(prev)?prev.entries:null),[a.id]:entry}}));
       })();
     }
   },350);
   return ()=>{live=false;window.clearTimeout(timer)};
 },[accounts,key,revision,ready]);
 return ready?(same(seen)?seen.entries:{}):null;
}
function stamp158(quote,loading){
 const time=quote?.asOf;
 const ok=Number.isFinite(quote?.price)&&time!=null&&Number.isFinite(new Date(time).getTime());
 return o.jsx("span",{className:"quoteStamp158",title:"시세 시각 · 한국시간",
   children:ok?vr(time)+" "+Tl(time):loading?"조회 중…":"시세 없음"});
}
function StatsPanel158({quote,candle,item,clear}){
 const h=A.createElement;
 const data=candle||quote;
 const field=(name,key,color="")=>{
   const n=data?.[key],volume=key==="volume";
   const value=Number.isFinite(n)&&(volume?!data.noVolume158&&n>=0:n>0)?re(n,volume?"KRW":item.currency):"—";
   return h("div",{key,"data-stat":key},h("span",null,name),h("b",{className:color},value));
 };
 return h("div",{className:"readout158","data-kind":candle?"bar":"session"},
   candle&&h("div",{className:"selection158"},h("span",null,"선택한 봉 · "+Gu(candle.time)),
    h("button",{type:"button",onClick:clear,"aria-label":"선택 해제하고 현재 시세 보기"},"현재로")),
   h("div",{className:"quote-stats",role:"group","aria-label":candle?"선택한 봉의 시세":"거래일 시세"},
    field("시가","open"),field("고가","high","up"),field("저가","low","down"),field("거래량","volume")));
}
