// All market inputs are read-only. The selector and pricing functions have no order route.
const roots149=[
 {root:"ES",kind:"future",name:"S&P 500 선물",exchange:"CME"},
 {root:"NQ",kind:"future",name:"나스닥 100 선물",exchange:"CME"}
];
const hasOI149=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000;
function count149(x){
 if(typeof x==="number")return hasOI149(x)?x:null;
 const s=String(x??"").trim();
 if(!/^(?:[0-9]{1,10}|[0-9]{1,3}(?:,[0-9]{3}){1,3})$/.test(s))return null;
 const n=Number(s.replaceAll(",",""));
 return hasOI149(n)?n:null;
}
function booksFromText149(text,items){
 // Three columns, in strike / call OI / put OI order. A paste is atomic.
 if(typeof text!=="string"||text.length>160000)throw Error("표 크기를 확인하세요.");
 const byStrike=new Map(),books=new Map(),seen=new Set();
 for(const item of items){
   if(!byStrike.has(item.strike))byStrike.set(item.strike,{});
   const row=byStrike.get(item.strike);
   if(row[item.side])throw Error("같은 행사가에 만기가 다른 계약이 있습니다.");
   row[item.side]=item;
 }
 const lines=text.trim().split(/\r?\n/);
 for(let i=0;i<lines.length;i++){
   const s=lines[i].trim();
   if(!s)continue;
   const parts=s.includes("\t")?s.split("\t"):s.includes(" " )&&s.trim().split(/\s+/).length===3&&!s.includes(", ")?s.split(/\s+/):s.split(",");
   if(!i&&/^(행사가|strike)$/i.test(parts[0].trim())&&/^(콜(\s*미결제약정|\s*OI)?|call(\s*OI)?)$/i.test(parts[1]?.trim())&&/^(풋(\s*미결제약정|\s*OI)?|put(\s*OI)?)$/i.test(parts[2]?.trim()))continue;
   const raw=parts[0].trim(),strike=Number(raw.replaceAll(",",""));
   const call=count149(parts[1]),put=count149(parts[2]),row=byStrike.get(strike);
   if(parts.length!==3||!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:[.]\d+)?$/.test(raw)||!row?.call||!row.put||
      seen.has(strike)||call==null||put==null)throw Error((i+1)+"행의 행사가와 콜·풋 계약 수를 확인하세요.");
   seen.add(strike);
   books.set(row.call.symbol,{oi:call});books.set(row.put.symbol,{oi:put});
 }
 if(!books.size)throw Error("입력한 행사가가 없습니다.");
 return books;
}
function providerBooks149(payload,root,expiry,items){
 if(Number(payload?.status?.code)!==200||!Array.isArray(payload?.results))throw Error("Barchart 이용 권한과 키를 확인하세요.");
 const byKey=new Map(items.filter(i=>i.root===root&&i.expiry===expiry).map(i=>[i.strike+"|"+i.side,i.symbol]));
 const result=new Map();
 for(const row of payload.results){
   if(row?.expirationDate!==expiry||row.root!==root||!["CME","GBLX","CME_GLOBEX"].includes(row.exchange))continue;
   const symbol=byKey.get(Number(row.strike)+"|"+String(row.type).toLowerCase());
   const oi=count149(row.openInterest);
   if(!symbol||oi==null)continue;
   if(result.has(symbol))throw Error("같은 행사가에 여러 계약이 있습니다. 표로 입력하세요.");
   result.set(symbol,{oi,volume:count149(row.volume)});
 }
 if(!result.size)throw Error("선택한 만기의 미결제약정이 없습니다.");
 return result;
}
async function providerRequest149(key,root,expiry,items){
 if(!/^[A-Za-z0-9._~-]{8,128}$/.test(key)||!["ES","NQ"].includes(root)||!day145(expiry))throw Error("키와 만기를 확인하세요.");
 const url="https://ondemand.websol.barchart.com/getFuturesOptions.json?apikey="+key+"&root="+root+
   "&expirationMonth="+expiry.slice(5,7)+"&expirationDay="+expiry.slice(8)+"&fields=openInterest";
 // Only an explicit user action can call this provider. Never cache a URL with a key.
 let json;
 try{
   const response=await fetch(url,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error();
   json=await response.json();
 }catch{throw Error("Barchart 응답을 받지 못했습니다. 키와 이용 권한을 확인하세요.")}
 return providerBooks149(json,root,expiry,items);
}
function risk149(item,market,record,t){
 const price=market?.price,rate=market?.rate??0,vol=market?.vol;
 const years=(item.expiryMs-t)/(365*day142),q=market?.future?rate:0;
 const base={oi:hasOI149(record?.oi)?record.oi:null,volume:hasOI149(record?.volume)?record.volume:null,
   symbol:item.symbol,strike:item.strike,side:item.side};
 const mid=record?.bid>0&&record.ask>=record.bid&&Number.isFinite(record.ask)?(record.bid+record.ask)/2:null;
 base.mid=mid; base.bid=record?.bid; base.ask=record?.ask;
 if(![price,item.strike,years,rate].every(Number.isFinite)||price<=0||item.strike<=0||years<=0||!["call","put"].includes(item.side))return base;
 const inputs={spot:price,strike:item.strike,timeToExpiryYears:years,riskFreeRate:rate,dividendYield:q,optionType:item.side};
 const sigma=mid&&Number.isFinite(record.observedMs)&&record.observedMs<=t+2000&&t-record.observedMs<=900000&&
    Math.abs(market.ms-record.observedMs)<=900000?iv126(inputs,mid):null;
 const iv=sigma>0&&sigma<=5?sigma:null;
 // Use the same underlying volatility for every strike in the snapshot.
 // Viewing another contract must not change the aggregate by switching its IV.
 const s=vol;
 if(!(s>0&&s<=5))return base;
 const sd=s*Math.sqrt(years);
 const d1=(Math.log(price/item.strike)+(rate-q+s*s/2)*years)/sd;
 const gamma=Math.exp(-q*years-d1*d1/2)/(price*sd*Math.sqrt(2*Math.PI));
 if(!Number.isFinite(gamma))return base;
 const perPoint=base.oi!=null&&Number.isFinite(item.multiplier)&&item.multiplier>0?gamma*item.multiplier*base.oi:null;
 // GEX is the notional delta change for a 1% move. OI has no dealer sign.
 const exposure=perPoint==null?null:perPoint*price*price*.01;
 return {...base,gamma,iv,exposure,perPoint,theory:vol>0&&vol<=5?xL({...inputs,volatility:vol}):null};
}
function slice149(items,market,books,quotes,t){
 const pairs=new Map();
 let call=0,put=0,cc=0,pc=0,gex=0,net=0,covered=0,positive=null,negative=null,ivCount=0;
 for(const item of items){
   if(item.expiryMs<=t)continue;
   const {strike,side,symbol}=item;
   let pair=pairs.get(strike);
   if(!pair)pairs.set(strike,pair={strike});
   const a=books.get(symbol),b=quotes.get(symbol);
   const risk=risk149(item,market,{...b,volume:b?.volume??a?.volume,oi:a?.oi??b?.oi},t);
   pair[side]=risk;
 }
 const rows=[...pairs.values()].sort((a,b)=>a.strike-b.strike);
 for(const p of rows){
   const a=p.call,b=p.put;
   if(Number.isFinite(a?.iv))ivCount++;
   if(Number.isFinite(b?.iv))ivCount++;
   if(a?.oi!=null){cc++;call+=a.oi;}
   if(b?.oi!=null){pc++;put+=b.oi;}
   if(!Number.isFinite(a?.exposure)||!Number.isFinite(b?.exposure))continue;
   p.gex=a.exposure-b.exposure;
   p.net=a.perPoint-b.perPoint;
   gex+=p.gex;net+=p.net;covered++;
   if(p.gex>0&&(!positive||positive.gex<p.gex))positive=p;
   if(p.gex<0&&(!negative||negative.gex>p.gex))negative=p;
 }
 return {rows,call:cc?call:null,put:pc?put:null,cc,pc,gex:covered?gex:null,net:covered?net:null,covered,positive,negative,ivCount};
}
async function equityMarket149(root){
 const item={kind:"stock-us",symbol:root,currency:"USD"};
 const [recent,daily,rates]=await Promise.all([yL(item,"1m","1d").catch(()=>null),
    cachedFeed148(item,"1d","3mo",300000),cachedFeed148({kind:"index",symbol:"IRX",currency:"USD"},"1d","1mo",1800000)]);
 const now=Date.now(),meta=recent?.meta||daily?.meta;
 const ms=meta?.regularMarketTime*1000,price=meta?.regularMarketPrice;
 const inputs=priceRows148(daily,now-45*day142,now).map(r=>({time:new Date(r.ms).toISOString(),close:r.price}));
 const vol=volatility123(inputs);
 const valid=ms>now-5*day142&&ms<=now+2000&&price>0&&Number.isFinite(price);
 return {root,price:valid?price:null,ms:valid?ms:null,vol:vol>0?vol/100:null,rate:rate148(billRows148(rates,now),now),future:false};
}
