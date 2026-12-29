// One anchor per refresh. Never infer the option premium from an execution,
// from spot carry, or from a one-sided quote.
function price157(v){return Number.isFinite(v)&&v>0}
function bar157(row){
 return row&&Number.isFinite(row.time)&&row.time%minute148===0&&
  [row.open,row.high,row.low,row.close].every(price157)&&
  row.high>=Math.max(row.open,row.close)&&row.low<=Math.min(row.open,row.close);
}
function mark157(row,value){
 row.close=value;
 row.low=Math.min(row.low,value);
 row.high=Math.max(row.high,value);
}
function convert157(row,factor,proxy){
 const start=row.time;
 return {start,time:local141("America/New_York",start),width:row.width===5?5:1,
  proxy,open:row.open*factor,high:row.high*factor,low:row.low*factor,close:row.close*factor};
}
function build157(spec,cash,etf,option,now,rate){
 const contract=front148(spec.root,now),empty={contract,rows:[],rate};
 const strike=option?.strike,book=pair151({bid:option?.bid,ask:option?.ask});
 const target=strike157(spec.root,cash?.close);
 if(!target||!book||!price157(strike)||strike>=cash.close||Math.abs(strike-target)>target*.02||
    option.frontSymbol!==contract.symbol||!Number.isFinite(option.expiryMs)||option.expiryMs<=now||
    option.expiryMs>contract.expiryMs||!Number.isFinite(option.time)||option.time>now||
    now-option.time>900000||!Number.isFinite(cash.cutoff)||cash.cutoff>now||
    cash.cutoff>option.time||now-cash.cutoff>week148||cutoff157(now)!==cash.cutoff)return empty;
 const price=strike+book.price;
 if(!price157(price))return empty;
 const cutoff=cash.cutoff,byTime=new Map();
 // For the preceding regular session and older bars, first back out the
 // futures level at the shared close. A missing ETF base is not a zero return.
 const usable=price157(etf?.price)&&Number.isFinite(etf.time)&&etf.time>=cutoff&&etf.time<=now;
 const bridge=usable&&price157(etf.base)?price*(etf.base/etf.price):null;
 const returns=[];
 for(const row of cash.rows||[]){
  if(!bar157(row)||row.time<now-week148)continue;
  const end=row.time+(row.width===5?5:1)*minute148;
  if(end>cutoff)continue;
  if(end%(5*minute148)===0)returns.push({ms:end,price:end===cutoff?cash.close:row.close});
  if(!price157(bridge))continue;
  const p=convert157(row,bridge/cash.close,false);
  if(end===cutoff)mark157(p,bridge);
  byTime.set(p.start,p);
 }
 if(usable){
  const factor=price/etf.price;
  for(const row of etf.rows||[]){
   if(!bar157(row)||row.time<cutoff||row.time>etf.time||row.time>now)continue;
   const p=convert157(row,factor,true);
   byTime.set(p.start,p);
  }
 }
 const rows=[...byTime.values()].sort((a,b)=>a.start-b.start);
 // A live quote can arrive before the ETF candle, or during an ETF gap.
 // Use a single observed mark in that minute. Do not fill the gap.
 const stamp=Math.max(option.time,usable?etf.time:cutoff);
 const bucket=stamp-stamp%minute148;
 const tail=rows.at(-1);
 if(tail?.proxy&&(tail.start===bucket||tail.start+minute148===stamp))mark157(tail,price);
 else rows.push(convert157({time:bucket,open:price,high:price,low:price,close:price},1,true));
 const changePercent=price157(bridge)?(price/bridge-1)*100:undefined;
 return {contract,price,ms:option.time,changePercent,rate,vol:vol148(returns,now),
  optionExpires157:option.expiryMs,cutoff157:cutoff,
  rows:rows.map(p=>({ms:p.start,price:p.close})),chart149:{rows,cutoff,now}};
}
function indexCandles149(spec,data,detail,period,today=false){
 const source=data?.chart149;
 if(!source)return [];
 // Filter before grouping. A session may span midnight, the CME 18:00
 // rollover, the ETF 20:00 rollover and the next regular opening.
 const filtered=source.rows.filter(r=>(!today||!intraday141(period)||r.start>=source.cutoff)
   &&(period!=="1m"||r.width===1));
 return toInterval149(filtered,period);
}
async function loadIndex148(spec,accounts,read,active,emit){
 const started=Date.now(),epoch=tn(),contract=front148(spec.root,started);
 const valid=()=>active()&&epoch===tn()&&Date.now()<contract.expiryMs;
 const users=Array.isArray(accounts)?accounts:accounts?[accounts]:[];
 const empty=()=>{if(valid())emit({contract,rows:[]})};
 if(!users.some(a=>a.broker==="kis"&&a.environment==="real"&&a.productCode==="08")||
    !market142(started).until){empty();return}
 const cash=await cash157(spec,users,read,started,valid);
 if(!valid())return;
 if(!cash||!price157(cash.close)){empty();return}
 const at=Date.now();
 const [option,proxy,rates]=await Promise.all([
  selectCall157(spec,cash.close,users,read,at,valid).catch(()=>null),
  etf157(spec,cash.cutoff,users,read,at,valid).catch(()=>null),
  cachedFeed148({symbol:"IRX",kind:"index",currency:"USD"},"1d","1mo",30*minute148).catch(()=>null)
 ]);
 if(!valid())return;
 const now=Date.now();
 if(cutoff157(now)!==cash.cutoff||!market142(now).until){empty();return}
 const rate=rate148(billRows148(rates,now),now);
 const result=build157(spec,cash,proxy,option,now,rate);
 if(valid())emit(result);
}
