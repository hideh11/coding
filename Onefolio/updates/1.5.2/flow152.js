// Resolve standard OCC symbols only. A daily public chart contributes volume
// exclusively, never an option price or an order instrument.
function seriesSymbol152(root,expiry,strike,side){
 const ticker=cleanRoot149(root).replace(".","");
 const k=Math.round(strike*1000);
 if(!/^[A-Z]{1,6}$/.test(ticker)||!historyDate152(expiry)||!validSpot152(strike)||
    Math.abs(strike*1000-k)>.00001||k>99999999||!["call","put"].includes(side))return "";
 return ticker+expiry.slice(2).replaceAll("-","")+(side==="call"?"C":"P")+String(k).padStart(8,"0");
}
async function publicVol152(root,expiry,strike,side,force=false){
 const symbol=seriesSymbol152(root,expiry,strike,side);
 if(!symbol)return [];
 const url="https://query1.finance.yahoo.com/v8/finance/chart/"+symbol+"?interval=1d&range=3mo";
 if(force)_s.delete(url);
 const data=await ld(url,300000);
 const feed=data?.chart?.result?.[0],meta=feed?.meta;
 if(data?.chart?.error||meta?.symbol!==symbol||meta.instrumentType!=="OPTION"||meta.currency!=="USD"||
    meta.exchangeTimezoneName!=="America/New_York")return [];
 const dates=feed.timestamp,values=feed.indicators?.quote?.[0]?.volume;
 if(!Array.isArray(dates)||!Array.isArray(values)||dates.length!==values.length)return [];
 return volumeRows152(dates.flatMap((time,i)=>Number.isFinite(time)&&countOI152(values[i])?
   [{day:local141("America/New_York",time*1000).slice(0,10),volume:values[i]}]:[]),expiry);
}
async function loadFlow152(args,ref){
 const active=args.active,balls={};
 const {root,expiry,strike}=args;
 for(const side of ["call","put"]){
   if(!active())return null;
   balls[side]=await publicVol152(root,expiry,strike,side,args.force).catch(()=>[]);
 }
 let provider=null;
 if(active()&&volumeAccess152(args.account)&&["call","put"].some(s=>!balls[s].some(x=>x.day===ref))){
   provider=await volumes152(args).catch(()=>null);
 }
 if(!active())return null;
 const result={};
 for(const side of ["call","put"]){
   const alt=provider?.[side]||[],primary=balls[side];
   const useKis=!primary.some(x=>x.day===ref)&&alt.some(x=>x.day===ref);
   result[side]={rows:useKis?alt:primary,source:useKis?"한투":primary.length?"Yahoo Finance":"—"};
 }
 return result;
}
function Flow152({root,expiry,history,strike,account,read,onJump}){
 const h=A.createElement,[value,set]=A.useState(null),[attempt,retry]=A.useState(0);
 const reader=A.useRef(read),retryFor=A.useRef("");
 reader.current=read;
 const ref=previousDay152(history.at(-1)?.day);
 const key=[root,expiry,strike,ref,attempt].join("|");
 const data=value?.key===key?value.data:null;
 A.useEffect(()=>{
   if(!strike||!ref)return;
   let live=true;
   const active=()=>live;
   const timer=setTimeout(()=>{
     const force=retryFor.current===key;
     retryFor.current="";
     loadFlow152({root,expiry,strike,account,read:reader.current,active,force},ref).then(next=>{
       if(live)set({key,data:next});
     }).catch(()=>{if(live)set({key,data:{}})});
   },420);
   return ()=>{live=false;clearTimeout(timer)};
 },[key,account]);
 const hits=increases152(history).slice(0,5);
 const lines=["call","put"].map(side=>flow152(history,strike,side,data?.[side]?.rows||[]));
 const format=n=>Number.isFinite(n)?fmt149(n,0):"—";
 const mult=v=>v==null?"—":fmt149(v,2)+"배";
 const metric=(title,fn)=>h("div",{className:"vGrid152",key:title},h("span",null,title),...lines.map(x=>h("b",{key:x.side},fn(x))));
 const label=x=>x.side==="call"?"콜":"풋";
 const change=x=>x.change===null?"—":(x.change>0?"+":"")+format(x.change);
 const days=x=>x.mean!=null?fmt149(x.mean,1)+" ("+x.days+"일)":x.days+"일 확보";
 return h("section",{className:"panel flow152"},
   h("div",{className:"head152"},h("h3",null,"외가격 OI 증가"),h("small",null,"같은 계약 · 상위 5개")),
   history.length>=2&&h("small",null,"최근 OI 조회일 "+history.at(-2).day.replaceAll("-",".")+" ~ "+history.at(-1).day.replaceAll("-",".")+" ET"),
   hits.length?h("div",{className:"hotList152"},hits.map(x=>
     h("button",{type:"button",key:x.strike,onClick:()=>onJump(x.strike),"aria-pressed":x.strike===strike},
       h("span",{className:x.side+"152"},label(x)+" "+fmt149(x.strike,3)),h("b",null,"+"+format(x.change)+"계약"),
       h("span",null,x.pct==null?"직전 0":"+"+fmt149(x.pct,1)+"%")))):
     h("p",null,history.length<2||!lines[0].consecutive?"연속된 두 거래일의 OI 기록이 필요합니다.":
      !history.at(-1)?.close?"기준 종가를 기다리는 중입니다.":"증가한 외가격 계약이 없습니다."),
   h("div",{className:"head152 vTop152"},h("h3",null,"거래량 · "+fmt149(strike,3)),
      h("small",null,ref?ref.replaceAll("-",".")+" ET":"기준일 대기")),
   !ref?h("p",null,"거래일에 OI를 조회하면 비교를 시작합니다."):
    !data?h("p",{role:"status"},"선택한 행사가의 거래량 조회 중…"):
    h(A.Fragment,null,
      h("div",{className:"vGrid152"},h("span",null,"계약 기준"),h("b",{className:"call152"},"콜"),h("b",{className:"put152"},"풋")),
      metric("기준일 거래량",x=>format(x.volume)),
      metric("직전 평균",days),metric("평균 대비",x=>mult(x.multiple)),metric("OI 증감",change),
      metric("자료",x=>data[x.side]?.source||"—"),
      lines.some(x=>x.volume===null)&&h("div",{className:"head152"},h("small",null,"일부 거래량 미확인"),h("button",{type:"button",onClick:()=>{retryFor.current=[root,expiry,strike,ref,attempt+1].join("|");retry(n=>n+1)}},"재조회")),
      lines.map(x=>h("p",{key:x.side,className:x.flag?"alert152":""},
        label(x)+" · "+(x.mismatch?"OI 증가가 거래량을 초과해 비교 보류":x.flag?"외가격 거래량 급증과 OI 증가 동시 관측":
        x.otm===false?"기준 종가에서 외가격 아님":x.otm===null?"기준 종가 미확인":
        x.volume===null?"거래량 미확인":x.multiple==null?"비교 거래량 부족 또는 평균 0":
        x.spike?(x.change===null?"거래량 급증 · OI 비교 대기":"거래량 급증 · OI 증가 기준 미달"):
        x.surge?"OI 급증 · 거래량 기준 미달":"급증 기준 미달")))),
   h("small",null,"거래량은 OI 조회일 직전 거래일 기준입니다. OI 증감은 연속 조회일만 비교합니다."));
}
