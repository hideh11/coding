from pathlib import Path
def patch(s):
 def sub(a,b):
  nonlocal s
  assert s.count(a)==1,(a,s.count(a))
  s=s.replace(a,b)
 sub('className:"trading-layout",children:[(0,o.jsx)("div",{className:"trading-main",children:selected117','className:selected117&&f.kind===ri&&f.optionUnderlyingType!=="stock"?"trading-layout":"trading-layout watch-layout119",children:[(0,o.jsx)("div",{className:"trading-main",children:selected117')
 sub('function stockCycle118(value){',Path(__file__).with_name('dates.js').read_text()+'function stockCycle118(value){')
 sub('if(i.optionUnderlyingType==="stock")return "other";','if(i.optionUnderlyingType==="stock")return "other";if(series119(i))return "weekly";')
 sub('function label117(i,quote){','''function label117(i,quote){
 if(i.kind==="option-us"&&cycle118(i)==="weekly"){
   const date=weeklyDate119(i,quote);
   if(!date)return "만기일 미확인";
   const actual=quote?.symbol&&quote.symbol!==i.symbol?"":iso117(quote?.expiry);
   return dayLabel119(date).slice(2)+(actual&&actual!==date?" · 만기 불일치":"")
 }''')
 sub('expiry:_.string().regex(/^20\\d{2}-(0[1-9]|1[0-2])$/).optional()',r'expiry:_.string().regex(/^20\d{2}-(0[1-9]|1[0-2])(?:-\d\d)?$/).optional()')
 sub(r'if(l&&!/^20\d{2}-(0[1-9]|1[0-2])$/.test(l))',r'if(l&&!/^20\d{2}-(0[1-9]|1[0-2])$/.test(l)&&!(e.kind==="option-us"&&l.length===10&&iso117(l)===l))')
 sub('let k=ad(m,C);!k||k.kind!==e.kind||(e.cycle&&cycle118(k)!==e.cycle)||(goldMonth117(k)&&goldMonth117(k)!==k.expiry)||(k.expiry&&v.add(k.expiry),!(l&&k.expiry!==l)&&','''let k=ad(m,C);
 if(!k||k.kind!==e.kind||(goldMonth117(k)&&goldMonth117(k)!==k.expiry))continue;
 const cycle119=e.kind==="option-us"?cycle118(k):"";
 if(e.cycle&&cycle119!==e.cycle)continue;
 const date119=cycle119==="weekly"?weeklyDate119(k):"";
 const expiry119=e.cycle==="weekly"?date119:k.expiry;
 if(expiry119)v.add(expiry119);
 if(l&&(l.length===10?date119!==l:k.expiry!==l))continue;
 (''')
 sub('r&&!match116(k,r)||y.push','r&&!match116(k,r)&&!(date119&&[date119,date119.slice(2)].map(clean116).includes(clean116(r)))||y.push')
 sub(",value:S,onChange:O=>{C(O.target.value),resetStrike117()}",',className:cycle==="weekly"?"weekly119":"",value:S,onChange:O=>{C(O.target.value),resetStrike117()}')
 sub('(!S||item.expiry===S)','(!S||(S.length===10?weeklyDate119(item)===S:item.expiry===S))')
 sub('setCycle(event.target.value);resetStrike117();K(null)','setCycle(event.target.value);C("");resetStrike117();K(null)')
 sub('children:["계약월",(0,N.jsxs)("select"', 'children:[cycle==="weekly"?"만기일":"계약월",(0,N.jsxs)("select"')
 sub('oa.expiries.map(O=>(0,N.jsx)("option",{value:O,children:O},O))','(cycle==="weekly"?(F?.result.expiries??[]):oa.expiries).map(O=>(0,N.jsx)("option",{value:O,children:cycle==="weekly"?dayLabel119(O):O},O))')
 sub('showCycle?date.replace','showCycle&&cycle118(d)!=="weekly"?date.replace')
 return s
