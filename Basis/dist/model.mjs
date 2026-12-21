export const DAY=86400000, MIN=60000, TICK=.25;
export const validPrice=x=>Number.isFinite(x)&&x>=100&&x<1e6;
export function number(raw){
  const s=String(raw??'').trim();
  return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)?Number(s):NaN;
}
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'numeric'});
function ny(y,m,d,h,min=0){
  const utc=Date.UTC(y,m-1,d,h,min);
  return utc+((h-Number(eastern.format(utc))+24)%24)*3600000;
}
function thirdFriday(y,m){
  return 15+(5-new Date(Date.UTC(y,m-1,1)).getUTCDay()+7)%7;
}
export function contract(y,m){
  const fr=thirdFriday(y,m);
  const day=(y===2026&&m===6)?18:fr;
  const expiry=ny(y,m,day,9,30);
  // The Monday trade date starts at 18:00 New York time on Sunday.
  const roll=ny(y,m,fr-5,18);
  const id='ES'+'HMUZ'[m/3-1]+String(y).slice(-2);
  return {id,y,m,day,expiry,roll,approx:y<2025||y>2028};
}
export function contracts(ts){
  let a=[],year=new Date(ts).getUTCFullYear();
  for(let i=year;i<=year+1;i++)
    for(let m of [3,6,9,12]){let c=contract(i,m);if(c.expiry>ts)a.push(c)}
  return a.slice(0,4);
}
export function lead(ts){return contracts(ts).find(c=>ts<c.roll)}
export function selectContract(ts,pin){return contracts(ts).find(c=>c.id===pin)||lead(ts)}
export function calculate(s,t,c,settings){
  if(!validPrice(s)||!Number.isFinite(t)||!c||t>=c.expiry)return null;
  const days=(c.expiry-t)/DAY;
  const b=settings.mode==='fixed'?settings.offset:s*((settings.rate-settings.dividend)/100)*(days/360);
  const es=Math.round((s+b)/TICK)*TICK;
  if(!validPrice(es))return null;
  return {s,es,days,basis:es-s,rawBasis:b};
}
export function readSofr(payload,now){
  const r=payload?.refRates?.[0],dt=Date.parse(r?.effectiveDate+'T00:00:00Z');
  if(r?.type!=='SOFR'||!Number.isFinite(r.percentRate)||r.percentRate < -5||r.percentRate>30||!(dt<=now&&now-dt<8*DAY))return null;
  return {date:r.effectiveDate,value:r.percentRate};
}
export function oandaQuote(p){
  if(!p||p.type==='HEARTBEAT'||p.instrument!=='SPX500_USD')return null;
  const bid=number(p.bids?.[0]?.price),ask=number(p.asks?.[0]?.price),t=Date.parse(p.time);
  if(!validPrice(bid)||!validPrice(ask)||ask<bid||!Number.isFinite(t))return null;
  return {t,s:(ask+bid)/2,closed:!(p.tradeable??(p.status==='tradeable')),bid,ask};
}
export function derivQuote(tick){
  if(!tick||tick.symbol&&tick.symbol!=='OTC_SPC')return null;
  const s=number(tick.quote),t=number(tick.epoch)*1000;
  return validPrice(s)&&t>0?{s,t}:null;
}
export function xyzQuote(data,now){
  if(data?.coin!=='xyz:SP500')return null;
  const s=number(data.ctx?.oraclePx);
  return validPrice(s)?{s,t:now}:null;
}
export function isFresh(q,now){return !!q&&!q.closed&&validPrice(q.s)&&q.t<=now+5000&&now-q.t<20000}
export function choose(mode,feeds,now){
  if(mode!=='auto')return mode;
  const recent=k=>feeds[k].state==='live'&&isFresh(feeds[k].q,now);
  if(recent('deriv'))return 'deriv';
  if(recent('xyz'))return 'xyz';
  if(feeds.deriv.q||feeds.xyz.q)return !feeds.xyz.q||feeds.deriv.q?.t>feeds.xyz.q.t?'deriv':'xyz';
  return feeds.deriv.state==='closed'?'xyz':'deriv';
}
export function parseHistory(k,data,now){
  const map=new Map();
  if(!Array.isArray(data))return [];
  for(const item of data){
    if(!item)continue;
    let t,s;
    if(k==='deriv'){t=number(item.epoch)*1000;s=number(item.close)}
    else if(k==='oanda'){t=Date.parse(item.time);s=number(item.mid?.c)}
    else {if(item.s!=='xyz:SP500'||item.i!=='1m')continue;t=number(item.t);s=number(item.c)}
    if(validPrice(s)&&t>0&&t<=now)map.set(t,{t,s,proxy:k==='xyz'});
  }
  return [...map.values()].sort((a,b)=>a.t-b.t);
}
export function cmeWindow(t){
  const d=new Date(t);
  const hour=Number(eastern.format(d));
  const wd=new Date(t-((d.getUTCHours()-hour+24)%24)*3600000).getUTCDay();
  return wd!==6&&!(wd===0&&hour<18)&&!(wd===5&&hour>=17)&&hour!==17;
}

