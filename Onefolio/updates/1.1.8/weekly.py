def patch(s):
    def sub(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    # KIS stocks_info/해외옵션정보.h, sClasCd at offset 152 (stock M=2, W=5).
    sub('optionUnderlyingType:p?"stock"', '''...(p?stockCycle118(Ye(a,152,155)):{}),optionUnderlyingType:p?"stock"''')
    sub('optionUnderlyingType:_.enum(', 'optionCycle118:_.enum(["weekly","monthly"]).optional(),optionUnderlyingType:_.enum(')
    sub('function goldMonth117(i){', r'''
function stockCycle118(value){
 const n=Number(value);
 return n===2?{optionCycle118:"monthly"}:n===5?{optionCycle118:"weekly"}:{}
}
function cycle118(d){
 const i=d.instrument??d;
 if(i.optionCycle118==="weekly"||i.optionCycle118==="monthly")return i.optionCycle118;
 const nm=String(i.name||"")+" "+String(d.name||"");
 if(/주간물?|위클리|\b(?:weeklys?|week\s*[1-5]|[1-5]\s*W(?:K|EEK)?)\b/i.test(nm))return "weekly";
 if(/분기물|\b(?:quarterly|EOQ)\b/i.test(nm))return "other";
 if(/월말|먼슬리|\b(?:monthly|EOM|end[ -]of[ -]month)\b/i.test(nm))return "monthly";
 if(i.optionUnderlyingType==="stock")return "other";
 const root=String(i.underlying||d.underlying||"").trim().toUpperCase();
 // Match the series only after removing the entire month/year, CP and strike suffix.
 const series=/^([A-Z0-9]+)[FGHJKMNQUVXZ]\d{2}[CP]\d+(?:\.\d+)?$/.exec(String(i.symbol||d.symbol||"").replace(/\s/g,"").toUpperCase())?.[1];
 if(root==="ES"){
   // KIS series examples 4EB, ESM. CME Globex E4B, EW are separate spellings.
   if(/^(?:[1-5]E[A-D]|E[1-5][A-D]|EW[1-4])$/.test(series))return "weekly";
   if(series==="ESM"||series==="EW")return "monthly"
 }
 if(root==="GC"&&(series==="OGC"||series==="OG"))return "monthly";
 return "other"
}
function cycleText118(d){
 const c=cycle118(d);
 return c==="weekly"?"Weekly":c==="monthly"?"Monthly":/분기물|\b(?:quarterly|EOQ)\b/i.test((d.instrument??d).name??"")?"분기물":"주기 미확인"
}
function goldMonth117(i){''')
    sub('action:_.literal("search"),kind:', 'action:_.literal("search"),cycle:_.enum(["weekly","monthly","other"]).optional(),kind:')
    sub('JSON.stringify([e.kind,a,t,l,e.optionType', 'JSON.stringify([e.kind,a,t,l,e.cycle,e.optionType')
    sub('!k||k.kind!==e.kind||(goldMonth117(k)', '!k||k.kind!==e.kind||(e.cycle&&cycle118(k)!==e.cycle)||(goldMonth117(k)')
    sub('[strikePage117,setStrikePage117]', '[cycle,setCycle]=(0,Me.useState)(""),[strikePage117,setStrikePage117]')
    sub('Gt=JSON.stringify([u,oa?.symbol','Gt=JSON.stringify([u,cycle,oa?.symbol')
    sub('Qu=JSON.stringify([u,oa?.symbol','Qu=JSON.stringify([u,cycle,oa?.symbol')
    sub('item.kind===u && (!S','item.kind===u && (!cycle||cycle118(item)===cycle) && (!S')
    sub('action:"search",kind:u,underlying:oa.symbol','action:"search",kind:u,...cycle?{cycle}:{},underlying:oa.symbol')
    sub('function wr(O){n(O),g("")','function wr(O){setCycle(""),n(O),g("")')
    sub('function Oa(O){setHideProducts(true)','function Oa(O){setCycle(""),setHideProducts(true)')
    sub('oa.currency]})]}),(0,N.jsxs)("div",{className:"overseas-contract-filters"', '''oa.currency]}),
      u==="option-us"&&N.jsx("select",{className:"cycle118","aria-label":"옵션 만기 주기",value:cycle,
        onChange:event=>{setCycle(event.target.value);resetStrike117();K(null)},
        children:[["","전체 주기"],["weekly","Weekly"],["monthly","Monthly"],["other","기타 · 미확인"]].map(([value,label])=>N.jsx("option",{value,children:label},value))})
    ]}),(0,N.jsxs)("div",{className:"overseas-contract-filters"''')
    sub('function one114Meta(d,quote){','function one114Meta(d,quote,showCycle=false){')
    sub('return [name+(cp?" "+cp:""),date,Number.isFinite(strike)?String(strike):"—"].join(", ")', r'''return [name+(cp?" "+cp:""),showCycle?date.replace(/ \(월\)$/,""):date,Number.isFinite(strike)?String(strike):"—"].join(", ")+(showCycle?" · "+cycleText118(d):"")''')
    for args in ['O','d','d,x','f,v','d,Bh[d.symbol]']:
        s=s.replace('one114Meta('+args+')','one114Meta('+args+(',true)' if ',' in args else ',undefined,true)'))
    return s
