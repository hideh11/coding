// CME ES/NQ calls. Use the actual KIS future associated with each series.
// The futures master distinguishes nearest expiry at byte 218 from volume at 217.
let listing148, loading148;
const searches148 = new WeakMap();

function expiry148(row, root, symbol, strike) {
  // The December 2026 KIS option master puts YYYYMMDD in the old filler.
  // Treat it as a hint only. Check the KIS code, month and exchange calendar.
  const raw = Ye(row,37,45), ym = Ye(row,336,342);
  const parts = /^([A-Z0-9]{3})([FGHJKMNQUVXZ])(\d{2})\s*C(\d+(?:\.\d+)?)$/.exec(symbol);
  if(!/^20\d{6}$/.test(raw) || raw.slice(0,6)!==ym || !parts ||
     parts[1]!==Ye(row,142,152) || Number(parts[4])!==strike ||
     parts[3]!==ym.slice(2,4) || "FGHJKMNQUVXZ".indexOf(parts[2])+1!==Number(ym.slice(4)))return 0;
  const civil=Date.UTC(+raw.slice(0,4),+raw.slice(4,6)-1,+raw.slice(6));
  const date=new Date(civil),close=closeMinutes142(civil);
  if(date.toISOString().slice(0,10).replaceAll("-","")!==raw || close<=720)return 0;
  const series=parts[1],quarter=series==="O"+root,monthEnd=series===root+"M";
  if(quarter){
    const fifteenth=civil+(15-date.getUTCDate())*day142;
    let last=fifteenth+((5-new Date(fifteenth).getUTCDay()+7)%7)*day142;
    while(closeMinutes142(last)<=720)last-=day142;
    if(!"HMUZ".includes(parts[2]) || civil!==last)return 0;
  }else if(monthEnd){
    for(let next=civil+day142;new Date(next).getUTCMonth()===date.getUTCMonth();next+=day142)
      if(closeMinutes142(next)>720)return 0;
  }else{
    const day=series.slice(1)===root?5:" ABCD".indexOf(series[2]);
    if(!/^[1-5]/.test(series) || series[1]!==root[0] || day<1 ||
       date.getUTCDay()!==day || Math.ceil(date.getUTCDate()/7)!==+series[0])return 0;
  }
  // AM quarterlies settle at the cash open. Weeklies and EOM use the cash
  // close, 15 minutes before the end of trading on abbreviated sessions.
  return chicago142(civil+(quarter?510:close===735?720:900)*60000);
}

async function listCalls148(now) {
  const session=market142(now).from;
  if(listing148 && listing148.session===session && Date.now()-listing148.at<Zp)return listing148;
  if(loading148)return loading148;
  loading148=(async()=>{
    const front=new Map(), options=new Map(), chains=new Map();
    const stale=listing148 && listing148.session!==session;
    const futures=await $c("ffcode.mst",!!stale);
    for await(const row of ed(futures.stream,futures.expectedBytes)){
      if(row.length<223 || row[218]!==49 || row[219]!==78 || Ye(row,132,142)!=="CME")continue;
      const root=Ye(row,142,152), symbol=Ye(row,0,32);
      if(!["ES","NQ"].includes(root) || !/^(ES|NQ)[HMUZ]\d\d$/.test(symbol) || !symbol.startsWith(root))continue;
      front.set(root,front.has(root)?null:symbol);
    }
    if(!front.size)throw Error("최근월물 확인 불가");
    const calls=await $c("focode.mst",!!stale);
    const times=new Map();
    for await(const row of ed(calls.stream,calls.expectedBytes)){
      if(row.length<344 || row[217]!==67 || row[152]!==52)continue;
      const root=Ye(row,238,248), underlying=front.get(root);
      if(!underlying || Ye(row,132,142)!=="CME" || Ye(row,152,155)!=="4" ||
         Ye(row,248,280)!==underlying || Ye(row,280,312)!==underlying)continue;
      const symbol=Ye(row,0,32), strike=Number(Ye(row,218,238));
      if(!Number.isFinite(strike) || strike<=0)continue;
      const key=[root,Ye(row,37,45),Ye(row,336,342),Ye(row,142,152),symbol.slice(0,6)].join("|");
      if(!times.has(key))times.set(key,expiry148(row,root,symbol,strike));
      const expiryMs=times.get(key);
      if(!expiryMs || expiryMs<=now || expiryMs>now+9*day142 ||
         !/^[A-Z0-9]{6}\s*C\d+(?:\.\d+)?$/.test(symbol) || +symbol.slice(symbol.indexOf("C",6)+1)!==strike)continue;
      const instrument=ad("focode.mst",row);
      if(instrument?.optionUnderlyingType!=="future" || instrument.optionType!=="call" ||
         !Number.isFinite(instrument.priceScale) || instrument.priceScale<=0)continue;
      if(options.has(symbol))throw Error("중복 옵션 코드");
      options.set(symbol,Object.freeze(instrument));
      if(!chains.has(underlying))chains.set(underlying,[]);
      chains.get(underlying).push({instrument,expiryMs});
    }
    for(const rows of chains.values())rows.sort((a,b)=>a.expiryMs-b.expiryMs ||
      a.instrument.strike-b.instrument.strike || a.instrument.symbol.localeCompare(b.instrument.symbol));
    return listing148={session,at:Math.min(futures.at,calls.at),front,options,chains};
  })();
  try{return await loading148}finally{loading148=null}
}

// Only the read-only path for a verified listing uses this faster lookup.
// Prices always come from the stored master scale, never a request parameter.
function optionScale148(item) {
  const listed=listing148?.options.get(item.symbol);
  if(!listed || Date.now()-listing148.at>=Zp ||
     ["strike","underlying","optionType","kind","exchange","currency","optionUnderlyingType"]
       .some(key=>listed[key]!==item[key]))throw Error("계약 확인 불가");
  return listed.priceScale;
}

function optionBook148(item,payload,scale) {
  const meta=Array.isArray(payload?.output1)?payload.output1[0]:payload?.output1;
  if(!meta || !Array.isArray(payload.output2) || scale!==optionScale148(item) ||
     (meta.srs_cd && meta.srs_cd.trim()!==item.symbol) ||
     (meta.exch_cd && meta.exch_cd.trim()!=="CME") ||
     (meta.crc_cd && meta.crc_cd.trim()!=="USD"))throw Error("호가 응답 확인 불가");
  const decimal=value=>/^\+?\d+(?:\.\d+)?$/.test(String(value??"").trim())?Number(value):NaN;
  const best=(side,buy)=>{
    let result=null;
    for(const level of payload.output2){
      const p=decimal(level?.[side+"_price"])*scale, q=decimal(level?.[side+"_qntt"]);
      if(Number.isFinite(p)&&p>0 && Number.isSafeInteger(q)&&q>0 &&
         (result===null || (buy?p>result:p<result)))result=p;
    }
    return result;
  };
  return {symbol:item.symbol,bid:best("bid",true),ask:best("ask",false),
          date:meta.quot_date,time:meta.quot_time};
}

function observed148(quote,now) {
  const date=String(quote.date??"").trim(),time=String(quote.time??"").trim();
  if(!/^20\d{6}$/.test(date) || !/^([01]\d|2[0-3])[0-5]\d[0-5]\d(?:\d{1,3})?$/.test(time))return null;
  const civil=Date.UTC(+date.slice(0,4),+date.slice(4,6)-1,+date.slice(6),+time.slice(0,2),+time.slice(2,4));
  if(new Date(civil).toISOString().slice(0,10).replaceAll("-","")!==date)return null;
  // A quote carries date and time, but no UTC offset. Accept only a unique
  // recent receipt time, never the local HTTP response time as a substitute.
  const second=1000*Number(time.slice(4,6))+Number(time.slice(6).padEnd(3,"0"));
  const matches=[civil-9*3600000,chicago142(civil),civil].map(ms=>ms+second)
    .filter(ms=>ms<=now+2000 && now-ms<=900000 && ms>=market142(now).from);
  return matches.length===1?Math.min(now,matches[0]):null;
}

async function option148(root,frontSymbol,account,read,active,now=Date.now(),usable=()=>true) {
  if(!["ES","NQ"].includes(root) || typeof frontSymbol!=="string" || !frontSymbol.startsWith(root) ||
     !/^(ES|NQ)[HMUZ]\d{2}$/.test(frontSymbol) || account?.broker!=="kis" || account.environment!=="real" ||
     account.productCode!=="08" || !Number.isFinite(now) || !active() || !market142(now).until)return null;
  const epoch=tn(),started=Date.now(),session=market142(now);
  const current=()=>now+Math.max(0,Date.now()-started);
  const open=()=>active() && epoch===tn() && current()<session.until;
  let cache=searches148.get(account);
  if(!cache)searches148.set(account,cache=new Map());
  let state=cache.get(root);
  if(!state || state.epoch!==epoch || state.front!==frontSymbol || state.session!==session.from){
    state={epoch,front:frontSymbol,session:session.from,retry:0};
    cache.set(root,state);
  }
  if(state.running || now<state.retry)return null;
  if(state.value && now<state.fresh && state.value.expiryMs>now &&
     now>=state.value.observedMs && now-state.value.observedMs<=900000 && usable(state.value))
    return state.value;
  state.running=true;
  try{
    const listing=await listCalls148(now);
    if(!open() || listing.session!==session.from || listing.front.get(root)!==frontSymbol)return null;
    const cursor=current(),today=Math.floor(cursor/day142)*day142;
    const civil=cursor<chicago142(today)?today-day142:today;
    const limit=chicago142(civil+8*day142);
    const rows=listing.chains.get(frontSymbol);
    const first=rows?.findIndex(x=>x.expiryMs>cursor && x.expiryMs<limit)??-1;
    if(first<0)return null;
    if(state.master!==listing.at || state.first!==first){
      Object.assign(state,{master:listing.at,first,next:first,selected:null,value:null});
    }
    state.value=null;
    // Recheck the absolute minimum on every sweep. Then resume in ascending
    // order, reserving the last request for a fresh check of the previous winner.
    for(let attempts=0;attempts<6;attempts++){
      const next=state.next;
      const idx=attempts===0?first:attempts===5 && state.selected!=null && state.selected>next?state.selected:next;
      if(!rows[idx] || rows[idx].expiryMs>=limit){state.next=first;state.selected=null;break}
      const {instrument:item,expiryMs:expires}=rows[idx];
      if(!open() || !(await watchSlot140(account,open)) || !open() || current()>=expires)return null;
      const quote=await read("book",{instrument:item,option148:true},account);
      if(!open() || current()>=expires)return null;
      if(quote?.symbol!==item.symbol)throw Error("다른 계약 응답");
      const observedMs=observed148(quote,current());
      const {bid,ask}=quote;
      const candidate={strike:item.strike,bid,ask,expiryMs:expires,observedMs,symbol:item.symbol,frontSymbol};
      if(observedMs!==null && Number.isFinite(bid) && Number.isFinite(ask) && bid>0 && ask>=bid && usable(candidate)){
        if(idx<=next)state.next=first;
        state.selected=idx;
        state.fresh=current()+10000;
        return state.value=candidate;
      }
      if(idx===state.selected)state.selected=null;
      if(idx===next)state.next++;
    }
    state.retry=current()+10000;
  }catch{
    // A failed request cannot establish absence of a lower tradable strike.
    state.retry=current()+25000;
  }finally{state.running=false}
  return null;
}
// End of CME options 148.
