// Read-only per-contract turnover. A series from the public OI report can
// never be submitted as a broker symbol. Resolve against the OPRA master.
const volumeStates152=new WeakMap();
function volumeAccess152(a){
 return a?.broker==="kis"&&a.environment==="real"&&a.productCode==="08";
}
function volumeListed152(item){
 const row=stockCache149.get(item.underlying)?.contracts.get(item.symbol);
 if(!row||row.kind!=="stock"||row.exchange!=="OPRA"||row.expiry!==item.expiry||
    row.expiryMs<=Date.now()||row.multiplier!==100||row.multiplier!==item.multiplier||
    row.priceScale!==contractScale149(item))throw Error("미국 주식옵션 계약 확인 불가");
 return row;
}
function volumeRows152(rows,expiry){
 const et=local141("America/New_York",Date.now()),today=et.slice(0,10);
 const values=new Map();
 for(const row of rows||[]){
   const stamp=String(row?.data_date??row?.time??row?.day??"").trim();
   if(!/^(?:20\d{6}|20\d\d-\d\d-\d\d)$/.test(stamp))continue;
   const day=local141("America/New_York",stamp);
   const civil=Date.parse(day+"T00:00:00Z");
   if(!Number.isFinite(civil)||new Date(civil).toISOString().slice(0,10)!==day||
      day>today||day>expiry||day===today&&et.slice(11,16)<"09:30"||closeMinutes142(civil)<=720)continue;
   const raw=String(row.vol??row.volume??"").trim();
   if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(raw))continue;
   const n=Number(raw.replaceAll(",",""));
   if(!Number.isSafeInteger(n))continue;
   values.set(day,values.has(day)&&values.get(day)!==n?null:n);
 }
 return [...values].filter(([,v])=>v!==null).sort(([a],[b])=>a.localeCompare(b))
   .map(([day,volume])=>({day,volume})).slice(-32);
}
async function volumeRequest152(item,user,send){
 if(!volumeAccess152(user))throw Error("해외옵션 거래량 조회 불가");
 volumeListed152(item);
 const payload=await send("/uapi/overseas-futureoption/v1/quotations/opt-daily-ccnl","HHDFO55020100",
   {SRS_CD:item.symbol,EXCH_CD:item.exchange,QRY_CNT:"32",START_DATE_TIME:"",CLOSE_DATE_TIME:"",
    QRY_TP:"Q",QRY_GAP:"1",INDEX_KEY:""});
 const rows=bn(payload?.output2);
 for(const line of [da(payload?.output1),...rows]){
   identity151(item,line);
   if(line?.expr_date&&String(line.expr_date).trim().replaceAll("-","")!==item.expiry.replaceAll("-",""))
     throw Error("거래량 자료의 만기를 확인할 수 없습니다.");
 }
 return volumeRows152(rows,item.expiry);
}
async function volumes152({root,expiry,strike,account,read,active=()=>true,force=false}){
 const empty=()=>({call:[],put:[],source:"한국투자증권"});
 root=cleanRoot149(root);
 if(!root||["ES","NQ"].includes(root)||!Number.isFinite(strike)||strike<=0||
    !/^20\d\d-\d\d-\d\d$/.test(expiry)||!volumeAccess152(account)||typeof read!=="function")return empty();
 const epoch=tn(),valid=()=>tn()===epoch&&active();
 if(!valid())return empty();
 let state=volumeStates152.get(account);
 if(!state||state.epoch!==epoch){
   state={epoch,cache:new Map(),pending:new Map()};
   volumeStates152.set(account,state);
 }
 let contracts;
 try{contracts=await chain149(root,valid)}catch{return empty()}
 if(!valid())return empty();
 const out=empty();
 for(const side of ["call","put"]){
   if(!valid())return empty();
   const matches=contracts.filter(x=>x.root===root&&x.expiry===expiry&&x.side===side&&
     x.strike===strike&&x.exchange==="OPRA"&&x.kind==="stock"&&x.multiplier===100);
   if(matches.length!==1)continue;
   const item=matches[0],instrument={kind:"option-us",symbol:item.symbol,name:item.symbol,currency:"USD",
     broker:"kis",verified:true,underlying:root,exchange:"OPRA",expiry,strike,optionType:side,
     optionUnderlyingType:"stock",multiplier:item.multiplier,priceScale:item.priceScale};
   const key=[root,expiry,item.symbol].join("|");
   try{
     volumeListed152(instrument);
     const hit=state.cache.get(key);
     if(!force&&hit&&Date.now()>=hit.at&&Date.now()-hit.at<120000){
       out[side]=hit.rows;
       continue;
     }
     let task=state.pending.get(key);
     if(!task){
       task=(async()=>{
         if(!await watchSlot140(account,valid)||!valid())return null;
         volumeListed152(instrument);
         const bars=await read("candles",{instrument,interval:"1d",volume152:true,count:32},account);
         if(tn()!==epoch||!Array.isArray(bars)||Date.now()>=item.expiryMs)return null;
         const rows=volumeRows152(bars,expiry);
         if(rows.length){
           if(state.cache.size>=96)state.cache.delete(state.cache.keys().next().value);
           state.cache.set(key,{rows,at:Date.now()});
         }
         return rows;
       })();
       state.pending.set(key,task);
       task.finally(()=>state.pending.delete(key)).catch(()=>{});
     }
     const result=await task;
     if(!valid())return empty();
     if(result)out[side]=result;
   }catch{/* Preserve the other side if only one series is available. */}
 }
 return valid()?out:empty();
}
