"""Onefolio 1.4.1 news shortcuts and compact market labels."""


def patch(s):
    def replace(old, new):
        nonlocal s
        if s.count(old) != 1:
            raise ValueError("Unexpected Onefolio UI source near " + old[:60])
        s = s.replace(old, new)

    replace(
        ''' const chips=[...new Set(["미국 증시","급등","급락","FOMC","나스닥","유가",...watch.filter(x=>x.kind==="stock-us").map(x=>x.symbol).filter(Boolean).slice(0,6)])];
 const news=h("div",null,textBox(query,setQuery,"종목, 티커 또는 이슈 검색"),
    h("div",{className:"chips138 topics138"},...chips.map(x=>btn(x,query===x,()=>setQuery(query===x?"":x)))),''',
        r''' const key141="onefolio.newsKeywords.v1";
 const clean141=x=>typeof x==="string"?x.trim().normalize("NFC").replace(/\s+/g," "):"";
 const id141=x=>clean141(x).toLowerCase();
 const [topics141,setTopics141]=state(()=>{
   try{
     const saved=JSON.parse(localStorage.getItem(key141));
     if(Array.isArray(saved?.items)&&Array.isArray(saved.hidden))
       return {items:saved.items.map(clean141).filter(x=>x&&x.length<=80),hidden:saved.hidden.map(id141).filter(Boolean)}
   }catch{}
   return {items:["미국 증시","급등","급락","FOMC","나스닥","유가"],hidden:[]}
 });
 const [editing141,edit141]=state(false),[failure141,fail141]=state(false);
 const symbols141=watch.filter(x=>x.kind==="stock-us").map(x=>clean141(x.symbol)).filter(Boolean).slice(0,6);
 const hidden141=new Set(topics141.hidden);
 const chips141=new Map();
 for(const x of [...topics141.items,...symbols141.filter(x=>!hidden141.has(id141(x)))])
   if(!chips141.has(id141(x)))chips141.set(id141(x),x);
 const input141=clean141(query),current141=id141(input141),added141=chips141.has(current141);
 function save141(next){
   try{localStorage.setItem(key141,JSON.stringify(next))}
   catch{fail141(true);return false}
   setTopics141(next);fail141(false);return true
 }
 function add141(){
   if(!input141||input141.length>80||added141)return;
   hidden141.delete(current141);
   if(save141({items:[...topics141.items,input141],hidden:[...hidden141]}))setQuery(input141)
 }
 function remove141(id){
   // Dismiss a suggested ticker only in News. Watchlist membership is independent.
   if(symbols141.some(x=>id141(x)===id))hidden141.add(id);
   if(save141({items:topics141.items.filter(x=>id141(x)!==id),hidden:[...hidden141]})){
     if(id===current141)setQuery("");
     if(chips141.size===1)edit141(false)
   }
 }
 const news=h("div",null,textBox(query,setQuery,"종목, 티커 또는 이슈 검색"),
    h("div",{className:"tools138 keywords141"},
      h("button",{type:"button",disabled:!input141||added141||input141.length>80,
        onClick:add141},added141?"등록된 키워드":"＋ 키워드 추가"),
      chips141.size>0&&btn(editing141?"완료":"키워드 편집",editing141,()=>edit141(!editing141))),
    failure141&&h("small",{role:"alert"},"키워드를 저장하지 못했습니다. 기기 저장 공간을 확인해 주세요."),
    chips141.size>0&&h("div",{className:"chips138 topics138"},...[...chips141].map(([id,x])=>
      editing141?h("button",{key:id,type:"button",className:"remove141","aria-label":x+" 키워드 삭제",onClick:()=>remove141(id)},x,h("span",{"aria-hidden":true},"×")):
      h("button",{key:id,type:"button","aria-pressed":current141===id,onClick:()=>setQuery(current141===id?"":x)},x))),''')

    replace('btn("발표 일정",!tab,()=>tabTo(0))', 'btn("발표 일정",!tab,()=>{edit141(false);tabTo(0)})')
    # Keep bid/ask computations, quote timestamps and the exceptional last-trade
    # fallback. The old fourth column contained a delay badge on all rows.
    replace(' const delay=!x?"—":x.delayed===false?"실시간":x.delayed===true?"지연 가능":"—";\n', '')
    replace(' d.kind==="index"?o.jsx("strong",{children:re(x?.price,d.currency??"USD")}):',
            ' d.kind==="index"||x?.basis140==="mid"?o.jsx("strong",{children:re(x?.price,d.currency??"USD")}):')
    replace('x?.basis140==="mid"?"호가 중간값":Number.isFinite(x?.price)', 'Number.isFinite(x?.price)')
    replace(',\n o.jsx("small",{children:delay})]}),', ']}),')
    replace(r'''(0,o.jsxs)("span",{className:"live-note",children:[(0,o.jsx)("span",{}),"\uC2E4\uC81C \uC2DC\uC138"]}),''', '')
    replace(r'''(0,o.jsxs)("span",{className:"live-note",children:[(0,o.jsx)(_u,{size:14})," ",Vs==="connected"?"\uC2E4\uC2DC\uAC04 \uC2A4\uD2B8\uB9AC\uBC0D":"\uC2E4\uC81C \uC2DC\uC138 \xB7 \uC9C0\uC5F0 \uAC00\uB2A5"]}),''', '')
    replace(r'''${v.source} \xB7 ${v.delayed?"\uC9C0\uC5F0 \uC2DC\uC138":"\uC2DC\uC138"} \xB7 ''', '')
    replace(' o.jsx("span",{children:"기록 "+Yt.length+"건"}),\n', '')
    replace(r' (\uC9C0\uC5F0 \uAC00\uB2A5)",delayed:!0', '",delayed:!0')
    replace(r'REST \xB7 \uC2DC\uC138\uAD8C\uD55C\uC5D0 \uB530\uB77C \uC9C0\uC5F0",delayed:!0','REST",delayed:!0')
    return s
