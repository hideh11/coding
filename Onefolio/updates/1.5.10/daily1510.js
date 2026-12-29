// Daily observations stay separate from current quotes, the chart interval
// and order prices. Each market supplies its own trading-date keys.
const dailyPending1510=new WeakMap();
function shareDaily1510(action,p,account,load){
 const s=p?.instrument;
 if(action!=="candles"||p.interval!=="1d"||account?.broker!=="kis"||
    !["option-us","future-us"].includes(s?.kind))return load();
 const key=JSON.stringify([tn(),s.kind,s.exchange,s.symbol,s.underlying,s.optionType,s.strike,p.count]);
 let pending=dailyPending1510.get(account);
 if(!pending){pending=new Map();dailyPending1510.set(account,pending)}
 if(pending.has(key))return pending.get(key);
 const task=Promise.resolve().then(load).finally(()=>{if(pending.get(key)===task)pending.delete(key)});
 pending.set(key,task);
 return task;
}
function volume1510(raw){
 if(typeof raw==="string"&&/^\d{1,3}(,\d{3})+$/.test(raw.trim()))raw=raw.replaceAll(",","");
 const n=Number(raw);
 return Number.isSafeInteger(n)&&n>0?n:0;
}
function real1510(a){
 return a?.broker==="kis"&&a.environment==="real"&&a.productCode==="08";
}
async function history1510(item,account,read,valid){
 if(!real1510(account)||!valid())return [];
 try{
  const rows=await bounded156(read("candles",{instrument:item,interval:"1d",count:item.kind==="future-us"?40:100},account));
  return Array.isArray(rows)&&valid()?rows:[];
 }catch{return []}
}
function useStockDaily1510(hooks,enabled,item,account,read,refresh){
 const [saved,save]=hooks.useState(null);
 const generation=tn(),end=end126();
 const on=enabled&&item.kind==="option-us"&&item.optionUnderlyingType==="stock"&&real1510(account);
 const key=on?JSON.stringify([generation,account.id,item.symbol,item.exchange,item.underlying,end,refresh]):"";
 hooks.useEffect(()=>{
  if(!on){save(null);return}
  let active=true;
  const valid=()=>active&&tn()===generation&&end126()===end;
  history1510(item,account,read,valid).then(rows=>{if(valid())save({key,account,rows})});
  return ()=>{active=false};
 },[key,account]);
 return on&&saved?.key===key&&saved.account===account?saved.rows:null;
}
// Only completed dates. CME Group futures can still trade after the
// regular US equity close. For other venues skip the local date in progress.
function endFuture1510(item,now){
 if(["CME","CBOT","CBT","NYMEX","COMEX"].includes(item.exchange)){
  const day=day126(now);
  return now>=chicago142(day*day142+16*3600000)?day:day-1;
 }
 return Date.parse(local141(zone141(item),now).slice(0,10))/day142-1;
}
async function exactFuture1510(item,row){
 if(!row.underlyingSymbol||row.symbol!==item.symbol||row.root!==item.underlying)return null;
 const candidate=row.instrument||await td(row.underlyingSymbol,"future-us",false);
 return candidate?.verified&&candidate.kind==="future-us"&&candidate.exchange===item.exchange&&
   candidate.currency===item.currency&&candidate.symbol===row.underlyingSymbol&&
   candidate.underlying===item.underlying?candidate:null;
}
async function futureHistory1510(item,row,account,read,end,valid,rate){
 const base=real1510(account)?await exactFuture1510(item,row).catch(()=>null):null;
 if(!valid())return null;
 const [futures,options]=base?await Promise.all([
   history1510(base,account,read,valid),history1510(item,account,read,valid)
 ]):[[],[]];
 if(!valid())return null;
 const hv=volatility123(futures,end);
 let proxy=null;
 // A cash index can supply historical volatility only. Never use it as
 // the futures price to invert a futures option premium.
 if(!(hv>0)&&["ES","NQ"].includes(item.underlying)&&
    !estimate1510(item,row,{futures,options,hv},end,rate).value){
  const symbol=item.underlying==="ES"?"SPX":"NDX";
  try{
   const data=await bounded156(Jp({symbol,kind:"index",currency:"USD"},"1d"));
   const value=volatility123(data,end);
   if(value>0)proxy={value,symbol};
  }catch{}
 }
 return valid()?{futures,options,hv,proxy}:null;
}
function estimate1510(item,row,history,end,rate){
 if(!history)return {value:"",label:"30일 일봉 조회 중"};
 const {futures,options,hv,proxy}=history;
 const expiry=Date.parse(row.expiry)/day142;
 const r=String(rate??"").trim()?Number(rate):NaN;
 // Setting q=r gives Black-76 in the same inversion engine used for equities.
 const iv=Number.isInteger(expiry)&&Number.isFinite(r)&&mean126(futures,options,item,expiry,r,r,end);
 if(iv&&iv[0]>0)return {value:iv[0],label:"30일 평균 IV · "+iv[1]+"일"};
 if(hv>0)return {value:hv,label:"30일 역사적 변동성 · "+row.underlyingSymbol};
 if(proxy)return {value:proxy.value,label:"30일 역사적 변동성 · "+proxy.symbol+" 현물"};
 return {value:"",label:"30일 자료 부족 · 변동성을 직접 입력하세요."};
}
function useFutureDaily1510(hooks,item,row,account,read,now,rate,revision){
 const [saved,save]=hooks.useState(null);
 const generation=tn(),end=endFuture1510(item,now);
 const enabled=!!row&&row.symbol===item.symbol&&row.expiryMs>now;
 const key=enabled?JSON.stringify([generation,account?.id,item.symbol,item.exchange,row.underlyingSymbol,row.expiry,end,revision]):"";
 hooks.useEffect(()=>{
   if(!enabled){save(null);return}
   let active=true;
   const valid=()=>active&&generation===tn()&&endFuture1510(item,Date.now())===end;
   const done=history=>{if(valid())save({account,key,history})};
   futureHistory1510(item,row,account,read,end,valid,rate).then(done,()=>done({futures:[],options:[]}));
   return ()=>{active=false};
 },[key,account]);
 const history=enabled&&saved?.key===key&&saved.account===account?saved.history:null;
 return hooks.useMemo(()=>estimate1510(item,row,history,end,rate),
    [history,end,rate,item.strike,item.optionType,row]);
}
