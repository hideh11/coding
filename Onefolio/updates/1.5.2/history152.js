// Local option history 152. A row is [strike, call OI, put OI, call volume, put volume].
// An observation date comes from the data source or the caller. Never synthesize past days.
const historyTemp152=new Map();
const historyLimits152={days:60,chains:64,rows:250000,perDay:4096};
function historyDate152(day){
 if(typeof day!=="string"||!/^20\d\d-\d\d-\d\d$/.test(day))return false;
 const t=Date.parse(day+"T00:00:00Z");
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===day;
}
function historyItem152(input){
 const {root,expiry,day,rows,close,closeDay}=input;
 if(!historyDate152(day)||day>expiry||!Array.isArray(rows)||rows.length>historyLimits152.perDay)return null;
 const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
 const seen=new Set(),packed=[];
 for(const row of rows){
   const k=row?.strike;
   if(!Number.isFinite(k)||k<=0||seen.has(k)||row.expiry&&row.expiry!==expiry||
       row.day&&row.day!==day||row.root&&row.root!==root)continue;
   const a=count(row.call?.oi),b=count(row.put?.oi);
   if(a==null&&b==null)continue;
   const volume=leg=>leg?.volumeDay&&leg.volumeDay!==day?null:count(leg?.volume);
   seen.add(k);
   packed.push([k,a,b,volume(row.call),volume(row.put)]);
 }
 if(!packed.length)return null;
 packed.sort((a,b)=>a[0]-b[0]);
 return {root,expiry,day,replaceChain:input.replaceChain===true,close:Number.isFinite(close)&&close>0&&(closeDay==null||closeDay===day)?close:null,rows:packed};
}
function historyMerge152(root,expiry,...lists){
 const days=new Map();
 for(const list of lists)for(const p of list||[]){
   if(!p||p.root!==root||p.expiry!==expiry||!historyDate152(p.day)||p.day>expiry||!p.rows?.length)continue;
   const old=days.get(p.day);
   if(!old){days.set(p.day,p);continue}
   // A later fetch may supply a missing close or a corrected OI. Never add
   // intra-day volume snapshots together or carry a leg into another day.
   const previous=new Map(old.rows.map(r=>[r[0],r]));
   // A full refresh authoritatively replaces the day's contracts and OI.
   // A partial update can supply missing fields for an existing observation.
   const table=p.replaceChain?new Map():previous;
   for(const row of p.rows){
     const known=previous.get(row[0]);
     table.set(row[0],known?row.map((v,i)=>p.replaceChain&&i<3?v:v??known[i]):row);
   }
   if(table.size<=historyLimits152.perDay)
     days.set(p.day,{...p,close:p.close??old.close,rows:[...table.values()].sort((a,b)=>a[0]-b[0])});
 }
 return [...days.values()].sort((a,b)=>a.day.localeCompare(b.day)).slice(-historyLimits152.days);
}
function historyEvict152(meta,key,list){
 let count=list.reduce((n,x)=>n+x.rows.length,0),chains=1;
 const drop=[];
 for(const old of meta.filter(x=>x.key!==key).sort((a,b)=>b.at-a.at)){
   if(chains>=historyLimits152.chains||count+old.count>historyLimits152.rows)drop.push(old.key);
   else{count+=old.count;chains++}
 }
 return drop;
}
async function historyStore152(root,expiry,item){
 if(typeof root!=="string"||!/^[A-Z][A-Z.]{0,8}$/.test(root)||!historyDate152(expiry))return [];
 const key=root+"|"+expiry;
 const temp=()=>historyTemp152.get(key)?.list||[];
 let result;
 try{
   await new Promise((resolve,reject)=>{
     let db,tx,done=false;
     const stop=ok=>{
       if(done)return;
       done=true;
       clearTimeout(timer);
       if(!ok){try{tx?.abort()}catch{}}
       db?.close();
       if(ok)resolve();else reject(Error("history"));
     };
     const timer=setTimeout(()=>stop(false),3500);
     try{
       const open=indexedDB.open("onefolio-option-history-152",1);
       open.onerror=open.onblocked=()=>stop(false);
       open.onupgradeneeded=()=>{
         if(done){open.transaction.abort();return}
         open.result.createObjectStore("series");
         open.result.createObjectStore("sizes",{keyPath:"key"});
       };
       open.onsuccess=()=>{
         db=open.result;
         if(done){db.close();return}
         try{
           const write=!!item||temp().length>0;
           tx=db.transaction(["series","sizes"],write?"readwrite":"readonly");
           tx.onabort=()=>stop(false);
           tx.oncomplete=()=>stop(true);
           const series=tx.objectStore("series"),sizes=tx.objectStore("sizes");
           const get=series.get(key);
           get.onsuccess=()=>{
             try{
               result=historyMerge152(root,expiry,get.result,temp(),item?[item]:[]);
               if(!write||!result.length)return;
               const scan=sizes.getAll();
               scan.onsuccess=()=>{
                 try{
                   for(const old of historyEvict152(scan.result,key,result)){series.delete(old);sizes.delete(old)}
                   series.put(result,key);
                   sizes.put({key,count:result.reduce((n,x)=>n+x.rows.length,0),at:Date.now()});
                 }catch{stop(false)}
               };
             }catch{stop(false)}
           };
         }catch{stop(false)}
       };
     }catch{stop(false)}
   });
   historyTemp152.delete(key);
   return result||[];
 }catch{
   const list=result||historyMerge152(root,expiry,temp(),item?[item]:[]);
   if(list.length){
     for(const k of historyEvict152([...historyTemp152.values()],key,list))historyTemp152.delete(k);
     historyTemp152.set(key,{key,list,count:list.reduce((n,x)=>n+x.rows.length,0),at:Date.now()});
   }
   return Object.assign(list.slice(),{temporary:true});
 }
}
function saveHistory152(input){
 return historyStore152(input.root,input.expiry,historyItem152(input));
}
function readHistory152(root,expiry){
 return historyStore152(root,expiry,null);
}
function historySeries152(history,strike=null){
 let prev=null;
 return history.map(p=>{
   let call=null,put=null,callVolume=null,putVolume=null,matched=0,contracts=0,
       commonTotal=0,priorTotal=0,callChange=null,putChange=null,paired=0,strikes=0;
   const map=new Map(),count=n=>Number.isSafeInteger(n)&&n>=0;
   for(const r of p.rows){
     if(strike!=null&&r[0]!==strike)continue;
     const last=prev?.map.get(r[0]);
     map.set(r[0],r);strikes++;
     if(count(r[1])&&count(r[2]))paired++;
     for(const i of [1,2]){
       if(!count(r[i]))continue;
       contracts++;
       if(i===1)call=(call??0)+r[i];else put=(put??0)+r[i];
       if(count(r[i+2])){
         if(i===1)callVolume=(callVolume??0)+r[3];else putVolume=(putVolume??0)+r[4];
       }
       if(!count(last?.[i]))continue;
       matched++;commonTotal+=r[i];priorTotal+=last[i];
       if(i===1)callChange=(callChange??0)+r[i]-last[i];
       else putChange=(putChange??0)+r[i]-last[i];
     }
   }
   const close=Number.isFinite(p.close)&&p.close>0?p.close:null;
   const priceChange=matched&&prev?.close&&close?close-prev.close:null;
   const change=matched?commonTotal-priorTotal:null,complete=strikes>0&&strikes===paired;
   const row={day:p.day,prevDay:prev?.day??null,close,priceChange,
     pricePct:priceChange!=null?100*priceChange/prev.close:null,
     call,put,total:contracts?(call??0)+(put??0):null,pcr:complete&&call>0?put/call:null,
     callChange,putChange,change,changePct:priorTotal?100*change/priorTotal:null,
     callVolume,putVolume,volume:callVolume!=null||putVolume!=null?(callVolume??0)+(putVolume??0):null,
     matched,contracts,priorContracts:prev?.contracts??0,priorTotal:matched?priorTotal:null,
     commonTotal:matched?commonTotal:null,complete,comparable:matched>0&&matched===contracts&&matched===prev?.contracts};
   prev={map,close,day:p.day,contracts};
   return row;
 });
}
// End local option history 152.
