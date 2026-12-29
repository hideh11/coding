// Isolate chart reads from the order form, quote polling and the order book.
// Keying both the result and the effect prevents a previous symbol flashing.
function useEquity156(A,enabled,item,period,accounts,selected,read,revision,seq,epoch){
 const [state,set]=A.useState(null),reload=A.useRef(null);
 const key=[item.kind,item.symbol,item.exchange,period,seq,selected?.id,epoch.current,tn()].join("|");
 A.useEffect(()=>{
  if(!enabled){set(null);return}
  const generation=tn(),start=epoch.current;
  let stopped=false,busy=false,again=false;
  const valid=()=>!stopped&&start===epoch.current&&generation===tn();
  const write=(result,loading)=>{
   if(!valid())return;
   set(prev=>{
    const same=prev?.key===key&&prev.accounts===accounts;
    if(same&&loading&&prev.provider==="toss"&&prev.bars?.length>result?.bars?.length)return {...prev,loading};
    if(same&&prev.bars?.length&&result?.provider==="empty")return {...prev,loading,stale:true};
    if(same&&!result)return {...prev,loading};
    return {key,accounts,loading,bars:null,...result};
   });
  };
  const pull=async force=>{
   if(!valid())return;
   if(busy){if(force)again=true;return}
   busy=true;write(null,true);
   try{
    const data=await stockChart156({item,period,accounts,selected,read,valid,force,
      progress:partial=>write(partial,true)});
    if(data)write(data,false);
   }catch{write({provider:"empty",bars:[]},false)}
   finally{busy=false;if(again&&valid()){again=false;pull(true)}}
  };
  reload.current=()=>pull(true);
  pull(false);
  const update=()=>{if(!document.hidden)pull(false)};
  const timer=window.setInterval(update,60000);
  document.addEventListener("visibilitychange",update);
  return ()=>{stopped=true;reload.current=null;window.clearInterval(timer);document.removeEventListener("visibilitychange",update)};
 },[enabled,key,accounts,revision]);
 if(!enabled)return null;
 const view=state?.key===key&&state.accounts===accounts?state:{bars:null,loading:true};
 return {...view,reload:()=>reload.current?.()};
}
function source156(data,today){
 const {provider,sessions:s,loading,partial,stale}=data;
 const name=({toss:"토스",kis:"한투",public:"공개 시세",empty:"차트 수신 실패"})[provider]||"조회 중";
 const label=stale?"갱신 실패":loading&&provider?"불러오는 중":partial?"일부 수신":"";
 const current=today?usDay156(local141("America/New_York",Date.now())):s?.date;
 const session=(id,title)=>o.jsx("span",{"data-session":id,children:title+" "+(s[id]?s[id]+"봉":"—")},id);
 return o.jsxs("div",{className:"chartSource156","data-provider":provider||"pending",
  children:[o.jsx("span",{className:"sourceName156",children:"차트 · "+name}),
   s&&s.date===current&&o.jsxs("span",{className:"session156",children:[
    o.jsx("span",{children:s.date.slice(5).replace("-",".")+" ET · 1분봉"}),
    session("day","데이장"),session("pre","프리장")]}),
   label&&o.jsx("span",{children:label})]});
}
