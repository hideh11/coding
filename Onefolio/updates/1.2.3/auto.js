function volatility123(bars){
 const prices=bars.slice(-21).map(x=>x.close);
 if(prices.length!==21||prices.some(p=>!Number.isFinite(p)||p<=0))return null;
 const logs=prices.slice(1).map((p,i)=>Math.log(p/prices[i]));
 const mean=logs.reduce((x,y)=>x+y,0)/20;
 const sigma=Math.sqrt(252*logs.reduce((a,b)=>a+(b-mean)**2,0)/19)*100;
 return Number.isFinite(sigma)?Number(sigma.toFixed(2)):null
}
function term123(item,quote,now=Date.now()){
 const q=quote?.symbol===item.symbol?quote:null;
 const {month,expiry}=optionDates117(item,q);
 const day=86400000;
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"numeric",day:"numeric"}).formatToParts(now);
 const get=key=>Number(parts.find(x=>x.type===key).value);
 const today=Date.UTC(get("year"),get("month")-1,get("day"));
 const remaining=q?.days123;
 if(Number.isInteger(remaining)&&remaining>=0&&remaining<=3650){
   const date=new Date(today+remaining*day).toISOString().slice(0,10);
   if((!month||date.startsWith(month))&&(!expiry||Math.abs(Date.parse(expiry)-Date.parse(date))<=day))return [String(remaining),"한투"]
 }
 if(expiry)return [String(Math.max(0,(Date.parse(expiry)-today)/day)),"만기일"];
 if(month&&item.optionCycle118==="monthly"){
   const start=Date.parse(month+"-01"),friday=start+(14+(5-new Date(start).getUTCDay()+7)%7)*day;
   return [String(Math.max(0,(friday-today)/day)),"추정"]
 }
 return ["","미확인"]
}
function useTheory123(hooks,f,v,edit){
 const [revision,reset]=hooks.useState(0),[labels,setLabels]=hooks.useState({});
 const manual=hooks.useRef({});
 const set=(key,value,source)=>{
   if(manual.current[key]&&source!=="직접 입력")return;
   edit[key](String(value));
   setLabels(prev=>prev[key]===source?prev:{...prev,[key]:source})
 };
 const active=f.optionUnderlyingType==="stock"&&!!f.underlying;
 const key=active?JSON.stringify([f.symbol,f.underlying,revision]):"";
 hooks.useEffect(()=>{
   if(!active)return;
   let stale=false;
   manual.current={};
   set("spot","","조회 중");set("vol","","조회 중");set("rate","","조회 중");set("yield",0,"가정");
   const symbol=f.underlying;
   const stock={symbol,kind:"stock-us",currency:"USD"};
   Jp(stock,"1d").then(volatility123).catch(()=>null).then(vol=>{
     if(!stale)set("vol",vol??20,vol==null?"가정":"20일")
   });
   rd(symbol,"us").then(rows=>rows.find(x=>x.symbol===symbol)).catch(()=>null)
    .then(x=>Eu(x||stock)).then(q=>{
      if(!stale&&q.symbol===symbol&&Number.isFinite(q.price)&&q.price>0)set("spot",q.price,"시세");
      else if(!stale)set("spot","","미확인")
    }).catch(()=>{if(!stale)set("spot","","미확인")});
   yL({kind:"index",symbol:"IRX",currency:"USD"},"1d","5d").then(data=>{
     const rate=data.meta.regularMarketPrice,t=data.meta.regularMarketTime*1000;
     if(!Number.isFinite(rate)||rate<0||rate>=100||!Number.isFinite(t)||Math.abs(Date.now()-t)>7*86400000)throw Error();
     if(!stale)set("rate",Number(rate.toFixed(3)),"13주물")
   }).catch(()=>{if(!stale)set("rate",0,"가정")});
   return ()=>{stale=true}
 },[key]);
 hooks.useEffect(()=>{
   if(active)set("term",...term123(f,v))
 },[key,f.expiry,f.optionCycle118,v?.symbol,v?.expiry,v?.days123]);
 return {change:(k,x)=>{manual.current[k]=true;set(k,x,"직접 입력")},reset:()=>reset(n=>n+1),
   label:(k,name)=>name+(labels[k]?" · "+labels[k]:"")}
}
