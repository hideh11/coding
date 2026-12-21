"""Editable Android symbol dialog. Broker instruments always retain their original fields."""
def patch(s):
    def sub(before,after):
        nonlocal s
        assert s.count(before)==1,before
        s=s.replace(before,after)
    def span(start,end,after):
        a=s.index(start);b=s.index(end,a)
        sub(s[a:b],after)
    sub('function ad(e,a){',r'''const popupEnglish116=new WeakMap();
function popupKey116(value){return String(value??"").normalize("NFKC").toUpperCase().replace(/\s+/g,"")}
function popupStock116(item,query){
  const term=popupKey116(query);
  return [item.symbol,item.name,popupEnglish116.get(item)].some(text=>text&&popupKey116(text).includes(term))
}
function ad(e,a){''')
    span('return f.length<10||f[9]!=="USD"', '}if(a.length<223)', '''if(f.length<10||f[9]!=="USD"||!["2","3"].includes(f[8]))return null;
    const stock={symbol:f[4],name:f[6]||f[7]||f[4],kind:"stock-us",exchange:e.startsWith("nas")?"NASD":e.startsWith("nys")?"NYSE":"AMEX",currency:"USD",broker:"kis",verified:true};
    if(f[7])popupEnglish116.set(stock,f[7]);
    return stock''')
    sub('l&&!`${h.symbol} ${h.name} ${h.underlying||""}`.toUpperCase().includes(oL[l]||l)',
        'l&&!(h.kind.startsWith("stock-")?popupStock116(h,l):`${h.symbol} ${h.name} ${h.underlying||""}`.toUpperCase().includes(oL[l]||l))')
    span('if(!kr)return;let d=!1;Qu(!0);','},[It,kr,W?.id,Oa]',r'''
 if(!kr)return;
 let cancelled=false;
 const query=It.trim(),key=popupKey116(query);
 const local=Nu.filter(d=>!key||popupStock116(d,query));
 Nl(local);Ir("");Qu(!!key);
 if(!key)return;
 const timer=setTimeout(()=>{
   let remaining=2,failed=[];
   const groups=[[],[]];
   function publish(i,rows,err){
     if(cancelled)return;
     groups[i]=rows;
     if(err)failed.push(i===0?"주식":"선물");
     const unique=new Map();
     for(const item of [...local,...groups[0],...groups[1]]){
       if(!item?.symbol||!item?.kind)continue;
       const id=item.kind+"|"+item.symbol+(item.kind.startsWith("stock-")?"":"|"+item.exchange);
       unique.set(id,item);
     }
     function rank(d){
       if(popupKey116(d.symbol)===key)return 0;
       if(popupKey116(d.underlying)===key||popupKey116(one114Title(d))===key||popupKey116(d.name)===key)return 1;
       if(d.kind==="future-us")return 2;
       return 3;
     }
     Nl([...unique.values()].sort((a,b)=>rank(a)-rank(b)));
     Ir(failed.length?failed.join(" · ")+" 목록 조회 실패":"");
     Qu(--remaining>0);
   }
   const stocks=async()=>{
     if(W?.broker==="toss"){
       try{const rows=await At("symbols",{query,market:Oa});if(rows?.length)return rows}catch{}
     }
     return rd(query,Oa);
   };
   [stocks,()=>futures116(query)].forEach((fn,i)=>{
     Promise.resolve().then(fn).then(rows=>publish(i,Array.isArray(rows)?rows:[],false),()=>publish(i,[],true));
   });
 },280);
 return ()=>{cancelled=true;clearTimeout(timer)}
''')
    span('value:It,onChange:d=>{Rl(d.target.value),Ma(!0)}','}),(0,o.jsx)("kbd"', '''value:It,maxLength:100,enterKeyHint:"search",onChange:d=>{Nl([]);Rl(d.target.value);Ma(true)},onFocus:()=>Ma(true),onClick:()=>Ma(true)''')
    span('(0,o.jsxs)("div",{className:"search-popover"', ']}),(0,o.jsxs)("main",{children:[', '''o.jsxs("section",{className:"search-popover search116",role:"dialog","aria-label":"종목 검색",children:[
      o.jsxs("div",{className:"search-title",children:[o.jsx("strong",{children:"종목 검색"}),o.jsx("button",{className:"icon-button","aria-label":"검색 닫기",onClick:()=>Ma(false),children:o.jsx(bt,{size:18})})]}),
      o.jsxs("label",{className:"field116",children:[
        o.jsx(Pt,{size:17}),o.jsx("input",{type:"search",autoFocus:true,autoCapitalize:"off",autoComplete:"off",spellCheck:false,maxLength:100,enterKeyHint:"search",placeholder:"종목명 또는 티커 입력","aria-label":"종목명 또는 티커",value:It,
        onChange:event=>{Nl([]);Ir("");Rl(event.target.value)},
        onKeyDown:event=>{if(event.nativeEvent?.isComposing)return;if(event.key==="Escape")Ma(false);if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur()}}})]}),
      o.jsxs("div",{className:"results116","aria-busy":Gt,children:[
        oa.map(d=>o.jsxs("button",{className:"search-result",onClick:()=>Dr(d),children:[o.jsx(bd,{item:d}),
          o.jsxs("span",{children:[o.jsx("strong",{children:one114Title(d)}),o.jsx("small",{children:d.kind.startsWith("stock")?d.symbol+" · "+d.exchange:one114Meta(d)})]}),
          o.jsx(Sa,{children:$L(d)})]},d.kind+"-"+d.symbol+"-"+d.exchange)),
        Gt&&o.jsx("p",{className:"search-message",children:"검색 중…"}),
        yt&&o.jsx("p",{className:"inline-error",children:yt}),
        !Gt&&!oa.length&&!yt&&o.jsx("p",{className:"search-message",children:"검색 결과 없음"})
      ]},It)
    ]})''')
    return s
