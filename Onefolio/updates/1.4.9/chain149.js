// KIS chain 149. All contracts, including the underlying future, come from the
// broker's listing. Never use an adjusted contract as a standard equity option.
const stockCache149=new Map(), published149=new Map(), reads149=new WeakMap();
let stockNames149, stockTask149, koreanNames149;
const namesOf149=[
  {root:"ES",name:"S&P 500 선물",kind:"future",exchange:"CME"},
  {root:"NQ",name:"나스닥 100 선물",kind:"future",exchange:"CME"}
];
function cleanRoot149(s){
  const root=String(s??"").trim().toUpperCase();
  if(["BRK/B","BRKB","BRK.B","BRK-B"].includes(root))return "BRK.B";
  return /^[A-Z]{1,6}$/.test(root)?root:"";
}
function stockRoot149(raw){
  if(raw.length<344 || (raw[152]!==50&&raw[152]!==53) || Ye(raw,132,142)!=="OPRA" ||
     !["NAS","NYS","AMS"].includes(Ye(raw,238,248)))return "";
  const root=cleanRoot149(Ye(raw,248,280));
  if(!root || root==="ES" || root==="NQ")return "";
  const series=Ye(raw,142,152).toUpperCase();
  if(series!==(root==="BRK.B"?"BRK":root) && series.replace(/^[1-5](?:[MTWH])?/,"")!==root &&
     series.replace(/^[1-5]/,"")!==root)return "";
  return root;
}
async function stockList149(){
  if(stockNames149 && Date.now()-stockNames149.at<Zp)return stockNames149.rows;
  if(stockTask149)return stockTask149;
  stockTask149=(async()=>{
    const master=await $c("fostkcode.mst"),list=new Map();
    for await(const raw of ed(master.stream,master.expectedBytes)){
      if(raw.length<344 || (raw[217]!==67&&raw[217]!==80))continue;
      const root=stockRoot149(raw);
      if(!root || list.has(root))continue;
      const name=Ye(raw,82,132).replace(/\s+[CP]\s*\d+(?:\.\d+)?-20\d{4}$/, "")
            .replace(/\s*\([1-5]W[^)]*\)$/i,"").trim();
      const exchange=({NAS:"NASD",NYS:"NYSE",AMS:"AMEX"})[Ye(raw,238,248)];
      list.set(root,{root,name:name||root,exchange,kind:"stock"});
    }
    const rows=Array.from(list.values()).sort((a,b)=>a.root.localeCompare(b.root));
    if(!rows.length)throw Error("주식 옵션 목록 없음");
    stockNames149={rows,at:master.at};
    return rows;
  })();
  try{return await stockTask149}finally{stockTask149=null}
}
async function localNames149(){
  if(!koreanNames149)koreanNames149=(async()=>{
    const names=new Map();
    for(const file of ["nasmst.cod","nysmst.cod","amsmst.cod"]){
      try{
        const source=await $c(file);
        for await(const raw of ed(source.stream,source.expectedBytes)){
          const row=ad(file,raw),root=cleanRoot149(row?.symbol);
          if(root && row.name)names.set(root,row.name);
        }
      }catch{}
    }
    return names;
  })();
  return koreanNames149;
}
async function search149(query="",active=()=>true){
  if(!active())return [];
  const key=s=>String(s||"").normalize("NFKC").toUpperCase().replace(/[\s._\/-]/g,"");
  const q=key(query);
  let stocks=[];
  try{stocks=await stockList149()}catch{}
  if(!active())return [];
  const names=/[가-힣]/.test(q)?await localNames149():null;
  if(!active())return [];
  const rank=row=>key(row.root)===q?0:key(row.root).startsWith(q)?1:2;
  return [...namesOf149,...stocks].filter(r=>[r.root,r.name,names?.get(r.root),
      r.root==="ES"?"에스앤피 S&P500 SP500 SPX":r.root==="NQ"?"NASDAQ100 NDX":""]
      .some(x=>key(x).includes(q))).sort((a,b)=>rank(a)-rank(b));
}
function contractTime149(raw,root,stock,symbol,strike){
  const ymd=Ye(raw,37,45),ym=Ye(raw,336,342);
  const code=/^([a-zA-Z0-9]+)([FGHJKMNQUVXZ])(\d\d)\s+([CP])(\d+(?:\.\d+)?)$/.exec(symbol);
  if(!code || !/^20\d{6}$/.test(ymd) || ymd.slice(0,6)!==ym ||
     code[1]!==Ye(raw,142,152) || code[3]!==ym.slice(2,4) ||
     "FGHJKMNQUVXZ".indexOf(code[2])+1!==+ym.slice(4) || code[4]!==Ye(raw,217,218) ||
     !Number.isFinite(strike) || strike<=0 || +code[5]!==strike)return null;
  const expiry=ymd.slice(0,4)+"-"+ymd.slice(4,6)+"-"+ymd.slice(6);
  if(!stock){
    const expiryMs=expiry148(raw,root,symbol.replace(/P(?=\d+(?:\.\d+)?$)/,"C"),strike);
    return expiryMs?{expiry,expiryMs}:null;
  }
  const civil=Date.parse(expiry+"T00:00:00Z");
  if(!Number.isFinite(civil)||new Date(civil).toISOString().slice(0,10)!==expiry)return null;
  const close=closeMinutes142(civil);
  if(close<=720)return null;
  // Use the underlying's regular close for annualized option calculations.
  return {expiry,expiryMs:chicago142(civil+(close===735?720:900)*60000)};
}
async function nearest149(){
  const futures=await $c("ffcode.mst"),front=new Map();
  for await(const row of ed(futures.stream,futures.expectedBytes)){
    if(row.length<223 || row[218]!==49 || row[219]!==78 || Ye(row,132,142)!=="CME")continue;
    const root=Ye(row,142,152),symbol=Ye(row,0,32);
    if(!["ES","NQ"].includes(root) || !/^(ES|NQ)[HMUZ]\d\d$/.test(symbol) || !symbol.startsWith(root))continue;
    front.set(root,front.has(root)?null:symbol);
  }
  return {front,at:futures.at};
}
async function loadContracts149(root,stock,active){
  const file=stock?"fostkcode.mst":"focode.mst";
  const near=stock?null:await nearest149();
  if(!active())return null;
  const master=await $c(file),contracts=new Map(),times=new Map();
  let count=0;
  for await(const raw of ed(master.stream,master.expectedBytes)){
    if((++count&8191)===0){
      if(!active())return null;
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    if(raw.length<344 || (raw[217]!==67&&raw[217]!==80))continue;
    let underlyingSymbol=root;
    if(stock){
      if(raw[248]!==root.charCodeAt(0) || stockRoot149(raw)!==root)continue;
    }else{
      if(raw[152]!==52 || raw[238]!==root.charCodeAt(0) || Ye(raw,132,142)!=="CME" ||
          Ye(raw,238,248)!==root || Ye(raw,152,155)!=="4")continue;
      underlyingSymbol=Ye(raw,248,280);
      if(!/^(ES|NQ)[HMUZ]\d\d$/.test(underlyingSymbol) || !underlyingSymbol.startsWith(root) ||
          Ye(raw,280,312)!==underlyingSymbol)continue;
    }
    const symbol=Ye(raw,0,32),strike=Number(Ye(raw,218,238));
    const prefix=symbol.match(/^([A-Za-z0-9]+)\s+([CP])(\d+(?:\.\d+)?)$/);
    if(!prefix || +prefix[3]!==strike || prefix[2]!==Ye(raw,217,218))continue;
    const key=[prefix[1],Ye(raw,37,45),Ye(raw,336,342),Ye(raw,142,152)].join("|");
    if(!times.has(key))times.set(key,contractTime149(raw,root,stock,symbol,strike));
    const when=times.get(key);
    if(!when)continue;
    const multiplier=Number(Ye(raw,193,203)), power=Number(Ye(raw,160,165));
    if(!Ye(raw,160,165) || !Number.isInteger(power) || power>0 || power< -6 ||
       multiplier!==(stock?100:root==="ES"?50:20))continue;
    const row=Object.freeze({symbol,root,side:raw[217]===67?"call":"put",strike,...when,
      multiplier,underlyingSymbol,atm:raw[342]===65,priceScale:10**power,
      kind:stock?"stock":"future",exchange:stock?"OPRA":"CME"});
    if(contracts.has(symbol))contracts.set(symbol,null);
    else contracts.set(symbol,row);
  }
  if(!active())return null;
  const rows=Array.from(contracts.values()).filter(Boolean).sort((a,b)=>a.expiryMs-b.expiryMs||
    a.strike-b.strike||a.side.localeCompare(b.side)||a.symbol.localeCompare(b.symbol));
  return {at:stock?master.at:Math.min(master.at,near.at),rows,contracts,front:near?.front.get(root)};
}
async function chain149(root,active=()=>true,now=Date.now(),allMonths=false){
  root=cleanRoot149(root);
  if(!root || !active() || !Number.isFinite(now))return [];
  const stock=root!=="ES"&&root!=="NQ";
  let cache=stockCache149.get(root);
  if(!cache || Date.now()-cache.at>=Zp){
    cache=await loadContracts149(root,stock,active);
    if(!cache || !active())return [];
    if(stockCache149.size>=8)stockCache149.delete(stockCache149.keys().next().value);
    stockCache149.set(root,cache);
  }
  return cache.rows.filter(x=>x.expiryMs>now && (stock || allMonths || x.underlyingSymbol===cache.front));
}
function contractScale149(item){
  const cache=stockCache149.get(item.underlying),listed=cache?.contracts.get(item.symbol);
  if(!listed || Date.now()-cache.at>=Zp || item.kind!=="option-us" || item.currency!=="USD" ||
     item.exchange!==listed.exchange || item.strike!==listed.strike ||
     item.optionType!==listed.side || item.optionUnderlyingType!==listed.kind)
    throw Error("상장 계약 확인 불가");
  return listed.priceScale;
}
function contractQuote149(item,raw,scale){
  const listed=stockCache149.get(item.underlying)?.contracts.get(item.symbol);
  if(!raw || !listed || scale!==contractScale149(item) ||
     (raw.srs_cd && String(raw.srs_cd).trim()!==item.symbol) ||
     (raw.crc_cd && String(raw.crc_cd).trim()!=="USD") ||
     (raw.exch_cd && String(raw.exch_cd).trim()!==item.exchange) ||
     (raw.expr_date && String(raw.expr_date).trim().replaceAll("-","")!==listed.expiry.replaceAll("-","")))
       throw Error("종목 정보 불일치");
  const number=v=>/^\+?\d+(?:\.\d+)?$/.test(String(v??"").trim())&&Number.isFinite(+v)?+v:null;
  const price=x=>number(x)>0?Math.round(Number(x)*scale*1e8)/1e8:null;
  const side=k=>raw[k+"_qntt"]!=null && !(number(raw[k+"_qntt"])>0)?null:price(raw[k+"_price"]);
  let bid=side("bid"),ask=side("ask");
  if(bid && ask && bid>ask)bid=ask=null;
  const v=number(raw.vol),volume=Number.isSafeInteger(v)?v:null;
  const last=price(raw.last_price);
  if(!last&&!ask&&!bid&&volume===null)throw Error("옵션 시세 없음");
  const asOf=new Date().toISOString();
  const observedMs=observed148({date:raw.proc_date,time:raw.proc_time},Date.now());
  return {symbol:item.symbol,bid,ask,last,volume,iv:null,oi:null,gamma:null,asOf,observedMs,delayed:true};
}
async function quote149(item,account,read,active=()=>true){
  if(!item || !active() || account?.broker!=="kis" || account.environment!=="real" ||
     account.productCode!=="08" || typeof read!=="function" || item.expiryMs<=Date.now())return null;
  const epoch=tn(),valid=()=>active() && tn()===epoch;
  const instrument={kind:"option-us",symbol:item.symbol,name:item.symbol,currency:"USD",verified:true,
    broker:"kis",underlying:item.root,exchange:item.exchange,strike:item.strike,expiry:item.expiry,
    multiplier:item.multiplier,priceScale:item.priceScale,optionType:item.side,optionUnderlyingType:item.kind};
  let state=reads149.get(account);
  if(!state || state.epoch!==epoch){
    state={epoch,cache:new Map(),running:new Map(),backoff:0};
    reads149.set(account,state);
  }
  try{
    contractScale149(instrument);
    const old=state.cache.get(item.symbol);
    if(old && Date.now()-old.at<30000)return old.data;
    if(state.backoff>Date.now())return null;
    let task=state.running.get(item.symbol);
    if(!task){
      task=(async()=>{
        const ready=()=>valid()&&Date.now()>=state.backoff;
        if(!await watchSlot140(account,ready) || !ready())return null;
        try{
          const data=await read("quote",{instrument,chain149:true},account);
          if(!valid() || data?.symbol!==item.symbol || item.expiryMs<=Date.now())return null;
          if(state.cache.size>=120)state.cache.delete(state.cache.keys().next().value);
          state.cache.set(item.symbol,{at:Date.now(),data});
          return data;
        }catch{
          state.backoff=Date.now()+3500;
          return null;
        }
      })();
      state.running.set(item.symbol,task);
      task.finally(()=>state.running.delete(item.symbol)).catch(()=>{});
    }
    const result=await task;
    return valid()?result:null;
  }catch{return null}
}
function parseOcc149(root,text){
  const lines=text.split(/\r?\n/),map=new Map();
  if(lines[0]?.trim()!=="Series Search Results for "+root ||
    !lines.slice(0,12).some(line=>/^ProductSymbol\s+year\s+Month\s+Day\s+Integer\s+Dec\s+C\/P\s+Call\s+Put\s+Position Limit/i.test(line)))return map;
  for(const line of lines){
    const cells=line.trim().split("\t").map(x=>x.trim());
    // Two tabs after the ticker are a spacer. Empty OI columns, in contrast,
    // must be preserved or a position limit can be mistaken for put OI.
    if(cells[1]==="")cells.splice(1,1);
    const [ticker,year,month,day,whole,frac,flags,call,put]=cells;
    if(ticker!==root || !/^20\d{2}$/.test(year) || !/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day) ||
       !/^\d{1,7}$/.test(whole) || !/^\d{3}$/.test(frac) || !/^(C\s*P|C|P)$/.test(flags))continue;
    const expiry=year+"-"+month.padStart(2,"0")+"-"+day.padStart(2,"0");
    const strike=Number(whole)*1000+Number(frac);
    for(const [side,value] of [["call",call],["put",put]]){
      if(!flags.includes(side==="call"?"C":"P") || !/^\d+$/.test(value) || !Number.isSafeInteger(+value))continue;
      const key=expiry+"|"+strike+"|"+side;
      if(map.has(key)&&map.get(key)!==+value)map.set(key,null);
      else map.set(key,+value);
    }
  }
  return map;
}
async function equityBooks149(root,items,active=()=>true){
  const ticker=cleanRoot149(root).replace(".","");
  const books=new Map();
  if(!ticker || !active() || !items?.length || !items.some(x=>x.root===root&&x.kind==="stock"))return books;
  try{
    let row=published149.get(ticker);
    if(!row || Date.now()-row.at>=300000){
      const url="https://marketdata.theocc.com/series-search?symbol="+ticker+"&symbolType=O&exchange=ALL&submit=Go";
      const text=await publicText145(url);
      if(!active())return books;
      row={at:Date.now(),map:parseOcc149(ticker,text)};
      if(!row.map.size)return books;
      if(published149.size>=8)published149.delete(published149.keys().next().value);
      published149.set(ticker,row);
    }
    const asOf=new Date(row.at).toISOString();
    for(const item of items){
      if(item.root!==root || item.kind!=="stock")continue;
      const oi=row.map.get(item.expiry+"|"+Math.round(item.strike*1000)+"|"+item.side);
      if(oi!=null)books.set(item.symbol,{symbol:item.symbol,oi,iv:null,volume:null,asOf,
        gamma:null,last:null,bid:null,ask:null,source:"OCC",delayed:true});
    }
  }catch{}
  return books;
}
// End KIS chain 149.
