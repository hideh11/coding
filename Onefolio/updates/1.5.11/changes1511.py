"""Onefolio 1.5.11. Isolate OCC transport, validation and snapshot handling."""
from pathlib import Path

def patch(source):
    def replace(before,after):
        nonlocal source
        if source.count(before)!=1:
            raise ValueError('Unexpected 1.5.10 input near '+before[:74])
        source=source.replace(before,after)
    def section(left,right,new):
        start=source.index(left)
        replace(source[start:source.index(right,start+len(left))],new)
    section('   const r=await fetch(url,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(11500)});',
            '   if(publicCache145.size>=12)', '''   let text;
   if(occRoute149.test(url))text=await fetchOcc1511(url);
   else{
     const r=await fetch(url,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(11500)});
     if(!r.ok)throw Error("공개 자료 조회 실패");
     text=await r.text();
     if(!text||text.length>1500000)throw Error("응답 길이 오류");
   }
''')
    section('  const lines=text.split(/\\r?\\n/),map=new Map();','  for(const line of lines){',r'''  const lines=String(text??"").trimStart().split(/\r\n?|\n/),map=new Map();
  if(lines[0]?.trim().replace(/\s+/g," ").toUpperCase()!=="SERIES SEARCH RESULTS FOR "+root ||
    !lines.slice(0,24).some(line=>/^\s*Product\s*Symbol\s+year\s+Month\s+Day\s+Integer\s+Dec\s+C\/P\s+Call\s+Put\s+Position\s+Limit/i.test(line)))return map;
''')
    replace('    const strike=Number(whole)*1000+Number(frac);','''    const epoch=Date.parse(expiry+"T00:00:00Z");
    if(!Number.isFinite(epoch)||new Date(epoch).toISOString().slice(0,10)!==expiry)continue;
    const strike=Number(whole)*1000+Number(frac);''')
    section('async function occChain151(','// Local option history 152.',Path(__file__).with_name("occ1511.js").read_text()+'\n')
    replace(' const session=sessionDate152(day);',' const session=!chain.saved&&sessionDate152(day);')
    replace('!session&&h("small",{className:"src152"}','!session&&!chain.saved&&h("small",{className:"src152"}')
    replace(' const observed=A.useRef(refresh);',''' const observed=A.useRef(refresh),[status1511,report1511]=A.useState({loading:true});''')
    replace('   occChain151(root,()=>alive,force).then(value=>{if(alive)setChain(value)}).catch(()=>{if(alive)setChain({error:true,rows:[]})});','''   let done=false;
   report1511({loading:true});
   const retain=prev=>prev&&recentOcc1511(prev.at)&&prev.rows.some(x=>x.expiryMs>Date.now())?
     (prev.saved?prev:{...prev,saved:true}):null;
   setChain(retain);
   const cache=restoreOcc1511(root);
   cache.then(saved=>{
     if(alive&&!done&&saved)setChain(prev=>prev&&prev.at>=saved.at?prev:saved);
   });
   occChain151(root,()=>alive,force).then(value=>{
     if(!alive)return;
     done=true;
     setChain(value);
     report1511({});
   }).catch(async e=>{
     const saved=await cache;
     if(!alive)return;
     done=true;
     setChain(prev=>retain(prev)||saved);
     report1511({error:e?.occ1511?e.message:"옵션 자료를 처리할 수 없습니다."});
   });''')
    replace('   for(const item of chain?.rows||[]){','''   if(chain?.saved&&!recentOcc1511(chain.at))return dates;
   for(const item of chain?.rows||[]){''')
    replace('const reload=()=>{setChain(null);again(x=>x+1);tick(Date.now())};','const reload=()=>{again(x=>x+1);tick(Date.now())};')
    section('     !chain?h("p",{role:"status"},"옵션 체인 조회 중…")','     h(Help152)),','''     h(Notice1511,{root,chain,status:status1511,expiry,reload}),
''')
    return source

def styles(css):
    return css+"""
.occ1511{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:10px 0;min-width:0}
.occ1511 p,.occ1511 small{margin:0;line-height:1.55;overflow-wrap:anywhere;word-break:keep-all;max-width:100%}
.occ1511 p{flex:1 1 230px;font-size:.9rem}
.occ1511 small{flex-basis:100%;font-size:.82rem;font-weight:600}
.occ1511 button{min-height:40px;padding:7px 14px}
"""
