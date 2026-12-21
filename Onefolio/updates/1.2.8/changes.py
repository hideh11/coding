from pathlib import Path
def patch(s):
 def replace_range(start,end,value):
  nonlocal s
  assert s.count(start)==1,start
  i=s.index(start)
  s=s[:i]+value+s[s.index(end,i):]
 # Keep the broker checks and order budget. Suppress the extra two rows only for options.
 replace_range('ma?.data?.cashBasis119&&o.jsxs("p",{className:"micro-note"', 'ma?.data?.quantity!=null&&', '''ma?.data?.cashBasis119&&ma.data.amount==null&&o.jsx("p",{className:"micro-note",children:f.kind==="option-us"?"달러 환산 미확인":"예수금 조회 불가"}),
 !["option-us","option-kr"].includes(f.kind)&&''')
 i=s.index('jv=f.optionUnderlyingType')
 old=s[i:s.index(',Zv=',i)]
 inputs=old[old.index('(0,o.jsxs)("div",{className:"theory-inputs"'):old.index(',co==null?')]
 diff=old[old.index(':(0,o.jsxs)("p",{className:"micro-note"',old.index(",co==null?"))+1:old.index(',(0,o.jsx)("p",{className:"explainer114",children:',old.index(",co==null?"))]
 title=old[:old.index(',(0,o.jsxs)("p",{className:"explainer114"')]
 panel=title+''',
 o.jsx(GreekPanel128,{values:greeks128(f,Ws,ai,Js,$s,ei)}),
 o.jsxs("details",{className:"edit128",children:[
   o.jsx("summary",{children:"직접 수정"}),
   '''+inputs+''',
   co!=null&&String(wt).trim()!==""&&Number.isFinite(Number(wt))&&'''+diff+''',
   o.jsx("button",{type:"button",className:"reset123",onClick:auto123.reset,children:"자동 입력"})
 ]},f.symbol)
 ]}):null'''
 s=s.replace(old,panel)
 module=Path(__file__).with_name("greeks.js").read_text()+'''
function GreekPanel128({values}){
 const rows=[["delta","Δ 델타"],["gamma","Γ 감마"],["theta","Θ 세타","1일"],["vega","ν 베가","1%p"],["rho","ρ 로","1%p"]];
 const format=v=>!Number.isFinite(v)?"—":v!==0&&(Math.abs(v)<.00005||Math.abs(v)>=10000)?v.toExponential(2):v.toFixed(4);
 return o.jsxs("section",{className:"greeks128","aria-label":"옵션 그릭스",children:[
   o.jsx("h4",{children:"Greeks"}),
   o.jsx("dl",{children:rows.map(([key,name,unit])=>o.jsxs("div",{children:[
     o.jsxs("dt",{children:[name,unit&&o.jsx("small",{children:unit})]}),
     o.jsx("dd",{children:format(values?.[key])})
   ]},key))})
 ]})
}
'''
 return s.replace("function ih(){",module+"function ih(){")
