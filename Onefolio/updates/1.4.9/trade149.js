// Reference valuation only. Never write an estimate into an order ticket.
function tradeBase149(row,data,now,rate){
  if(!row||!(row.expiryMs>now)||!Number.isFinite(row.expiryMs))return null;
  const spec=indexFutures148.find(s=>s.root===row.root);
  const month=/^(ES|NQ)([HMUZ])(\d\d)$/.exec(row.underlyingSymbol||"");
  if(!spec||!month||month[1]!==row.root)return null;
  const front=front148(row.root,now);
  const target=front148(row.root,Date.UTC(2000+Number(month[3]),"HMUZ".indexOf(month[2])*3+2,1));
  if(target.symbol!==row.underlyingSymbol||target.expiryMs<front.expiryMs||row.expiryMs>target.expiryMs)return null;
  const roll=target.expiryMs!==front.expiryMs;
  const base={symbol:target.symbol,front:front.symbol,roll,yieldGuess:spec.yieldGuess};
  if(!data||!Number.isFinite(data.price)||data.price<=0||!Number.isFinite(data.ms)||
     now<data.ms||now-data.ms>4*day142||front.symbol!==data.contract?.symbol||
     front.expiryMs!==data.contract.expiryMs||front148(row.root,data.ms).symbol!==front.symbol)return base;
  // Match the option's underlying quarter, not the option's expiration month.
  const price=roll?data.price*Math.exp((rate-spec.yieldGuess)*(target.expiryMs-front.expiryMs)/(365*day142)):data.price;
  if(!Number.isFinite(price)||price<=0)return base;
  return {...base,price,ms:data.ms};
}
function tradePrice149(item,future,days,volPct,ratePct){
  const values=[future,days,volPct,ratePct];
  if(!values.every(x=>typeof x==="number"||typeof x==="string"&&x.trim()!==""))return null;
  const [price,term,vol,rate]=values.map(Number);
  if(![price,term,vol,rate,item?.strike].every(Number.isFinite)||price<=0||term<=0||vol<=0||item.strike<=0||
     !["call","put"].includes(item.optionType))return null;
  try{
    // Black-76 equals the existing BSM engine with q = r. For a fixed
    // futures price rho differentiates both discounted legs together.
    const theory=xL({spot:price,strike:item.strike,timeToExpiryYears:term/365,volatility:vol/100,
      riskFreeRate:rate/100,dividendYield:rate/100,optionType:item.optionType});
    const greeks=greeks128(item,price,term,vol,rate,rate);
    if(!Number.isFinite(theory)||theory<0||!greeks)return null;
    greeks.rho=-(term/365)*theory/100;
    return Number.isFinite(greeks.rho)?{theory,greeks}:null;
  }catch{return null}
}
// Other futures options use the exact listed future. Never infer that future
// from an option code month (e.g. a February option can exercise into March).
async function otherListing149(item,active){
  if(["ES","NQ"].includes(item.underlying)||item.optionUnderlyingType!=="future")return null;
  const source=await $c("focode.mst",false);
  for await(const raw of ed(source.stream,source.expectedBytes)){
    if(!active())break;
    if(raw.length<344||raw[0]!==item.symbol.charCodeAt(0)||Ye(raw,0,32)!==item.symbol)continue;
    const found=ad("focode.mst",raw);
    if(!found||["kind","exchange","currency","optionUnderlyingType","optionType","strike","underlying"]
      .some(k=>found[k]!==item[k]))return null;
    const code=Ye(raw,248,280),date=Ye(raw,37,45);
    const expiry=iso117(date);
    const civil=expiry?Date.parse(expiry+"T00:00Z"):null;
    const underlyingSymbol=code&&Ye(raw,280,312)===code?code:"";
    const row={symbol:item.symbol,root:item.underlying,underlyingSymbol,expiry,civil,
      // The day boundary only guards against a past contract. No fictitious
      // exchange-specific expiry time is used to value these options.
      expiryMs:civil?chicago142(civil+day142):Infinity,
      multiplier:found.multiplier,other:true};
    if(!underlyingSymbol||!active())return row;
    const future=await td(underlyingSymbol,"future-us",false).catch(()=>null);
    if(future?.verified&&future.kind==="future-us"&&future.exchange===item.exchange&&
       future.currency===item.currency&&future.symbol===underlyingSymbol&&future.underlying===item.underlying)
      row.instrument=future;
    return row;
  }
  return null;
}
function otherDays149(row,now){
  if(!row.civil)return "";
  const dayUTC=Math.floor(now/day142)*day142;
  const today=now<chicago142(dayUTC)?dayUTC-day142:dayUTC;
  return row.civil>today?(row.civil-today)/day142:"";
}
async function otherQuote149(row,account,read){
  if(!row?.instrument||!row.other||account?.broker!=="kis"||account.productCode!=="08"||
     account.environment!=="real"||row.expiryMs<=Date.now())return null;
  const quote=await read("quote",{instrument:row.instrument},account);
  if(quote?.symbol!==row.underlyingSymbol||!Number.isFinite(quote.price)||quote.price<=0)return null;
  return {symbol:quote.symbol,price:quote.price,ms:Date.now(),account:account.id};
}
function futureTheory149({item,data,limit,read,account,rateHint}){
  const [row,setRow]=A.useState(undefined);
  const [manual,edit]=A.useState({});
  const [retry,refresh]=A.useState(0);
  const [,tick]=A.useState(0);
  const [quote,setQuote]=A.useState(null);
  const indexed=["ES","NQ"].includes(item.underlying);
  A.useEffect(()=>{
    let closed=false;
    setRow(undefined);
    const active=()=>!closed;
    const task=indexed?chain149(item.underlying,active,Date.now(),true).then(rows=>{
      if(closed)return null;
      const matches=rows.filter(x=>x.symbol===item.symbol&&x.side===item.optionType&&
        x.strike===item.strike&&x.root===item.underlying);
      return matches.length===1?matches[0]:null;
    }):otherListing149(item,active);
    task.then(value=>{if(!closed)setRow(value)}).catch(()=>{if(!closed)setRow(null)});
    return ()=>{closed=true};
  },[item.symbol,item.underlying,item.optionType,item.strike,retry]);
  A.useEffect(()=>{
    setQuote(null);
    if(!row?.instrument||indexed||!account||manual.future!==undefined)return;
    let closed=false,timer;
    const update=async()=>{
      if(closed||row.expiryMs<=Date.now())return;
      if(!document.hidden){
        const next=await otherQuote149(row,account,read).catch(()=>null);
        if(!closed)setQuote(next);
      }
      if(!closed)timer=window.setTimeout(update,30000);
    };
    update();
    return ()=>{closed=true;window.clearTimeout(timer)};
  },[row,account?.id,account?.environment,manual.future!==undefined]);
  A.useEffect(()=>{
    if(!row)return;
    let timer;
    const update=()=>{
      const ms=row.expiryMs-Date.now();
      if(ms>0)timer=window.setTimeout(()=>{tick(i=>i+1);update()},Math.min(30000,ms+1));
    };
    update();
    return ()=>window.clearTimeout(timer);
  },[row]);
  const now=Date.now();
  const rateAuto=data?.rate??rateHint;
  const rateValid=Number.isFinite(rateAuto);
  const rate=manual.rate??(rateValid?rateAuto*100:0);
  const volValid=indexed&&Number.isFinite(data?.vol)&&data.vol>0;
  const vol=manual.vol??(volValid?data.vol*100:20);
  const validQuote=quote&&quote.symbol===row?.underlyingSymbol&&quote.account===account?.id&&now-quote.ms<90000;
  const base=indexed?tradeBase149(row,data,now,Number(rate)/100):row?.expiryMs>now?
    (validQuote?quote:{symbol:row.underlyingSymbol||row.root}):null;
  const future=manual.future??base?.price??"";
  const days=manual.days??(row?(indexed?(row.expiryMs-now)/day142:otherDays149(row,now)):"");
  const result=base&&tradePrice149(item,future,days,vol,rate);
  const direct=Object.keys(manual).length>0;
  const stale=base?.ms&&now-base.ms>15*60000;
  const note=text=>o.jsx("p",{className:"micro-note",children:text});
  const input=(key,label,value)=>o.jsxs("label",{className:"field-label",children:[
    label+(manual[key]!==undefined?" · 직접":" · 자동"),
    o.jsx("input",{"aria-label":"이론가 "+label,type:"number",min:key==="rate"?undefined:"0",step:"any",
      value:typeof value==="number"?Number(value.toFixed(8)):value,
      placeholder:"직접 입력",onChange:event=>{
        const next=event.target.value;
        edit(prev=>({...prev,[key]:next}));
      }})]},key);
  const money=x=>re(x,"USD");
  const status=row===undefined?"기초선물과 만기를 확인 중입니다.":row&&row.expiryMs<=now?"만기가 지났습니다.":"기초선물이나 만기를 확인할 수 없습니다.";
  return o.jsxs("div",{className:"option-theory theory149",children:[
    o.jsxs("div",{className:"panel-title",children:[
      o.jsx("h3",{children:"Black-76 이론가"}),o.jsx(Sa,{children:direct?"직접 수정":"참고값"})
    ]}),
    !base?o.jsxs(o.Fragment,{children:[note(status),row===null&&o.jsx("button",{type:"button",className:"reset123",onClick:()=>refresh(i=>i+1),children:"다시 확인"})]}):
    o.jsxs(o.Fragment,{children:[
      o.jsxs("div",{className:"theory-price",children:[
        o.jsx("strong",{children:result?money(result.theory)+" pt":"—"}),
        result&&Number.isFinite(row.multiplier)&&row.multiplier>0&&o.jsx("span",{children:"계약당 "+money(result.theory*row.multiplier)+" USD"})
      ]}),
      note(base.symbol+" "+(manual.future!==undefined?"직접 입력":!indexed?"선물 시세":base.roll?"참고가":"선물가")+" · "+
        (Number(future)>0?money(Number(future))+" pt":"자료 없음")),
      manual.future===undefined&&base.ms&&note((!indexed?"KIS 지연 시세 조회 · ":stale?"지연 · ":"")+new Date(base.ms).toLocaleString("ko-KR",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Seoul"})+" KST"),
      manual.future===undefined&&base.roll&&base.price&&note(base.front+" 기준 · 배당률 연 "+(base.yieldGuess*100).toFixed(1)+"% 가정"),
      !indexed&&manual.days===undefined&&note(days?row.expiry+" · 시카고 기준 잔존 "+days+"일":"잔존일을 소수로 입력하세요."),
      !rateValid&&manual.rate===undefined&&note("금리 자료 없음 · 연 0% 가정"),
      !volValid&&manual.vol===undefined&&note("변동성 자료 없음 · 연 20% 가정"),
      (!indexed||/^O(?:ES|NQ)/.test(row.symbol))&&note("조기행사 효과 제외"),
      !result&&note("직접 수정에서 선물가와 입력값을 확인하세요."),
      o.jsx(GreekPanel128,{values:result?.greeks}),
      o.jsxs("details",{className:"edit128",children:[
        o.jsx("summary",{children:"직접 수정"}),
        o.jsxs("div",{className:"theory-inputs",children:[
          input("future","기초선물 가격",future),input("days","잔존 만기 (일)",days),
          input("vol","연 변동성 (%)",vol),input("rate","무위험금리 (%)",rate)
        ]}),
        result&&Number(limit)>0&&Number.isFinite(Number(limit))&&note("지정가 − 이론가 "+money(Number(limit)-result.theory)+" pt"),
        note("선물 기준 블랙숄즈 · 금리 민감도는 선물가 고정"),
        o.jsx("button",{type:"button",className:"reset123",onClick:()=>edit({}),children:"자동 입력"})
      ]})
    ]})
  ]});
}
