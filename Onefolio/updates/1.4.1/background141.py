"""Offer background recording only for connected live accounts in an unlocked session."""
HOOK=r'''
const background141=t.preferences?.backgroundAssets===true;
const allowed141=!!(background141&&t.vault&&Zt.length&&!wn&&!assetCapacity);
const [service141,setService141]=A.useState("off");
const ask141=A.useRef(false);
const recorder141=A.useRef(null);
const ticket141=A.useMemo(()=>({}),[allowed141,c]);
recorder141.current=allowed141?{epoch:ee.current,fo,ticket141}:null;
A.useEffect(()=>{
 const status=state=>setService141(state);
 const tick=()=>{
   const current=recorder141.current;
   if(current&&current.epoch===ee.current)return current.fo(current.ticket141)
 };
 window.__recordStatus141=status;
 window.__recordTick141=tick;
 return ()=>{
    if(window.__recordTick141===tick){
       delete window.__recordTick141; delete window.__recordStatus141;
       try{window.OnefolioRecorder?.configure(0,false)}catch{}
    }
 }
},[]);
A.useEffect(()=>{
 const api=window.OnefolioRecorder,ask=ask141.current;
 if(!background141||allowed141)ask141.current=false;
 if(typeof api?.configure!=="function"){if(allowed141)setService141("error");return}
 try{
   if(!allowed141)setService141("off");
   api.configure(allowed141?period134:0,allowed141&&ask)
 }catch{setService141("error")}
},[background141,allowed141,period134]);
const backgroundText141=!background141?"켜면 다른 앱을 사용하는 동안에도 자산을 저장합니다.":!Zt.length||!t.vault||wn?"실전 계좌 연결 후 시작합니다.":
 assetCapacity?"저장 한도에 도달했습니다. 이전 기록을 정리해 주세요.":
 service141==="running"?period134+"분 간격으로 조회합니다. 앱을 종료하면 멈춥니다.":
 service141==="error"?"기록 서비스를 시작하지 못했습니다. 껐다가 다시 켜 주세요.":
 service141==="timeout"?"Android 실행 시간 제한으로 중단되었습니다. 앱을 다시 열면 재개됩니다.":"기록 서비스를 준비 중입니다.";
'''
CONTROL=r'''o.jsxs("div",{className:"setting-option recorder141",children:[
    o.jsxs("div",{children:[o.jsx("strong",{children:"백그라운드 자산 기록"}),
      o.jsxs("div",{className:"recordStatus141",role:"status",children:[
         backgroundText141,
         allowed141&&service141==="running"&&o.jsx("div",{children:u==="저장하지 못함"?"기기에 저장하지 못했습니다.":
           reason133||(!Yt.length?"첫 기록 대기 중":saved141===t.snapshots?"최근 저장 "+vr(Yt.at(-1).timestamp)+" "+Tl(Yt.at(-1).timestamp):"기기에 저장 중…")})]})]}),
    o.jsx("button",{type:"button",role:"switch","aria-label":"백그라운드 자산 기록","aria-checked":background141,
      onClick:()=>{
        ask141.current=!background141;
        l(state=>({...state,preferences:{...state.preferences,backgroundAssets:!background141}}))
      },children:o.jsx("span",{})})
 ]}),'''
def patch(s):
    anchor='(0,A.useEffect)(()=>{\n  if(!Zt.length||wn)return;\n  const timer=window.setInterval(()=>{if(!document.hidden)fo()},period134*60000);'
    ctl='o.jsxs("div",{className:"setting-option",style:{flexWrap:"wrap",gap:10},children:[\n o.jsx("strong",{children:"자산 자동 저장 간격"})'
    assert s.count(anchor)==s.count(ctl)==1
    s=s.replace(anchor,HOOK+anchor.replace('if(!Zt.length||wn)','if(!Zt.length||wn||(allowed141&&service141==="running"))'))
    s=s.replace('},[c,m,wn,period134]);','},[c,m,wn,period134,allowed141,service141]);')
    # A native end-of-session must not trigger the device vault's automatic reconnect effect.
    opening="if(!r||!Qs.current||!t.vault||c.length)return;"
    assert s.count(opening)==s.count('Wh=()=>{Bu(),')==1
    s=s.replace('function ih(){','function ih(){const ended141=A.useRef(false);')
    s=s.replace(opening,opening.replace('if(!r','if(ended141.current||!r'))
    s=s.replace('Wh=()=>{Bu(),','Wh=()=>{ended141.current=true;Bu(),')
    s=s.replace('const fo=()=>{','const fo=(source141=null)=>{').replace('running.job=onefolioRefreshAssets()', 'running.job=onefolioRefreshAssets(false,source141)')
    s=s.replace('let onefolioRefreshAssets=async(d=!1)=>{','let onefolioRefreshAssets=async(d=!1,source141=null)=>{')
    s=s.replace('l(current=>onefolioAssetAppend(current,marked118(B,','l(current=>source141&&(recorder141.current?.ticket141!==source141||!current.preferences?.backgroundAssets)?current:onefolioAssetAppend(current,marked118(B,')
    s=s.replace('const ended141=A.useRef(false);','const ended141=A.useRef(false),[saved141,setSaved141]=A.useState(null);')
    s=s.replace('Qc(t).then(x=>s(', 'Qc(t).then(()=>setSaved141(t.snapshots)).then(x=>s(')
    return s.replace(ctl,CONTROL+ctl)
