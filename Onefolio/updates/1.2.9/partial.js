function stock129(d){return d.kind==="stock-us"||d.kind==="stock-kr"}
function positive129(n){return Number.isFinite(n)&&n>0}
function last129(d){return Object.hasOwn(d,"last129")?d.last129:d.price}
function partial129(r){
 return r.currency==="KRW"&&(r.partial||r.totalKRW==null)&&
 (r.allocationType==="equity"||(!r.allocationType&&!r.method118))&&
 r.holdings?.length&&r.holdings.every(stock129)
}
async function quote129(row,old,account,read,valid,now){
 const holdings=[];
 for(const d of row.holdings){
   if(!valid())return row;
   let last=last129(d),stamp=Date.parse(row.asOf);
   if(d.symbol&&(d.kind==="stock-kr"||d.exchange||account.broker==="toss")){
     try{
       const instrument={symbol:d.symbol,kind:d.kind,exchange:d.exchange,currency:d.currency};
       const q=await read("quote",{instrument},account);
       if(q?.symbol===d.symbol&&(!q.currency||q.currency===d.currency)&&positive129(q.price)){
         last=q.price;stamp=now
       }
     }catch{/* Use only a price observed for this instrument. */}
   }
   if(!positive129(last)){
     const prior=old?.holdings?.find(p=>p.symbol===d.symbol&&p.kind===d.kind&&p.currency===d.currency);
     if(prior){
       const at=prior.at129??Date.parse(old.asOf);
       if(now-at>=0&&now-at<86400000){last=last129(prior);stamp=at}
     }
   }
   holdings.push({...d,last129:last,at129:stamp})
 }
 return {...row,holdings}
}
function equity129(row,rate){
 const fx=positive129(row.usdKrw118)?row.usdKrw118:rate;
 let stocks=0,missing=false,used=false;
 const holdings=row.holdings.map(d=>{
   const last=last129(d),factor=d.currency==="KRW"?1:d.currency==="USD"?fx:null;
   if(!positive129(last)||!positive129(d.quantity)){missing=true;return d}
   const value=last*d.quantity;
   if(!Number.isFinite(value)){missing=true;return d}
   if(positive129(factor)){stocks+=value*factor;used=true}else missing=true;
   return {...d,estimated127:true,price:last,marketValue:value,
     profit:Number.isFinite(d.averagePrice)?(last-d.averagePrice)*d.quantity:null}
 });
 // A pre-settlement deposit may include the purchase funds. Never add it to the new positions.
 if(!used||!Number.isFinite(stocks))return row;
 const amount=Math.round(stocks);
 const cash=row.cashKRW;
 const total=row.brokerTotal129;
 const matched=!missing&&Number.isFinite(total)&&Number.isFinite(cash)&&Math.abs(total-amount-cash)<=1;
 const suffix=matched?"":" · 미확인 현금 제외";
 return {...row,holdings,allocationType:"equity",partial:true,estimated127:true,
   stocks129:true,missing129:missing,cashKRW:matched?cash:null,stockValueKRW:amount,
   totalKRW:amount+(matched?cash:0),
   note:(row.cached129?"이전 잔고 · ":"")+"주식 최종 체결가 추정"+suffix+(missing?" · 일부 종목 미확인":"")}
}
