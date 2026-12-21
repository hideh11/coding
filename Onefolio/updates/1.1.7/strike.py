"""Replace the large option strike selector with validated entry and paged buttons."""
def patch(s):
    i=s.index("function QL({onSelect:")
    j=s.index("var o=pa(_l(),1),WL=",i)
    body=s[i:j]
    def rep(old,new):
        nonlocal body
        assert body.count(old)==1,(old,body.count(old))
        body=body.replace(old,new)
    rep('selectedSymbol:t,kind:l})','selectedSymbol:t,kind:l,onFilterChange})')
    rep('batch=Math.floor(Oe/100)*100;',r'''
    [strikePage117,setStrikePage117]=(0,Me.useState)(0),
    [show117,toggle117]=(0,Me.useState)(false),
    batch=Math.floor(Oe/100)*100;
    function resetStrike117(){onFilterChange?.();q("");U(0);setStrikePage117(0);toggle117(false)}
    function value117(raw){
      const value=raw.trim();
      if(!/^(?:(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?|\.[0-9]+)$/.test(value))return null;
      const parsed=Number(value.replaceAll(",",""));
      return Number.isFinite(parsed)&&parsed>0?parsed:null
    }
    function change117(raw){
      onFilterChange?.();q(raw);U(0);
      const n=value117(raw);
      const near=Fs.findIndex(v=>v>=n);
      setStrikePage117(n===null?0:near<0?maxPage117:Math.floor(near/10))
    }
    ''')
    rep('yt=F?.key===Gt&&F.result.offset===batch?F.result:null,Ir=yt?yt.items.slice(Oe-batch,Oe-batch+5):[],Fs=F?.facetKey===Qu?F.result.strikes:[];',r'''
    ready117=F?.facetKey===Qu,
    Fs=ready117?F.result.strikes.filter(v=>Number.isFinite(v)&&v>0):[],
    maxPage117=Math.max(0,Math.ceil(Fs.length/10)-1),
    page117=Math.min(maxPage117,strikePage117),
    parsed117=value117(M),
    problem117=M===""?"":parsed117===null?"양수로 입력하세요":!ready117?"행사가 확인 중":!Fs.includes(parsed117)?"상장되지 않은 행사가":"",
    yt=!problem117&&F?.key===Gt&&F.result.offset===batch?F.result:null,
    Ir=yt?yt.items.slice(Oe-batch,Oe-batch+5).filter(item=>
      item.kind===u && (!S||item.expiry===S) && (k==="all"||item.optionType===k) &&
      (!item.underlying||item.underlying===oa?.symbol) && (!item.exchange||item.exchange===oa?.exchange) &&
      (M===""||item.strike===parsed117)):[];
    ''')
    rep('P(!0);let $e=setTimeout','if(problem117){P(false);return}P(!0);let $e=setTimeout')
    rep('{strike:Number(M)}','{strike:parsed117}')
    rep('[Gt,batch,Ol,h]','[Gt,batch,Ol,h,problem117]')
    rep('n(O),g(""),C(""),G("all"),q("")','n(O),g(""),C(""),G("all"),resetStrike117()')
    rep('g(Cn(O)),C(""),G("all"),q("")','g(Cn(O)),C(""),G("all"),resetStrike117()')
    rep('T(O.target.value),kr(0)','T(O.target.value),resetStrike117(),kr(0)')
    rep('C(O.target.value),q(""),U(0)','C(O.target.value),resetStrike117()')
    rep('G(O.target.value),q(""),U(0)','G(O.target.value),resetStrike117()')
    body=body.replace('U(0),K(null),v(O=>O+1)','resetStrike117(),K(null),v(O=>O+1)')
    i1=body.index('(0,N.jsxs)("label",{children:[',body.index('value:"put"'))
    j1=body.index(']}),(0,N.jsxs)("button",{className:"button","aria-label":',i1)
    rep(body[i1:j1],r'''N.jsxs("div",{className:"strike117",children:[
      N.jsx("label",{htmlFor:"strike-entry117",children:"상장 행사가"}),
      N.jsxs("div",{className:"entry117",children:[
        N.jsx("input",{id:"strike-entry117",inputMode:"decimal",maxLength:22,enterKeyHint:"done",autoComplete:"off",
          value:M,disabled:!ready117,placeholder:"전체 · 직접 입력","aria-label":"상장 행사가 직접 입력",
          "aria-invalid":!!problem117,onChange:ev=>change117(ev.target.value),
          onKeyDown:ev=>{if(ev.key==="Enter"){ev.preventDefault();ev.currentTarget.blur()}}}),
        N.jsx("button",{type:"button",disabled:!M,onClick:()=>change117(""),children:"전체"}),
        N.jsx("button",{type:"button","aria-expanded":show117,disabled:!Fs.length,onClick:()=>toggle117(!show117),children:show117?"접기":"목록"})
      ]}),
      problem117&&N.jsx("span",{className:"strike-error117",role:"status",children:problem117}),
      show117&&Fs.length>0&&N.jsxs("div",{className:"choices117",children:[
        N.jsx("div",{className:"chips117",children:Fs.slice(10*page117,10*page117+10).map(v=>N.jsx("button",{
           type:"button",className:"price117","aria-pressed":v===parsed117,
           onClick:()=>{change117(String(v));toggle117(false)},children:YL(v)},v))}),
        maxPage117>0&&N.jsxs("nav",{className:"nav117","aria-label":"행사가 페이지",children:[
          N.jsx("button",{type:"button",disabled:page117===0,onClick:()=>setStrikePage117(page117-1),children:"이전"}),
          N.jsxs("span",{"aria-live":"polite",children:[page117+1," / ",maxPage117+1]}),
          N.jsx("button",{type:"button",disabled:page117===maxPage117,onClick:()=>setStrikePage117(page117+1),children:"다음"})
        ]})
      ]})
    ]})''')
    rep('disabled:fa,onClick:()=>{U(0),It(', 'disabled:fa||!!problem117,onClick:()=>{U(0),It(')
    rep('ht(O.target.value),U(0)','onFilterChange?.(),ht(O.target.value),U(0)')
    rep('!fa&&!Re&&!Ir.length','!problem117&&!fa&&!Re&&!Ir.length')
    return s[:i]+body+s[j:]
