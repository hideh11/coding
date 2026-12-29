from pathlib import Path
def patch(s):
 def sub(old,new):
  nonlocal s
  if s.count(old)!=1: raise ValueError('spot153 '+old[:65])
  s=s.replace(old,new)
 sub('function ih(){',Path(__file__).with_name('spot153.js').read_text()+'\nfunction ih(){')
 sub('let At=async(d,x={},b=W)=>{','let direct153=async(d,x={},b=W)=>{')
 sub('if(!Ea.current.has(b.id)&&d!=="connect"){','if(!Ea.current.has(b.id)&&d!=="connect"&&!(b.broker==="toss"&&d==="quote"&&equity153(x.instrument))){')
 sub('return B.token&&ii(b.id,B.token),B.data};(0,A.useEffect)', '''return B.token&&ii(b.id,B.token),B.data};
 let At=(action,params={},account=W)=>{
   const epoch=ee.current;
   return readSpot153(c,direct153,action,params,account,()=>epoch===ee.current);
 };
 (0,A.useEffect)''')
 sub('let L=await u(p,String(h.timestamp),m,i.kind);return{symbol:p,price:v,change:v-L,changePercent:(v/L-1)*100,',
 '''if(!m&&(!(v>0)||h.currency&&h.currency!==i.currency||!Number.isFinite(Date.parse(h.timestamp))))throw Error("토스증권 종목 시세 미확인");
 let L=await u(p,String(h.timestamp),m,i.kind).catch(err=>{if(m)throw err;return null});
 Xa(a);
 return{symbol:p,price:v,currency:i.currency,change:L?v-L:null,changePercent:L?(v/L-1)*100:null,''')
 sub('const next=await watchRead140(d,acct,At,Eu,active);','const next=await stockWatch153(d,acct,c,At,direct153,Eu,active);')
 sub('let B=ee.current,he=await aL(I,W,Ea.current.get(W.id));','''let B=ee.current;
   if(equity153(f)&&v.external153){
     const confirmation=await direct153("quote",{instrument:f},W);
     if(B!==ee.current||d!==no.current)return;
     if(!accept153(f,confirmation,W.broker==="toss"))throw Error("주문 계좌의 종목 시세를 확인할 수 없습니다.");
   }
   let he=await aL(I,W,Ea.current.get(W.id));''')
 sub('`${vr(v.asOf)} ${Tl(v.asOf)}`','`${v.provider153==="toss"?"토스 · ":v.provider153==="kis"?"한투 · ":""}${vr(v.asOf)} ${Tl(v.asOf)}`')
 sub('function useTheory123(hooks,f,v,edit,contracts,rate,dividend){','function useTheory123(hooks,f,v,edit,contracts,rate,dividend,lookup153,owner153){')
 sub('daily126.bars:null,$s,ei);let ii=', 'daily126.bars:null,$s,ei,item=>optionalSpot153(c,At,item),c);let ii=')
 sub('rd(symbol,"us").then(rows=>rows.find(x=>x.symbol===symbol)).catch(()=>null)\n    .then(x=>Eu(x||stock)).then(q=>{',
 '''(lookup153?lookup153(stock):Promise.resolve(null)).then(existing=>existing||
    rd(symbol,"us").then(rows=>rows.find(x=>x.symbol===symbol)).catch(()=>null)
    .then(x=>Eu(x||stock))).then(q=>{''')
 sub('return ()=>{stale=true}\n },[key]);\n hooks.useEffect(()=>{\n   if(!active||history?.key!==key)return;', 'return ()=>{stale=true}\n },[key,owner153]);\n hooks.useEffect(()=>{\n   if(!active||history?.key!==key)return;')
 sub('async function equityMarket149(root){','async function equityMarket149(root,accounts,read){')
 sub('const [recent,daily,rates]=await Promise.all([yL(item,"1m","1d").catch(()=>null),','''const [recent,daily,rates]=await Promise.all([optionalSpot153(accounts,read,item).then(q=>q?
   {meta:{regularMarketPrice:q.price,regularMarketTime:Date.parse(q.asOf)/1000}}:yL(item,"1m","1d").catch(()=>null)),''')
 sub('function Desk152({asset,refresh,account,read})','function Desk152({asset,refresh,account,read,accounts})')
 sub('equityMarket149(root).then(x=>','equityMarket149(root,accounts,read).then(x=>')
 sub('},[root,now,refresh,retry]);','},[root,now,refresh,retry,accounts]);')
 sub('h(Desk152,{asset:selected,refresh,account:', 'h(Desk152,{asset:selected,refresh,accounts,account:')
 return s
