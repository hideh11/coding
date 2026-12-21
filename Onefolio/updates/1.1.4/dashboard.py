def patch(s):
    def sub(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    def span(a,b,v):
        i=s.index(a);j=s.index(b,i)
        sub(s[i:j],v)
    sub('JL={watchlist:Nu.slice(0,5)','JL={watchlist:[]')
    sub('{id:"trading",label:', '{id:"watch",label:"관심종목",icon:Ou},{id:"trading",label:')
    sub('function ih(){',r'''
function marketLine114(d,x,open,remove){
 const change=x?.changePercent;
 const delay=!x?"—":x.delayed===false?"실시간":x.delayed===true?"지연 가능":"미확인";
 return o.jsxs("div",{className:"line114",children:[
 o.jsxs("button",{type:"button",className:"ticker114",onClick:open,children:[
 o.jsxs("span",{children:[o.jsx("b",{children:d.kind==="index"?d.name:one114Title(d)}),d.kind!=="index"&&o.jsx("small",{children:one114Meta(d,x)})]}),
 o.jsx("strong",{children:re(x?.price,d.currency??"USD")}),
 o.jsx("span",{className:Number.isFinite(change)?change>=0?"up":"down":"",children:Number.isFinite(change)?Es(change)+"%":"—"}),
 o.jsx("small",{children:delay})]}),
 remove&&o.jsx("button",{className:"remove114","aria-label":d.symbol+" 관심종목 제외",onClick:remove,children:"제외"})
 ]},d.kind+"-"+d.symbol)
}
function index114({item,close}){
 const [period,setPeriod]=A.useState("1D"),[bars,setBars]=A.useState(null),[reload,bump]=A.useState(0);
 A.useEffect(()=>{let gone=false;setBars(null);
 Jp(item,period).then(data=>{if(!gone)setBars(data)}).catch(()=>{if(!gone)setBars([])});
 return ()=>{gone=true}},[item.symbol,period,reload]);
 return o.jsxs("section",{className:"panel index114",children:[
 o.jsxs("div",{className:"panel-title",children:[o.jsx("h3",{children:item.name}),o.jsx("button",{className:"button",onClick:close,children:"닫기"})]}),
 o.jsxs("div",{className:"chart-toolbar",children:[o.jsx("div",{className:"segmented compact",children:["1m","5m","1D","1W","1M"].map((p,i)=>o.jsx("button",{className:period===p?"active":"",onClick:()=>setPeriod(p),children:["1분","5분","일","주","월"][i]},p))}),o.jsx("button",{className:"icon-button","aria-label":"지수 차트 새로고침",onClick:()=>bump(n=>n+1),children:o.jsx(ut,{size:16})})]}),
 bars?.length?o.jsx(GL,{candles:bars,currency:item.currency,height:300,precision:2}):o.jsx("div",{className:"empty",children:bars?"차트 조회 실패":"조회 중…"})]})
}
function ih(){
const [idx114,setIdx114]=A.useState(null),[refresh114,tick114]=A.useState(0),jump114=A.useRef(false);
''')
    span('let d=!1,x=t.watchlist.filter(Be)', 'let fo=async',r'''
 let gone=false,running=false;
 async function pull(){
  if(gone||running)return;
  running=true;
  try{
   const data={};
   for(let j=0;j<t.watchlist.length&&!gone;j+=3){
    await Promise.all(t.watchlist.slice(j,j+3).map(async d=>{
      try{
       if(Be(d)||d.kind==="index")data[d.symbol]=await Eu(d);
       else{
        const acct=xd(c,m,d.kind,"kis");
        if(acct)data[d.symbol]=await At("quote",{instrument:d},acct);
       }
      }catch{}
    }));
    if(!gone)wv({...data})
   }
  }finally{running=false}
 }
 wv({});pull();let timer=window.setInterval(()=>{if(!document.hidden)pull()},30000);
 return ()=>{gone=true;window.clearInterval(timer)}
},[t.watchlist,c,m,refresh114]);
A.useEffect(()=>{
 if(jump114.current){
  jump114.current=false;
  const timer=setTimeout(()=>document.querySelector?.(".chart-panel")?.scrollIntoView({block:"start"}),120);
  return ()=>clearTimeout(timer)
 }
},[e,ni]);
''')
    sub('Tt=d=>{if(d==="trading"', 'Tt=d=>{setIdx114(null);if(d==="trading"')
    sub('Dr=(d,x=m)=>{if(d.kind', 'Dr=(d,x=m)=>{jump114.current=true;if(d.kind')
    span('$h=(0,o.jsxs)("section"',',gi=',r'''$h=o.jsxs("section",{className:"panel watch114",children:[
 o.jsxs("div",{className:"panel-title",children:[o.jsxs("button",{onClick:()=>Tt("watch"),children:["관심종목 ",o.jsx("span",{className:"count",children:t.watchlist.length})]}),o.jsx("button",{className:"icon-button","aria-label":"관심종목 검색",onClick:()=>{Ma(true);Rl("")},children:o.jsx(_a,{size:18})})]}),
 t.watchlist.length?t.watchlist.map(d=>marketLine114(d,(d.symbol===f.symbol&&v?.symbol===d.symbol?v:null)??Bh[d.symbol],()=>Dr(d),()=>l(old=>({...old,watchlist:old.watchlist.filter(w=>w.symbol!==d.symbol)})))):o.jsx("div",{className:"empty",children:"관심종목 없음"})
 ]})''')
    span('e==="dashboard"&&(0,o.jsxs)("div",{className:"market-strip"', 'e==="dashboard"&&(0,o.jsxs)(o.Fragment,{children:[ag,',r'''
 e==="watch"&&$h,
 e==="dashboard"&&o.jsxs(o.Fragment,{children:[
 o.jsx("section",{className:"panel indices114",children:Xt.length?Xt.map(d=>marketLine114({...d,kind:"index",currency:"USD"},d,()=>setIdx114({...d,kind:"index",exchange:["0001","1001"].includes(d.symbol)?"KRX":"US",currency:["0001","1001"].includes(d.symbol)?"KRW":"USD"}))):o.jsx("div",{className:"empty",children:Hs||"지수 조회 중…"})}),
 idx114&&o.jsx(index114,{item:idx114,close:()=>setIdx114(null)},idx114.symbol),$h]}),
''')
    sub('(0,o.jsxs)("div",{className:"dashboard-trading",children:[hi,$h]}),gi','gi')
    sub('di(),fo(),Kd(),be(', 'tick114(n=>n+1),di(),fo(),Kd(),be(')
    span('(0,o.jsx)("div",{className:"eyebrow",children:e==="dashboard"', ']}),(0,o.jsxs)("div",{className:"heading-actions"', 'o.jsx("h1",{children:e==="settings"?"설정":WL.find(item=>item.id===e)?.label})')
    sub('a&&(0,o.jsx)("p",{children:a}),t]','t]')
    sub('className:"topbar-right",children:[','className:"topbar-right",children:[o.jsx("button",{className:"icon-button watchNav114","aria-label":"관심종목",onClick:()=>Tt("watch"),children:o.jsx(Ou,{size:17})}),')
    sub('d.name,(0,o.jsx)("span",{children:d.symbol})','one114Title(d),(0,o.jsx)("span",{children:one114Meta(d,Bh[d.symbol])})')
    sub('let Tt=d=>{setIdx114(null);','let Tt=d=>{setIdx114(null);window.scrollTo?.(0,0);')
    sub('className:"notice",children:[(0,o.jsx)(Ut,{size:17}),','className:"explainer114",children:[(0,o.jsx)(Ut,{size:17}),')
    span('className:"portfolio-change",children:(0,o.jsx)("span",{className:"secondary",children:Gd?"', '})}),(0,o.jsx)("div",{className:"hero-chart"','className:"portfolio-change",children:(0,o.jsx)("span",{className:"secondary",children:Gd?"일부 자산 제외":null')
    # Retain numerical fields, error messages, order confirmations and unlock notices.
    import re
    def hide(m):
        txt=m.group()
        if 'children:["' in txt and any(x in txt for x in [r'\uCD5C\uB300',r'\uD589\uC0AC',r'\uC9C0\uC815']):return txt
        if 'x?.error' in txt or 'io.error' in txt:return txt
        return txt.replace('className:"micro-note','className:"explainer114')
    s=re.sub(r'\(0,o\.jsxs?\)\("p",\{className:"micro-note[^}]{0,170}',hide,s)
    return s
