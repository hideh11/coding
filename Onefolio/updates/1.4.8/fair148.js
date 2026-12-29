// ES and NQ dashboard series. These records are never used as trading instruments.
const indexFutures148 = [
  {root:"ES",spot:"SPX",name:"S&P 500 선물",yieldGuess:0.012},
  {root:"NQ",spot:"NDX",name:"나스닥 100 선물",yieldGuess:0.006}
];
const minute148=60000, week148=7*86400000;
function front148(root,now){
  const year=new Date(now).getUTCFullYear();
  for(let y=year;y<=year+1;y++)for(const m of [3,6,9,12]){
    const first=Date.UTC(y,m-1,1);
    let civil=first+(14+(5-new Date(first).getUTCDay()+7)%7)*day142;
    // A quarterly last trade moves to the previous business day on an exchange holiday.
    while(closeMinutes142(civil)!==960)civil-=day142;
    const expiryMs=chicago142(civil+510*minute148);
    if(now<expiryMs){
      const month=String(m).padStart(2,"0"), yy=String(y).slice(-2);
      return {symbol:root+"HMUZ"[m/3-1]+yy,year:y,month:m,caption:yy+"."+month,expiryMs};
    }
  }
}
function monthMatches148(meta,root,contract){
  if(!meta||meta.symbol!==root+"=F"||meta.currency!=="USD"||meta.instrumentType!=="FUTURE")return false;
  const match=String(meta.shortName||"").match(/\b(Mar|Jun|Sep|Dec)\s+(?:20)?(\d\d)$/i);
  return !!match&&Number(match[2])===contract.year%100&&
    ["mar","jun","sep","dec"].indexOf(match[1].toLowerCase())===contract.month/3-1;
}
function priceRows148(feed,cut,now){
  const values=feed?.indicators?.quote?.[0]?.close, rows=[];
  if(!Array.isArray(feed?.timestamp)||!Array.isArray(values))return rows;
  for(let i=0;i<feed.timestamp.length;i++){
    const ms=feed.timestamp[i]*1000,price=values[i];
    if(ms>=cut&&ms<=now&&Number.isFinite(price)&&price>0)rows.push({ms,price});
  }
  return rows.sort((a,b)=>a.ms-b.ms);
}
function median148(rows){
  const copy=[...rows].sort((a,b)=>a-b),i=copy.length>>1;
  return copy.length%2?copy[i]:(copy[i-1]+copy[i])/2;
}
function last148(rows,condition){
  for(let i=rows.length-1;i>=0;i--)if(condition(rows[i]))return rows[i];
}
function rate148(rates,ms){
  // Convert the 13-week bank discount yield into a continuous annual rate.
  const y=last148(rates,p=>p.ms<=ms&&ms-p.ms<=week148&&p.price<50)?.price;
  return y==null?null:-Math.log1p(-y/100*91/360)*365/91;
}
function fair148(spec,contract,spot,reference,rates,now){
  // Estimate net carry from a robust rolling window of simultaneous cash/future
  // observations. Neither loose timestamp joins nor a rolled lead month are valid.
  const mapped=new Map(reference.map(row=>[row.ms,row.price]));
  const sample=[],series=[];
  let previous=0;
  for(const row of spot){
    const {ms,price}=row;
    if(!Number.isFinite(price)||price<=0||ms<now-week148||ms>now||ms>=contract.expiryMs)continue;
    const paired=mapped.get(ms),remaining=(contract.expiryMs-ms)/day142;
    if(ms-previous>8*3600000)sample.length=0;
    if(Number.isFinite(paired)&&paired>0&&Math.abs(paired-price)<price*0.05){
      sample.push((paired-price)/price/Math.max(remaining,1));
      if(sample.length>9)sample.shift();
      previous=ms;
    }
    const rate=rate148(rates,ms);
    let basis;
    if(sample.length>0)basis=median148(sample)*price*Math.max(remaining,1);
    else if(rate!=null)basis=price*Math.expm1((rate-spec.yieldGuess)*remaining/365);
    else continue;
    series.push({ms,price:price+basis,cash:price});
  }
  return series;
}
function vol148(spot,until){
  const changes=[];
  for(let i=1;i<spot.length;i++){
    const row=spot[i],prev=spot[i-1];
    if(row.ms>until)break;
    if(row.ms-prev.ms===5*minute148)changes.push(Math.log(row.price/prev.price));
  }
  const values=changes.slice(-390);
  if(values.length<24)return 0.20;
  const mean=values.reduce((a,b)=>a+b,0)/values.length;
  const variance=values.reduce((a,b)=>a+(b-mean)**2,0)/(values.length-1);
  return Math.min(1.5,Math.max(0.04,Math.sqrt(variance*78*252)));
}
function callAnchor148(option,contract,base,rate,vol,now){
  if(!option||option.frontSymbol!==contract.symbol||!base)return null;
  const {bid,ask,strike,observedMs,expiryMs}=option;
  const dayUTC=Math.floor(now/day142)*day142;
  const localDay=now<chicago142(dayUTC)?dayUTC-day142:dayUTC;
  if(![bid,ask,strike,observedMs,expiryMs,base.price,base.ms,vol].every(Number.isFinite)||
    bid<=0||bid>ask||strike<=0||ask-bid>0.005*base.price||
    observedMs>now||now-observedMs>15*minute148||expiryMs<=now||
    expiryMs>=chicago142(localDay+8*day142)||expiryMs>contract.expiryMs||
    base.ms>observedMs||observedMs-base.ms>4*day142)return null;
  // xL with dividend yield equal to the financing rate is the Black-76 call
  // on the futures price. Invert the midpoint using the OPTION lifetime.
  const years=(expiryMs-observedMs)/(365*day142),premium=(bid+ask)/2;
  const r=rate==null?0:rate;
  if(!Number.isFinite(r)||r<0||r>0.5||vol<=0)return null;
  const model=F=>xL({spot:F,strike,timeToExpiryYears:years,volatility:vol,
    riskFreeRate:r,dividendYield:r,optionType:"call"});
  let low=base.price*0.90,high=base.price*1.10;
  if(model(low)>premium||model(high)<premium)return null;
  for(let i=0;i<45;i++){
    const mid=(low+high)/2;
    if(model(mid)<premium)low=mid;else high=mid;
  }
  const implied=(low+high)/2;
  if(implied<strike||!Number.isFinite(implied))return null;
  // An overnight option is a point at its own time. A stale cash close must
  // not propagate an overnight move to the next opening or yesterday's bars.
  const carry=observedMs-base.ms<=6*minute148;
  if(carry&&Math.abs(implied-base.price)>=0.025*base.price)return null;
  return {ms:observedMs,price:implied,bias:carry?implied-base.price:0,
    until:Math.min(expiryMs,observedMs+(carry?30:0)*minute148)};
}
function records148(spec,contract,now,fresh){
  const key="onefolio.market148."+spec.root;
  let saved=[];
  try{const raw=JSON.parse(localStorage.getItem(key)||"null");
    if(raw?.symbol===contract.symbol&&Array.isArray(raw.rows))saved=raw.rows;
  }catch{}
  const byTime=new Map();
  for(const p of fresh?[...saved,fresh]:saved){
    if(!p||![p.ms,p.price,p.bias,p.until].every(Number.isFinite)||p.ms<now-week148||
      p.ms>now||p.price<=0||Math.abs(p.bias)>p.price*.05||p.until<p.ms||
      p.until>Math.min(contract.expiryMs,p.ms+30*minute148))continue;
    const bucket=Math.floor(p.ms/(5*minute148)),old=byTime.get(bucket);
    if(!old||old.ms<=p.ms)byTime.set(bucket,p);
  }
  const rows=[...byTime.values()].sort((a,b)=>a.ms-b.ms).slice(-2017);
  if(fresh||saved.length!==rows.length){
    try{localStorage.setItem(key,JSON.stringify({symbol:contract.symbol,rows}))}catch{}
  }
  return rows;
}
function corrected148(series,records,now){
  const merged=new Map();
  let anchor=null,index=0;
  for(const bar of series){
    while(index<records.length&&records[index].ms<=bar.ms)anchor=records[index++];
    const bias=anchor&&bar.ms<anchor.until?anchor.bias:0;
    merged.set(bar.ms,{ms:bar.ms,price:bar.price+bias});
  }
  for(const {ms,price} of records)merged.set(ms,{ms,price});
  const rows=[...merged.values()].filter(p=>p.ms>=now-week148&&p.ms<=now&&p.price>0&&Number.isFinite(p.price)).sort((a,b)=>a.ms-b.ms);
  const latest=rows.at(-1);
  if(!latest)return {rows};
  // After 18:00 ET the Globex trading date has advanced, including on Sunday.
  const session=local141("America/New_York",latest.ms+6*3600000).slice(0,10);
  const dayBefore=last148(series,row=>local141("America/New_York",row.ms).slice(0,10)<session);
  const prev=dayBefore&&merged.get(dayBefore.ms)?.price;
  const changePercent=prev?(latest.price/prev-1)*100:undefined;
  return {rows,price:latest.price,ms:latest.ms,changePercent};
}
