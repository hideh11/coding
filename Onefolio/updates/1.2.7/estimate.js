// Session-only estimates. No previous positions are merged into a successful response.
async function recover127(accounts,results,previous,read,valid,now=Date.now()){
 const output=[];
 for(const [i,account] of accounts.entries()){
   if(!valid())return [];
   const old=previous.find(row=>row.accountId===account.id);
   const age=now-Date.parse(old?.asOf);
   if(results[i].status==="fulfilled"){
     const fresh=results[i].value;
     if(fresh.accountId!==account.id)continue;
     const holdings=(fresh.holdings??[]).map(d=>{
       if(!isOption118(d)||d.valuationUnavailable||!d.symbol||Number.isFinite(d.last)||d.balancePrice127>0||!(age>=0&&age<86400000))return d;
       const prior=old.holdings?.find(p=>p.symbol===d.symbol&&p.kind===d.kind&&p.currency===d.currency&&
         p.multiplier===d.multiplier&&p.instrument?.priceScale===d.instrument?.priceScale);
       const trade=prior?.last??(prior?.balancePrice127>0?prior.balancePrice127:prior?.cachedLast127);
       const at=prior?.cachedAt127??Date.parse(old.asOf);
       if(!(now-at>=0&&now-at<86400000))return d;
       return Number.isFinite(trade)&&trade>0?{...d,cachedLast127:trade,cachedAt127:at}:d
     });
     output.push({...fresh,holdings});
     continue
   }
   if(!old||!(age>=0&&age<86400000)||account.environment!=="real"||
      old.partial||!Number.isFinite(old.totalKRW)||old.currency!=="KRW")continue;
   let delta=0;
   const holdings=[];
   for(const d of old.holdings??[]){
     if(!valid())return [];
     const stock=d.kind==="stock-kr"||d.kind==="stock-us";
     const instrument=stock?{kind:d.kind,symbol:d.symbol,currency:d.currency,exchange:d.exchange}:d.instrument;
     let next={...d,estimated127:true};
     if(now-d.cachedAt127>=86400000)delete next.cachedLast127;
     if(instrument?.symbol===d.symbol&&(stock||isOption118(d))&&
        (d.kind!=="stock-us"||d.exchange||account.broker==="toss")){
       try{
         const q=await read("quote",{instrument},account);
         if(q?.symbol===d.symbol&&Number.isFinite(q.price)&&q.price>0&&(!q.currency||q.currency===d.currency)){
           if(stock){
             const fx=d.currency==="KRW"?1:old.usdKrw118;
             const value=d.quantity*q.price;
             if(fx>0&&Number.isFinite(d.marketValue)&&Number.isFinite(value)&&Number.isFinite(old.stockValueKRW)){
               const change=value-d.marketValue;
               delta+=change*fx;
               next={...next,price:q.price,marketValue:value,profit:Number.isFinite(d.profit)?d.profit+change:null}
             }
           }else next.last=q.price
         }
       }catch{/* Keep the last known trade, not the bid or ask. */}
     }
     holdings.push(next)
   }
   const adjustment=Math.round(delta);
   output.push({...old,holdings,estimated127:true,totalKRW:old.totalKRW+adjustment,
     stockValueKRW:Number.isFinite(old.stockValueKRW)?old.stockValueKRW+adjustment:null})
 }
 return output
}
