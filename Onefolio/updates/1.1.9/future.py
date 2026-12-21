"""Onefolio 1.1.9. Read-only recovery for KIS overseas futures quotes."""

HELPERS=r'''
// HHDFC86000000 returns the same futures contract's last trade in
// output1.last_price. Never substitute a bid, ask or daily candle.
// Share a concurrent order book only in the same unlocked account.
const books119=new Map();
async function book119(account,symbol,send){
  const epoch=tn();
  const key=account.id&&JSON.stringify([epoch,account.id,account.environment,account.productCode,symbol]);
  const prev=key&&books119.get(key);
  if(prev&&performance.now()-prev.started<2200)return prev.job;
  const job=send("/uapi/overseas-futureoption/v1/quotations/inquire-asking-price","HHDFC86000000",{SRS_CD:symbol});
  if(key){
    const entry={job,started:performance.now()};
    books119.set(key,entry);
    const clear=()=>{if(books119.get(key)===entry)books119.delete(key)};
    job.then(()=>setTimeout(clear,2200),clear);
  }
  return job
}
async function quote119(account,instrument,send){
  const epoch=tn(),symbol=instrument.symbol.trim();
  const number=value=>value!=null&&String(value).trim()!==""&&Number.isFinite(Number(value))?Number(value):null;
  function read(data,book){
    const item=da(data?.output1??data?.output)??{};
    if(item.srs_cd&&String(item.srs_cd).trim()!==symbol)throw new Error("선물 종목코드 불일치");
    const price=number(item.last_price);
    if(price===null||price===0)return null;
    const prev=number(item.prev_price);
    const change=prev!==null&&prev!==0?price-prev:number(item.prev_diff_price)!==null?wd(item.prev_diff_price,item.prev_diff_flag):null;
    const changePercent=prev!==null&&prev!==0?(price-prev)*100/Math.abs(prev):
      number(item.prev_diff_rate)!==null?wd(item.prev_diff_rate,item.prev_diff_flag):null;
    return {symbol:instrument.symbol,price,change,changePercent,open:number(item.open_price),
      high:number(item.high_price),low:number(item.low_price??item.lowp_rice),volume:number(item.vol),
      asOf:Ml(),source:book?"한국투자증권 호가 · 현재가":"한국투자증권 REST · 조회 시각",delayed:true};
  }
  let failure="선물 현재가 · 체결가 없음";
  try{
    const data=await send("/uapi/overseas-futureoption/v1/quotations/inquire-price","HHDFC55010000",{SRS_CD:symbol});
    Xa(epoch);
    const primary=read(data,false);
    if(primary)return primary
  }catch(error){
    if(!error?.futureUnavailable119)throw error;
    failure=error.message;
  }
  Xa(epoch);
  try{
    const data=await book119(account,symbol,send);
    Xa(epoch);
    const backup=read(data,true);
    if(backup)return backup;
    throw new Error("선물 호가 · 현재가 없음")
  }catch(error){
    Xa(epoch);
    throw new Error(failure+" / "+error.message)
  }
}
'''

def patch(s):
    def sub(old,new):
        nonlocal s
        assert s.count(old)==1,(old,s.count(old))
        s=s.replace(old,new)
    sub('async function dv(e){',HELPERS+'async function dv(e){')
    sub('let L=await v.json().catch(()=>({}));if(!v.ok||String(L.rt_cd)!=="0"){','let L=(await v.json().catch(()=>({})))??{};if(!v.ok||String(L.rt_cd)!=="0"){')
    sub('throw new Error((quoteLabel?quoteLabel+" · ":"")+uw(L,v.status,t,sentToken.accessToken));',r'''
      const fail119=new Error((quoteLabel?quoteLabel+" · ":"")+uw(L,v.status,t,sentToken.accessToken));
      if(quoteLabel&&m==="HHDFC55010000"&&[500,502,503,504].includes(v.status)&&
         !/^(?:EGW|AUTH|PERMISSION|DENIED|FORBIDDEN|INVALID|RATE_LIMIT)/i.test(L.msg_cd||"")&&
         !/권한|인증|미신청|접근제한|초당|초과|허용되지|token|permission|denied|throttl/i.test(L.msg1||""))fail119.futureUnavailable119=true;
      throw fail119;
    ''')
    sub('let c=await cw(n);if(r==="quote"){','let c=await cw(n);if(r==="quote"&&n.kind==="future-us")return quote119(t,n,a);if(r==="quote"){')
    sub('let i=await a(`/uapi/overseas-futureoption/v1/quotations/${s?"opt-asking-price":"inquire-asking-price"}`','let i=s?await a(`/uapi/overseas-futureoption/v1/quotations/opt-asking-price`')
    sub('s?"HHDFO86000000":"HHDFC86000000",{SRS_CD:n.symbol}),m=bn(i.output2)','"HHDFO86000000",{SRS_CD:n.symbol}):await book119(t,n.symbol.trim(),a),m=bn(i.output2)')
    sub('v&&(0,o.jsxs)("span",{className:Yh,children:[v.change>=0?', 'v&&Number.isFinite(v.change)&&Number.isFinite(v.changePercent)&&(0,o.jsxs)("span",{className:Yh,children:[v.change>=0?')
    sub('children:v?Es(v.changePercent)+"%":""','children:Number.isFinite(v?.changePercent)?Es(v.changePercent)+"%":""')
    return s
