// Use native raw-DEFLATE where available. Older Android WebViews can
// lack this format even if they expose a DecompressionStream constructor.
function rawStream151(bytes,limit){
 try{
   const d=new DecompressionStream("deflate-raw");
   return new ReadableStream({start(c){c.enqueue(bytes);c.close()}}).pipeThrough(d);
 }catch{
   const decoder=new (inflater151().Inflate)({raw:true,chunkSize:65536});
   let offset=0,size=0;
   return new ReadableStream({
     start(controller){
       decoder.onData=chunk=>{
         if((size+=chunk.length)>limit)throw Error("종목 파일 크기 오류");
         controller.enqueue(chunk);
       };
     },
     pull(controller){
       const end=Math.min(offset+4096,bytes.length);
       if(!decoder.push(bytes.subarray(offset,end),end===bytes.length)||decoder.err)
         throw Error("종목 파일 압축 오류");
       offset=end;
       if(end===bytes.length){
         if(!decoder.ended||size!==limit)throw Error("종목 파일 길이 오류");
         controller.close();
       }
     }
   });
 }
}
const table151=Uint32Array.from({length:256},(_,x)=>{
 for(let j=0;j<8;j++)x=(x>>>1)^((x&1)?0xedb88320:0);
 return x;
});
async function verifiedMaster151(bytes,file){
 const {stream,expectedBytes,crc}=sL(bytes,file);
 const reader=stream.getReader();
 let n=0,v=-1;
 try{
   for(;;){
     const {done,value}=await reader.read();
     if(done)break;
     if((n+=value.length)>expectedBytes)throw Error("종목 파일 크기 오류");
     for(let i=0;i<value.length;i++)v=(v>>>8)^table151[(v^value[i])&255];
   }
   if(!n||n!==expectedBytes||((~v)>>>0)!==crc)throw Error("종목 파일 무결성 오류");
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
// Retries are confined to unauthenticated master downloads. Never cache a
// partial overseas contract file, and share one checked download across tabs.
async function $c(file,force=false){
 const old=Kp.get(file);
 if(!force&&old&&Date.now()-old.at<Zp)return {...sL(old.bytes,file),at:old.at};
 let task=Gp.get(file);
 if(!task){
   task=(async()=>{
     const contracts=["ffcode.mst","focode.mst","fostkcode.mst"].includes(file);
     for(let attempt=0;;attempt++){
       try{
         const signal=typeof AbortSignal.timeout==="function"?AbortSignal.timeout(25000):undefined;
         const response=await fetch(Ik+file+".zip",{signal,...(force||attempt?{cache:"no-store"}:{})});
         if(!response.ok)throw Error("공식 종목 목록을 불러오지 못했습니다 ("+response.status+").");
         const bytes=new Uint8Array(await response.arrayBuffer());
         if(bytes.length>12*1024*1024)throw Error("종목 마스터 압축 파일이 너무 큽니다.");
         if(contracts)await verifiedMaster151(bytes,file);
         const entry={at:Date.now(),bytes};
         Kp.set(file,entry);
         return entry;
       }catch(e){
         if(!contracts||attempt)throw e;
         await new Promise(resolve=>setTimeout(resolve,300));
       }
     }
   })();
   Gp.set(file,task);
 }
 try{
   const entry=await task;
   return {...sL(entry.bytes,file),at:entry.at};
 }finally{if(Gp.get(file)===task)Gp.delete(file)}
}
