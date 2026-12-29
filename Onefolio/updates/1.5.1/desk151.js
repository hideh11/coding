// The OCC feed is already a two-sided chain. These keys are local to the
// chart. An OCC row is never a KIS order instrument or a futures proxy.
const shortcuts151=[
 {root:"SPY",name:"S&P 500 ETF",kind:"stock"},
 {root:"QQQ",name:"나스닥 100 ETF",kind:"stock"},...roots149];
async function occChain151(root,active,force=false){
 const ticker=cleanRoot149(root).replace(".","");
 if(!ticker||ticker==="ES"||ticker==="NQ"||!active())return null;
 const url="https://marketdata.theocc.com/series-search?symbol="+ticker+"&symbolType=O&exchange=ALL&submit=Go";
 const text=await publicText145(url,force);
 if(!active())return null;
 const map=parseOcc149(ticker,text),rows=[],books=new Map(),dates=new Map();
 if(!map.size){publicCache145.delete(url);throw Error("OCC")}
 for(const [key,oi] of map){
   const [expiry,k,side]=key.split("|"),strike=Number(k)/1000;
   if(!Number.isSafeInteger(oi)||oi<0||!(strike>0))continue;
   if(!dates.has(expiry)){
     const day=Date.parse(expiry+"T00:00:00Z");
     if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==expiry)continue;
     const close=closeMinutes142(day);
     if(close<=720)continue;
     dates.set(expiry,chicago142(day+(close===735?720:900)*60000));
   }
   const expiryMs=dates.get(expiry);
   if(expiryMs<=Date.now())continue;
   const symbol="OCC|"+ticker+"|"+key;
   rows.push({symbol,root,kind:"stock",strike,expiry,expiryMs,side,multiplier:100});
   books.set(symbol,{oi});
 }
 rows.sort((a,b)=>a.expiryMs-b.expiryMs||a.strike-b.strike);
 return {rows,books,at:publicCache145.get(url)?.at??Date.now()};
}
function DataLink151({root,expiry,items,save,available}){
 const h=A.createElement,[open,toggle]=A.useState(false),[busy,setBusy]=A.useState(false),
   [error,report]=A.useState(""),field=A.useRef(null),live=A.useRef(false);
 A.useEffect(()=>{live.current=true;return ()=>{live.current=false}},[]);
 async function request(e){
   e.preventDefault();
   const key=field.current.value.trim();
   field.current.value="";setBusy(true);report("");
   try{
     const data=await providerRequest149(key,root,expiry,items);
     if(live.current){save({data,at:Date.now()});toggle(false)}
   }catch(e){if(live.current)report(e.message)}
   finally{if(live.current)setBusy(false)}
 }
 return h("div",{className:"link151"},
   h("div",{className:"spread149"},
     h("small",null,available?"Barchart · "+stamp148(available.at)+" ET 조회":root+" 옵션 OI · Barchart OnDemand"),
     h("button",{type:"button",disabled:busy,onClick:()=>toggle(!open)},open?"닫기":"데이터 연결")),
   open&&h("form",{className:"line149",onSubmit:request},
     h("input",{type:"password",autoComplete:"off",spellCheck:false,placeholder:"Barchart API 키","aria-label":"Barchart API 키",ref:field}),
     h("button",{disabled:busy,type:"submit"},busy?"조회 중…":"조회")),
   error&&open&&h("p",{role:"alert"},error));
}
function Desk151({asset,indices,refresh,loaded,save}){
 const h=A.createElement,root=asset.root,future=asset.kind==="future";
 const [now,tick]=A.useState(()=>Date.now()),[chain,setChain]=A.useState(null),
   [stock,setStock]=A.useState(null),[pick,choose]=A.useState(""),[retry,again]=A.useState(0);
 const near=future?front148(root,now).symbol:null,period=Math.floor(now/300000);
 A.useEffect(()=>{
   const time=()=>{if(!document.hidden)tick(Date.now())};
   const timer=window.setInterval(time,30000);
   document.addEventListener("visibilitychange",time);
   return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",time)};
 },[]);
 A.useEffect(()=>{
   let alive=true;
   const active=()=>alive;
   (async()=>{
     const value=future?{rows:await chain149(root,active,Date.now(),true)}:await occChain151(root,active,!!retry);
     if(alive)setChain(value);
   })().catch(()=>{if(alive)setChain({error:true,rows:[]})});
   return ()=>{alive=false};
 },[root,period,near,refresh,retry]);
 A.useEffect(()=>{
   if(future||document.hidden)return;
   let live=true;
   equityMarket149(root).then(x=>{if(live)setStock(x)}).catch(()=>{if(live)setStock(null)});
   return ()=>{live=false};
 },[root,now,refresh,retry]);
 const quote=future?indices[root]:stock;
 const market=future?{price:quote?.contract?.symbol===near&&quote?.ms>now-day142*4?quote.price:null,
   ms:quote?.ms,vol:quote?.vol,rate:quote?.rate,future:true}:stock;
 const groups=A.useMemo(()=>{
   const dates=new Map();
   for(const item of chain?.rows||[]){
     if(item.expiryMs<=now||future&&item.underlyingSymbol!==near)continue;
     if(!dates.has(item.expiry))dates.set(item.expiry,[]);
     dates.get(item.expiry).push(item);
   }
   return dates;
 },[chain,now,near]);
 const expiry=groups.has(pick)?pick:groups.keys().next().value,items=groups.get(expiry)||[];
 const id=[root,near,expiry].join("|");
 const record=loaded.get(id)?.at>now-day142?loaded.get(id):null;
 const books=future?record?.data:chain?.books;
 const snapshot=books&&items.length?slice149(items,market,books,new Map(),now):null;
 const reload=()=>{setChain(null);again(x=>x+1);tick(Date.now())};
 const missing=chain?.error?(future?"한투 해외 옵션 목록을 받지 못했습니다.":"OCC에서 "+root+" 옵션 자료를 받지 못했습니다."):
   !expiry?"선택할 수 있는 만기가 없습니다.":null;
 return h(A.Fragment,null,
   h("section",{className:"panel filter151"},
     h("div",{className:"spread149"},
       h("h3",null,root+(asset.name!==root?" · "+asset.name:"")),
       expiry&&h("select",{value:expiry,"aria-label":"만기",onChange:e=>choose(e.target.value)},
         [...groups.keys()].map(k=>h("option",{key:k,value:k},k.replaceAll("-",".")+" 만기")))),
     !chain?h("p",{role:"status"},"옵션 체인 조회 중…"):
       missing?h("div",{className:"spread149"},h("p",{role:"alert"},missing),h("button",{type:"button",onClick:reload},"다시 시도")):
       future?h(DataLink151,{key:id,root,expiry,items,available:record,save:value=>save(id,value)}):
       h("small",null,"OCC · 전 거래일 정산 기준"),
     snapshot&&snapshot.gex==null&&h("p",{role:"status"},"GEX에 필요한 기초자산 시세·변동성 또는 양쪽 약정이 부족합니다.")),
   snapshot&&h(Walls151,{key:id,rows:snapshot.rows,price:market?.price}));
}
function Analytics149({loaded,store,indices,refresh}){
 const h=A.createElement,[selected,pick]=A.useState(shortcuts151[0]),[query,edit]=A.useState(""),
   [list,show]=A.useState(null),[browse,browsing]=A.useState(false);
 const choose=x=>{pick(x);edit("");browsing(false);show(null)};
 A.useEffect(()=>{
   if(!browse)return;
   let live=true;show(null);
   const timer=setTimeout(async()=>{
     const rows=await search149(query,()=>live).catch(()=>[]);
     if(!live)return;
     const root=cleanRoot149(query);
     if(root&&!rows.some(r=>r.root===root)&&!["NQ","ES"].includes(root))
       rows.push({root,name:root,kind:"stock",direct:true});
     show(rows);
   },200);
   return ()=>{live=false;clearTimeout(timer)};
 },[query,browse,refresh]);
 const save=(id,value)=>store(prev=>{
   const next=new Map([...prev].filter(([k,v])=>k!==id&&v.at>Date.now()-day142));
   if(next.size>=24)next.delete(next.keys().next().value);
   next.set(id,value);
   return next;
 });
 return h("div",{className:"info149"},
   h("section",{className:"panel picker149"},
     h("div",{className:"line149"},
       h("input",{type:"search",value:query,placeholder:"종목명 또는 티커","aria-label":"기초자산 검색",
         onFocus:()=>browsing(true),onChange:e=>{edit(e.target.value);browsing(true)}}),
       h("button",{type:"button",onClick:()=>{browsing(!browse);edit("")}},browse?"닫기":"목록")),
     h("div",{className:"short149"},shortcuts151.map(a=>h("button",{key:a.root,type:"button",
       "aria-pressed":selected.root===a.root,onClick:()=>choose(a)},a.root))),
     browse&&h("div",{className:"hits149"},!list?"조회 중…":!list.length?"검색 결과가 없습니다.":list.map(x=>
       h("button",{type:"button",key:x.root,onClick:()=>choose(x)},h("b",null,x.root),h("span",null,x.direct?"OCC에서 조회":x.name))))),
   h(Desk151,{asset:selected,indices,refresh,loaded,save,key:selected.root}));
}
