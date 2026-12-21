from pathlib import Path
def patch(s):
 def change(a,b):
  nonlocal s
  assert s.count(a)==1,a
  s=s.replace(a,b)
 s=s[:s.index("function volatility123(")]+Path(__file__).with_name("vol.js").read_text()+s[s.index("function term123("):]
 change('function ih(){','function ih(){\n const [daily126,setDaily126]=A.useState(null);')
 change(',d||y(ce[2].status==="fulfilled"&&Array.isArray(ce[2].value)?ce[2].value:[]);',''';if(!d){
   const bars=ce[2].status==="fulfilled"&&Array.isArray(ce[2].value)?ce[2].value:[];
   y(bars);
   if(he==="1d"&&f.optionUnderlyingType==="stock")setDaily126({symbol:f.symbol,account:W?.id,bars})
 }''')
 change('term:qh,vol:_v,rate:Av,yield:Tv});','''term:qh,vol:_v,rate:Av,yield:Tv},
 daily126?.symbol===f.symbol&&daily126?.account===W?.id?daily126.bars:null,$s,ei);''')
 change('function useTheory123(hooks,f,v,edit){','''function useTheory123(hooks,f,v,edit,contracts,rate,dividend){
 const [history,setHistory]=hooks.useState(null);
 const end=end126();''')
 change('JSON.stringify([f.symbol,f.underlying,revision])','JSON.stringify([f.symbol,f.underlying,revision,end])')
 change('''Jp(stock,"1d").then(volatility123).catch(()=>null).then(vol=>{
     if(!stale)set("vol",vol??20,vol==null?"가정":"20일")
   });''','''Jp(stock,"1d").catch(()=>[]).then(rows=>{
     if(!stale)setHistory({key,rows})
   });''')
 change('   if(active)set("term",...term123(f,v))','''   if(!active||history?.key!==key)return;
   const stock=history.rows;
   const [days,source]=term123(f,v);
   const expiry=optionDates117(f,v?.symbol===f.symbol?v:null).expiry;
   const expiration=expiry?Date.parse(expiry)/86400000:source==="한투"?day126(Date.now())+Number(days):NaN;
   const iv=String(rate??"").trim()&&String(dividend??"").trim()&&
     mean126(stock,contracts,f,expiration,Number(rate),Number(dividend),end);
   if(iv)set("vol",iv[0],"30일 평균 IV · "+iv[1]+"일");
   else{
     const hv=volatility123(stock,end);
     set("vol",hv??"",hv==null?"30일 자료 부족":"30일 역사적 변동성")
   }
 },[key,history,contracts,f.strike,f.optionType,f.expiry,v?.symbol,v?.expiry,v?.days123,rate,dividend]);
 hooks.useEffect(()=>{
   if(active)set("term",...term123(f,v))''')
 return s
