// OCC series search. Only validated snapshots may be restored across launches.
function issue1511(message,transient=false){
 return Object.assign(new Error(message),{occ1511:true,transient});
}
async function fetchOcc1511(url){
 if(!occRoute149.test(url))throw issue1511("지원하지 않는 종목입니다.");
 for(let attempt=0;attempt<2;attempt++){
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),50000);
   try{
     const response=await fetch(url,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",signal:ctrl.signal});
     if(!response.ok){
       const n=response.status;
       const reason=n===403||n===401?"접근이 거부되었습니다.":n===429?"요청이 많습니다. 잠시 후 다시 시도하세요.":
          n>=500?"서버 응답 오류입니다.":"자료 요청에 실패했습니다.";
       throw issue1511("HTTP "+n+" · "+reason,[408,500,502,503,504].includes(n));
     }
     const text=await response.text();
     if(!text?.trim())throw issue1511("응답이 비어 있습니다.");
     if(text.length>3000000)throw issue1511("응답 크기가 허용 범위를 초과했습니다.");
     if(/^\s*</.test(text))throw issue1511("옵션 목록을 요청했지만 웹페이지가 반환되었습니다.");
     return text;
   }catch(e){
     const timeout=ctrl.signal.aborted||/timeout|timed out|시간 초과/i.test(e?.name+" "+e?.message);
     const err=e?.occ1511?e:issue1511(timeout?"응답 시간이 초과되었습니다.":"서버에 연결하지 못했습니다. 네트워크를 확인하세요.",true);
     if(attempt||!err.transient)throw err;
   }finally{clearTimeout(timer)}
   await new Promise(resolve=>setTimeout(resolve,800));
 }
}
function recentOcc1511(at){
 const age=Date.now()-at;
 return Number.isFinite(at)&&age>=0&&age<7*86400000;
}
// The disk copy is best effort. A blocked database must never block a network result.
function diskOcc1511(root,next){
 return new Promise(resolve=>{
   let finished=false,db;
   const finish=value=>{if(finished)return;finished=true;clearTimeout(timer);db?.close();resolve(value)};
   const timer=setTimeout(()=>finish(null),1800);
   try{
     const req=indexedDB.open("onefolio-occ-series-1511",1);
     req.onupgradeneeded=()=>req.result.createObjectStore("snapshots",{keyPath:"root"});
     req.onblocked=req.onerror=()=>finish(null);
     req.onsuccess=()=>{
       db=req.result;
       if(finished){db.close();return}
       try{
         const tx=db.transaction("snapshots",next?"readwrite":"readonly"),table=tx.objectStore("snapshots");
         let result=null;
         tx.oncomplete=()=>finish(result);
         tx.onerror=tx.onabort=()=>finish(null);
         const get=table.get(root);
         get.onsuccess=()=>{
           const old=get.result;
           if(!next){result=old;return}
           if(recentOcc1511(old?.at)&&old.at>=next.at)return;
           table.put(next);
           const all=table.getAll();
           all.onsuccess=()=>{
             const list=all.result.sort((a,b)=>b.at-a.at);
             list.forEach((x,i)=>{if(i>=8||!recentOcc1511(x.at))table.delete(x.root)});
           };
         };
       }catch{finish(null)}
     };
   }catch{finish(null)}
 });
}
function readOcc1511(root,text,at,saved=false){
 const ticker=cleanRoot149(root).replace(".","");
 const map=parseOcc149(ticker,text),rows=[],books=new Map(),dates=new Map();
 if(!map.size){
   if(/no (?:series|results|records|products|options)(?:\s|[.])/i.test(text))
     throw issue1511("해당 티커의 옵션 목록이 없습니다.");
   throw issue1511("응답에서 이 종목의 행사가와 미결제약정을 확인할 수 없습니다.");
 }
 for(const [key,oi] of map){
   const [expiry,k,side]=key.split("|"),strike=Number(k)/1000;
   if(!Number.isSafeInteger(oi)||oi<0||!(strike>0))continue;
   if(!dates.has(expiry)){
     const day=Date.parse(expiry+"T00:00:00Z");
     if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==expiry)continue;
     const close=closeMinutes142(day);
     if(close<=720)continue;
     dates.set(expiry,chicago142(day+(close===735?720:900)*60000));
   }
   const expiryMs=dates.get(expiry);
   if(expiryMs<=Date.now())continue;
   const symbol="OCC|"+ticker+"|"+key;
   rows.push({symbol,root,kind:"stock",strike,expiry,expiryMs,side,multiplier:100});
   books.set(symbol,{oi});
 }
 if(!rows.length)throw issue1511("선택할 수 있는 만기가 없습니다.");
 rows.sort((a,b)=>a.expiryMs-b.expiryMs||a.strike-b.strike);
 return {rows,books,at,saved};
}
async function restoreOcc1511(root){
 const entry=await diskOcc1511(root);
 if(!entry||entry.root!==root||!recentOcc1511(entry.at)||typeof entry.text!=="string"||entry.text.length>3000000)return null;
 try{return readOcc1511(root,entry.text,entry.at,true)}catch{return null}
}
async function occChain151(root,active,force=false){
 const ticker=cleanRoot149(root).replace(".","");
 if(!ticker||ticker==="ES"||ticker==="NQ"||!active())return null;
 const url="https://marketdata.theocc.com/series-search?symbol="+ticker+"&symbolType=O&exchange=ALL&submit=Go";
 const text=await publicText145(url,force);
 if(!active())return null;
 const at=publicCache145.get(url)?.at??Date.now();
 try{
   const chain=readOcc1511(root,text,at);
   void diskOcc1511(root,{root,text,at});
   return chain;
 }catch(e){
   if(publicCache145.get(url)?.data===text)publicCache145.delete(url);
   throw e;
 }
}
function Notice1511({root,chain,status,expiry,reload}){
 const h=A.createElement,[slow,wait]=A.useState(false);
 A.useEffect(()=>{
   wait(false);
   if(!status.loading)return;
   const t=setTimeout(()=>wait(true),8000);
   return ()=>clearTimeout(t);
 },[status]);
 const error=status.error||(!status.loading&&!expiry?"선택할 수 있는 만기가 없습니다.":"");
 if(!status.loading&&!error&&!chain?.saved)return null;
 return h("div",{className:"occ1511"},
   status.loading&&h("p",{role:"status"},slow?"OCC 응답을 기다리고 있습니다. 지연 시 한 번 더 조회합니다.":"옵션 체인 조회 중…"),
   error&&h("p",{role:"alert"},"OCC · "+root+" · "+error),
   expiry&&chain?.saved&&h("small",null,"저장본 · "+local141("Asia/Seoul",chain.at).replace("T"," ")+" KST 조회"),
   error&&h("button",{type:"button",onClick:reload},"다시 시도"));
}
