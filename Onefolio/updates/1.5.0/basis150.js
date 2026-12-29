// ES/NQ. A quote is a calibration input, never a bar. Keep the cash
// observation time separate from the quote time on the dashboard.
function raw150(history,live,now,minute=false){
  const byTime=new Map();
  // A snapshot cached before the end of a candle cannot mature in cache.
  const fetched=Math.min(now,fetched150.get(history)??now);
  indexBars149(history,minute?1:5,now,byTime);
  if(fetched<now)for(const [at,row] of byTime)if(row.ms>fetched)byTime.delete(at);
  if(minute)indexBars149(live,1,now,byTime);
  else{
    const recent=new Map();
    indexBars149(live,1,now,recent);
    const complete=new Map(byTime);
    for(const [at,row] of recent){
      const parent=complete.get(at-at%(5*minute148));
      if(!parent)byTime.set(at,row);
      else if(row.ms===parent.ms&&row.ms>=now-5*minute148){
        parent.close=row.close;
        parent.high=Math.max(parent.high,row.close);
        parent.low=Math.min(parent.low,row.close);
      }
    }
  }
  const rows=[...byTime.values()].sort((a,b)=>a.ms-b.ms);
  // Cash indices sometimes publish an additional 16:00 mark (13:00 on
  // shortened sessions). It finalizes the preceding candle at all widths.
  const marks=new Map();
  for(const [feed,step] of [[history,minute?1:5],[live,1]]){
    if(feed?.meta?.dataGranularity&&feed.meta.dataGranularity!==step+"m")continue;
    const asOf=feed===history?fetched:now;
    for(const p of priceRows148(feed,now-week148,asOf))marks.set(p.ms,p.price);
    const at=feed?.meta?.regularMarketTime*1000,price=feed?.meta?.regularMarketPrice;
    if(at<=asOf&&Number.isFinite(price)&&price>0&&!marks.has(at))marks.set(at,price);
  }
  for(const row of rows){
    const end=+row.time.slice(11,13)*60 + +row.time.slice(14,16)+(row.ms-row.start)/minute148;
    if(end!==960&&end!==780)continue;
    if(end!==(closeMinutes142(Date.parse(row.time.slice(0,10)))===735?780:960))continue;
    const close=marks.get(row.ms);
    if(close!=null){
      row.close=close;
      row.high=Math.max(row.high,close);
      row.low=Math.min(row.low,close);
    }
  }
  return rows;
}
function theory150(spec,contract,raw,rates){
  const rows=[];
  for(const row of raw){
    const rate=rate148(rates,row.ms);
    if(rate==null||row.ms>=contract.expiryMs)continue;
    const factor=Math.exp((rate-spec.yieldGuess)*(contract.expiryMs-row.ms)/(365*day142));
    if(!(factor>0&&Number.isFinite(factor)))continue;
    rows.push({...row,open:row.open*factor,high:row.high*factor,low:row.low*factor,close:row.close*factor});
  }
  return rows;
}
function offset150(series,bias){
  return series.map(p=>({...p,open:p.open+bias,high:p.high+bias,low:p.low+bias,close:p.close+bias}));
}
function anchor150(option,contract,source,now){
  const {rates,base,vol}=source;
  if(!option||!base)return null;
  return callAnchor148(option,contract,base,rate148(rates,option.observedMs),vol,now);
}
function build150(spec,contract,history,live,rateFeed,option,now){
  const rates=billRows148(rateFeed,now),raw=raw150(history,live,now);
  const theory=theory150(spec,contract,raw,rates);
  const tail=theory.at(-1);
  if(!tail||tail.ms!==raw.at(-1)?.ms||now-tail.ms>4*day142||contract.expiryMs<=now)
    return {contract,rows:[],bias:0};
  const base={ms:tail.ms,price:tail.close};
  const vol=vol148(raw.map(p=>({ms:p.ms,price:p.close})),now);
  const source={rates,base,vol,now,live,theory};
  const anchor=anchor150(option,contract,source,now);
  const bias=anchor?.bias??0;
  const rows=theory.map(p=>({ms:p.ms,price:p.close+bias}));
  // Anchor percent change to a fixed prior-session theoretical close.
  // Comparing two prices with the same floating offset erases overnight moves.
  const date=anchor?tradingDay149(local141("America/New_York",anchor.ms)):tail.time.slice(0,10);
  const prior=last148(theory,row=>row.time.slice(0,10)<date);
  const price=rows.at(-1).price;
  const changePercent=prior?(price/prior.close-1)*100:undefined;
  return {contract,rows,price,bias,ms:anchor?.ms??base.ms,changePercent,
    rate:rate148(rates,now),vol,chart149:source};
}
function indexCandles149(spec,data,minuteHistory,period){
  const source=data?.chart149;
  if(!source)return [];
  const {live,rates,theory,now}=source;
  let values=theory;
  if(period==="1m"&&theory.length){
    const last=theory.at(-1);
    const raw=raw150(minuteHistory,live,now,true).filter(p=>p.ms<=last.ms);
    values=theory150(spec,data.contract,raw,rates);
    const end=values.at(-1);
    // The 5m endpoint may include the only official close. No substitution
    // for an older minute, nor an extra point from a newer, unrelated fetch.
    if(end?.ms===last.ms){
      end.close=last.close;
      end.high=Math.max(end.high,end.close);
      end.low=Math.min(end.low,end.close);
    }
  }
  return toInterval149(offset150(values,data.bias),period);
}
async function loadIndex148(spec,account,read,active,emit){
  const {root,spot}=spec,contract=front148(root,Date.now());
  const index={symbol:spot,kind:"index",currency:"USD"};
  const irx={symbol:"IRX",kind:"index",currency:"USD"};
  const alive=()=>active()&&Date.now()<contract.expiryMs;
  const [history,live,rateFeed]=await Promise.all([
    cachedFeed148(index,"5m","5d",3*minute148),
    yL(index,"1m","1d").catch(()=>null),
    cachedFeed148(irx,"1d","1mo",30*minute148)
  ]);
  if(!alive())return;
  const now=Date.now(),session=market142(now);
  const make=(quote,at)=>build150(spec,contract,history,live,rateFeed,quote,at);
  const previous=account&&searches148.get(account)?.get(root);
  const prior=previous&&previous.epoch===tn()&&previous.front===contract.symbol&&
    session.until&&previous.session===session.from?previous.value:null;
  const data=make(prior,now);
  // On a refresh retain a valid book while fetching its replacement.
  // Always recompute from cash, including when timestamps coincide.
  emit(data);
  if(!account||!session.until||!data.chart149||!alive())return;
  const usable=quote=>!!anchor150(quote,contract,data.chart149,Date.now());
  const option=await option148(root,contract.symbol,account,read,alive,Date.now(),usable).catch(()=>null);
  if(!alive())return;
  if(option||prior)emit(make(option,Date.now()));
}
