"""Patch Onefolio 1.1.2 bundled cache. Requires onefolioKey in the same enclosing scope."""
CACHE=r'''
const onefolioTokenPrefix="onefolio.token.v1.";
function onefolioClearTokens(){
  try {
    for(let i=localStorage.length-1;i>=0;i--){
      const k=localStorage.key(i);
      if(k?.startsWith(onefolioTokenPrefix)) localStorage.removeItem(k);
    }
  }catch{}
}
function onefolioForgetToken(key){
  try {localStorage.removeItem(onefolioTokenPrefix+key)}catch{}
}
async function onefolioForgetAccount(account){
  if(!account)return;
  try {onefolioForgetToken(await CL({credentials:Ln(account)}))}catch{}
}
async function onefolioTokenDisk(key,generation,token){
  const name=onefolioTokenPrefix+key;
  const aad=new TextEncoder().encode(name);
  try{
    const stored=token?null:localStorage.getItem(name);
    if(!token&&!stored)return;
    const aes=await onefolioKey(true,"tokens");
    if(token){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=new TextEncoder().encode(JSON.stringify({accessToken:token.accessToken,expiresAt:token.expiresAt}));
      const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad},aes,data);
      if(generation===Ts)localStorage.setItem(name,JSON.stringify({iv:[...iv],data:[...new Uint8Array(bytes)]}));
    }else{
      const item=JSON.parse(stored);
      const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(item.iv),additionalData:aad},aes,new Uint8Array(item.data));
      const result=JSON.parse(new TextDecoder().decode(bytes));
      if(ud(result)&&typeof result.accessToken==="string"&&result.accessToken.length<=10000)return result;
      if(generation===Ts)onefolioForgetToken(key);
    }
  }catch{
    if(generation===Ts&&!token)onefolioForgetToken(key);
  }
}
async function od(e,mint){
  const generation=Ts,key=await CL(e);
  Xa(generation);
  const known=ot.get(key);
  if(ud(known))return known;
  if(As.has(key))return As.get(key);
  const pending=(async()=>{
    const restored=await onefolioTokenDisk(key,generation);
    Xa(generation);
    let current=restored;
    if(!current){
      current=await mint();
      Xa(generation);
      if(!ud(current))throw new Error("유효한 인증 토큰을 발급받지 못했습니다.");
      await onefolioTokenDisk(key,generation,current);
      Xa(generation);
    }
    if(ot.size>=128)ot.delete(ot.keys().next().value);
    ot.set(key,current);
    return current;
  })();
  As.set(key,pending);
  try{return await pending}finally{if(As.get(key)===pending)As.delete(key)}
}
async function sd(e,rejected){
  const generation=Ts,key=await CL(e);
  Xa(generation);
  if(ot.get(key)?.accessToken===rejected.accessToken){
    ot.delete(key);onefolioForgetToken(key);
  }
}
let onefolioLedgerQueue=Promise.resolve(),onefolioLastRead=-Infinity;
function onefolioLedgerSlot(generation){
  const slot=onefolioLedgerQueue.then(async()=>{
    Xa(generation);
    let wait;
    while((wait=onefolioLastRead+550-performance.now())>0){
      await new Promise(resolve=>setTimeout(resolve,Math.ceil(wait)));
      Xa(generation);
    }
    onefolioLastRead=performance.now();
  });
  onefolioLedgerQueue=slot.catch(()=>{});
  return slot;
}
'''
def patch(s):
    def replace(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    start=s.index("async function od(e,a)")
    end=s.index("var _={};",start)
    s=s[:start]+CACHE+s[end:]
    replace('if(await Qc(I),l(I),d!==ee.current)return;Bu(),','if(await Qc(I),l(I),d!==ee.current)return;Bu();if(x.length)await onefolioForgetAccount(c.find(b=>b.id===Z.id));else onefolioClearTokens();')
    replace('if(await Qc(Za),l(Za),d!==ee.current)return;Bu(),','if(await Qc(Za),l(Za),d!==ee.current)return;Bu();if(I&&(I.appKey!==x.appKey||I.appSecret!==x.appSecret||I.environment!==x.environment||I.broker!==x.broker))await onefolioForgetAccount(I);')
    replace('let n=async(i,m,p,f="GET")=>','let n=async(i,m,p,f="GET",refreshed=false)=>')
    replace('let v;try{v=await fetch(h,','if(f==="GET"&&i.includes("/trading/")){await onefolioLedgerSlot(a);Xa(a)}const sentToken=r;let v;try{v=await fetch(h,')
    replace('if(!v.ok||String(L.rt_cd)!=="0")throw(v.status===401||["EGW00121","EGW00123"].includes(L.msg_cd))&&await sd(e),new Error(uw(L,v.status,t,r.accessToken));','''if(!v.ok||String(L.rt_cd)!=="0"){
      Xa(a);
      if(v.status===401||["EGW00121","EGW00123"].includes(L.msg_cd)){
        await sd(e,sentToken);Xa(a);
        if(f==="GET"&&!refreshed){r=await od(e,()=>sw(e));Xa(a);return n(i,m,p,f,true)}
      }
      throw new Error(uw(L,v.status,t,sentToken.accessToken));
    }''')
    replace('function n(i,m,p,f=!1)','function n(i,m,p,f=!1,refreshed=false)')
    replace('let h={Authorization:`Bearer ${t.accessToken}`};','const sentToken=t;let h={Authorization:`Bearer ${t.accessToken}`};')
    replace(r'throw L instanceof Error&&L.message.includes("\uC778\uC99D\uC774 \uB9CC\uB8CC")&&await sd(e),L','''Xa(a);if(L instanceof Error&&L.message.includes("인증이 만료")){
      await sd(e,sentToken);Xa(a);
      if(p===void 0&&!refreshed){t=await od(e,()=>Sw(e));Xa(a);return n(i,m,p,f,true)}
    }throw L''')
    return s
if __name__=='__main__':
    from pathlib import Path
    Path('/tmp/tokenpatched.js').write_text(patch(Path('/tmp/one.js').read_text()))
