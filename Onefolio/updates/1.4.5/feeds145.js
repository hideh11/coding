 const [public145,report145]=state({});
 const [version145,update145]=state(0);
 const [days145,range145]=state(7),[lang145,language145]=state("all");
 const [asked145,submit145]=state(""),[articles145,show145]=state(null),[size145,expand145]=state(12);
 const [searchCount145,retry145]=state(0);
 const draft145=query.trim().normalize("NFC").replace(/\s+/g," ");
 const active145=asked145===draft145;
 const typed145=asked145+"|"+days145+"|"+lang145;
 const mobile145=typeof window!=="undefined"&&!!window.OnefolioAndroid&&typeof document!=="undefined"&&typeof document.createElement==="function";
 function run145(value){
   const q=value.trim().normalize("NFC").replace(/\s+/g," ");
   if(q===asked145&&q===draft145)retry145(v=>v+1);
   setQuery(q);submit145(q);expand145(12);
 }
 function refresh145(){
   receive(null);bump(n=>n+1);retry145(n=>n+1);expand145(12)
 }
 // No account identifier, watchlist, or draft text is sent to a public feed.
 // Only a search submission, a topic tap, or the generic market query is used.
 A.useEffect(()=>{
   if(!mobile145)return;
   let live=true;
   const queue=Object.entries(publicURLs145);
   async function readNext(){
     while(live&&queue.length){
       const [name,url]=queue.shift();
       try{
         const body=await publicText145(url,version145>0);
         const data=["oil","gas"].includes(name)?inventory145(name,body):parseTreasury145(JSON.parse(body),name==="recent");
         if(!data||Array.isArray(data)&&!data.length)throw Error("자료 없음");
         if(live)report145(old=>({...old,[name]:data,[name+"Error"]:false}))
       }catch{
         publicCache145.delete(url);
         if(live)report145(old=>({...old,[name+"Error"]:true}))
       }
     }
   }
   // Leave room for news and account requests in Android's shared executor.
   readNext();readNext();
   return ()=>{live=false}
 },[version145]);
 A.useEffect(()=>{
   if(!mobile145||!tab||!active145)return;
   let live=true;
   const langs=lang145==="all"?["ko","en"]:[lang145];
   const key=typed145;
   show145(old=>({key,items:old?.key===key?old.items:[],pending:langs.length,errors:0,loaded:0}));
   function finish(items,error){
     if(!live)return;
     show145(old=>{
       if(!old||old.key!==key)return old;
       const loaded=old.loaded+(error?0:1);
       const next=error?old.items:mergeNews145([...(old.loaded?old.items:[]),...items]);
       return {...old,loaded,items:next,pending:old.pending-1,errors:old.errors+(error?1:0)}
     })
   }
   for(const lang of langs){
     const url=rssSearch145(asked145,lang,days145);
     publicText145(url,searchCount145>0).then(body=>finish(parseRss145(body,lang,Date.now(),days145),false))
       .catch(()=>{publicCache145.delete(url);finish([],true)})
   }
   return ()=>{live=false}
 },[tab,typed145,active145,searchCount145]);
 const events=A.useMemo(()=>marketEvents145(public145.upcoming,public145.recent),[public145.upcoming,public145.recent]);
