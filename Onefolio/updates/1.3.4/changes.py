"""Per-device asset snapshot interval stored alongside the existing preferences."""
def patch(s):
 def change(old,new):
  nonlocal s
  assert s.count(old)==1,old
  s=s.replace(old,new)
 change('function recordParts133(row){','''const periods134=[1,3,5,10,15,30,60];
function minutes134(state){
 const value=state.preferences?.assetMinutes;
 return periods134.includes(value)?value:5
}
function recordParts133(row){''')
 change('elapsed<240000','elapsed<minutes134(state)*48000')
 change('const fo=()=>{','const period134=minutes134(t);\nconst fo=()=>{')
 change('if(!document.hidden)fo()},300000);','if(!document.hidden)fo()},period134*60000);')
 change('},[c,m,wn]);\nlet onefolioRefreshAssets','},[c,m,wn,period134]);\nlet onefolioRefreshAssets')
 i=s.index('value:Vd,onChange:')
 j=s.index('(0,o.jsxs)("div",{className:"setting-option"',i)
 s=s[:j]+'''o.jsxs("div",{className:"setting-option",style:{flexWrap:"wrap",gap:10},children:[
 o.jsx("strong",{children:"자산 자동 저장 간격"}),
 o.jsx("select",{"aria-label":"자산 자동 저장 간격",value:period134,
 style:{minWidth:92,maxWidth:"100%",minHeight:42,background:"#fff",color:"#000",WebkitTextFillColor:"#000",colorScheme:"light",borderRadius:8,padding:"6px 10px"},
 onChange:event=>{
   const assetMinutes=Number(event.target.value);
   if(periods134.includes(assetMinutes))l(state=>({...state,preferences:{...state.preferences,assetMinutes}}))
 },children:periods134.map(n=>o.jsx("option",{value:n,style:{background:"#fff",color:"#000"},children:n+"분"},n))})
 ]}),'''+s[j:]
 change('className:"portfolio-footer",children:[(0,o.jsx)("span",{className:"secondary",children:assetCapacity?', 'className:"portfolio-footer",children:[o.jsx("span",{className:"secondary",children:"저장 간격 "+period134+"분"}),(0,o.jsx)("span",{className:"secondary",children:assetCapacity?')
 return s
