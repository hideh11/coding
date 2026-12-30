// Cache public documents only. Parse on read to reject stale schema, untrusted
// links, unexpected date fields and old estimates. Keys never contain accounts.
const sources1512={
 bls:"미 노동통계국 BLS",bea:"미 경제분석국 BEA",fed:"연준 FOMC",eiaOil:"EIA 석유 발표일",
 eiaGas:"EIA 가스 발표일",marketlight:"Marketlight",forex:"Forex Factory",earnCal:"OhEarningsCal",earnDay:"Nasdaq 일별 실적",
 upcoming:"미 국채 입찰",recent:"미 국채 결과",oil:"EIA 원유 수치",gas:"EIA 가스 수치"
};
const issues1512=new Map(),recent1512=new Map(),progress1512=new Map(),queue1512=[];
let readers1512=0;
function enqueue1512(task,priority){
 return new Promise((resolve,reject)=>{
   function next(){
     if(readers1512>=3||!queue1512.length)return;
     readers1512++;
     queue1512.shift()().finally(()=>{readers1512--;next()});
   }
   const run=()=>Promise.resolve().then(task).then(resolve,reject);
   if(priority)queue1512.unshift(run);else queue1512.push(run);
   next();
 });
}
function store1512(id,value){
 return new Promise(resolve=>{
   let db,done=false;
   const finish=result=>{if(done)return;done=true;clearTimeout(timer);db?.close();resolve(result)};
   const timer=setTimeout(()=>finish(null),2000);
   try{
     const open=indexedDB.open("onefolio-public-calendar-1512",1);
     open.onupgradeneeded=()=>open.result.createObjectStore("feeds");
     open.onerror=open.onblocked=()=>finish(null);
     open.onsuccess=()=>{
       db=open.result;if(done){db.close();return}
       try{
         const tx=db.transaction("feeds",value?"readwrite":"readonly"),table=tx.objectStore("feeds");
         const get=table.get(id);
         get.onsuccess=()=>{if(value&&!(get.result?.at>value.at))table.put(value,id)};
         tx.oncomplete=()=>finish(get.result);
         tx.onerror=tx.onabort=()=>finish(null);
       }catch{finish(null)}
     };
   }catch{finish(null)}
 });
}
function jobs1512(day,earnDay){
 const standard=Object.entries(publicURLs145).map(([id,url])=>({id,url,parse:text=>{
   const data=["oil","gas"].includes(id)?inventory145(id,text,true):parseTreasury145(JSON.parse(text),id==="recent");
   if(!data||Array.isArray(data)&&!data.length)throw Error("자료 없음");
   return data;
 }}));
 const all=[...standard,...officialJobs1512(day),...macroJobs1512(day),...earnJobs1512(earnDay||day)];
 const order=["marketlight","bls","earnCal","forex","bea","fed","upcoming","recent","oil","gas","eiaOil","eiaGas"];
 if(earnDay)order.unshift("earnDay");
 return order.map(id=>{
   const item=all.find(a=>a.id===id);
   const slow=["bls","bea","fed","eiaOil","eiaGas"].includes(id);
   return {...item,ttl:slow?21600000:id==="earnCal"?3600000:300000,
     cap:id==="earnCal"?6291456:1500000,life:slow?7*86400000:id==="forex"?36*3600000:2*86400000};
 });
}
function calendarParse1512(job,raw){
 if(!raw||raw.url!==job.url||typeof raw.text!=="string"||!raw.text.trim()||raw.text.length>job.cap||
    !Number.isFinite(raw.at)||Date.now()-raw.at<0||Date.now()-raw.at>=job.life)return null;
 try{
   const data=job.parse(raw.text);
   if(job.id==="earnCal"&&!data.some(r=>Math.abs(r[5]-Date.now())<35*86400000))return null;
   return {data,at:raw.at};
 }catch{return null}
}
async function fetchCalendar1512(job){
 const {url,id}=job;
 if(!publicRead145(url))throw Error("허용되지 않은 일정 주소");
 if(progress1512.has(url))return progress1512.get(url);
 const request=enqueue1512(async()=>{
   for(let attempt=0;;attempt++){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),42000);
   try{
     const response=await fetch(url,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",signal:controller.signal});
     if(!response.ok)throw Error("HTTP "+response.status);
     const text=await response.text();
     const raw={url,text,at:Date.now()};
     const parsed=calendarParse1512(job,raw);
     if(!parsed)throw Error("형식 확인 필요");
     issues1512.delete(id);
     recent1512.set(id,raw);
     void store1512(id,raw);
     return parsed;
   }catch(e){
     // Only transient failures from the full earnings calendar get one retry.
     if(attempt||id!=="earnCal"||!(/^HTTP (408|50[0234])$/.test(e.message)||e.name==="AbortError"||e.name==="TypeError"))throw e;
   }finally{clearTimeout(timer)}
   await new Promise(resolve=>setTimeout(resolve,900));
   }
 },id==="earnDay");
 progress1512.set(url,request);
 try{return await request}finally{progress1512.delete(url)}
}
async function refreshCalendar1512(job,manual,send,active){
 const {id,url,ttl}=job;
 let old=calendarParse1512(job,recent1512.get(id));
 if(!old){
   const disk=await store1512(id);
   if(!active())return;
   old=calendarParse1512(job,disk);
   if(old)recent1512.set(id,disk);
 }
 if(!active())return;
 const failure=issues1512.get(id);
 if(failure?.url===url&&Date.now()-failure.time>=0&&Date.now()-failure.time<300000&&(!manual||id==="forex")){
   send({...old,url,error:failure.error,cached:!!old});return;
 }
 if(!failure&&old&&Date.now()-old.at<ttl&&(!manual||id==="forex")){
   send({...old,url,cached:true});return;
 }
 send({...old,url,pending:true,cached:!!old});
 try{
   const value=await fetchCalendar1512(job);
   if(active())send({...value,url});
 }catch(e){
   const msg=/^HTTP \d{3}$/.test(e.message)?e.message:e.name==="AbortError"?"시간 초과":e.message==="형식 확인 필요"?e.message:"연결 실패";
   issues1512.set(id,{time:Date.now(),url,error:msg});
   if(active())send({...old,url,error:msg,cached:!!old});
 }
}
function useCalendar1512(enabled,clock,revision,selection){
 const [records,change]=A.useState({});
 const day=local141("America/New_York",clock).slice(0,10);
 const [wake,wakeUp]=A.useState(0);
 const last=A.useRef(revision),previous=A.useRef(new Map());
 const plan=A.useMemo(()=>jobs1512(day,selection),[day,selection]);
 A.useEffect(()=>{
   const visible=()=>{if(!document.hidden)wakeUp(v=>v+1)};
   document.addEventListener("visibilitychange",visible);
   return ()=>document.removeEventListener("visibilitychange",visible);
 },[]);
 A.useEffect(()=>{
   if(!enabled||document.hidden)return;
   let live=true;
   const manual=last.current!==revision;
   last.current=revision;
   for(const job of plan){
     const prior=previous.current.get(job.id);
     if(!manual&&prior?.url===job.url&&prior.day===day&&prior.at&&Date.now()>=prior.at&&
       Date.now()-prior.at<(prior.error?300000:job.ttl)&&!prior.pending)continue;
     const send=r=>{
       if(live){
         previous.current.set(job.id,{...r,day});
         change(prev=>({...prev,[job.id]:r}));
       }
     };
     refreshCalendar1512(job,manual,send,()=>live).catch(()=>send({url:job.url,error:"조회 실패"}));
   }
   return ()=>{live=false};
 },[plan,enabled,revision,wake,Math.floor(clock/60000)]);
 return A.useMemo(()=>{
   const snapshots={},values={};
   for(const job of plan){
     let rec=records[job.id];
     if(!rec||rec.url!==job.url)rec={pending:true};
     if(rec.at&&Date.now()-rec.at>=job.life)rec={pending:true};
     snapshots[job.id]=rec;
     if(rec.data)values[job.id]=rec.data;
     if(rec.error)values[job.id+"Error"]=true;
   }
   return {snapshots,values,day};
 },[plan,records,day]);
}
