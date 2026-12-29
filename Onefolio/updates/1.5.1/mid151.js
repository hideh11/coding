// Prices are from one snapshot. Validate size where the feed supplies it.
// A reported zero or an invalid offer must never turn into half a premium.
function positive151(raw){
  if(typeof raw==="number")return Number.isFinite(raw)&&raw>0?raw:undefined;
  if(typeof raw!=="string")return;
  const text=raw.trim();
  if(!/^\+?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?|\.\d+)$/.test(text))return;
  const value=Number(text.replaceAll(",",""));
  return Number.isFinite(value)&&value>0?value:undefined;
}
function validSize151(size){
  return size===undefined||Number.isSafeInteger(positive151(size));
}
function pair151(q){
  if(!q)return;
  const level=(rows,buy)=>{
    let best;
    if(Array.isArray(rows))for(const row of rows){
      const p=positive151(row?.price);
      if(p!==undefined&&validSize151(row.quantity)&&(best===undefined||(buy?p>best:p<best)))best=p;
    }
    return best;
  };
  const depth=Array.isArray(q.bids)||Array.isArray(q.asks);
  const bid=depth?level(q.bids,true):positive151(q.bid);
  const ask=depth?level(q.asks,false):positive151(q.ask);
  if(bid===undefined||ask===undefined||ask<bid)return;
  if(!depth&&![q.bidSize,q.askSize,q.bid_qntt,q.ask_qntt].every(validSize151))return;
  const price=Number((bid+(ask-bid)/2).toPrecision(15));
  if(price>0&&Number.isFinite(price))return {bid,ask,price};
}
function mid151(q){return pair151(q)?.price}
