"""Automatically record complete, live valuations using the existing device store."""
AUTO = r'''
function onefolioAssetFull(state) {
  return state.snapshots.length>=2000 || JSON.stringify(state).length>=900000;
}
function onefolioAssetAppend(state, balances, when, id){
  const real=state.accounts.filter(a=>a.environment==="real");
  if(!real.length || real.length!==balances.length || !state.vault) return state;
  const byId=new Map(balances.map(row=>[row?.accountId,row]));
  if(byId.size!==real.length) return state;
  const accounts=[];
  let totalKRW=0;
  for(const {id,name} of real){
    const row=byId.get(id);
    if(!row || row.partial || !Number.isFinite(row.totalKRW) || (row.currency && row.currency!=="KRW"))return state;
    totalKRW+=row.totalKRW;
    accounts.push({id,name,totalKRW:row.totalKRW});
  }
  if(!Number.isFinite(totalKRW))return state;
  const previous=state.snapshots[state.snapshots.length-1];
  if(previous?.source==="live" && !previous.partial && previous.accounts.length===accounts.length &&
     previous.accounts.every(a=>byId.has(a.id)&&byId.get(a.id).totalKRW===a.totalKRW)){
    const elapsed=when-Date.parse(previous.timestamp);
    if(elapsed>=0 && elapsed<240000) return state;
  }
  if(onefolioAssetFull(state))return state;
  const record={id,timestamp:new Date(when).toISOString(),source:"live",accounts,totalKRW,partial:false};
  return {...state,snapshots:[...state.snapshots,record]};
}
const assetBusy=(0,A.useRef)(null);
const assetCapacity=(0,A.useMemo)(()=>onefolioAssetFull(t),[t]);
const fo=()=>{
  if(assetBusy.current?.epoch===ee.current && assetBusy.current.accounts===c)return assetBusy.current.job;
  const running={epoch:ee.current, accounts:c};
  assetBusy.current=running;
  running.job=onefolioRefreshAssets().finally(()=>{if(assetBusy.current===running)assetBusy.current=null});
  return running.job;
};
(0,A.useEffect)(()=>{
  if(!Zt.length||wn)return;
  const timer=window.setInterval(()=>{if(!document.hidden)fo()},300000);
  return ()=>window.clearInterval(timer);
},[c,m,wn]);
let onefolioRefreshAssets=async(d=!1)=>{
'''
def patch(s):
    def sub(old,new):
        nonlocal s
        assert s.count(old)==1,old
        s=s.replace(old,new)
    def ko(x):
        return ''.join(('\\u%04X'%ord(ch) if ord(ch)>127 else ch) for ch in x)
    sub('let fo=async(d=!1)=>{', AUTO)
    i=s.index(',d)if(he.length||B.some(de=>de.totalKRW==null)')
    j=s.index('Le(!1)},Kd=async()=>',i)
    s=s[:i]+r''',!he.length&&B.length===Zt.length&&!wn){
  const captured=Date.now(),id=crypto.randomUUID();
  l(current=>onefolioAssetAppend(current,B,captured,id));
}
'''+s[j:]
    i=s.index(',(0,o.jsxs)("button",{className:"button primary",disabled:U,onClick:()=>fo(!0)')
    j=s.index(']})',i)+3
    s=s[:i]+s[j:]
    sub(ko('첫 기록을 저장해 보세요'),'기록 대기')
    sub('children:Yt.length?`','children:assetCapacity?"자동 기록 중단 · 저장 한도 도달":Yt.length?`')
    if ko('직접 기록한 총 평가금액 추이') in s:
        sub(ko('직접 기록한 총 평가금액 추이'),'총 평가금액 추이')
    return s
