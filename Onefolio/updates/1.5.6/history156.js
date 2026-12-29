// Toss's US trading date rolls at 20:00 New York time. Advance a civil date,
// never a fixed number of hours from an instant (DST changes the UTC offset).
function usDay156(stamp){
 const day=stamp.slice(0,10);
 if(stamp.slice(11,16)<"20:00")return day;
 return new Date(Date.parse(day+"T00:00Z")+86400000).toISOString().slice(0,10);
}
function sessions156(rows){
 if(!rows.length)return null;
 const date=usDay156(rows[rows.length-1].time);
 let day=0,pre=0;
 for(const r of rows){
  if(r.volume<=0||usDay156(r.time)!==date)continue;
  const t=r.time.slice(11,16);
  if(t>="20:00"||t<"04:00")day++;
  else if(t<"09:30")pre++;
 }
 return {date,day,pre};
}
function normalize156(rows,item,minute,now){
 const zone=zone141(item),result=new Map();
 const date=minute?"":local141(zone,now).slice(0,10);
 for(const row of rows||[]){
  const end=tossTime156(row?.time);
  if(!Number.isFinite(end)||![row.open,row.high,row.low,row.close,row.volume].every(Number.isFinite)||
     row.low<=0||row.low>Math.min(row.open,row.close)||row.high<Math.max(row.open,row.close)||row.volume<0)continue;
  // A forming 1m bar is legitimate. Its start cannot be in the future.
  if(minute&&(end%60000!==0||end-60000>now))continue;
  const local=local141(zone,minute?end-60000:end);
  if(!minute&&(local.slice(11)!=="00:00"||local.slice(0,10)>date))continue;
  const time=minute?local:local.slice(0,10);
  result.set(time,{...row,time});
 }
 return [...result.values()].sort((a,b)=>a.time<b.time?-1:a.time>b.time?1:0);
}
const cache156=new WeakMap();
async function bounded156(promise){
 let timer;
 try{return await Promise.race([promise,new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error("차트 조회 시간 초과")),10000);
 })])}finally{clearTimeout(timer)}
}
function frame156(rows,item,interval,partial=false){
 const bars=series141(rows,item,interval,true);
 const sessions=item.kind==="stock-us"&&intraday141(interval)?sessions156(rows):null;
 return {provider:"toss",bars,sessions,partial};
}
// Keep only the active login's small in-memory history. A new request always
// wins on overlaps, including corrections to a still-forming candle.
async function history156({item,interval,account,read,active,progress,force,pause}){
 const minute=intraday141(interval),us=item.kind==="stock-us";
 const native=minute?"1m":"1d",key=[tn(),item.kind,item.exchange,item.symbol,native].join("|");
 const target=minute?(us?1600:800):interval==="1mo"?1400:interval==="1w"?600:200;
 let cache=cache156.get(account);
 if(!cache){cache=new Map();cache156.set(account,cache)}
 const last=cache.get(key),now=Date.now();
 const recent=!force&&last&&last.target>=target&&now>=last.fetched&&now-last.fetched<15000;
 if(recent)return frame156(last.rows.slice(-target),item,interval);
 const dayOf=r=>us?usDay156(r.time):r.time.slice(0,10);
 const covered=rows=>rows.length>=target||(minute&&rows.length>0&&
  Date.parse(rows[rows.length-1].time+"Z")-Date.parse(rows[0].time+"Z")>=(us?24:12)*3600000);
 const previous=rows=>{
  if(!last||!rows.length||now<last.origin||now-last.origin>1800000||
    (minute&&dayOf(last.rows[last.rows.length-1])!==dayOf(rows[rows.length-1])))return null;
  const first=rows[0],match=last.rows.find(r=>r.time===first.time);
  if(!match||first.open!==match.open||first.close!==match.close)return null;
  return last.rows.filter(r=>r.time<first.time).concat(rows).slice(-target);
 };
 let before,rows=[],partial=false,origin=now;
 for(let page=0;page<Math.ceil(target/200);page++){
  if(!active())return null;
  if(page)await pause(300);
  if(!active())return null;
  const query={instrument:item,chart156:true,interval:native,count:200};
  if(before)query.before=before;
  let response;
  try{
   response=await bounded156(read("candles",query,account));
   if(!Array.isArray(response?.rows))throw Error("토스 차트 형식 오류");
  }catch(error){
   if(!rows.length)throw error;
   partial=true;break;
  }
  if(!active())return null;
  const incoming=normalize156(response.rows,item,minute,Date.now());
  const older=rows.length?incoming.filter(r=>r.time<rows[0].time):incoming;
  if(!older.length){partial=!!rows.length&&!!response.rows.length;break}
  rows=older.concat(rows);
  if(!page&&!force&&last&&last.target>=target&&now-last.origin<600000){
   const joined=previous(rows);
   if(joined){rows=joined;origin=last.origin;break}
  }
  if(covered(rows)||!response.nextBefore)break;
  const next=tossTime156(response.nextBefore);
  if(!Number.isFinite(next)||(before&&next>=tossTime156(before))){partial=true;break}
  before=response.nextBefore;
  if(!page)progress(frame156(rows,item,interval));
 }
 if(!active()||!rows.length)return null;
 if(partial)rows=previous(rows)||rows;
 if(!partial){
  cache.delete(key);
  cache.set(key,{rows,fetched:now,origin,target});
  if(cache.size>8)cache.delete(cache.keys().next().value);
 }
 return frame156(rows,item,interval,partial);
}
async function stockChart156({item,period,accounts,selected,read,valid=()=>true,
  progress=()=>{},force=false,pause=ms=>new Promise(done=>setTimeout(done,ms)),external=Jp}){
 const epoch=tn(),active=()=>valid()&&epoch===tn();
 const interval=({"1D":"1d","1W":"1w","1M":"1mo"})[period]||period;
 if(!equity153(item)||!active())return null;
 for(const account of candidates153(accounts,selected)){
  if(!active())return null;
  try{
   const result=await history156({item,interval,account,read,active,progress,force,pause});
   if(!active())return null;
   if(result?.bars.length)return result;
  }catch{}
 }
 if(!active())return null;
 const kis=a=>a?.broker==="kis"&&vn(a,item);
 const fallback=kis(selected)?selected:accounts.find(a=>kis(a)&&a.environment==="real")||accounts.find(kis);
 if(fallback){
  try{
   const bars=await bounded156(read("candles",{instrument:item,interval,count:100},fallback));
   if(!active())return null;
   if(Array.isArray(bars)&&series141(bars,item,interval).length)return {provider:"kis",bars};
  }catch{}
 }
 if(!active())return null;
 try{
  const bars=await bounded156(external(item,interval));
  if(!active())return null;
  if(Array.isArray(bars)&&series141(bars,item,interval).length)return {provider:"public",bars};
 }catch{}
 return active()?{provider:"empty",bars:[]}:null;
}
