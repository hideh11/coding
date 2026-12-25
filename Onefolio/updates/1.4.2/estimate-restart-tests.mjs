import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
// Keep API throttling on a ticking clock and run these baseline cases during an open CME session.
const RealDate142=Date, delta142=RealDate142.parse('2026-12-22T16:00:00Z')-RealDate142.now();
globalThis.Date=class extends RealDate142{
 static now(){return RealDate142.now()+delta142}
 constructor(...args){super(...(args.length?args:[Date.now()]))}
};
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
 if(path.endsWith("/overseas-stock/v1/trading/inquire-present-balance")){
   body.output2=[{crcy_cd:"USD",frst_bltn_exrt:"1000"}];
   body.output3={tot_asst_amt:"10000",tot_dncl_amt:"6000"};
 }
 if(path.endsWith("/overseas-stock/v1/trading/inquire-balance")){
   body.output1=[{ovrs_pdno:"TEST",ovrs_cblc_qty:"1",now_pric2:"5",tr_crcy_cd:"USD",pchs_avg_pric:"4"}]
 }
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
first.render();await delay(50);
assert(ui.js);ui.Md('invalid');await delay(5);await ui.Qh();assert(!ui.c.length);
ui.Md('sample-password');await delay(5);await ui.Qh();
for(let i=0;i<2;i++){
 const run=i?create():first;if(i)run.render();
 await delay(4900);
 console.log(i,ui.Zs,requests.filter(p=>p.includes('trading')||p.includes('tokenP')));
 assert.equal(JSON.parse(saved).snapshots.length,1);assert.deepEqual(app.parts115(JSON.parse(saved).snapshots[0]),[0,5000,null]);assert.equal(JSON.parse(saved).snapshots[0].totalKRW,27000);assert.match(JSON.parse(saved).snapshots[0].note,/주식 체결가.*미확인 현금 제외/);assert(!ui.js);assert.deepEqual(ui.c,accts);
 assert(requests.some(p=>p.endsWith('/inquire-balance'))&&requests.some(p=>p.endsWith('/inquire-deposit')));
 assert.equal(requests.filter(p=>p.includes('tokenP')).length,i?0:2);
 assert(!requests.some(p=>p.includes('order')));
 assert(!/sample-password|example-secret|example-key|mock-bearer/.test(saved+JSON.stringify([...disk])));
 run.close();requests.length=0;
}
console.log('PASS mock restart');process.exit(0);
