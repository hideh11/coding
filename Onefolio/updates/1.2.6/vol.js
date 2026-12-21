function volatility123(bars,end=end126()){
 const days=days126(bars,end),logs=[];
 let prev=null;
 for(const [date,price] of days){
   if(date>end-30&&price&&prev&&date-prev[0]<=7)logs.push(Math.log(price/prev[1]));
   prev=price?[date,price]:null
 }
 if(logs.length<2)return null;
 const mean=logs.reduce((a,b)=>a+b,0)/logs.length;
 const sigma=100*Math.sqrt(252*logs.reduce((a,b)=>a+(b-mean)**2,0)/(logs.length-1));
 return Number.isFinite(sigma)?Number(sigma.toFixed(2)):null
}
const ny126=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"});
function day126(ms,completed=false){
 const parts=Object.fromEntries(ny126.formatToParts(ms).map(p=>[p.type,+p.value]));
 return Date.UTC(parts.year,parts.month-1,parts.day)/86400000-(completed&&parts.hour<16?1:0)
}
function end126(){return day126(Date.now(),true)}
function days126(rows,end,options=false){
 const map=new Map();
 for(const row of rows||[]){
   const text=String(row.time??""),time=Date.parse(text);
   if(!Number.isFinite(time))continue;
   const date=text.length===10?time/86400000:day126(time);
   if(!Number.isInteger(date)||date>end||date<=end-37)continue;
   const valid=Number.isFinite(row.close)&&row.close>0&&!(options&&row.volume!=null&&Number(row.volume)<=0);
   map.set(date,valid?row.close:null)
 }
 return [...map].sort((a,b)=>a[0]-b[0])
}
function iv126(params,price){
 const model=volatility=>xL({...params,volatility});
 let lo=0,hi=1;
 if(!(params.timeToExpiryYears>0&&price>0))return null;
 try{
   if(price<=model(0)+1e-8)return null;
   while(hi<16&&model(hi)<price)hi*=2;
   if(model(hi)<=price+1e-8)return null;
   for(let i=0;i<42;i++){
     const mid=(lo+hi)/2;
     if(model(mid)<price)lo=mid;else hi=mid
   }
   return Math.abs(model(hi)-price)<1e-6?hi:null
 }catch{return null}
}
function mean126(stock,contracts,item,expiration,rate,yieldRate,end){
 const prices=new Map(days126(stock,end));
 const values=[];
 for(const [date,price] of days126(contracts,end,true)){
   const spot=prices.get(date);
   if(date<=end-30||!spot||!price)continue;
   const result=iv126({spot,strike:item.strike,optionType:item.optionType,
      timeToExpiryYears:(expiration-date)/365,riskFreeRate:rate/100,dividendYield:yieldRate/100},price);
   if(result!==null)values.push(result)
 }
 if(values.length<2)return null;
 return [Number((100*values.reduce((a,b)=>a+b,0)/values.length).toFixed(2)),values.length]
}
