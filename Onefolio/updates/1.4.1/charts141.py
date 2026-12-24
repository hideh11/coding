"""Onefolio 1.4.1 chart periods, market-local dates and broker adapters."""

CHARTS = r'''
const periods141=[["1m","1분"],["5m","5분"],["30m","30분"],["60m","1시간"],["1D","일"],["1W","주"],["1M","월"]];
function intraday141(period){return /^(1|5|30|60)m$/.test(period)}
function zone141(item){
 if(item.kind?.endsWith("-kr")||item.exchange==="KRX"||item.kind==="index"&&/^(0001|1001|2001|KOSPI|KOSDAQ|KOSPI200)$/.test(item.symbol))return "Asia/Seoul";
 if(item.kind==="stock-us"||item.kind==="index"||item.optionUnderlyingType==="stock")return "America/New_York";
 return ({CME:"America/Chicago",CBT:"America/Chicago",CBOT:"America/Chicago",CBOE:"America/Chicago",
          EUREX:"Europe/Berlin",EUX:"Europe/Berlin",HKEX:"Asia/Hong_Kong",HKFE:"Asia/Hong_Kong",
          OSE:"Asia/Tokyo",SGX:"Asia/Singapore",ICEU:"Europe/London",LME:"Europe/London"})[item.exchange]||"America/New_York";
}
const clocks141=new Map();
function local141(zone,value){
 // Calendar-only records and unzoned broker times already use the venue's clock.
 const str=typeof value==="string"?value.trim():"";
 if(/^\d{8}$/.test(str))return str.slice(0,4)+"-"+str.slice(4,6)+"-"+str.slice(6);
 if(/^\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?)?$/.test(str))return str.replace(" ","T").slice(0,16);
 const instant=new Date(value);
 if(value==null||!Number.isFinite(instant.getTime()))return "";
 let clock=clocks141.get(zone);
 if(!clock){
  clock=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hourCycle:"h23",hour:"2-digit",minute:"2-digit"});
  clocks141.set(zone,clock);
 }
 return clock.format(instant).replace(" ","T");
}
function series141(rows,item,interval,aggregate=false){
 const zone=zone141(item),minute=intraday141(interval),unique=new Map(),result=new Map();
 for(const row of rows||[]){
  if(!row||![row.open,row.high,row.low,row.close].every(Number.isFinite)||row.high<Math.max(row.open,row.close)||row.low>Math.min(row.open,row.close))continue;
  const stamp=local141(zone,row.time),day=stamp.slice(0,10);
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||minute&&!/T(?:[01]\d|2[0-3]):[0-5]\d$/.test(stamp))continue;
  unique.set(minute?stamp:day,row);
 }
 for(const time of [...unique.keys()].sort()){
  const row=unique.get(time),day=time.slice(0,10),volume=Number.isFinite(row.volume)&&row.volume>0?row.volume:0;
  let key=time;
  if(aggregate&&minute){
   // Use a half-hour anchor for US equity hourly bars during the regular session.
   const minutes=Number(time.slice(11,13))*60+Number(time.slice(14,16)),step=parseInt(interval,10);
   const anchor=step===60&&item.kind==="stock-us"&&minutes>=570&&minutes<960?30:0;
   const start=Math.floor((minutes-anchor)/step)*step+anchor;
   key=day+"T"+String(Math.floor(start/60)).padStart(2,"0")+":"+String(start%60).padStart(2,"0");
  }else if(aggregate&&interval==="1w"){
   const utc=new Date(day+"T00:00:00Z");
   utc.setUTCDate(utc.getUTCDate()-(utc.getUTCDay()+6)%7);
   key=utc.toISOString().slice(0,10);
  }else if(aggregate&&interval==="1mo")key=day.slice(0,7);
  const bar=result.get(key);
  if(bar){
   bar.high=Math.max(bar.high,row.high);bar.low=Math.min(bar.low,row.low);
   bar.close=row.close;bar.volume+=volume;
  }else result.set(key,{...row,time:minute?key:time,volume});
 }
 return [...result.values()];
}
function Controls141({period,change,today,toggle}){
 const button=(id,label,active,click)=>o.jsx("button",{type:"button","aria-pressed":active,className:active?"active":"",onClick:click,children:label},id);
 return o.jsxs("div",{className:"periods141",children:[
  o.jsx("div",{role:"group","aria-label":"차트 주기",className:"segmented compact",children:periods141.map(([p,label])=>button(p,label,period===p,()=>change(p)))}),
  intraday141(period)&&o.jsxs("div",{role:"group","aria-label":"표시 범위",className:"segmented compact span141",children:[
   button("today","오늘만",today,()=>toggle(true)),button("all","전체",!today,()=>toggle(false))
  ]})
 ]});
}
function visible141(rows,day){return day?rows.filter(row=>row.time.slice(0,10)===day):rows}
function Chart141({bars,item,period,today,height,precision}){
 const zone=zone141(item),filter=intraday141(period)&&today;
 const [,refresh]=A.useState(0),day=filter?local141(zone,Date.now()).slice(0,10):"";
 A.useEffect(()=>{
  if(!filter)return;
  const timer=window.setInterval(()=>{if(local141(zone,Date.now()).slice(0,10)!==day)refresh(i=>i+1)},30000);
  return ()=>window.clearInterval(timer);
 },[filter,day,zone]);
 const candles=A.useMemo(()=>visible141(series141(bars,item,period),day),[bars,item.symbol,zone,period,day]);
 return candles.length?o.jsx(GL,{candles,currency:item.currency,height,precision},item.symbol+"|"+period+"|"+day):
  o.jsx(KL,{height,label:!bars?"조회 중…":filter?"오늘 거래 데이터가 없습니다.":"조회된 차트 데이터가 없습니다."});
}
async function loadBars141(item,interval,account,read){
 if(!account)return Jp(item,interval);
 // Toss exposes one-minute and daily bars. Keep the native interval on KIS.
 const native=account.broker==="toss"?(intraday141(interval)?"1m":"1d"):interval;
 try{
  const data=await read("candles",{instrument:item,interval:native,count:account.broker==="toss"?200:100},account);
  const rows=Array.isArray(data)?data:[];
  if(rows.length||!Be(item))return native===interval?rows:series141(rows,item,interval,true);
 }catch(error){if(!Be(item))throw error}
 return Jp(item,interval);
}
function stamp141(date,hour){
 const d=String(date||"").trim(),h=String(hour??"").trim().replaceAll(":","").padStart(6,"0");
 if(!/^\d{8}$/.test(d)||hour==null||String(hour).trim()===""||!/^(?:[01]\d|2[0-3])[0-5]\d[0-5]\d(?:\d{3})?$/.test(h))return "";
 return d.slice(0,4)+"-"+d.slice(4,6)+"-"+d.slice(6)+"T"+h.slice(0,2)+":"+h.slice(2,4)+":"+h.slice(4,6);
}
function before141(time,step){
 const ms=Date.parse(time+"Z")-step*60000;
 return Number.isFinite(ms)?new Date(ms).toISOString().slice(0,19).replace(/\D/g,""):"";
}
async function krBars141(item,interval,send){
 const stock=item.kind==="stock-kr",rows=new Map();
 const path=stock?"/uapi/domestic-stock/v1/quotations/inquire-time-dailychartprice":"/uapi/domestic-futureoption/v1/quotations/inquire-time-fuopchartprice";
 const code=stock?"FHKST03010230":"FHKIF03020200";
 let cursor=kd()+"235959";
 // Request a bounded history, paging backwards without re-counting the boundary.
 for(let page=0;page<5;page++){
  const query={FID_COND_MRKT_DIV_CODE:stock?"J":item.kind==="option-kr"?"O":"F",FID_INPUT_ISCD:item.symbol,
   FID_INPUT_DATE_1:cursor.slice(0,8),FID_INPUT_HOUR_1:cursor.slice(8),FID_PW_DATA_INCU_YN:"Y",FID_FAKE_TICK_INCU_YN:"N",
   ...stock?{}:{FID_HOUR_CLS_CODE:"60"}};
  let part;
  try{part=await send(path,code,query)}catch(error){if(rows.size)break;throw error}
  const pageRows=qs(part.output2);
  let first="";
  for(const r of pageRows){
   const time=stamp141(r.stck_bsop_date,r.stck_cntg_hour);
   if(!time||rows.has(time))continue;
   const get=field=>J(r[(stock?"stck_":"futs_")+field],NaN);
   rows.set(time,{time,open:get("oprc"),high:get("hgpr"),low:get("lwpr"),close:get("prpr"),volume:J(r.cntg_vol)});
   if(!first||time<first)first=time;
  }
  const next=first&&before141(first,1);
  if(!next||next>=cursor||pageRows.length<(stock?120:102))break;
  cursor=next;
 }
 return series141(rows.values(),item,interval,true);
}
async function usStockBars141(item,interval,send){
 const gap=String(parseInt(interval,10)),all=[];
 let key="";
 for(let page=0;page<(gap==="1"?5:gap==="5"?2:1);page++){
  let part;
  try{
   part=await send("/uapi/overseas-price/v1/quotations/inquire-time-itemchartprice","HHDFS76950200",{
    AUTH:"",EXCD:Dl(item,"quote"),SYMB:item.symbol,NMIN:gap,PINC:"1",NEXT:key?"1":"",NREC:"120",FILL:"",KEYB:key});
  }catch(error){if(all.length)break;throw error}
  let first="";
  const batch=qs(part.output2);
  for(const row of batch){
   const local=stamp141(row.xymd,row.xhms),kor=stamp141(row.kymd,row.khms);
   if(!local&&!kor)continue;
   const time=local||local141(zone141(item),kor+"+09:00")+":00";
   if(!first||time<first)first=time;
   all.push({time,open:J(row.open,NaN),high:J(row.high,NaN),low:J(row.low,NaN),close:J(row.last,NaN),volume:J(row.evol)});
  }
  const next=first&&before141(first,Number(gap));
  if(!next||key&&next>=key||batch.length<120)break;
  key=next;
 }
 return series141(all,item,interval);
}
async function foreignBars141(item,interval,scale,send){
 const option=item.kind==="option-us",minute=intraday141(interval);
 const name=minute?(option?"inquire-time-optchartprice":"inquire-time-futurechartprice"):
  (option?"opt-":"")+(interval==="1w"?"weekly-ccnl":"monthly-ccnl");
 const path="/uapi/overseas-futureoption/v1/quotations/"+name;
 let code=(option?"HHDFO":"HHDFC")+(minute?"55020400":interval==="1w"?"55020000":"55020300");
 const out=[],keys=new Set(),size=minute?120:40,limit=interval==="1m"?5:interval==="5m"?3:2;
 let key="";
 for(let page=0;page<limit;page++){
  const query={SRS_CD:item.symbol.trim(),EXCH_CD:item.exchange,START_DATE_TIME:"",CLOSE_DATE_TIME:option?"":kd(),
   QRY_TP:key?"P":"Q",QRY_CNT:String(size),QRY_GAP:minute?String(parseInt(interval,10)):"",INDEX_KEY:key};
  let part;
  try{part=await send(path,code,query)}catch(error){
   if(out.length)break;
   // The broker's sample for this GET also lists the daily TR ID on some servers.
   if(!option||!minute||!/(TR.?ID|거래코드|전문코드)/i.test(error?.message||""))throw error;
   code="HHDFO55020100";part=await send(path,code,query);
  }
  const batch=qs(part.output2);
  for(const row of batch){
   const time=minute?stamp141(row.data_date,row.data_time):row.data_date;
   if(!time)continue;
   out.push({time,open:J(row.open_price,NaN)*scale,high:J(row.high_price,NaN)*scale,
    low:J(row.low_price,NaN)*scale,close:J(row.last_price,NaN)*scale,volume:J(row.vol)});
  }
  key=String(qs(part.output1)[0]?.index_key??"");
  if(!batch.length||!key.trim()||keys.has(key))break;
  keys.add(key);
 }
 return series141(out,item,interval);
}
'''

def patch(s):
    def once(old, new):
        nonlocal s
        if s.count(old) != 1:
            raise ValueError("Unexpected chart source " + old[:75])
        s = s.replace(old,new,1)

    def between(left, right, new):
        nonlocal s
        start=s.index(left)
        stop=s.index(right,start+len(left))
        s=s[:start]+new+s[stop:]

    once("function index114({item,close}){",CHARTS+"\nfunction index114({item,close}){")
    once('[period,setPeriod]=A.useState("1D"),[bars,setBars]', '[period,setPeriod]=A.useState("1D"),[today,setToday]=A.useState(false),[bars,setBars]')
    between('o.jsx("div",{className:"segmented compact",children:["1m","5m","1D","1W","1M"]',',o.jsx("button",{className:"icon-button","aria-label":"지수 차트 새로고침"',
            'o.jsx(Controls141,{period,today,toggle:setToday,change:p=>{if(period!==p){setBars(null);setPeriod(p)}}})')
    between('bars?.length?o.jsx(GL,{candles:bars',']})\n}', 'o.jsx(Chart141,{bars,item,period,today,height:300,precision:2})')
    once('[q,F]=(0,A.useState)("1D"),', '[q,F]=(0,A.useState)("1D"),[today141,setToday141]=A.useState(false),')
    once('he={"1D":"1d","1W":"1w","1M":"1mo","1m":"1m","5m":"5m"}[q]',
         'he={"1D":"1d","1W":"1w","1M":"1mo","1m":"1m","5m":"5m","30m":"30m","60m":"60m"}[q]')
    between('d||de.push(I?At("candles"', ';let ce=await Promise.allSettled(de)', 'd||de.push(loadBars141(f,he,I,At))')
    between('(0,o.jsx)("div",{className:"segmented compact",children:["1m","5m","1D","1W","1M"]',
            ',(0,o.jsxs)("span",{className:"chart-key"',
            'o.jsx(Controls141,{period:q,today:today141,toggle:setToday141,change:d=>{if(q!==d){y([]);F(d)}}})')
    once('(0,o.jsx)(GL,{candles:T,currency:f.currency,height:310,precision:', 'o.jsx(Chart141,{bars:K&&!T.length?null:T,item:f,period:q,today:today141,height:310,precision:')
    # Yahoo's 30m endpoint sometimes returns 60m buckets. Combine 15m bars ourselves.
    once('"1m":["1m","5d"],"5m":["5m","1mo"]}[a]', '"1m":["1m","5d"],"5m":["5m","1mo"],"30m":["15m","1mo"],"60m":["60m","1mo"]}[a]')
    once('return Nk(await yL(e,...l))}', 'const data=Nk(await yL(e,...l));return a==="30m"?series141(data,e,a,true):data}')
    once('["open","high","low","close","volume"].map(p=>a[p]?.[r]);if(!Cl(l)', '["open","high","low","close","volume"].map(p=>a[p]?.[r]);i??=0;if(!Cl(l)')
    # Use the legacy Korean stock route as a fallback if the historical route is unavailable.
    once('u=["1m","5m","15m","30m","60m"].includes(n),s;if(l)s=await t(',
         '''u=["1m","5m","15m","30m","60m"].includes(n),s;
 if(intraday141(n)){
  if(l)return usStockBars141(e,n,t);
  try{const rows=await krBars141(e,n,t);if(rows.length)return rows}catch{}
  s=await t("/uapi/domestic-stock/v1/quotations/inquire-time-itemchartprice","FHKST03010200",{
   FID_COND_MRKT_DIV_CODE:"J",FID_INPUT_ISCD:e.symbol,FID_INPUT_HOUR_1:"235959",FID_PW_DATA_INCU_YN:"Y",FID_ETC_CLS_CODE:""});
  return series141(qs(s.output2).map(row=>({time:stamp141(row.stck_bsop_date,row.stck_cntg_hour),open:J(row.stck_oprc,NaN),
   high:J(row.stck_hgpr,NaN),low:J(row.stck_lwpr,NaN),close:J(row.stck_prpr,NaN),volume:J(row.cntg_vol)})),e,n,true);
 }
 if(l)s=await t(''')
    between('else{if(u&&n!=="1m")throw new Error(', 's=await t(u?"/uapi/domestic-stock/v1/quotations/inquire-time-itemchartprice"', 'else{')
    # Keep the existing daily futures path unchanged, including pagination and option scaling.
    between('if(r==="candles"){if(l.interval&&!', 'if(!u){let m=await a("/uapi/domestic-futureoption/v1/quotations/inquire-daily-fuopchartprice"',
            '''if(r==="candles"){
 const interval=l.interval==="1M"?"1mo":String(l.interval||"1d").toLowerCase();
 if(["1m","5m","30m","60m","1w","1mo"].includes(interval)){
  if(u)return foreignBars141(n,interval,c,a);
  if(interval.endsWith("m"))return krBars141(n,interval,a);
 }else if(!["1d","d","day"].includes(interval))throw Error("지원하지 않는 차트 주기입니다.");
 ''')
    once('FID_INPUT_DATE_2:mt(),FID_PERIOD_DIV_CODE:"D"});return bn(m.output2).filter(p=>p.stck_bsop_date&&Da(p.futs_prpr)',
         'FID_INPUT_DATE_2:mt(),FID_PERIOD_DIV_CODE:interval==="1w"?"W":"D"});const daily141=bn(m.output2).filter(p=>p.stck_bsop_date&&Da(p.futs_prpr)')
    once('volume:X(p.acml_vol)})).sort((p,f)=>p.time.localeCompare(f.time))}\nlet i;',
         'volume:X(p.acml_vol)})).sort((p,f)=>p.time.localeCompare(f.time));return interval==="1mo"?series141(daily141,n,interval,true):daily141}\nlet i;')
    once('HHDFC55020100:"선물 일봉"', 'HHDFC55020100:"선물 일봉",HHDFC55020400:"선물 분봉",HHDFO55020400:"옵션 분봉",HHDFC55020000:"선물 주봉",HHDFC55020300:"선물 월봉",HHDFO55020000:"옵션 주봉",HHDFO55020300:"옵션 월봉"')
    # Display local wall time on short spans, local date on multi-day axes.
    between("function Gu(e,a=!1){","function KL(",r'''function Gu(e,a=!1){
 const t=String(e),d=t.slice(5,10).replace("-","."),h=t.slice(11,16);
 return (a?t.slice(0,4)+".":"")+d+(h?" "+h:"")
}''')
    once('children:Gu(i[P].time)},P)', 'children:i[0].time.slice(0,10)===i.at(-1).time.slice(0,10)&&i[P].time.length>10?i[P].time.slice(11,16):i[P].time.slice(5,10).replace("-",".")},P)')
    once('q=Math.min(12,Math.max(1.4,M*.62))','q=Math.min(12,Math.max(.15,M*.68))')
    once('ht=[...new Set([0,Math.floor((i.length-1)/3),Math.floor((i.length-1)*2/3),i.length-1])]','ht=[...new Set(T<220?[0,i.length-1]:[0,Math.floor((i.length-1)/3),Math.floor((i.length-1)*2/3),i.length-1])]')
    return s
