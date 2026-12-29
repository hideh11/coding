// Index-derived futures. OHLC has to come from the underlying index feed.
// A five-minute close is never expanded into one-minute candles. A directly
// observed option-implied price is a single observation at its own timestamp.
// Charts show New York time. A new Globex session begins at 17:00 Chicago
// (18:00 New York) on the day before a scheduled trading day.
function tradingDay149(stamp){
  const civil=stamp.slice(0,10);
  if(stamp.slice(11,16)<"18:00")return civil;
  const next=Date.parse(civil)+day142;
  return closeMinutes142(next)>0?new Date(next).toISOString().slice(0,10):civil;
}
function chartDay149(item,zone){
  const local=local141(zone,Date.now());
  return item.derived149?tradingDay149(local):local.slice(0,10);
}
function indexBars149(feed,step,now,byTime){
  const q=feed?.indicators?.quote?.[0], stamps=feed?.timestamp;
  if(!Array.isArray(stamps)||!q)return;
  if(feed.meta?.dataGranularity&&feed.meta.dataGranularity!==step+"m")return;
  const duration=step*minute148;
  for(let i=0;i<stamps.length;i++){
    const start=stamps[i]*1000,ms=start+duration;
    if(!Number.isFinite(start)||start<now-week148||ms>now||start%duration!==0)continue;
    const open=q.open?.[i],high=q.high?.[i],low=q.low?.[i],close=q.close?.[i];
    if(![open,high,low,close].every(x=>Number.isFinite(x)&&x>0)||
       low>Math.min(open,close)||high<Math.max(open,close))continue;
    const time=local141("America/New_York",start);
    const clock=+time.slice(11,13)*60 + +time.slice(14,16);
    const session=closeMinutes142(Date.parse(time.slice(0,10)));
    if(clock<570||clock+step>(session===735?780:session===960?960:0))continue;
    byTime.set(start,{start,ms,time,open,high,low,close});
  }
}
function toInterval149(rows,period){
  const output=new Map();
  const intraday=intraday141(period);
  for(const row of rows){
    const day=intraday?row.time.slice(0,10):tradingDay149(row.time);
    let key=day;
    if(intraday){
      const t=+row.time.slice(11,13)*60 + +row.time.slice(14,16);
      const width=parseInt(period,10);
      const anchor=t>=570&&t<960?570:0;
      const slot=anchor+Math.floor((t-anchor)/width)*width;
      key=day+"T"+String(Math.floor(slot/60)).padStart(2,"0")+":"+String(slot%60).padStart(2,"0");
    }else if(period==="1W"){
      const date=new Date(day+"T00:00:00Z");
      date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
      key=date.toISOString().slice(0,10);
    }else if(period==="1M")key=day.slice(0,7);
    const prior=output.get(key);
    if(prior){
      prior.high=Math.max(prior.high,row.high);
      prior.low=Math.min(prior.low,row.low);
      prior.close=row.close;
    }else{
      output.set(key,{time:intraday?key:day,open:row.open,high:row.high,low:row.low,close:row.close});
    }
  }
  return [...output.values()];
}
function indexCandles149(spec,data,minuteHistory,period){
  const source=data?.chart149;
  if(!source)return [];
  const {history,live,rates,pairs,anchors,now}=source;
  const byTime=new Map();
  if(period==="1m"){
    indexBars149(minuteHistory,1,now,byTime);
    indexBars149(live,1,now,byTime);
  }else{
    indexBars149(history,5,now,byTime);
    // Recent completed 1-minute rows can cover a gap after the latest
    // official 5-minute candle. Never count the same interval twice.
    const recent=new Map();
    indexBars149(live,1,now,recent);
    const slots=new Set(byTime.keys());
    for(const [at,row] of recent){
      if(!slots.has(at-at%(5*minute148)))byTime.set(at,row);
    }
  }
  const raw=[...byTime.values()].sort((a,b)=>a.ms-b.ms);
  const cash=raw.map(row=>({ms:row.ms,price:row.close}));
  const values=fair148(spec,data.contract,cash,pairs,rates,now);
  const adjusted=new Map(corrected148(values,anchors,now).rows.map(p=>[p.ms,p.price]));
  const base=new Map(values.map(p=>[p.ms,p]));
  const rows=[];
  for(const bar of raw){
    const p=base.get(bar.ms),close=adjusted.get(bar.ms);
    if(!p||!Number.isFinite(close))continue;
    // The same positive carry factor and additive adjustment act on
    // each of the four observed prices. There is no synthetic wick.
    const scale=p.price/p.cash,delta=close-p.price;
    if(!(scale>0))continue;
    const open=bar.open*scale+delta,high=bar.high*scale+delta,low=bar.low*scale+delta;
    if(![open,high,low].every(v=>Number.isFinite(v)&&v>0))continue;
    rows.push({time:bar.time,start:bar.start,ms:bar.ms,open,high:Math.max(high,close),low:Math.min(low,close),close});
  }
  // An observation within a priced cash candle has already been used by
  // corrected148. Outside those cells use exactly one point, without carrying
  // it forward, duplicating it, or manufacturing a high or low.
  const cashCount=rows.length;
  let j=0;
  for(const point of anchors){
    const {ms,price}=point;
    if(!Number.isFinite(ms)||ms<now-week148||ms>now||!Number.isFinite(price)||price<=0)continue;
    while(j<cashCount&&rows[j].ms<ms)j++;
    if(j<cashCount&&rows[j].start<=ms)continue;
    rows.push({time:local141("America/New_York",ms),start:ms,ms,open:price,high:price,low:price,close:price});
  }
  rows.sort((a,b)=>a.start-b.start);
  return toInterval149(rows,period);
}
function chart148({spec,data,close,refresh}){
  const [revision,bump]=A.useState(0);
  const reload=()=>{
    for(const symbol of [spec.spot,spec.root]){
      for(const step of ["1m","5m"])recentFeeds148.delete([symbol,step,"5d"].join("|"));
    }
    bump(i=>i+1);
    refresh();
  };
  const [period,setPeriod]=A.useState("5m"),[today,setToday]=A.useState(false);
  const [minute,setMinute]=A.useState(null);
  A.useEffect(()=>{
    if(period!=="1m")return;
    let closed=false;
    const index={kind:"index",symbol:spec.spot,currency:"USD"};
    cachedFeed148(index,"1m","5d",3*minute148).then(feed=>{
      if(!closed)setMinute({symbol:spec.spot,feed});
    });
    return ()=>{closed=true};
  },[period,spec.spot,revision]);
  const detail=minute?.symbol===spec.spot?minute.feed:null;
  const item={symbol:data?.contract?.symbol||spec.root,kind:"index",currency:"USD",derived149:true};
  const bars=A.useMemo(()=>data?indexCandles149(spec,data,detail,period):null,[spec,data,detail,period]);
  return o.jsxs("section",{className:"panel chart148",children:[
    o.jsxs("div",{className:"panel-title",children:[
      o.jsx("h3",{children:spec.name}),
      o.jsx("span",{children:"1주 · ET"}),
      o.jsx("button",{className:"button",onClick:close,children:"닫기"})
    ]}),
    o.jsxs("div",{className:"chart-toolbar",children:[
      o.jsx(Controls141,{period,today,toggle:setToday,change:setPeriod}),
      o.jsx("button",{type:"button",className:"icon-button","aria-label":spec.name+" 차트 새로고침",onClick:reload,children:o.jsx(ut,{size:16})})
    ]}),
    o.jsx(Chart141,{bars,item,period,today,height:300,precision:2})
  ]});
}
