// These adapters never use trade prices to construct option marks or changes.
function identity151(item,meta){
  const different=(value,expected)=>String(value??"").trim()&&expected&&String(value).trim()!==expected;
  if(different(meta?.srs_cd,item.symbol)||different(meta?.crc_cd,item.currency)||
     different(meta?.exch_cd,item.exchange))throw Error("옵션 호가 종목 정보 불일치");
}
function level151(raw,size,scale){
  const p=positive151(raw);
  if(!p||!validSize151(size))return;
  const price=Number((p*scale).toPrecision(15));
  if(!Number.isFinite(price)||price<=0)return;
  return {price,quantity:size===undefined?undefined:positive151(size)};
}
function top151(raw,scale){
  const buy=level151(raw.bid_price,raw.bid_qntt,scale);
  const sell=level151(raw.ask_price,raw.ask_qntt,scale);
  let bid=buy?.price,ask=sell?.price;
  if(bid>ask)bid=ask=undefined;
  return {bid,ask,price:mid151({bid,ask})};
}
function book151(item,payload,scale){
  const local=item.kind==="option-kr",meta=da(payload.output1);
  identity151(item,meta);
  const data=local?da(payload.output2??payload.output1):null;
  const entries=local?Array.from({length:5},(_,i)=>i+1):bn(payload.output2);
  const levels=side=>entries.map(k=>local
      ?level151(data["futs_"+side+"p"+k],data[side+"p_rsqn"+k],1)
      :level151(k?.[side+"_price"],k?.[side+"_qntt"],scale))
    .filter(Boolean).sort((a,b)=>side==="bid"?b.price-a.price:a.price-b.price);
  const bids=levels("bid"),asks=levels("ask");
  return {symbol:item.symbol,currency:item.currency,bids,asks,asOf:Ml()};
}
async function optionQuote151(item,send,scale,chain=false){
  if(!(Number.isFinite(scale)&&scale>0))throw Error("옵션 가격 단위 미확인");
  const symbol=item.symbol,currency=item.currency;
  if(item.kind==="option-kr"){
    const payload=await send("/uapi/domestic-futureoption/v1/quotations/inquire-asking-price","FHMIF10010000",
      {FID_COND_MRKT_DIV_CODE:"O",FID_INPUT_ISCD:symbol});
    if(!payload?.output2&&!payload?.output1)throw Error("옵션 호가 응답 미확인");
    const book=book151(item,payload,1);
    return {symbol,currency,bid:book.bids[0]?.price,ask:book.asks[0]?.price,
      price:mid151(book),asOf:book.asOf};
  }
  const payload=await send("/uapi/overseas-futureoption/v1/quotations/opt-price","HHDFO55010000",{SRS_CD:symbol});
  const raw=da(payload.output1??payload.output);
  if(chain)return contractQuote149(item,raw,scale);
  identity151(item,raw);
  if(!raw.srs_cd&&raw.bid_price==null&&raw.ask_price==null)throw Error("옵션 호가 응답 미확인");
  const scaled=p=>level151(p,undefined,scale)?.price;
  return {symbol,currency,...top151(raw,scale),days123:Ps(raw.remn_cnt),
    expiry:optionDates117(item,{expiry:raw.expr_date}).expiry||undefined,
    lastTrade:iso117(raw.trd_to_date)||undefined,open:scaled(raw.open_price),high:scaled(raw.high_price),
    low:scaled(raw.low_price),volume:Ps(raw.vol),asOf:Ml(),delayed:true};
}
