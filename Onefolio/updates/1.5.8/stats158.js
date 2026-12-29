// Toss prices contain only the last print. Summarize the source candles
// before grouping, so changing the chart period cannot expose a weekly bar
// as the opening price or volume for a single trading date.
function statsDay158(item,now){
 const local=local141(zone141(item),now),clock=local.slice(11,16);
 const us=item.kind==="stock-us";
 return {day:us?usDay156(local):local.slice(0,10),
   regular:us?clock>="09:30"&&clock<"20:00":clock>="09:00"};
}
function cleanStats158(q){
 const value=x=>Number.isFinite(x)&&x>0?x:null;
 return {open:value(q?.open),high:value(q?.high),low:value(q?.low),
   volume:Number.isFinite(q?.volume)&&q.volume>=0?q.volume:null};
}
function summarize158(rows,item,minute,now=Date.now(),session=statsDay158(item,now)){
 const {day,regular}=session;
 if(!minute&&!regular)return null;
 const us=item.kind==="stock-us",unique=new Map();
 for(const r of rows||[]){
  if(!r||typeof r.time!=="string")continue;
  if(minute?!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(r.time):r.time!==day)continue;
  if((minute&&us?usDay156(r.time):r.time.slice(0,10))!==day)continue;
  if(![r.open,r.high,r.low,r.close].every(Number.isFinite)||r.low<=0||
     r.low>Math.min(r.open,r.close)||r.high<Math.max(r.open,r.close))continue;
  unique.set(r.time,r);
 }
 let first=null,high=null,low=null,volume=0;
 for(const r of unique.values()){
  const known=Number.isFinite(r.volume)&&r.volume>=0;
  if(!known)volume=null;
  else if(volume!==null)volume+=r.volume;
  // An idle KR minute can contain yesterday's reference price. It cannot
  // establish this session's opening price or day range.
  if(minute&&r.volume===0)continue;
  if(!first||r.time<first.time)first=r;
  high=high===null?r.high:Math.max(high,r.high);
  low=low===null?r.low:Math.min(low,r.low);
 }
 if(!unique.size)return null;
 return {symbol:item.symbol,day,minute,open:first?.open??null,high,low,volume};
}
function publicOpen158(feed,item){
 if(!equity153(item))return {};
 const meta=feed?.meta;
 if(Number.isFinite(meta?.regularMarketOpen)&&meta.regularMarketOpen>0)return {open:meta.regularMarketOpen};
 const q=feed?.indicators?.quote?.[0],zone=zone141(item);
 const session=local141(zone,meta?.regularMarketTime*1000).slice(0,10);
 if(!q||!Array.isArray(feed.timestamp)||meta?.dataGranularity!=="1m")return {};
 const start=session+(item.kind==="stock-us"?"T09:30":"T09:00");
 const index=feed.timestamp.findIndex(t=>local141(zone,t*1000)===start);
 return index>=0&&q.open?.[index]>0&&Number.isFinite(q.open[index])?{open:q.open[index]}:{};
}
// The exchange's last completed day can be shown while closed only if
// the quote timestamp confirms the same session. Never backfill premarket
// values from the previous day's regular close.
function window158(item,now,source){
 const live=statsDay158(item,now),stamp=Date.parse(source?.asOf);
 if(!Number.isFinite(stamp)||stamp>now||now-stamp>7*86400000)return live;
 const last=statsDay158(item,stamp).day;
 if(last===live.day)return live;
 if(item.kind==="stock-us"){
  const schedule=closeMinutes142(Date.parse(live.day));
  if(schedule===960||schedule===735)return live;
  const cutoff=cutoff157(now);
  if(cutoff&&local141("America/New_York",cutoff).slice(0,10)===last)return {day:last,regular:true};
 }else{
  const weekday=new Date(live.day).getUTCDay();
  if(weekday===0||weekday===6||local141("Asia/Seoul",now).slice(11,16)<"08:00")
    return {day:last,regular:true};
 }
 return live;
}
function dailyStats158(rows,item,now,context){
 if(!Array.isArray(rows)||!context.regular)return null;
 const zone=zone141(item);
 for(const r of rows){
  if(!r||!r.time||local141(zone,r.time).slice(0,10)!==context.day)continue;
  const summary=summarize158([{...r,time:context.day}],item,false,now,context);
  if(summary)return summary;
 }
 return null;
}
function useStats158(A,enabled,item,accounts,read,quote,chart,refresh){
 const [stored,save]=A.useState(null),generation=tn(),now=Date.now();
 const on=enabled&&equity153(item);
 const source=on&&quote?.symbol===item.symbol?quote:null;
 const context=on?window158(item,now,source):{};
 const {day,regular}=context;
 const key=on?[generation,item.kind,item.exchange,item.symbol,day].join("|"):"";
 const usable=s=>s&&s.symbol===item.symbol&&s.day===day&&(s.minute||regular);
 const toss=on&&chart?.provider==="toss";
 const native=toss&&usable(chart.stats158)?chart.stats158:null;
 const saved=stored?.key===key&&stored.accounts===accounts&&usable(stored.summary)?stored.summary:null;
 const stamp=Date.parse(source?.asOf);
 const direct=cleanStats158(on&&Number.isFinite(stamp)&&statsDay158(item,stamp).day!==day?null:source);
 const complete=Object.values(direct).every(x=>x!==null);
 const period=chart?.native158||chart?.period;
 const isDaily=period==="1D"||period==="1d";
 const daily=native&&!native.minute?native:
  on&&isDaily?dailyStats158(toss?chart.daily158:chart.bars,item,now,context):null;
 // Daily OHLC is regular-session only. Use the same official daily data
 // across all periods when available. Before the open, use received minute
 // prints including overnight and premarket. Never aggregate a weekly bar.
 const ready=on&&!complete&&chart&&!chart.loading&&!chart.stale&&chart.provider!=="empty"&&!daily;
 const need=ready&&(toss?(isDaily?"1m":regular?"1d":null):
  source&&regular&&!isDaily&&period?"legacy":null);
 const due=need==="legacy"?Math.floor(now/60000):0;
 A.useEffect(()=>{
  if(!on){save(null);return}
  if(!need)return;
  if(saved&&saved.minute===(need==="1m")&&now>=stored.at&&now-stored.at<45000)return;
  let closed=false;
  const active=()=>!closed&&generation===tn()&&window158(item,Date.now(),source).day===day;
  const accept=summary=>{
   if(active()&&usable(summary))save({key,accounts,summary,at:Date.now()});
  };
  (async()=>{
   if(need==="legacy"){
    const account=accounts.find(a=>a.broker==="kis"&&a.environment==="real"&&vn(a,item))
      ||accounts.find(a=>a.broker==="kis"&&vn(a,item));
    const raw=await bounded156(loadBars141(item,"1d",account,read));
    accept(dailyStats158(raw,item,Date.now(),context));
    return;
   }
   for(const account of candidates153(accounts)){
    if(!active())return;
    try{
     const data=await history156({item,interval:need,account,read,active,
       progress:()=>{},force:false,pause:ms=>new Promise(done=>setTimeout(done,ms))});
     if(!active())return;
     const summary=need==="1d"?dailyStats158(data?.daily158,item,Date.now(),context):data?.stats158;
     if(usable(summary)){accept(summary);return}
    }catch{}
   }
  })().catch(()=>{});
  return ()=>{closed=true};
 },[on,key,accounts,refresh,need,due,need?chart?.bars:null]);
 if(!on)return quote;
 if(complete)return direct;
 const summary=daily||(saved&&!saved.minute?saved:null)||native||saved;
 if(!summary)return direct;
 if(toss)return cleanStats158(summary);
 for(const k of ["open","high","low","volume"])direct[k]??=summary[k];
 if(direct.open!=null){
  if(direct.high!=null&&direct.open>direct.high)direct.open=null;
  if(direct.low!=null&&direct.open<direct.low)direct.open=null;
 }
 return direct;
}
