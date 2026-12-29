 const related145=topic145(draft145);
 const items145=active145&&articles145?.key===typed145?articles145:null;
 const pending145=!!(mobile145&&active145&&(!items145||items145.pending));
 const bad145=!!items145?.errors;
 const web145=items145?.items||[];
 const titles145=new Set(web145.map(x=>x.title.toLowerCase().replace(/\s+/g,"")));
 const kis145=list.filter(n=>!titles145.has(n.title.toLowerCase().replace(/\s+/g,"")));
 const articles=web145.slice(0,size145);
 const highlight145=(q,title,detail,url,date)=>{
   return h("article",{className:"briefRow145",key:q},
      h("button",{type:"button",onClick:()=>run145(q)},h("strong",null,title),h("small",null,detail)),
      h("a",{href:url,rel:"noopener noreferrer","aria-label":title+" 공식 자료"},date," ↗"))
 };
 function briefing145(){
   const entries=[];
   const auction=events.filter(r=>r[0]==="treasury"&&r[7]?.recent&&r[7].type!=="Bill"&&r[5]<=clock&&auctionText145(r[7])).at(-1);
   const soon=events.find(r=>r[0]==="treasury"&&r[7].type!=="Bill"&&r[6]>clock);
   if(auction)entries.push(highlight145("국채 경매",termName145(auction[7])+" 국채 경매",auctionText145(auction[7]),auction[4],auction[1].slice(5).replace("-",".")+" 미 동부"));
   else if(soon)entries.push(highlight145("국채 경매",termName145(soon[7])+" 국채 경매",soon[2]?"경쟁입찰 마감":"미 동부 기준 · 잠정",soon[4],soon[2]?kst138(soon[5]).slice(5,16).replace("T"," "):soon[1]));
   for(const kind of ["oil","gas"]){
     const data=public145[kind],oil=kind==="oil";
     const name=oil?"원유재고":"천연가스 재고";
     if(data){
       const num=v=>Math.abs(oil?v/10:v).toLocaleString("ko-KR",{maximumFractionDigits:1})+(oil?"만 배럴":" Bcf");
       const change=data.change===0?"전주와 동일":"전주보다 "+num(data.change)+(data.change>0?" 증가":" 감소");
       entries.push(highlight145(name,"미국 "+name,change+" · "+num(data.level),publicURLs145[kind],data.date.slice(5).replace("-",".")+" 기준"))
     }else{
       const next=events.find(r=>r[0]==="energy"&&r[7]?.type===kind&&r[5]>clock);
       if(next)entries.push(highlight145(name,"미국 "+name,"EIA 발표 예정",next[4],kst138(next[5]).slice(5).replace("T"," ")))
     }
   }
   const shown=entries.filter(el=>!draft145||related145&&topic145(el.key)?.[0]===related145[0]||localMatch145(el.key,draft145));
   return !!shown.length&&h("div",{className:"brief145"},h("div",{className:"briefHead145"},h("b",null,"국채 · 에너지"),
       h("button",{type:"button","aria-label":"국채와 에너지 자료 갱신",onClick:()=>update145(n=>n+1)},"갱신 ↻"),
       h("button",{type:"button",onClick:()=>{setTerm("");filter(draft145&&related145?.[0]!==topic145("국채 경매")[0]?"energy":"treasury");only(false);setPast(false);more(12);tabTo(0)}},"일정 보기 ›")), ...shown)
 }
 const select145=(label,value,onChange,choices)=>h("select",{"aria-label":label,value,onChange:e=>{onChange(e.target.value);expand145(12)}},
    ...choices.map(([code,name])=>h("option",{value:code,key:code},name)));
 const row145=n=>h("a",{key:n.link||n.title,className:"article138",href:n.link||searchLink138(n.title),rel:"noopener noreferrer"},
   h("small",null,[n.source||"한국투자증권",n.lang==="en"?"영어":n.symbol,n.stamp].filter(Boolean).join(" · ")),h("strong",null,n.title+" ↗"));
 const news=h("div",{className:"news145"},
    h("form",{className:"find145",onSubmit:e=>{e.preventDefault();run145(query)}},
      textBox(query,v=>{setQuery(v);if(!v){submit145("");expand145(12)}},"종목, 티커 또는 이슈 검색"),
      h("button",{type:"submit","aria-label":"뉴스 검색"},"검색")),
    h("div",{className:"tools138 keywords141"},
      h("button",{type:"button",disabled:!input141||added141||input141.length>80,
        onClick:add141},added141?"등록된 키워드":"＋ 키워드 추가"),
      chips141.size>0&&btn(editing141?"완료":"키워드 편집",editing141,()=>edit141(!editing141))),
    failure141&&h("small",{role:"alert"},"키워드를 저장하지 못했습니다. 기기 저장 공간을 확인해 주세요."),
    chips141.size>0&&h("div",{className:"chips138 topics138"},...[...chips141].map(([id,x])=>
      editing141?h("button",{key:id,type:"button",className:"remove141","aria-label":x+" 키워드 삭제",onClick:()=>remove141(id)},x,h("span",{"aria-hidden":true},"×")):
      h("button",{key:id,type:"button","aria-pressed":active145&&current141===id,onClick:()=>run145(active145&&current141===id?"":x)},x))),
    !editing141&&(!!draft145||!articles.length)&&briefing145(),
    h("div",{className:"newsBar145"},
      h("strong",null,draft145?"관련 기사":"시장 헤드라인"),
      select145("기사 기간",String(days145),x=>range145(Number(x)),[["1","24시간"],["7","7일"],["30","30일"]]),
      select145("기사 언어",lang145,language145,[["all","전체 언어"],["ko","한국어"],["en","영어"]]),
      h("button",{type:"button","aria-label":"뉴스 새로고침",onClick:refresh145,disabled:!active145||pending145},"↻")),
    h("small",{className:"via145"},active145?"Google 뉴스 · 최신순 · 한국시간":"검색을 누르면 Google 뉴스에서 찾습니다."),
    pending145&&h("div",{className:"state145",role:"status"},"기사를 불러오는 중…"),
    bad145&&!pending145&&h("div",{className:"state145",role:"status"},
      items145.loaded?"일부 언어의 기사를 불러오지 못했습니다.":web145.length?"새로고침에 실패해 이전 결과를 표시합니다.":"공개 뉴스에 연결할 수 없습니다. 잠시 후 다시 시도하세요."),
    ...articles.slice(0,3).map(row145),
    !editing141&&!draft145&&!!articles.length&&briefing145(),
    ...articles.slice(3).map(row145),
    web145.length>size145&&btn("기사 더 보기",undefined,()=>expand145(size145+12),"more138"),
    !pending145&&active145&&!bad145&&!web145.length&&!kis145.length&&h("div",{className:"state145"},"해당 기간에 일치하는 기사가 없습니다."),
    !pending145&&active145&&!web145.length&&days145<30&&btn("30일로 넓혀 검색",undefined,()=>range145(30),"wide145"),
    accountId&&h("div",{className:"broker145"},h("b",null,"증권사 헤드라인"),h("small",null,"한국투자증권",result?.at?" · "+result.at:"")),
    accountId&&(!result?h("div",{className:"state145"},"증권사 뉴스 조회 중…"):
       result.error?h("div",{className:"state145"},"증권사 뉴스를 불러오지 못했습니다."):
       !kis145.length?h("div",{className:"state145"},"일치하는 증권사 기사가 없습니다."):
       h("div",null,...kis145.slice(0,size145).map(row145),
         kis145.length>size145&&btn("증권사 기사 더 보기",undefined,()=>expand145(size145+12),"more138"))),
    link(searchLink138(query,days145),(query.trim()||"미국 증시")+" · Google 뉴스에서 보기","external138"),
    h("footer",null,h("small",null,"검색과 키워드 선택 시 검색어가 Google 뉴스로 전송됩니다."),
       h("div",null,link("https://www.reuters.com/markets/us/","Reuters"),link("https://www.cnbc.com/markets/","CNBC"),link("https://finance.naver.com/news/","네이버 증권"))));
