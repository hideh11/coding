import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const source=readFileSync(process.argv[2],'utf8');
const keys=new Map, disk=new Map, requests=[];
let saved=null;
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.local/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.localStorage={getItem:k=>disk.get(k),setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k),get length(){return disk.size},key:i=>Array.from(disk.keys())[i]};
globalThis.indexedDB={open(){
 const req={result:{close(){},transaction(){
 const tx={objectStore(){return {get(k){const read={result:structuredClone(keys.get(k))};queueMicrotask(()=>{read.onsuccess();tx.oncomplete()});return read},add(v,k){keys.set(k,structuredClone(v))}}}};
 return tx}}};queueMicrotask(()=>req.onsuccess());return req;
}};
globalThis.OnefolioAndroid={request(id,payload){
 const x=JSON.parse(payload);let data={};
 if(x.action==='storageSet')saved=x.value;
 if(x.action==='storageGet')data.value=saved;
 if(x.action==='http'){
 const path=new URL(x.url).pathname;requests.push(path);
 const body=path.includes('tokenP')?{access_token:'mock-bearer-'+requests.length,expires_in:86400}:{rt_cd:'0',output1:[],output2:[{tot_evlu_amt:'10000',evlu_amt_smtl_amt:'4000'}],output:path.includes('inquire-unpd')?[]:{fm_opt_icld_asst_evlu_amt:'22000',fm_dnca_rmnd:'18000'},output3:{tot_asst_amt:'10000'}};
 data={status:200,headers:{},bodyBase64:btoa(JSON.stringify(body))};
 }
 queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
}};
const nativeFetch=globalThis.fetch;
function create(){
 globalThis.fetch=nativeFetch;
 let index=0,slots=[],effects=[],scheduled=false,closed=false;
 function update(){if(!scheduled&&!closed){scheduled=true;queueMicrotask(render)}}
 const hooks={
 useState(v){const i=index++;if(!(i in slots))slots[i]=typeof v==='function'?v():v;return [slots[i],value=>{const old=slots[i];slots[i]=typeof value==='function'?value(old):value;if(old!==slots[i])update()}]},
 useRef(v){return slots[index++]??={current:v}},
 useMemo(fn,deps){const i=index++;if(!same(slots[i]?.deps,deps))slots[i]={deps,value:fn()};return slots[i].value},
 useEffect(fn,deps){const i=index++;if(!same(slots[i]?.deps,deps))effects.push(()=>{slots[i]?.cleanup?.();slots[i]={deps,cleanup:fn()}})}
 };
 function same(a,b){return a&&b&&a.length===b.length&&a.every((v,i)=>v===b[i])}
 const patched=source.replace('function ih(){','function ih(){let A=globalThis.hooks;').replace('let Vv=async()=>','globalThis.ui={Qh,Md,js,c,Zs};let Vv=async()=>').split('yv();var Sv=')[0]+'yv();globalThis.app={ih,Hp,parts115};})();';
 globalThis.hooks=hooks;
 new Function(patched)();
 globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
 function render(){if(closed)return;scheduled=false;index=0;app.ih();for(const fn of effects.splice(0))fn()}
 return {render,close(){closed=true;for(const s of slots)s?.cleanup?.();delete globalThis.document}};
}
const first=create();
const accts=['01','08'].map((productCode,i)=>({id:crypto.randomUUID(),name:'Test '+i,environment:'real',broker:'kis',accountNumber:'0000000'+i,productCode,appKey:'example-key-'+i,appSecret:'example-secret-'+i}));
const vault=await app.Hp(accts,'sample-password');
saved=JSON.stringify({vault,accounts:accts.map(({id,name,environment,broker})=>({id,name,environment,broker,maskedAccount:'000***00'})),alerts:[],snapshots:[],watchlist:[]});
const base=JSON.parse(saved);
const account={id:accts[0].id,name:"A",totalKRW:0};
const zero={...account,parts:{derivatives:0,stocks:0,cash:0}};
const signed={...account,parts:{derivatives:-100,stocks:0,cash:100}};
const rec=(id,accounts)=>({id,timestamp:"2026-10-10T00:00:00Z",source:"live",totalKRW:0,accounts});
const legacy=rec("legacy",[account]),empty=rec("empty",[]);
const good=[rec("zero",[zero]),rec("signed",[signed]),{...rec("mixed",[zero,{...account,id:accts[1].id}]),partial:true}];
for(const [before,after] of [[[legacy,good[0],empty,...good.slice(1)],good],[[legacy,empty],[]]]){
 saved=JSON.stringify({...base,snapshots:before});
 for(let i=0;i<2;i++){
   const run=create();run.render();await delay(100);
   assert.deepEqual(JSON.parse(saved),{...base,snapshots:after});
   assert(ui.js);run.close();
 }
}
assert(requests.every(path=>["/v8/finance/chart/","/api/index/","/stock/"].some(prefix=>path.startsWith(prefix))));
console.log("PASS persistent cleanup across two restarts, mixed history, zero, short, empty state and unchanged vault");
process.exit(0);
