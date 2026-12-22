"""Synchronize the allocation view and distinguish selected history from current positions."""
def patch(s):
 def change(old,new):
  nonlocal s
  assert s.count(old)==1,old
  s=s.replace(old,new)
 change('onPointerDown:select,onPointerMove:e=>{if(e.buttons===1)select(e)}','onClick:select,onPointerMove:e=>{if(e.pointerType==="mouse"&&e.buttons===1)select(e)}')
 change('return gap>0?history:[...history,point]', '''if(gap>0){
   if(gap>=60000||estimated&&rows.some(x=>x.cached129||x.stale133))return history;
   return [...history.slice(0,-1),{...point,timestamp:last.timestamp}]
 }
 return [...history,point]''')
 change('const cash=row.cashKRW;\n    if(!Number.isFinite(cash)', '''// In an option-only account the broker's ex-option equity includes settlement.
    // Keep this residual out of the marked option premium and orderable cash.
    if(row.method118==="value"&&Number.isFinite(row.exOptions118)&&
       row.holdings.every(d=>d.quantity===0||d.kind==="option-us")&&
       row.holdings.every(d=>d.quantity===0||Number.isFinite(d.marketValue))){
      return {derivatives:total-row.exOptions118,stocks:0,cash:row.exOptions118}
    }
    const cash=row.cashKRW;
    if(!Number.isFinite(cash)''')
 change('hs("div",{className:"nav115",children:[','''!r.live125&&hs("div",{style:{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:6,fontSize:13,color:"#e1defa",marginTop:8},children:[
 h("span",{children:(idx===count-1?"저장 기록 · ":"과거 기록 · ")+dateFmt(now.at)}),
 idx<count-1?h("button",{type:"button",style:{color:"#d5caff",padding:"8px 4px",fontWeight:700},onClick:()=>choose(count-1),children:rows[count-1].r.live125?"현재로":"최신으로"}):h("span",{children:"현재 구성 미확인"})
 ]}),
 hs("div",{className:"nav115",children:[''')
 change('children:r.partial?"부분 합계":"총액"','children:!r.live125?"기록 합계":r.partial?"부분 합계":"현재 총액"')
 change('function oh({snapshots,height,incomplete,reason133})','function oh({snapshots,height,incomplete,reason133,revision135})')
 change('const count=rows.length;', '''const count=rows.length;
 const [revision,setRevision]=dt.useState("");''')
 change('const found=selected==null?-1:', 'const found=selected==null||revision!==(revision135??"")?-1:')
 change('const choose=i=>pick(i===count-1?null:rows[i].r.id);','const choose=i=>{setRevision(revision135??"");pick(i===count-1?null:rows[i].r.id)};')
 s=s.replace('incomplete:partial125&&!!Bv,reason133},$e+Bv','incomplete:partial125&&!!Bv,reason133,revision135:JSON.stringify([series125.at(-1)?.timestamp,Vd])},$e+Bv')
 i=s.index('gi=(0,o.jsxs)("section",{className:"panel holdings-panel"')
 j=s.index('Sa,{children:Xd.length}',i)
 k=s.rindex('children:"',i,j)
 s=s[:k]+'children:"현재 보유 종목"'+s[s.index('}',k):]
 start=s.rindex('e==="assets"&&')
 i=s.index('(0,o.jsxs)("div",{className:"asset-stats"',start)
 j=s.index('P&&(0,o.jsx)("div",{className:"inline-error"',i)
 footer=s.index('(0,o.jsxs)("div",{className:"portfolio-footer"',j)
 hero=s[s.index('(0,o.jsxs)("div",{className:"portfolio-label"',s.index('e==="dashboard"&&(0,o.jsxs)(o.Fragment,{children:[ag,')):s.index('(0,o.jsx)("div",{className:"hero-chart",children:(0,o.jsx)(oh,{snapshots:series125')]
 hero=hero.replace('children:"KRW"','children:usd118?"USD":"KRW"').replace('C.length','Gh.length')
 a=hero.index('re(mi),')
 b=hero.index(']}),',a)
 hero=hero[:a]+s[s.index('o.jsxs("button",{type:"button",className:"amount118"',i):s.index('}),rateLabel118(rate118)',i)]+hero[b:]
 s=s[:i]+s[j:s.index('(0,o.jsxs)("section",{className:"panel portfolio-chart"',j)]+'''o.jsxs("section",{className:"panel balance-hero",style:{marginBottom:18},children:[
 '''+hero+'''o.jsx("div",{style:{display:"flex",justifyContent:"flex-end",marginTop:10},children:Xv}),
 !series125.at(-1)?.live125&&summary125,
 o.jsx("div",{className:"hero-chart",children:o.jsx(oh,{snapshots:series125,height:185,incomplete:partial125&&!!Bv,reason133,revision135:JSON.stringify([series125.at(-1)?.timestamp,Vd])},$e+Bv)}),
 o.jsxs("div",{className:"portfolio-footer",style:{flexWrap:"wrap",padding:"14px 0",gap:10},children:[
 o.jsx("span",{children:"예수금 "+(Number.isFinite(Xh)?re(Xh)+"원":"미확인")}),
 o.jsx("span",{children:"기록 "+Yt.length+"건"}),
 '''+s[s.index('o.jsx("span",{className:"secondary",children:"저장 간격',footer):]
 s=s.replace(r'\uB9C8\uC9C0\uB9C9 \uAE30\uB85D ${vr(Yt','최근 저장 ${vr(Yt')
 return s
