"""Preserve shared authentication on account changes without authorizing stale actions."""
def patch(s):
    def sub(old,new):
        nonlocal s
        if s.count(old)!=1:
            raise ValueError('Unexpected account patch anchor: '+old)
        s=s.replace(old,new)
    # Invalidate broker requests and order contexts on every mutation. Only a
    # full lock/reset (or final deletion) should discard unrelated credentials.
    sub('function Bu(){Ts++,ot.clear(),As.clear(),an.clear()}',
        'function Bu(retain=false){Ts++;an.clear();if(retain!==true){ot.clear();As.clear()}}')
    sub('async function onefolioForgetAccount(account){\n  if(!account)return;\n  try {onefolioForgetToken(await CL({credentials:Ln(account)}))}catch{}\n}', '''
async function onefolioForgetAccount(account,remaining=[]){
  if(!account)return;
  const old={...account,appKey:account.appKey.trim(),appSecret:account.appSecret.trim()};
  if(remaining.some(row=>row.broker===old.broker&&row.environment===old.environment&&
     row.appKey.trim()===old.appKey.trim()&&row.appSecret.trim()===old.appSecret.trim()))return;
  const key=await CL({credentials:old});
  As.delete(key);ot.delete(key);onefolioForgetToken(key);
}''')
    # In-flight token issuance can finish for a retained credential. Never
    # allow a deleted pending job to repopulate the cache, even after re-add.
    start=s.index('async function onefolioTokenDisk(key,generation,token){')
    end=s.index('async function od(e,mint)',start)
    disk=s[start:end].replace('(key,generation,token)','(key,active,token)').replace('generation===Ts','active()')
    s=s[:start]+disk+s[end:]
    sub('const pending=(async()=>{\n    const restored=await onefolioTokenDisk(key,generation);\n    Xa(generation);',
        '''let pending;
  const active=()=>As.has(key)&&As.get(key)===pending;
  const check=()=>{if(!active())throw new Error("연결 정보가 변경되었습니다.")};
  pending=(async()=>{
    await Promise.resolve();
    check();
    const restored=await onefolioTokenDisk(key,active);
    check();''')
    sub('current=await mint();\n      Xa(generation);','current=await mint();\n      check();')
    sub('await onefolioTokenDisk(key,generation,current);\n      Xa(generation);','await onefolioTokenDisk(key,active,current);\n      check();')
    sub('if(As.has(key))return As.get(key);','if(As.has(key)){const result=await As.get(key);Xa(generation);return result}')
    sub('try{return await pending}finally{if(As.get(key)===pending)As.delete(key)}','try{const result=await pending;Xa(generation);return result}finally{if(As.get(key)===pending)As.delete(key)}')
    sub('Bu();if(I&&(I.appKey!==x.appKey||I.appSecret!==x.appSecret||I.environment!==x.environment||I.broker!==x.broker))await onefolioForgetAccount(I);',
        'Bu(true);if(I)await onefolioForgetAccount(I,de);if(d!==ee.current)return;')
    sub('Bu();if(x.length)await onefolioForgetAccount(c.find(b=>b.id===Z.id));else onefolioClearTokens();',
        'Ue("");Bu(x.length>0);if(x.length)await onefolioForgetAccount(c.find(b=>b.id===Z.id),x);else onefolioClearTokens();if(d!==ee.current)return;')
    sub('i(x),p(x[0]?.id??""),Ea.current.delete(Z.id)','i(x),p(prev=>x.some(row=>row.id===prev)?prev:x[0]?.id??""),Ea.current.delete(Z.id),Tr(prev=>{const next={...prev};delete next[Z.id];return next})')
    sub('finally{Tn.current.delete(b.id)}','finally{if(Tn.current.get(b.id)===he)Tn.current.delete(b.id)}')
    return s
