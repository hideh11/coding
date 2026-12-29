function nav149({size=19}){
 const h=A.createElement;
 return h("svg",{width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.65,strokeLinecap:"round","aria-hidden":true},
   h("path",{d:"M3 15h18M5 11V7h3v4M11 11V3h3v8M17 18v3h3v-3"}));
}
function fmt149(n,d=2){
 return Number.isFinite(n)?n.toLocaleString("ko-KR",{maximumFractionDigits:d}):"—";
}
function compact149(n){
 if(!Number.isFinite(n))return "—";
 const m=Math.abs(n),v=m>=1e9?[1e9,"B"]:m>=1e6?[1e6,"M"]:m>=1e3?[1e3,"K"]:[1,""];
 return (n>0?"+":"")+fmt149(n/v[0],2)+v[1];
}
function sideClass149(n){return n>0?"hot149":n<0?"cool149":"";}
function Import149({asset,expiry,items,apply,manual}){
 const h=A.createElement, [text,entry]=A.useState(""), [status,report]=A.useState(""),[busy,lock]=A.useState(false);
 const keyRef=A.useRef(null),mounted=A.useRef(true);
 A.useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[]);
 const use=(data,source)=>{
   if(!mounted.current)return;
   apply({data,source,at:Date.now()});
   entry(""); report(fmt149(data.size,0)+"개 옵션에 반영했습니다.");
 };
 async function request(){
   const key=keyRef.current.value.trim();
   keyRef.current.value="";
   lock(true);report("조회 중…");
   try{use(await providerRequest149(key,asset.root,expiry,items),"Barchart")}
   catch(e){if(mounted.current)report(e.message)}
   finally{if(mounted.current)lock(false)}
 }
 return h("details",{className:"import149"},
   h("summary",null,"미결제약정 가져오기"),
   h("div",null,
     h("b",null,asset.root+" · "+expiry.replaceAll("-",".")),
     asset.kind==="future"&&h("div",{className:"access149"},
       h("p",null,"Barchart OnDemand 구독 키로 선택한 만기를 한 번 조회합니다. 키는 저장하지 않습니다."),
       h("div",{className:"line149"},h("input",{ref:keyRef,type:"password",autoComplete:"off",spellCheck:false,placeholder:"Barchart API 키","aria-label":"Barchart API 키"}),
         h("button",{type:"button",disabled:busy,onClick:request},"조회"))),
     h("p",null,"행사가, 콜 미결제약정, 풋 미결제약정 순으로 붙여넣으세요. 탭이나 쉼표로 구분합니다. 입력 자료는 앱 실행 중 최대 24시간 유지됩니다."),
     h("textarea",{value:text,onChange:e=>entry(e.target.value),rows:3,autoComplete:"off","aria-label":"미결제약정 표",placeholder:"행사가,콜,풋",spellCheck:false}),
     h("div",{className:"line149"},
       h("button",{type:"button",disabled:busy||!text.trim(),onClick:()=>{try{use(booksFromText149(text,items),"입력 표")}catch(e){report(e.message)}}},"표 적용"),
       manual&&h("button",{type:"button",disabled:busy,onClick:()=>{apply(null);report("");entry("")}},"자료 지우기")),
     h("small",{role:"status"},status)));
}
function Desk149({asset,indices,accounts,read,refresh,loaded,save}){
 const h=A.createElement, state=A.useState,root=asset.root,future=asset.kind==="future";
 const account=accounts.find(a=>a.broker==="kis"&&a.productCode==="08"&&a.environment==="real");
 const [now,setClock]=state(()=>Date.now()),[universe,setUniverse]=state(null),[issue,fail]=state(""),
   [stock,setStock]=state(null),[oi,setOI]=state(null),[pick,choose]=state(""),[mark,select]=state(null),
   [center,move]=state(null),[input,enter]=state(""),[quotes,setQuotes]=state(new Map()),
   [chosenMetric,setMetric]=state(null),[pending,loading]=state(false);
 const clockDay=local141("America/Chicago",now).slice(0,10);
 const near=future?front148(root,now).symbol:null;
 A.useEffect(()=>{
   const tick=()=>{if(!document.hidden)setClock(Date.now())};
   const timer=window.setInterval(tick,30000);
   document.addEventListener("visibilitychange",tick);
   return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",tick)};
 },[]);
 A.useEffect(()=>{
   let alive=true;
   const active=()=>alive;
   fail("");
   chain149(root,active,Date.now(),future).then(async rows=>{
     if(!alive)return;
     if(!rows.length)throw Error();
     setUniverse(rows);
     if(!future){
       const next=await equityBooks149(root,rows,active);
       if(alive)setOI(next);
     }
   }).catch(()=>{if(alive){fail("옵션 목록을 불러오지 못했습니다. 새로고침해 주세요.");setUniverse([])}});
   return ()=>{alive=false};
 },[root,refresh,clockDay,near,future?0:Math.floor(now/300000)]);
 A.useEffect(()=>{
   if(future||document.hidden)return;
   let alive=true;
   equityMarket149(root).then(x=>{if(alive)setStock(x)}).catch(()=>{if(alive)setStock(null)});
   return ()=>{alive=false};
 },[root,refresh,now]);
 const source=future?indices[root]:stock;
 const market=future?{price:source?.contract?.symbol===near&&source?.ms>now-4*day142?source.price:null,
   ms:source?.ms,vol:source?.vol,rate:source?.rate,future:true}:stock;
 const t=Math.max(now,Date.now());
 const dates=A.useMemo(()=>{
   const groups=new Map();
   for(const row of universe||[]){
     if(row.expiryMs<=t||future&&row.underlyingSymbol!==near)continue;
     if(!groups.has(row.expiry))groups.set(row.expiry,[]);
     groups.get(row.expiry).push(row);
   }
   return groups;
 },[universe,near,now,refresh]);
 const expiry=dates.has(pick)?pick:dates.keys().next().value;
 const items=dates.get(expiry)||[];
 const id=root+"|"+(near||"")+"|"+expiry;
 const manual=loaded.get(id)?.at>t-day142?loaded.get(id):null;
 const books=manual?.data||oi||new Map();
 const metric=chosenMetric??(books.size?"oi":"theory");
 const result=slice149(items,market,books,quotes,t),rows=result.rows;
 const closest=target=>rows.reduce((best,r,i)=>Math.abs(r.strike-target)<Math.abs(rows[best].strike-target)?i:best,0);
 const atm=market?.price?closest(market.price):closest(items.find(i=>i.atm)?.strike??rows[Math.floor(rows.length/2)]?.strike);
 const idx=mark==null?atm:closest(mark),row=rows[idx];
 const page=9,start=Math.max(0,Math.min(rows.length-page,(center==null?atm:closest(center))-4));
 const visible=rows.slice(start,start+page);
 const activeStrike=row?.strike;
 A.useEffect(()=>{
   let open=true;
   const active=()=>open&&!document.hidden;
   setQuotes(new Map());
   if(!account||!activeStrike||!active()){loading(false);return ()=>{open=false}}
   const pair=items.filter(x=>x.strike===activeStrike);
   loading(true);
   (async()=>{
     const values=new Map();
     for(const item of pair){
       if(!active())break;
       const quote=await quote149(item,account,read,active);
       if(quote)values.set(item.symbol,quote);
     }
     if(open)setQuotes(values);
   })().catch(()=>{}).finally(()=>{if(open)loading(false)});
   return ()=>{open=false};
 },[account,id,activeStrike,refresh,now]);
 const pct=n=>Number.isFinite(n)?fmt149(n*100,2)+"%":"—";
 const stat=(name,v,detail="",cls="")=>h("div",null,h("span",null,name),h("strong",{className:cls},v),h("small",null,detail));
 const go=i=>{const value=rows[Math.max(0,Math.min(i,rows.length-1))]?.strike;if(value){move(value);select(value)}};
 const reset=()=>{move(null);select(null);enter("")};
 const missing=manual?manual.source:future?"":oi?.size?"OCC":oi?"미제공":"조회 중…";
 const firstBook=oi?.values().next().value;
 const at=manual?.at??(firstBook?Date.parse(firstBook.asOf):0);
 const amount=fmt149;
 const pairMetric=(name,fn)=>h("div",{className:"trio149",key:name},
   h("strong",null,row.call?fn(row.call):"—"),h("span",null,name),h("strong",null,row.put?fn(row.put):"—"));
 const max=Math.max(1,...visible.map(r=>Math.abs(r.gex??0)));
 const oiMax=Math.max(1,...visible.flatMap(r=>[r.call?.oi??0,r.put?.oi??0]));
 return h(A.Fragment,null,
   h("section",{className:"panel quote149"},
     h("div",{className:"spread149"},h("div",null,h("h3",null,asset.name),h("small",null,near||root)),
       h("div",{className:"amt149"},h("strong",null,number148(market?.price)),h("small",null,market?.price?stamp148(market.ms)+" ET":"시세 대기"))),
     dates.size>0&&h("label",{className:"expiry149"},"옵션 만기",h("select",{"aria-label":"만기",value:expiry,onChange:e=>{choose(e.target.value);reset()}},
       [...dates].map(([key,list])=>h("option",{key,value:key},key.replaceAll("-",".")+"  ·  "+list.length+"개")))),
     issue?h("p",{role:"alert"},issue):!dates.size&&h("p",{role:"status"},universe?"현재 선택 가능한 만기가 없습니다.":"옵션 목록 조회 중…")),
   row&&h(A.Fragment,null,
     h("section",{className:"panel totals149"},
       h("div",{className:"spread149"},h("h3",null,"만기별 현황"),h("small",null,(missing||"OI 미연결")+(at?" · "+stamp148(at)+" ET"+(manual?.source==="입력 표"?" 입력":" 조회"):""))),
       h("div",{className:"stats149"},
         stat("콜 미결제약정",amount(result.call),"계약 · "+result.cc+"/"+rows.length+"개 행사가"),
         stat("풋 미결제약정",amount(result.put),"계약 · "+result.pc+"/"+rows.length+"개 행사가"),
         stat("넷감마 추정",compact149(result.net),"콜 − 풋 · 승수 반영",sideClass149(result.net)),
         stat("순 감마 노출",compact149(result.gex),"USD · 1% 변동",sideClass149(result.gex))),
       h("div",{className:"spread149 foot149"},h("span",null,"콜·풋 동시 집계 "+result.covered+" / "+rows.length),
         h("span",null,"풋/콜 비율 "+(result.call>0&&result.put!=null&&result.cc===rows.length&&result.pc===rows.length?fmt149(result.put/result.call,3):"—"))),
       h(Import149,{asset,expiry,items,manual,apply:value=>{save(id,value);setMetric(null)},key:id})),
     h("section",{className:"panel detail149"},
       h("div",{className:"spread149"},h("h3",null,"행사가 "+amount(row.strike)),h("small",null,pending?"시세 조회 중…":"연 변동성 "+pct(market?.vol))),
       h("div",{className:"trio149 title149"},h("b",{className:"hot149"},"콜"),h("span",null,idx===atm?"등가격 부근":""),h("b",{className:"cool149"},"풋")),
       pairMetric("이론가",r=>number148(r.theory)),
       pairMetric("감마",r=>amount(r.gamma,6)),
       pairMetric("미결제약정",r=>amount(r.oi)),
       account&&pairMetric("거래량",r=>amount(r.volume)),
       account&&pairMetric("매수호가",r=>number148(r.bid)),
       account&&pairMetric("매도호가",r=>number148(r.ask)),
       account&&pairMetric("내재변동성",r=>pct(r.iv))),
     h("section",{className:"panel matrix149"},
       h("div",{className:"spread149"},h("h3",null,"행사가별 분포"),
         h("div",{className:"modes149"},[["oi","약정"],["gex","노출"],["theory","이론가"]].map(([v,label])=>h("button",{key:v,type:"button","aria-pressed":metric===v,onClick:()=>setMetric(v)},label)))),
       h("form",{className:"line149",onSubmit:e=>{e.preventDefault();if(+input>0){go(closest(+input));enter("")}}},
         h("input",{inputMode:"decimal","aria-label":"행사가 찾기",placeholder:"행사가 찾기",value:input,onChange:e=>enter(e.target.value.replaceAll(",",""))}),
         h("button",{type:"submit",disabled:!(+input>0)},"이동"),h("button",{type:"button",onClick:reset},"등가격")),
       h("div",{className:"strikes149"},
         h("div",{className:"trio149 head149"},h("span",null,metric==="gex"?"− USD":"콜"),h("span",null,"행사가"),h("span",null,metric==="gex"?"+ USD":"풋")),
         visible.map(p=>{
           const leg=(r,sign)=>{
             const net=metric==="gex",x=net?p.gex:r?.oi;
             const width=metric==="theory"||!Number.isFinite(x)||net&&sign*x<0?0:100*Math.abs(x)/(net?max:oiMax);
             const value=net?(x==null?"—":sign*x>0||x===0&&sign===1?compact149(x):""):metric==="oi"?amount(x):number148(r?.theory);
             return h("span",{className:net?sideClass149(x):""},h("i",{style:{width:width+"%"}}),h("b",null,value));
           };
           return h("button",{key:p.strike,type:"button",className:"trio149","aria-pressed":p.strike===row.strike,onClick:()=>select(p.strike)},
             leg(p.call,-1),h("span",{className:p===rows[atm]?"atm149":""},amount(p.strike)),leg(p.put,1));
         })),
       h("div",{className:"spread149 pages149"},h("button",{type:"button",disabled:start===0,onClick:()=>go(Math.max(0,start-page)+4)},"이전"),
         h("span",null,(start+1)+"~"+(start+visible.length)+" / "+rows.length),
         h("button",{type:"button",disabled:start+page>=rows.length,onClick:()=>go(Math.min(rows.length-1,start+page+4))},"다음")),
       h("small",null,metric==="gex"?"기초자산 1% 변동 기준 · 콜(+) 풋(−)":metric==="oi"?"미결제약정 · 계약 수":"옵션 1단위당 가격"))));
}
function Analytics149({loaded,store,indices,accounts,read,refresh}){
 const h=A.createElement,[selected,pick]=A.useState(roots149[0]),[query,edit]=A.useState(""),[list,show]=A.useState(null),
   [browse,browsing]=A.useState(false);
 const choose=x=>{pick(x);edit("");browsing(false);show(null)};
 A.useEffect(()=>{
   if(!browse)return;
   let current=true;show(null);
   const id=setTimeout(()=>search149(query,()=>current).then(rows=>{if(current)show(rows)}).catch(()=>{if(current)show([])}),240);
   return ()=>{current=false;clearTimeout(id)};
 },[query,browse,refresh]);
 const save=(id,value)=>store(prev=>{
   const next=new Map([...prev].filter(([k,v])=>k!==id&&v.at>Date.now()-day142));
   if(next.size>=24)next.delete(next.keys().next().value);
   if(value)next.set(id,value);
   return next;
 });
 return h("div",{className:"info149"},
   h("section",{className:"panel picker149"},
     h("div",{className:"line149"},
       h("input",{type:"search",value:query,placeholder:"기초자산명 또는 티커 검색","aria-label":"기초자산 검색",onFocus:()=>browsing(true),onChange:e=>{edit(e.target.value);browsing(true)}}),
       h("button",{type:"button",onClick:()=>{if(browse){browsing(false);edit("")}else browsing(true)}},browse?"닫기":"목록")),
     h("div",{className:"short149"},roots149.map(a=>h("button",{key:a.root,type:"button","aria-pressed":selected.root===a.root,onClick:()=>choose(a)},a.name))),
     browse&&h("div",{className:"hits149"},!list?"조회 중…":!list.length?"검색 결과가 없습니다.":list.map(x=>
       h("button",{type:"button",key:x.root,onClick:()=>choose(x)},h("b",null,x.root),h("span",null,x.name))))),
   h(Desk149,{asset:selected,indices,accounts,read,refresh,loaded,save,key:selected.root}));
}
