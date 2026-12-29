// Use the last *completed* US cash day. A half day closes at 13:00 ET,
// independently of the futures and option close times.
function cutoff157(now){
  if(!Number.isFinite(now))return null;
  let civil=Date.parse(local141("America/New_York",now).slice(0,10));
  for(let n=0;n<8;n++,civil-=day142){
    const calendar=closeMinutes142(civil);
    if(calendar!==960&&calendar!==735)continue;
    const date=new Date(civil),july=date.getUTCMonth()===6&&date.getUTCDate()===3;
    const end=calendar===735||july?780:960;
    const cutoff=chicago142(civil+(end-60)*minute148);
    if(cutoff<=now)return cutoff;
  }
  return null;
}
function positiveInput157(x){return Number.isFinite(x)&&x>0}
function validOhlc157(row){
  return row&&[row.open,row.high,row.low,row.close].every(positiveInput157)&&
    row.low<=Math.min(row.open,row.close)&&row.high>=Math.max(row.open,row.close);
}
function inputDay157(time){return local141("America/New_York",time).slice(0,10)}
function spotSymbol157(spec){
  const spot=spec?.root==="ES"?"SPX":spec?.root==="NQ"?"NDX":null;
  return spec?.spot&&spec.spot!==spot?null:spot;
}
// Never infer a close from either a current regular session or a stale day.
// A final published index value can be stamped a few minutes after the bell.
function officialClose157(feed,cutoff,now,daily=false){
  if(!feed)return null;
  const limit=Math.min(now,fetched150.get(feed)??now);
  if(limit<cutoff)return null;
  const day=inputDay157(cutoff);
  const at=feed.meta?.regularMarketTime*1000,price=feed.meta?.regularMarketPrice;
  if(at>=cutoff&&at<=limit&&inputDay157(at)===day&&positiveInput157(price))return price;
  if(daily&&Number.isFinite(at)&&at<cutoff)return null;
  const start=daily?cutoff-17*3600000:cutoff;
  const rows=priceRows148(feed,start,cutoff);
  return rows.filter(r=>daily?inputDay157(r.ms)===day:r.ms===cutoff).at(-1)?.price??null;
}
async function cash157(spec,accounts,read,now=Date.now(),active=()=>true){
  const symbol=spotSymbol157(spec),cutoff=cutoff157(now),epoch=tn();
  const valid=()=>active()&&tn()===epoch;
  if(!symbol||!cutoff||!valid())return null;
  const item={kind:"index",currency:"USD",symbol};
  async function feed(interval,range){
    if(!valid())return null;
    try{
      const f=await cachedFeed148(item,interval,range,3*minute148);
      const m=f?.meta;
      return valid()&&f&&(!m?.symbol||m.symbol===Ok(item))&&
        (!m?.currency||m.currency==="USD")&&(!m?.dataGranularity||m.dataGranularity===interval)?f:null;
    }catch{return null}
  }
  const [minute,daily]=await Promise.all([feed("1m","5d"),feed("1d","5d")]);
  if(!valid())return null;
  const history=minute?raw150(minute,null,now,true).filter(r=>r.ms<=cutoff):[];
  const last=history.at(-1);
  const [live,coarse]=await Promise.all([
    last?.ms===cutoff?null:feed("1m","1d"),
    history.length>=390?null:feed("5m","5d")
  ]);
  if(!valid())return null;
  const fine=live?raw150(minute,live,now,true).filter(r=>r.ms<=cutoff):history;
  const wide=coarse?raw150(coarse,null,now).filter(r=>r.ms<=cutoff):[];
  const dense=new Set(fine.map(r=>r.start-r.start%(5*minute148)));
  const rows=[];
  for(const [series,width] of [[fine,1],[wide,5]]){
    for(const r of series){
      if(width===5&&dense.has(r.start))continue;
      const {start:time,open,high,low,close}=r;
      rows.push({time,width,open,high,low,close});
    }
  }
  rows.sort((a,b)=>a.time-b.time);
  const tail=rows.at(-1),ends=tail&&tail.time+tail.width*minute148===cutoff;
  const close=officialClose157(daily,cutoff,now,true)??officialClose157(live,cutoff,now)??
    officialClose157(minute,cutoff,now)??officialClose157(coarse,cutoff,now)??(ends?tail.close:null);
  if(!positiveInput157(close))return null;
  if(ends){
    tail.close=close;tail.high=Math.max(tail.high,close);tail.low=Math.min(tail.low,close);
  }
  return {close,cutoff,rows};
}

// New York clock times returned by the existing KIS parser are naive. Use
// the venue's civil date, never the device's time zone or a fixed UTC offset.
function etfStamp157(stamp,offsets){
  if(typeof stamp!=="string")return NaN;
  if(!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::00)?$/.test(stamp))return tossTime156(stamp);
  const day=stamp.slice(0,10);
  if(!tossDate156(day))return NaN;
  if(!offsets.has(day)){
    const noon=Date.parse(day+"T12:00Z");
    offsets.set(day,chicago142(noon-60*minute148)-noon);
  }
  return Date.parse(stamp.slice(0,16).replace(" ","T")+"Z")+offsets.get(day);
}
function etfBars157(bars,cutoff,now,toss=false){
  const byTime=new Map(),offsets=new Map();
  for(const row of bars||[]){
    if(!validOhlc157(row))continue;
    const time=toss?tossTime156(row.time)-minute148:etfStamp157(row.time,offsets);
    if(!Number.isFinite(time)||time%minute148!==0||time<cutoff||time>now)continue;
    const {open,high,low,close}=row;
    byTime.set(time,{time,width:1,open,high,low,close});
  }
  return [...byTime.values()].sort((a,b)=>a.time-b.time);
}
// Count backward to the actual cutoff even across weekends. A fixed 24-hour
// window drops Friday's postmarket on Monday morning.
const proxyPages157=new WeakMap();
async function tossBars157(item,account,read,cutoff,now,valid,clock){
  let cache=proxyPages157.get(account);
  if(!cache){cache=new Map();proxyPages157.set(account,cache)}
  const key=item.symbol,last=cache.get(key),epoch=tn();
  const reusable=last?.epoch===epoch&&last.cutoff===cutoff&&now>=last.fetched&&now-last.fetched<600000;
  let rows=[],before;
  for(let page=0;page<10&&valid();page++){
    if(page)await new Promise(done=>setTimeout(done,250));
    if(!valid())return [];
    const params={instrument:item,interval:"1m",count:200,chart156:true};
    if(before)params.before=before;
    let pageData;
    try{pageData=await bounded156(read("candles",params,account))}catch{break}
    if(!valid())return [];
    if(!Array.isArray(pageData?.rows))break;
    const batch=etfBars157(pageData.rows,cutoff,clock(),true);
    const earlier=rows.length?batch.filter(row=>row.time<rows[0].time):batch;
    if(!earlier.length)break;
    rows=earlier.concat(rows);
    if(reusable){
      const match=last.rows.find(r=>r.time===rows[0].time);
      if(match&&match.open===rows[0].open&&match.close===rows[0].close){
        rows=last.rows.filter(r=>r.time<match.time).concat(rows);
        cache.set(key,{...last,rows});
        return rows;
      }
    }
    const next=tossTime156(pageData.nextBefore);
    if(!pageData.nextBefore||rows[0].time===cutoff||next<=cutoff){
      cache.set(key,{rows,cutoff,epoch,fetched:now});
      break;
    }
    if(!Number.isFinite(next)||before&&next>=tossTime156(before))break;
    before=pageData.nextBefore;
  }
  return rows;
}
async function publicBars157(item,cutoff,clock,valid){
  for(const host of ["query1.finance.yahoo.com","query2.finance.yahoo.com"]){
    if(!valid())return [];
    try{
      const data=await bounded156(ld("https://"+host+"/v8/finance/chart/"+item.symbol+
        "?interval=1m&range=5d&includePrePost=true",30000));
      const f=data?.chart?.result?.[0],m=f?.meta;
      if(!valid())return [];
      if(data?.chart?.error||m?.symbol!==item.symbol||m.currency!=="USD"||m.dataGranularity!=="1m")continue;
      return etfBars157(Nk(f),cutoff,clock());
    }catch{}
  }
  return [];
}
const proxyCloses157=new WeakMap();
async function etfBase157(item,accounts,read,cutoff,now,valid){
  const day=inputDay157(cutoff);
  const owner=accounts[0],key=item.symbol;
  let cache=owner&&proxyCloses157.get(owner);
  if(owner&&!cache){cache=new Map();proxyCloses157.set(owner,cache)}
  const last=cache?.get(key),epoch=tn();
  if(last&&last.cutoff===cutoff&&epoch===last.epoch&&now>=last.at&&now-last.at<600000)return last.base;
  const check=rows=>{
    if(!Array.isArray(rows))return null;
    for(const r of rows){
      if(!validOhlc157(r)||typeof r.time!=="string")continue;
      if(local141("America/New_York",r.time).slice(0,10)!==day)continue;
      cache?.set(key,{base:r.close,cutoff,epoch,at:now});
      return r.close;
    }
    return null;
  };
  for(const account of accounts){
    if(!valid())return null;
    try{
      const params={instrument:item,interval:"1d",count:5};
      const toss=account.broker==="toss";
      if(toss)params.chart156=true;
      const reply=await bounded156(read("candles",params,account));
      if(!valid())return null;
      const base=check(toss?reply?.rows:reply);
      if(base)return base;
    }catch{}
  }
  if(!valid())return null;
  try{
    const feed=await cachedFeed148(item,"1d","5d",3*minute148);
    if(!valid()||!feed||feed.meta?.symbol!==item.symbol||feed.meta.currency!=="USD"||
       (fetched150.get(feed)??now)<cutoff)return null;
    return check(Nk(feed));
  }catch{return null}
}
async function etf157(spec,cutoff,accounts,read,now=Date.now(),active=()=>true){
  const spot=spotSymbol157(spec),epoch=tn(),valid=()=>active()&&tn()===epoch;
  if(!spot||!Number.isFinite(cutoff)||cutoff!==cutoff157(now)||!valid())return null;
  // A quote may be newer than the request but cannot be newer than its response.
  const started=Date.now(),clock=()=>now+Math.max(0,Date.now()-started);
  const item={kind:"stock-us",currency:"USD",symbol:spot==="SPX"?"SPY":"QQQ",exchange:spot==="SPX"?"AMS":"NASD"};
  const toss=candidates153(accounts),kis=(accounts||[]).find(a=>a.broker==="kis"&&a.environment==="real"&&a.productCode==="01");
  async function latest(){
    if(!toss.length||!valid())return null;
    try{
      const quote=await bounded156(read("quote",{instrument:item},toss[0]));
      // The KIS quote's asOf is the HTTP read time. Retain time-stamped
      // candles in that case rather than re-stamping an old trade.
      const received=clock();
      if(!valid()||quote?.provider153==="kis"||!accept153(item,quote,true,received))return null;
      const time=tossTime156(quote.asOf);
      return time>cutoff&&time<=received?{time,price:quote.price}:null;
    }catch{return null}
  }
  async function history(){
    for(const account of toss){
      if(!valid())return [];
      const rows=await tossBars157(item,account,read,cutoff,now,valid,clock);
      if(rows.length)return rows;
    }
    if(kis&&valid()){
      try{
        const bars=await bounded156(read("candles",{instrument:item,interval:"1m",count:600},kis));
        const rows=etfBars157(bars,cutoff,clock());
        if(rows.length)return rows;
      }catch{}
    }
    return valid()?publicBars157(item,cutoff,clock,valid):[];
  }
  const [base,quote,rows]=await Promise.all([
    etfBase157(item,kis?[...toss,kis]:toss,read,cutoff,now,valid),latest(),history()
  ]);
  if(!valid()||cutoff157(clock())!==cutoff)return null;
  const tail=rows.at(-1);
  if(quote&&(!tail||quote.time>=tail.time))return {...quote,rows,base};
  if(tail)return {price:tail.close,time:Math.min(clock(),tail.time+minute148),rows,base};
  return base?{price:null,time:null,rows:[],base}:null;
}
