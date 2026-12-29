// Cash bar start times identify buckets. End times are the earliest instants
// at which their closes can be used to infer a historical futures level.
function cashSession154(ms){
  let civil=Date.parse(local141("America/New_York",ms).slice(0,10));
  for(let i=0;i<8;i++,civil-=day142){
    const duration=closeMinutes142(civil);
    if(duration!==960&&duration!==735)continue;
    const open=chicago142(civil+510*minute148);
    if(open<=ms)return {open,close:open+(duration===960?390:210)*minute148};
  }
  return null;
}
function cashRows154(history,live,now,minute=false){
  const rows=raw150(history,live,now,minute);
  let tick=null;
  for(const [feed,width] of [[history,minute?1:5],[live,1]]){
    if(!feed||feed.meta?.dataGranularity&&feed.meta.dataGranularity!==width+"m")continue;
    const asOf=Math.min(now,fetched150.get(feed)??now);
    const accept=(ms,price)=>{
      if(!Number.isFinite(ms)||ms>asOf||ms<now-week148||!Number.isFinite(price)||price<=0||
         ms<(rows.at(-1)?.ms??0)||ms<(tick?.ms??0))return;
      const session=cashSession154(ms);
      if(!session||ms>session.close)return;
      tick={ms,price,session};
    };
    // Some snapshots append a non-aligned last observation. The close of a
    // regular unfinished OHLC bucket is never read as an instantaneous quote.
    const end=feed.timestamp?.at(-1)*1000;
    if(end%minute148)accept(end,feed.indicators?.quote?.[0]?.close?.at(-1));
    accept(feed.meta?.regularMarketTime*1000,feed.meta?.regularMarketPrice);
  }
  if(!tick)return rows;
  const {ms,price,session}=tick,tail=rows.at(-1);
  if(tail?.ms===ms){
    tail.close=price;
    tail.low=Math.min(tail.low,price);
    tail.high=Math.max(tail.high,price);
  }else{
    const start=ms===session.close?ms-minute148:ms-ms%minute148;
    rows.push({ms,start,instant154:true,time:local141("America/New_York",start),open:price,
               high:price,low:price,close:price});
  }
  return rows;
}
function cashAt154(source,ms){
  if(!Number.isFinite(ms))return null;
  const session=cashSession154(ms);
  if(!session)return null;
  const limit=Math.min(ms,session.close);
  let match=null;
  const sets=limit===session.close?[source.raw,source.minutes]:[source.minutes,source.raw];
  for(const series of sets){
    const p=last148(series,row=>row.ms<=limit);
    if(p&&p.ms>=session.open&&(!match||p.ms>match.ms))
      match={ms:p.ms,close:p.close,fine:series===source.minutes};
    // During the opening minute the only completed observation may be the
    // opening print. Never inspect the rest of its candle for this match.
    if(!match&&limit-session.open<5*minute148){
      const first=series.find(row=>row.start===session.open&&row.ms-row.start>=minute148);
      if(first)match={ms:session.open,close:first.open};
    }
  }
  // Never cross a missing trading session. After-hours executions may use
  // the latest available close of the preceding regular session.
  if(!match||limit-match.ms>5*minute148)return null;
  const rate=rate148(source.rates,match.ms);
  if(rate==null)return null;
  const carry=(rate-source.spec.yieldGuess)*(source.expiryMs-match.ms)/(365*day142);
  return {ms:match.ms,price:match.close*Math.exp(carry),fine:!!match.fine};
}
function anchor150(option,contract,source,now){
  if(!option||!source||option.frontSymbol!==contract.symbol||option.expiryMs<=now||
     option.observedMs>now||now-option.observedMs>week148)return null;
  const t=option.observedMs,base=cashAt154(source,t);
  if(!base)return null;
  const value=callAnchor148(option,contract,base,rate148(source.rates,t),
    vol148(source.returns154,t),now);
  return value&&{...value,cashMs:base.ms,fine:base.fine};
}
function value154(contract,source,anchor,now){
  const {theory,rates}=source,tail=theory.at(-1),bias=anchor?.bias??0;
  const ms=Math.max(tail.ms,anchor?.ms??0);
  const rows=theory.map(p=>({ms:p.ms,price:p.close+bias}));
  const date=tradingDay149(local141("America/New_York",ms));
  const prior=last148(theory,row=>row.time.slice(0,10)<date);
  const price=rows.at(-1).price;
  const changePercent=prior?(price/prior.close-1)*100:undefined;
  return {contract,rows,price,bias,ms,changePercent,
    rate:rate148(rates,now),vol:vol148(source.returns154,now),chart149:source};
}
function build150(spec,contract,history,live,rateFeed,option,now,detail=null){
  const rates=billRows148(rateFeed,now),raw=cashRows154(history,live,now);
  const minutes=cashRows154(detail,live,now,true);
  // If a 1m fetch is newer than the other snapshots, carry its completed
  // observations through to the headline and the longer intervals as well.
  if(raw.at(-1)?.instant154&&minutes.at(-1)?.ms>=raw.at(-1).ms&&
     minutes.at(-1).start<=raw.at(-1).start)raw.pop();
  const last=raw.at(-1)?.ms??0;
  for(const row of minutes)if(row.ms>last)raw.push(row);
  const theory=theory150(spec,contract,raw,rates);
  const tail=theory.at(-1);
  if(!tail||tail.ms!==raw.at(-1)?.ms||now-tail.ms>4*day142||contract.expiryMs<=now)
    return {contract,rows:[],bias:0};
  const returns154=raw.map(p=>({ms:p.ms,price:p.close}));
  const source={spec,expiryMs:contract.expiryMs,raw,minutes,returns154,rates,now,live,theory,detail};
  return value154(contract,source,anchor150(option,contract,source,now),now);
}
function indexCandles149(spec,data,minuteHistory,period){
  const source=data?.chart149;
  if(!source)return [];
  const {live,rates,theory,now}=source;
  let values=theory;
  if(period==="1m"&&theory.length){
    const last=theory.at(-1);
    const useDetail=minuteHistory&&minuteHistory!==source.detail&&
      (fetched150.get(minuteHistory)??now)>=(fetched150.get(source.detail)??0);
    const raw=useDetail?cashRows154(minuteHistory,live,now,true):
      source.minutes??cashRows154(null,live,now,true);
    values=theory150(spec,data.contract,raw.filter(p=>p.ms<=last.ms),rates);
    // The newest time-stamped mark may have arrived on another feed. It
    // is admissible at 1m resolution, unlike a five-minute OHLC close.
    if(last.instant154&&last.ms>(values.at(-1)?.ms??0))values.push({...last});
    const end=values.at(-1);
    if(end?.ms===last.ms){
      end.close=last.close;
      end.high=Math.max(end.high,end.close);
      end.low=Math.min(end.low,end.close);
    }
  }
  return toInterval149(offset150(values,data.bias),period);
}

// Preserve a verified match for the lifetime of its execution. Scope it to
// this signed-in account, authentication generation, index and front contract.
const pairs154=new WeakMap();
async function loadIndex148(spec,account,read,active,emit){
  const {root,spot}=spec,contract=front148(root,Date.now()),epoch=tn();
  const index={symbol:spot,kind:"index",currency:"USD"};
  const irx={symbol:"IRX",kind:"index",currency:"USD"};
  const alive=()=>active()&&epoch===tn()&&Date.now()<contract.expiryMs;
  const [history,live,rateFeed,detail]=await Promise.all([
    cachedFeed148(index,"5m","5d",3*minute148),
    yL(index,"1m","1d").then(feed=>{
      if(feed&&typeof feed==="object")fetched150.set(feed,Date.now());
      return feed;
    }).catch(()=>null),
    cachedFeed148(irx,"1d","1mo",30*minute148),
    account?cachedFeed148(index,"1m","5d",3*minute148):null
  ]);
  if(!alive())return;
  const now=Date.now(),data=build150(spec,contract,history,live,rateFeed,null,now,detail);
  const source=data.chart149;
  if(!account||!source){emit(data);return}
  let pairs=pairs154.get(account);
  if(!pairs)pairs154.set(account,pairs=new Map());
  const saved=pairs.get(root);
  const valid=at=>saved&&saved.epoch===epoch&&saved.tick.frontSymbol===contract.symbol&&
    saved.tick.expiryMs>at&&saved.tick.observedMs<=at&&at-saved.tick.observedMs<=week148;
  const prior=valid(now)?saved:null;
  if(prior){
    // A delayed cash feed can fill a missing minute at or before the trade.
    // Upgrade only to a closer observation or a finer bar, never to a later
    // spot, and do this even when the next tick request fails.
    const base=cashAt154(source,prior.tick.observedMs);
    if(base&&(base.ms>prior.anchor.cashMs||
       base.ms===prior.anchor.cashMs&&base.fine&&!prior.anchor.fine)){
      const improved=anchor150(prior.tick,contract,source,now);
      if(improved)prior.anchor=improved;
    }
  }
  if(!prior)pairs.delete(root);
  emit(prior?value154(contract,source,prior.anchor,now):data);
  if(!market142(now).until||!alive())return;
  let match=null;
  const usable=tick=>{
    const at=Date.now();
    if(valid(at)&&saved.tick.symbol===tick.symbol){
      if(tick.observedMs<saved.tick.observedMs)return false;
      if(tick.observedMs===saved.tick.observedMs&&tick.tradePrice===saved.tick.tradePrice){
        match=saved.anchor;
        return true;
      }
    }
    match=anchor150(tick,contract,source,at);
    return !!match;
  };
  const tick=await option148(root,contract.symbol,account,read,alive,Date.now(),usable).catch(()=>null);
  if(!alive())return;
  const at=Date.now();
  if(tick&&match&&tick.expiryMs>at){
    pairs.set(root,{epoch,tick,anchor:match});
    if(match!==prior?.anchor)emit(value154(contract,source,match,at));
  }else if(prior&&!valid(at)){
    pairs.delete(root);
    emit(data);
  }
}
