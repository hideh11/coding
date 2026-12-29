// Time and OI records stay keyed to New York observation dates.
function groupBooks152(items,books){
 const pairs=new Map();
 for(const item of items){
   const position=books.get(item.symbol);
   if(!countOI152(position?.oi))continue;
   if(!pairs.has(item.strike))pairs.set(item.strike,{strike:item.strike});
   pairs.get(item.strike)[item.side]={oi:position.oi};
 }
 return Array.from(pairs.values());
}
function Study152({root,expiry,chain,market,items,groups,now,account,read}){
 const h=A.createElement,[strike,pick]=A.useState(null),[range,setRange]=A.useState(5);
 const [revision,setRevision]=A.useState(0),[history,update]=A.useState([]);
 const chart=A.useRef(null);
 const snapshot=A.useMemo(()=>slice149(items,market,chain.books,new Map(),now),[items,market,chain,now]);
 const price=market?.price,rows=snapshot.rows;
 const levels=A.useMemo(()=>signals152(rows,price,range),[snapshot,price,range]);
 const selected=strike!=null&&rows.some(x=>x.strike===strike)?strike:validSpot152(price)?
   rows.reduce((x,y)=>Math.abs(x.strike-price)<=Math.abs(y.strike-price)?x:y).strike:rows[Math.floor(rows.length/2)]?.strike;
 const stamp=local141("America/New_York",chain.at),day=stamp.slice(0,10);
 const ref=previousDay152(day),close=market?.closes152?.get(ref)??null;
 const session=sessionDate152(day);
 A.useEffect(()=>{
   let active=true;
   (async()=>{
     const record=date=>saveHistory152({root,expiry:date,day,close,replaceChain:true,
       rows:groupBooks152(groups.get(date),chain.books)});
     const snaps=session?await record(expiry):await readHistory152(root,expiry);
     if(!active)return;
     update(snaps);
     if(!session)return;
     // Retain nearby later expiries so the automatic roll to the next
     // expiration can compare the very same contracts the following day.
     for(const date of [...groups.keys()].slice(0,8)){
       if(!active)break;
       if(date!==expiry)await record(date);
     }
   })().catch(()=>{});
   return ()=>{active=false};
 },[root,expiry,chain,close,day]);
 const jump=k=>{
   pick(k);setRevision(n=>n+1);
   chart.current?.scrollIntoView?.({block:"start",behavior:"smooth"});
 };
 return h(A.Fragment,null,
   h("div",{ref:chart,className:"chartWrap152"},h(Walls151,{rows,price,selected,onPick:pick,levels,jumpRevision:revision}),
     h("small",{className:"src152"},"OCC "+stamp.replace("T"," ")+" ET 조회 · 전 거래일 정산 기준"),
     !session&&h("small",{className:"src152"},"휴장일에는 새 관측값을 저장하지 않습니다."),
     snapshot.gex===null&&h("p",null,"기초자산 시세, 변동성 또는 양쪽 OI를 확인할 수 없어 GEX는 대기 중입니다.")),
   h(Levels152,{levels,range,onRange:setRange,price,onJump:jump,snapshot}),
   h(Trend152,{history,strike:selected}),
   h(Flow152,{history,strike:selected,account,read,root,expiry,onJump:jump}));
}
function Desk152({asset,refresh,account,read}){
 const h=A.createElement,root=asset.root;
 const [now,tick]=A.useState(()=>Date.now()),[chain,setChain]=A.useState(null),
   [stock,setStock]=A.useState(null),[pick,choose]=A.useState(""),[retry,again]=A.useState(0);
 const period=Math.floor(now/300000);
 const observed=A.useRef(refresh);
 A.useEffect(()=>{
   const time=()=>{if(!document.hidden)tick(Date.now())};
   const timer=window.setInterval(time,30000);
   document.addEventListener("visibilitychange",time);
   return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",time)};
 },[]);
 A.useEffect(()=>{
   let alive=true;
   const force=retry>0||observed.current!==refresh;
   observed.current=refresh;
   occChain151(root,()=>alive,force).then(value=>{if(alive)setChain(value)}).catch(()=>{if(alive)setChain({error:true,rows:[]})});
   return ()=>{alive=false};
 },[root,period,refresh,retry]);
 A.useEffect(()=>{
   if(document.hidden)return;
   let live=true;
   equityMarket149(root).then(x=>{if(live)setStock(x)}).catch(()=>{if(live)setStock(null)});
   return ()=>{live=false};
 },[root,now,refresh,retry]);
 const groups=A.useMemo(()=>{
   const dates=new Map();
   for(const item of chain?.rows||[]){
     if(item.expiryMs<=now)continue;
     if(!dates.has(item.expiry))dates.set(item.expiry,[]);
     dates.get(item.expiry).push(item);
   }
   return dates;
 },[chain,now]);
 const expiry=groups.has(pick)?pick:groups.keys().next().value;
 const reload=()=>{setChain(null);again(x=>x+1);tick(Date.now())};
 return h(A.Fragment,null,
   h("section",{className:"panel filter151"},
     h("div",{className:"spread149"},h("h3",null,root+(asset.name!==root?" · "+asset.name:"")),
       expiry&&h("select",{value:expiry,"aria-label":"만기",onChange:e=>choose(e.target.value)},
         [...groups.keys()].map(k=>h("option",{key:k,value:k},k.replaceAll("-",".")+" 만기")))),
     !chain?h("p",{role:"status"},"옵션 체인 조회 중…"):!expiry?h("div",{className:"spread149"},
       h("p",{role:"alert"},chain.error?"OCC에서 "+root+" 옵션 자료를 받지 못했습니다.":"선택할 수 있는 만기가 없습니다."),
       h("button",{type:"button",onClick:reload},"다시 시도")):null,
     h(Help152)),
   expiry&&h(Study152,{key:root+expiry,root,expiry,chain,market:stock,items:groups.get(expiry),groups,now,account,read}));
}
function Analytics149({accounts,read,refresh}){
 const h=A.createElement,[selected,pick]=A.useState(shortcuts151[0]),[query,edit]=A.useState(""),
   [list,show]=A.useState(null),[browse,browsing]=A.useState(false);
 const choose=x=>{pick(x);edit("");browsing(false);show(null)};
 A.useEffect(()=>{
   if(!browse)return;
   let live=true;show(null);
   const timer=setTimeout(async()=>{
     const stock=await search149(query,()=>live).catch(()=>[]);
     if(!live)return;
     const rows=stock.filter(r=>r.kind==="stock"&&!["NQ","ES"].includes(r.root));
     const root=cleanRoot149(query);
     if(root&&!rows.some(r=>r.root===root)&&!["NQ","ES"].includes(root))
       rows.push({root,name:root,kind:"stock",direct:true});
     show(rows);
   },200);
   return ()=>{live=false;clearTimeout(timer)};
 },[query,browse,refresh]);
 return h("div",{className:"info149"},
   h("section",{className:"panel picker149"},
     h("div",{className:"line149"},
       h("input",{type:"search",value:query,placeholder:"주식·ETF 종목명 또는 티커","aria-label":"기초자산 검색",
         onFocus:()=>browsing(true),onChange:e=>{edit(e.target.value);browsing(true)}}),
       h("button",{type:"button",onClick:()=>{browsing(!browse);edit("")}},browse?"닫기":"목록")),
     h("div",{className:"short149"},shortcuts151.map(a=>h("button",{key:a.root,type:"button",
       "aria-pressed":selected.root===a.root,onClick:()=>choose(a)},a.root))),
     browse&&h("div",{className:"hits149"},!list?"조회 중…":!list.length?"검색 결과가 없습니다.":list.map(x=>
       h("button",{type:"button",key:x.root,onClick:()=>choose(x)},h("b",null,x.root),h("span",null,x.direct?"OCC에서 조회":x.name))))),
   h(Desk152,{asset:selected,refresh,account:accounts?.find(volumeAccess152),read,key:selected.root}));
}
