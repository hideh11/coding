const background141=t.preferences?.backgroundAssets===true;
const capable142=!!(background141&&t.vault&&Zt.length&&!wn&&!assetCapacity);
const [,refresh142]=A.useState(0);
const hours142=market142();
const allowed141=!!(capable142&&hours142.until);
const [service141,setService141]=A.useState("off");
const ask141=A.useRef(false);
const recorder141=A.useRef(null);
const ticket141=A.useMemo(()=>({}),[allowed141,c,hours142.until]);
recorder141.current=allowed141?{epoch:ee.current,fo,ticket141,until:hours142.until}:null;
A.useEffect(()=>{
 const status=state=>setService141(state);
 const tick=()=>{
   const current=recorder141.current;
   if(!current||current.epoch!==ee.current)return;
   if(market142().until!==current.until){window.__marketChanged142?.();return}
   return current.fo(current.ticket141)
 };
 window.__recordStatus141=status;
 window.__recordTick141=tick;
 return ()=>{
    if(window.__recordTick141===tick){
       delete window.__recordTick141; delete window.__recordStatus141;
       try{window.OnefolioRecorder?.market?.(0,0);window.OnefolioRecorder?.configure(0,false)}catch{}
    }
 }
},[]);
A.useEffect(()=>{
 const api=window.OnefolioRecorder,ask=ask141.current;
 if(!background141||capable142)ask141.current=false;
 if(typeof api?.configure!=="function"){if(allowed141)setService141("error");return}
 try{
   if(!allowed141)setService141("off");
   api.market?.(allowed141?hours142.until:0,capable142?hours142.nextOpen:0);
   api.configure(allowed141?period134:0,capable142&&ask)
 }catch{setService141("error")}
},[background141,capable142,period134,hours142.until,hours142.nextOpen]);
A.useEffect(()=>{
 if(!Zt.length||wn)return;
 let timer,disposed=false;
 function update(){
    if(disposed)return;
    clearTimeout(timer);
    const now=Date.now(),fresh=market142(now);
    if(fresh.until!==hours142.until||fresh.nextOpen!==hours142.nextOpen){
       refresh142(n=>n+1);return
    }
    timer=setTimeout(update,Math.max(1,(fresh.until||fresh.nextOpen)-now));
    timer?.unref?.()
 }
 window.__marketChanged142=update;
 document.addEventListener?.("visibilitychange",update);
 window.addEventListener?.("pageshow",update);
 update();
 return ()=>{
   disposed=true;clearTimeout(timer);
   if(window.__marketChanged142===update)delete window.__marketChanged142;
   document.removeEventListener?.("visibilitychange",update);
   window.removeEventListener?.("pageshow",update)
 }
},[c,wn,hours142.until,hours142.nextOpen]);
const lastWindow142=A.useRef(hours142.until);
A.useEffect(()=>{
 const previous=lastWindow142.current;
 lastWindow142.current=hours142.until;
 if(previous===hours142.until||!hours142.until||!Zt.length||wn||assetCapacity)return;
 if(market142().until!==hours142.until)return;
 if(allowed141)fo(ticket141);
 else if(!document.hidden)fo()
},[hours142.until]);
const backgroundText141=!background141?"켜면 미국 지수선물 거래 시간에만 자산을 기록합니다.":!Zt.length||!t.vault||wn?"실전 계좌 연결 후 시작합니다.":
 assetCapacity?"저장 한도에 도달했습니다. 이전 기록을 정리해 주세요.":
 !hours142.until?"미국 지수선물 휴장 중 · 재개 예정 "+reopen142(hours142.nextOpen):
 service141==="running"?period134+"분 간격으로 조회합니다. 앱을 종료하면 멈춥니다.":
 service141==="waiting"?"앱을 열면 정기 기록 서비스가 재개됩니다.":
 service141==="error"?"기록 서비스를 시작하지 못했습니다. 껐다가 다시 켜 주세요.":
 service141==="timeout"?"Android 실행 시간 제한으로 중단되었습니다. 앱을 다시 열면 재개됩니다.":"기록 서비스를 준비 중입니다.";
(0,A.useEffect)(()=>{
  if(!Zt.length||wn||!hours142.until||(allowed141&&service141==="running"))return;
  const timer=window.setInterval(()=>{
    if(document.hidden)return;
    if(market142().until===hours142.until)fo();
    else window.__marketChanged142?.()
  },period134*60000);
  return ()=>window.clearInterval(timer);
},[c,m,wn,period134,allowed141,service141,hours142.until]);
