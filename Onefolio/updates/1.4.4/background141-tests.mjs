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
let saved=null,tree;
const timers=new Map();
globalThis.setInterval=(fn,ms)=>{const key=Symbol();timers.set(key,{fn,ms});return key};
globalThis.clearInterval=key=>timers.delete(key);
function find(node,label){
 if(!node||typeof node!=="object")return;
 if(Array.isArray(node))return node.map(x=>find(x,label)).find(Boolean);
 return node.props?.["aria-label"]===label?node:find(node.props?.children,label)
}
const select=()=>find(tree,"자산 자동 저장 간격").props;
const active=()=>[...timers.values()].filter(x=>x.fn.toString().includes("fo()"));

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
 const patched=source.replace('function ih(){','function ih(){let A=globalThis.hooks;').replace('let Vv=async()=>','globalThis.ui={Tt,t,Qh,Md,js,c,Zs,Wh,l};let Vv=async()=>').split('yv();var Sv=')[0]+'yv();globalThis.app={ih,Hp,parts115};})();';
 globalThis.hooks=hooks;
 new Function(patched)();
 globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
 function render(){if(closed)return;scheduled=false;index=0;tree=app.ih();for(const fn of effects.splice(0))fn()}
 return {render,close(){closed=true;for(const s of slots)s?.cleanup?.();delete globalThis.document}};
}

// Reuse the storage/bridge fixture in interval-tests.mjs. Only synthetic read requests are permitted.
const events=[];
globalThis.OnefolioRecorder={market(){},configure(period,ask){
  events.push([period,ask]);window.__recordStatus141?.(period?'running':'off')
}};
const toggle=()=>find(tree,'백그라운드 자산 기록').props;
const start=async()=>{
 const first=create();
 const accts=['01','08'].map((productCode,i)=>({id:crypto.randomUUID(),name:'Test '+i,environment:'real',broker:'kis',accountNumber:'0000000'+i,productCode,appKey:'example-key-'+i,appSecret:'example-secret-'+i}));
 const vault=await app.Hp(accts,'sample-password');
 saved=JSON.stringify({vault,accounts:accts.map(({id,name,environment,broker})=>({id,name,environment,broker,maskedAccount:'000***00'})),alerts:[],snapshots:[],watchlist:[],preferences:{assetMinutes:1}});
 first.render();await delay(50);
 ui.Md('sample-password');await delay(5);await ui.Qh();
 await waitFor(()=>JSON.parse(saved).snapshots.length===1);
 ui.Tt("settings");await delay(50);return first
};
async function waitFor(fn){
 for(let i=0;i<180;i++){if(fn())return;await delay(80)}
 assert.fail('timed out waiting for '+fn.toString())
}
const first=await start();
assert.equal(toggle()['aria-checked'],false);assert(events.every(([n])=>n===0));
assert.equal(active().length,1);
toggle().onClick();await waitFor(()=>JSON.parse(saved).preferences.backgroundAssets);
assert.equal(toggle()['aria-checked'],true);
assert.deepEqual(events.at(-1),[1,true]);assert.equal(active().length,0);
const now=Date.now;Date.now=()=>now()+60000;
document.hidden=true;const before=requests.length;window.__recordTick141();window.__recordTick141();
await waitFor(()=>JSON.parse(saved).snapshots.length===2);
assert(requests.length>before);
assert(requests.every(path=>!/\/order(?:$|[-/])/.test(path)), 'read only');
assert.equal(JSON.parse(saved).snapshots[1].accounts.length,2);
document.hidden=false;select().onChange({target:{value:"10"}});await delay(150);
assert.deepEqual(events.at(-1),[10,false]);
window.__recordStatus141("timeout");await delay(30);assert.equal(active().length,1);
window.__recordStatus141("running");await delay(30);assert.equal(active().length,0);
// Disable while a pending native read still owns the old session.
document.hidden=true;
Date.now=()=>now()+1200000;
const pending=window.__recordTick141();
assert(pending instanceof Promise);
toggle().onClick();await delay(80);assert.deepEqual(events.at(-1),[0,false]);
await pending;
await delay(60);
assert.equal(JSON.parse(saved).snapshots.length,2);
document.hidden=true;const paused=requests.length;window.__recordTick141();active()[0].fn();await delay(150);
assert.equal(requests.length,paused);document.hidden=false;
toggle().onClick();await waitFor(()=>JSON.parse(saved).preferences.backgroundAssets);
assert.deepEqual(events.at(-1),[10,true]);first.close();
assert.equal(typeof window.__recordTick141,'undefined');assert.deepEqual(events.at(-1),[0,false]);
const next=create();next.render();await waitFor(()=>events.at(-1)?.[0]===10);
assert.deepEqual(events.at(-1),[10,false]);assert.equal(active().length,0);
ui.Tt('settings');await delay(50);assert.equal(toggle()['aria-checked'],true);
const normal=ui.t.snapshots;
ui.l(old=>({...old,snapshots:Array(2000).fill(normal[0])}));await delay(50);
assert.deepEqual(events.at(-1),[0,false]);
ui.l(old=>({...old,snapshots:normal}));await delay(60);
assert.deepEqual(events.at(-1),[10,false]);
ui.Wh();await delay(75);assert.deepEqual(events.at(-1),[0,false]);
document.hidden=true;const locked=requests.length;window.__recordTick141();await delay(120);assert.equal(requests.length,locked);
next.close();console.log('PASS background opt-in, hidden recording, duplicate ticks, capacity, permission prompt, restart, timeout, disable and lock');process.exit(0);
