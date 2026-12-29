// KIS lists the CME strike in index points. Its price scale applies to
// premiums only, and is already applied by the verified order book adapter.
function strike157(root,spotClose){
  if(!["ES","NQ"].includes(root)||!Number.isFinite(spotClose)||spotClose<=0)return null;
  const strike=Number((spotClose*0.8).toPrecision(root==="ES"?2:3));
  return Number.isFinite(strike)&&strike>0&&strike<spotClose?strike:null;
}
function candidates157(listing,root,front,spotClose,target,now){
  if(listing.front.get(root)!==front.symbol)return [];
  const today=Math.floor(now/day142)*day142;
  const civil=now<chicago142(today)?today-day142:today;
  const limit=chicago142(civil+8*day142);
  const rows=(listing.chains.get(front.symbol)||[]).filter(({instrument:c,expiryMs:t})=>
    t>now&&t<limit&&t<=front.expiryMs&&c?.verified&&c.kind==="option-us"&&c.underlying===root&&
    c.optionUnderlyingType==="future"&&c.optionType==="call"&&c.exchange==="CME"&&c.currency==="USD"&&
    c.strike>0&&c.strike<spotClose&&Math.abs(c.strike-target)<=target*0.02&&
    listing.options.get(c.symbol)===c);
  rows.sort((a,b)=>a.expiryMs-b.expiryMs||
    Math.abs(a.instrument.strike-target)-Math.abs(b.instrument.strike-target)||
    a.instrument.strike-b.instrument.strike||a.instrument.symbol.localeCompare(b.instrument.symbol));
  // Try up to three expiries at the requested strike before substituting.
  // For nearby strikes prefer the nearest expiry and the deeper call in ties.
  const exact=rows.filter(r=>r.instrument.strike===target).slice(0,3);
  const nearby=rows.filter(r=>r.instrument.strike!==target);
  return exact.concat(nearby).slice(0,6);
}
async function selectCall157(spec,spotClose,accounts,read,now=Date.now(),active=()=>true){
  const root=spec?.root,target=strike157(root,spotClose);
  const user=(Array.isArray(accounts)?accounts:[accounts]).find(a=>
    a?.broker==="kis"&&a.environment==="real"&&a.productCode==="08");
  if(!user||!target||!Number.isFinite(now)||!active())return null;
  const market=market142(now);
  if(!market.until)return null;
  const front=front148(root,now),epoch=tn(),started=Date.now();
  const current=()=>now+Math.max(0,Date.now()-started);
  const valid=()=>active()&&epoch===tn()&&current()<market.until&&current()<front.expiryMs;
  try{
    const listing=await listCalls148(now);
    if(!valid()||listing.session!==market.from)return null;
    const candidates=candidates157(listing,root,front,spotClose,target,current());
    for(const {instrument:contract,expiryMs} of candidates){
      if(!valid()||!await watchSlot140(user,valid)||!valid())return null;
      if(current()>=expiryMs)continue;
      const quote=await read("book",{instrument:contract,option148:true},user);
      if(!valid())return null;
      if(!quote||current()>=expiryMs)continue;
      if(quote.symbol!==contract.symbol)return null;
      const pair=pair151(quote),time=observed148(quote,current());
      if(!pair||time==null||time>=expiryMs)continue;
      const {bid,ask,price:mid}=pair;
      return {contract,symbol:contract.symbol,frontSymbol:front.symbol,expiryMs,
        strike:contract.strike,target,bid,ask,mid,time};
    }
  }catch{
    // Transport, identity or master errors are not evidence of an empty book.
    // Retry on the next scheduled refresh, without walking every strike.
  }
  return null;
}
