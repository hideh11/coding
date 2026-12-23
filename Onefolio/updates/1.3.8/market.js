function Calendar138({size=19}){
 const h=A.createElement;
 return h("svg",{width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round","aria-hidden":true},
 h("rect",{x:3,y:5,width:18,height:16,rx:3}),h("path",{d:"M7 3v4m10-4v4M3 10h18M7 14h4m-4 3h7"}))
}
function calendarData138(){return /*CAL138*/}
function parseNews138(res){
 const raw=res?.outblock1??res?.output;
 if(!Array.isArray(raw))throw Error("뉴스 목록 조회 실패");
 const clean=x=>typeof x==="string"||typeof x==="number"?String(x).trim():"";
 const seen=new Set(),list=[];
 for(const row of raw){
  if(!row||typeof row!=="object")continue;
  const title=clean(row.title??row.news_titl??row.TITLE).slice(0,320);
  if(!title||seen.has(title))continue;
  const d=clean(row.data_dt??row.DATA_DT),t=clean(row.data_tm??row.DATA_TM);
  const stamp=/^\d{8}$/.test(d)?d.slice(4,6)+"."+d.slice(6)+(/^\d{4,6}$/.test(t)?" "+t.slice(0,2)+":"+t.slice(2,4):""):"";
  list.push({title,stamp,source:clean(row.source??row.SOURCE).slice(0,60),symbol:clean(row.symb??row.SYMB).slice(0,25),name:clean(row.symb_name).slice(0,60)});
  seen.add(title);
  if(list.length>=100)break
 }
 if(raw.length&&!list.length)throw Error("뉴스 제목 누락");
 return list
}
function kst138(ms){return new Date(ms+32400000).toISOString().slice(0,16)}
function searchLink138(query){
 return "https://news.google.com/search?q="+encodeURIComponent(((query.trim()||"미국 증시")+" when:1d").replace(/[\uD800-\uDFFF]/gu,""))+"&hl=ko&gl=KR&ceid=KR:ko"
}
function Market138({read,account,watch=[]}){
 const h=A.createElement, state=A.useState, [tab,tabTo]=state(0),[kind,filter]=state("all"),[past,setPast]=state(false),
 [term,setTerm]=state(""),[query,setQuery]=state(""),[limit,more]=state(12),[chosen,choose]=state(""),[pinned,only]=state(false),
 [clock,tick]=state(Date.now),[refresh,bump]=state(0),[feed,receive]=state(null);
 const key="onefolio.releaseStars.v1";
 const [stars,star]=state(()=>{try{const items=JSON.parse(localStorage.getItem(key));if(Array.isArray(items))return items.filter(x=>typeof x==="string")}catch{}return []});
 const events=A.useMemo(calendarData138,[]);
 const [saveErr,failed]=state(false);
 function toggle(id){
   const list=stars.includes(id)?stars.filter(x=>x!==id):[...stars,id];
   star(list);try{localStorage.setItem(key,JSON.stringify(list));failed(false)}catch{failed(true)}
 }
 A.useEffect(()=>{
   const update=()=>tick(Date.now()),id=window.setInterval(update,15000);
   document.addEventListener("visibilitychange",update);
   return ()=>{window.clearInterval(id);document.removeEventListener("visibilitychange",update)}
 },[]);
 const accountId=account?.id;
 A.useEffect(()=>{
   if(!tab||!accountId)return;
   let active=true;
   receive(null);
   read("news138",{},account).then(list=>{
     if(active)receive({accountId,list,at:kst138(Date.now()).slice(11)})
   }).catch(()=>{if(active)receive({accountId,error:true,list:[]})});
   return ()=>{active=false}
 },[tab,accountId,refresh]);
 const link=(url,text,cls="link138")=>h("a",{href:url,rel:"noopener noreferrer",className:cls},text," ↗");
 const btn=(label,pressed,action,cls="")=>h("button",{type:"button",className:cls,"aria-pressed":pressed,onClick:action},label);
 const textBox=(value,update,hint)=>h("div",{className:"search138"},h(Pt,{size:17}),
 h("input",{type:"text","aria-label":hint,placeholder:hint,value,maxLength:80,enterKeyHint:"search",onChange:e=>{update(e.target.value);more(12)}}),
 value&&h("button",{type:"button","aria-label":"검색 지우기",onClick:()=>update("")},"×"));
 function goNews(text){setQuery(text);tabTo(1);window.scrollTo?.(0,0)}
 const today=kst138(clock).slice(0,10);
 const words=(value,q)=>q.toLowerCase().trim().split(/\s+/).every(part=>value.toLowerCase().includes(part));
 const uid=r=>r[0]+r[1]+r[3].split(" · ")[0];
 const category={economic:"경제지표",fed:"연준",earn:"기업 실적"};
 const filtered=events.filter(r=>(past?r[6]<=clock:r[6]>clock)&&(kind==="all"||kind===r[0])&&(!pinned||stars.includes(uid(r)))&&words(r[3]+" "+category[r[0]]+" "+r[1]+" "+(r[2]?kst138(r[5]).slice(0,10):""),term));
 if(past)filtered.reverse();
 const shown=filtered.slice(0,limit);
 function block(row,i){
   const [group,et,time,title,url,start]=row,id=uid(row),selected=stars.includes(id),open=chosen===id,
   date=time?kst138(start).slice(0,10):et,parts=title.split(" · "),
   prev=shown[i-1],grouped=prev&&(prev[2]?kst138(prev[5]).slice(0,10):prev[1])===date&&!!prev[2]===!!time,
   days=(Date.parse(date)-Date.parse(today))/86400000,
   dayName="일월화수목금토"[new Date(date).getUTCDay()],
   mins=Math.ceil((start-clock)/60000),
   left=mins>0&&mins<=1440?(mins>=60?Math.floor(mins/60)+"시간 ":"")+(mins%60?mins%60+"분 ":"")+"후":"",
   label=date.slice(0,4)===today.slice(0,4)?"":date.slice(0,4)+"년 ",
   keyword=group==="earn"?title.split(" ")[0]+" 실적":group==="fed"?"FOMC":("미국 "+(title.match(/[A-Z]{3,}/)?.[0]||parts[0])),
   origin=group==="earn"?"기업 IR":group==="fed"?"연준":url.includes("bls.gov")?"BLS":"BEA";
   return h("div",{key:id},!grouped&&h("div",{className:"date138"},
     time&&[0,1].includes(days)&&h("b",null,days?"내일":"오늘"),
     label+Number(date.slice(5,7))+"월 "+Number(date.slice(8))+"일 ("+dayName+")"+(time?"":" · 미국 동부 기준")),
     h("div",{className:"event138 "+group+(open?" expanded138":"")},
       h("button",{className:"row138",type:"button","aria-expanded":open,onClick:()=>choose(open?"":id)},
         h("span",{className:"clock138"},time?kst138(start).slice(11):"—",h("small",null,time?left||origin:"시각 미정")),
         h("span",{className:"title138"},h("strong",null,parts[0]),h("small",null,[category[group],...parts.slice(1),group==="earn"&&time?"예정":""].filter(Boolean).join(" · ")))
       ),
       h("button",{type:"button",className:"star138","aria-pressed":selected,"aria-label":title+" 관심 일정",onClick:()=>toggle(id)},h(Ou,{size:19,fill:selected?"currentColor":"none"})),
       open&&h("div",{className:"detail138"},
          h("small",null,"미 동부 "+et+(time?" "+time:"")),
          link(url.endsWith("/next-year")&&today>="2027-01-01"?"https://www.bea.gov/news/schedule":url,origin+" 원문"),
          h("button",{type:"button",onClick:()=>goNews(keyword)},"관련 뉴스 →"))
     ))
 }
 const ticker=/^[A-Za-z][A-Za-z0-9.]{0,7}$/.test(term.trim())?term.trim().toUpperCase():"";
 const schedule=h("div",null,
    h("div",{className:"chips138"},...[["all","전체"],["economic","경제지표"],["earn","실적"],["fed","금리·연준"]].map(([v,name])=>btn(name,v===kind,()=>{filter(v);more(12);choose("")}))),
    textBox(term,setTerm,"지표명, 기업명 또는 티커"),
    h("div",{className:"tools138"},
     h("div",null,btn("예정",!past,()=>{setPast(false);more(12)}),btn("지난 일정",past,()=>{setPast(true);more(12)})),
     btn("★ 관심 "+stars.length,pinned,()=>{only(!pinned);more(12)})),
    saveErr&&h("p",null,"관심 일정 저장 실패"),
    kind==="earn"&&link(ticker?"https://www.nasdaq.com/market-activity/stocks/"+ticker.toLowerCase()+"/earnings":"https://www.nasdaq.com/market-activity/earnings",
      ticker?ticker+" 실적 일정 · Nasdaq":"전체 실적 일정 · Nasdaq","external138"),
    ...shown.map(block),
    !shown.length&&h("div",{className:"empty138"},pinned?"조건에 맞는 관심 일정이 없습니다.":"조건에 맞는 일정이 없습니다."),
    filtered.length>limit&&btn("더 보기 ("+ (filtered.length-limit)+")",undefined,()=>more(limit+12),"more138"),
    h("footer",null,h("small",null,"2026.12.23 기준 · 주요 발표 일정 · 변경 가능"),
     h("div",null,link("https://www.bls.gov/schedule/","BLS"),link("https://www.bea.gov/news/schedule","BEA"),link("https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm","연준"),link("https://www.nasdaq.com/market-activity/earnings","실적 캘린더"))));
 const result=feed?.accountId===accountId?feed:null;
 const list=(result?.list||[]).filter(n=>words([n.title,n.source,n.symbol,n.name].join(" "),query));
 const chips=[...new Set(["미국 증시","급등","급락","FOMC","나스닥","유가",...watch.filter(x=>x.kind==="stock-us").map(x=>x.symbol).filter(Boolean).slice(0,6)])];
 const news=h("div",null,textBox(query,setQuery,"종목, 티커 또는 이슈 검색"),
    h("div",{className:"chips138 topics138"},...chips.map(x=>btn(x,query===x,()=>setQuery(query===x?"":x)))),
    link(searchLink138(query),(query.trim()||"미국 증시")+" · 24시간 뉴스 검색","external138"),
    h("div",{className:"tools138"},h("strong",null,"미국 시장 헤드라인"),
     accountId&&h("button",{type:"button",disabled:!result,"aria-label":"뉴스 새로고침",onClick:()=>{receive(null);bump(x=>x+1)}},result?.at||"",h(ut,{size:15}))),
    !accountId?h("div",{className:"empty138"},"한국투자증권 실전 계좌 연결 시 헤드라인 표시"):
    !result?h("div",{className:"empty138"},"뉴스 조회 중…"):
    result.error?h("div",{className:"empty138"},"뉴스 조회 실패 · 다시 시도해 주세요."):
    !list.length?h("div",{className:"empty138"},query.trim()?"최근 목록에 일치하는 뉴스가 없습니다.":"등록된 헤드라인이 없습니다."):
    h("div",null,...list.map(n=>h("a",{key:n.title,className:"article138",href:searchLink138(n.title),rel:"noopener noreferrer"},
      h("small",null,[n.source||"한국투자증권",n.symbol,n.stamp].filter(Boolean).join(" · ")),h("strong",null,n.title+" ↗")))),
    h("footer",null,h("small",null,"외부 뉴스"),h("div",null,link("https://www.reuters.com/markets/us/","Reuters"),link("https://www.cnbc.com/markets/","CNBC"),link("https://finance.naver.com/news/","네이버 증권"))));
 return h("section",{className:"panel markets138"},
    h("div",{className:"tabs138"},btn("발표 일정",!tab,()=>tabTo(0)),btn("뉴스",!!tab,()=>tabTo(1))),tab?news:schedule)
}
