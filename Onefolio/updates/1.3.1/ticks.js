// CME Globex outright option premium bands, clearing units. SER-9625R tables 2 and 3.
function bands131(item){
 if(item.kind!=="option-us"||item.currency!=="USD"||item.exchange!=="CME"||item.optionUnderlyingType!=="future")return null;
 switch(item.underlying){
   case "ES":case "MES":return [[5,.05],[20,.10],[100,.25],[Infinity,.50]];
   case "NQ":case "MNQ":return [[5,.05],[100,.25],[500,.50],[Infinity,1]];
   default:return null
 }
}
function tick131(item,price,fallback,up=false){
 const bands=bands131(item);
 if(bands)return bands.find(([limit])=>up?price<limit:price<=limit)?.[1];
 return (item.tickSize??fallback)*(Number.isFinite(item.tickIncreaseThreshold)&&price>=item.tickIncreaseThreshold&&item.tickIncreaseMultiplier>0?item.tickIncreaseMultiplier:1)
}
function step131(item,price,direction,fallback){
 const p=Number.isFinite(price)?Math.max(0,price):0;
 const step=tick131(item,p,fallback,direction>0);
 if(!bands131(item))return Math.round(Math.max(0,p+direction*step)*1e6)/1e6;
 const index=direction>0?Math.floor(p/step+1e-10)+1:Math.ceil(p/step-1e-10)-1;
 return Math.max(0,Math.round(index*step*100)/100)
}
function offTick131(item,price,tick){
 if(!bands131(item))return tick>0&&Math.abs(price/tick-Math.round(price/tick))>1e-5;
 const cents=Math.round(price*100);
 return !Number.isSafeInteger(cents)||cents<=0||Math.abs(price-cents/100)>1e-9||cents%Math.round(tick*100)!==0
}
