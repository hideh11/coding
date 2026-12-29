// Only the source of an equity market price can change here. Balance,
// candles, order book and trading requests keep the caller's account.
function equity153(item){
 return item?.kind==="stock-us"||item?.kind==="stock-kr";
}
function candidates153(accounts,selected){
 const list=(accounts||[]).filter(a=>a.broker==="toss"&&a.environment==="real");
 return [...list.filter(a=>a===selected),...list.filter(a=>a!==selected)];
}
function accept153(item,q,toss=false,now=Date.now()){
 if(!item?.symbol||q?.symbol!==item.symbol||!(q.price>0)||!Number.isFinite(q.price))return false;
 const currency=item.kind==="stock-kr"?"KRW":"USD";
 if(item.currency&&item.currency!==currency||q.currency&&q.currency!==currency)return false;
 if(!toss)return true;
 const stamp=Date.parse(q.asOf);
 return Number.isFinite(stamp)&&stamp<=now+60000&&now-stamp<5*86400000;
}
const stockReads153=new WeakMap();
async function tossSpot153(account,item,read,valid){
 const epoch=tn(),key=item.kind+"|"+item.symbol+"|"+item.currency;
 let state=stockReads153.get(account);
 if(!state||state.epoch!==epoch){
   state={epoch,pending:new Map(),recent:new Map(),until:0};
   stockReads153.set(account,state);
 }
 const cached=state.recent.get(key),now=Date.now();
 if(cached&&now>=cached.at&&now-cached.at<1800)return cached.quote;
 if(now<state.until)return null;
 let task=state.pending.get(key);
 if(!task){
   const instrument={kind:item.kind,symbol:item.symbol,currency:item.kind==="stock-kr"?"KRW":"USD"};
   task=(async()=>{
     try{
       const q=await read("quote",{instrument},account);
       if(!accept153(item,q,true)||!valid()||tn()!==epoch)return null;
       const quote={...q,provider153:"toss"};
       if(state.recent.size>=200)state.recent.delete(state.recent.keys().next().value);
       state.recent.set(key,{at:Date.now(),quote});
       return quote;
     }catch(error){
       if(/429|요청 한도|호출 제한|인증이 만료|접근이 제한/.test(String(error?.message)))state.until=Date.now()+10000;
       return null;
     }
   })();
   state.pending.set(key,task);
   task.finally(()=>state.pending.delete(key)).catch(()=>{});
 }
 let timer;
 try{return await Promise.race([task,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4500)})])}
 finally{clearTimeout(timer)}
}
async function readSpot153(accounts,read,action,params,selected,valid=()=>true){
 const item=params?.instrument;
 if(action!=="quote"||!equity153(item))return read(action,params,selected);
 const epoch=tn(),active=()=>valid()&&epoch===tn();
 const check=()=>{if(!active())throw Error("시세 조회가 중단되었습니다.")};
 const ordered=candidates153(accounts,selected);
 for(const a of ordered){
   check();
   const q=await tossSpot153(a,item,read,active);
   check();
   if(q)return {...q,external153:a!==selected};
 }
 const kis=a=>a?.broker==="kis"&&a.productCode==="01";
 const fallback=kis(selected)?selected:(accounts||[]).find(a=>kis(a)&&a.environment==="real");
 if(fallback){
   check();
   const q=await read(action,params,fallback);
   check();
   if(accept153(item,q))return {...q,provider153:"kis",external153:fallback!==selected};
 }
 throw Error("주식 현재가를 확인할 수 없습니다.");
}
async function optionalSpot153(accounts,read,item){
 const a=candidates153(accounts)[0];
 if(!a||typeof read!=="function")return null;
 try{
   const q=await read("quote",{instrument:item},a);
   return accept153(item,q,true)?q:null;
 }catch{return null}
}
async function stockWatch153(item,selected,accounts,read,direct,publicQuote,active){
 if(!equity153(item)||!candidates153(accounts).length)
   return watchRead140(item,selected,read,publicQuote,active);
 // Preserve the watchlist's midpoint convention, with both sides from a
 // single broker. A failed or empty quote never replaces a valid book.
 const preferred=candidates153(accounts,selected)[0];
 const q=await read("quote",{instrument:item},selected||preferred).catch(()=>null);
 const fallback=selected?.broker==="kis"?selected:accounts.find(a=>a.broker==="kis"&&a.productCode==="01"&&a.environment==="real");
 for(const a of [preferred,fallback]){
   if(!a||!active()||!await watchSlot140(a,active)||!active())continue;
   const book=await direct("book",{instrument:item},a).catch(()=>null);
   const out=watchResult140(item,q,book);
   if(out?.basis140==="mid")return active()?out:null;
 }
 if(!active())return null;
 return watchResult140(item,q||await publicQuote(item).catch(()=>null),null);
}
