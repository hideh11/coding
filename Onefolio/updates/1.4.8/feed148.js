const recentFeeds148=new Map();
function cachedFeed148(item,interval,range,ttl){
  const key=[item.symbol,interval,range].join("|");
  const old=recentFeeds148.get(key);
  if(old&&old.until>Date.now())return old.task;
  const task=yL(item,interval,range).catch(()=>{
    if(recentFeeds148.get(key)?.task===task)recentFeeds148.delete(key);
    return null;
  });
  recentFeeds148.set(key,{until:Date.now()+ttl,task});
  return task;
}
function cashRows148(history,live,now){
  const cut=now-week148, rows=new Map();
  const add=(point,duration)=>{
    const local=local141("America/New_York",point.ms),clock=local.slice(11,16);
    const civil=Date.parse(local.slice(0,10));
    if(!Number.isFinite(civil)||clock<"09:30"||clock>"16:00")return;
    const end=closeMinutes142(civil)===735?"13:00":"16:00";
    if(clock>end)return;
    // Completed 5-minute candles are indexed by their start. Retain the official
    // close at its actual timestamp and never promote a future bar to history.
    const ms=!duration||clock===end||point.ms%duration!==0?point.ms:point.ms+duration;
    if(ms<=now&&ms>=cut)rows.set(ms,{ms,price:point.price});
  };
  for(const p of priceRows148(history,cut,now))add(p,5*minute148);
  const latest=priceRows148(live,cut,now).at(-1);
  if(latest)add(latest,minute148);
  const meta=live?.meta,stamp=meta?.regularMarketTime*1000;
  if(stamp>=cut&&stamp<=now&&Number.isFinite(meta.regularMarketPrice)&&meta.regularMarketPrice>0)
    add({ms:stamp,price:meta.regularMarketPrice},0);
  return [...rows.values()].sort((a,b)=>a.ms-b.ms);
}
function billRows148(feed,now){
  // Daily candles carry opening timestamps. Use a historical close only from
  // the next day onwards, and the live quote only at its own observation time.
  const marks=priceRows148(feed,now-2*week148,now).map(p=>{
    const civil=Date.parse(local141("America/New_York",p.ms).slice(0,10));
    return {ms:chicago142(civil+day142),price:p.price};
  }).filter(p=>p.ms<=now);
  const ms=feed?.meta?.regularMarketTime*1000,price=feed?.meta?.regularMarketPrice;
  if(ms<=now&&ms>=now-week148&&Number.isFinite(price)&&price>0)marks.push({ms,price});
  return marks.sort((a,b)=>a.ms-b.ms);
}
function matchedRows148(feed,spec,contract,now){
  if(!monthMatches148(feed?.meta,spec.root,contract))return [];
  const period=5*minute148;
  // Only completed bars with a matching interval can be paired with spot.
  const earliest=front148(spec.root,now-week148);
  const cut=earliest.symbol===contract.symbol?now-week148:earliest.expiryMs;
  return priceRows148(feed,cut,now)
    .filter(p=>p.ms%period===0&&p.ms+period<=now)
    .map(p=>({ms:p.ms+period,price:p.price}));
}
async function loadIndex148(spec,account,read,active,emit){
  const {root,spot}=spec,contract=front148(root,Date.now());
  const index={symbol:spot,kind:"index",currency:"USD"};
  const future={symbol:root,kind:"front148",currency:"USD"};
  const irx={symbol:"IRX",kind:"index",currency:"USD"};
  const alive=()=>active()&&Date.now()<contract.expiryMs;
  const ratesTask=cachedFeed148(irx,"1d","1mo",30*minute148);
  const referenceTask=cachedFeed148(future,"5m","5d",3*minute148);
  const spotTask=cachedFeed148(index,"5m","5d",3*minute148);
  const liveTask=yL(index,"1m","1d").catch(()=>null);
  let history=null,live=null,ref=null,rateFeed=null,option=null;
  function show(){
    if(!alive())return;
    const now=Date.now(),cash=cashRows148(history,live,now);
    const rates=billRows148(rateFeed,now);
    const pairs=matchedRows148(ref,spec,contract,now);
    const base=fair148(spec,contract,cash,pairs,rates,now);
    let fresh=null;
    if(option){
      const at=option.observedMs;
      const previous=last148(base,p=>p.ms<=at);
      fresh=callAnchor148(option,contract,previous,rate148(rates,at),vol148(cash,at),now);
    }
    const anchors=records148(spec,contract,now,fresh);
    const data=corrected148(base,anchors,now);
    if(!base.length||now-data.ms>4*day142){
      data.price=undefined;data.changePercent=undefined;
    }
    if(data.rows.length)emit({...data,contract});
    return base.length?{base,cash,rates}:null;
  }
  const task=Promise.all([
    spotTask.then(feed=>{history=feed}),
    liveTask.then(feed=>{live=feed}),
    ratesTask.then(feed=>{rateFeed=feed}),
    referenceTask.then(feed=>{ref=feed})
  ]);
  // A delayed or unavailable reference contract must not block the cash model.
  Promise.all([spotTask,ratesTask]).then(show).catch(()=>{});
  await task;
  if(!alive())return;
  const valid=show();
  if(!valid&&!records148(spec,contract,Date.now()).length)emit({rows:[],contract});
  if(valid&&account&&market142().until&&alive()){
    const usable=quote=>{
      const at=quote.observedMs,previous=last148(valid.base,p=>p.ms<=at);
      return !!callAnchor148(quote,contract,previous,rate148(valid.rates,at),vol148(valid.cash,at),Date.now());
    };
    option=await option148(root,contract.symbol,account,read,alive,Date.now(),usable).catch(()=>null);
    if(option&&alive())show();
  }
}
function subscribe148(accounts,read,update){
  const user=accounts.find(row=>row.broker==="kis"&&row.environment==="real"&&row.productCode==="08");
  let closed=false;
  const pending=new Set();
  function refresh(){
    if(document.hidden||closed)return;
    for(const spec of indexFutures148){
      const root=spec.root;
      if(pending.has(root))continue;
      pending.add(root);
      const active=()=>!closed&&!document.hidden;
      const emit=value=>{
        if(active())update(prev=>({...prev,[root]:value}));
      };
      loadIndex148(spec,user,read,active,emit).catch(()=>emit({rows:[],contract:front148(root,Date.now())}))
        .finally(()=>pending.delete(root));
    }
  }
  refresh();
  const timer=window.setInterval(refresh,30000);
  document.addEventListener("visibilitychange",refresh);
  return ()=>{
    closed=true;
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange",refresh);
  };
}
