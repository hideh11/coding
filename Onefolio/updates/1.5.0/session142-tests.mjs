import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
// Ticking wall clock for the broker's local API rate limit, with explicit jumps between sessions.
const RealDate142=Date;
let delta142=0;
function move(stamp){delta142=RealDate142.parse(stamp)-RealDate142.now()}
move('2026-12-25T16:00:00Z');
globalThis.Date=class extends RealDate142{
 static now(){return RealDate142.now()+delta142}
 constructor(...args){super(...(args.length?args:[Date.now()]))}
};
const source=readFileSync(process.argv[2],'utf8');
const keys=new Map, disk=new Map, requests=[];
let saved=null,tree,block=false,release=null,valuation=22000;
const timers=new Map();
globalThis.setInterval=(fn,ms)=>{const key=Symbol();timers.set(key,{fn,ms});return key};
globalThis.clearInterval=key=>timers.delete(key);
function find(node,label){
 if(!node||typeof node!=="object")return;
 if(Array.isArray(node))return node.map(x=>find(x,label)).find(Boolean);
 return node.props?.["aria-label"]===label?node:find(node.props?.children,label)
}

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
 const body=path.includes('tokenP')?{access_token:'mock-bearer-'+requests.length,expires_in:86400}:{rt_cd:'0',output1:[],output2:[{tot_evlu_amt:'10000',evlu_amt_smtl_amt:'4000'}],output:path.includes('inquire-unpd')?[]:{fm_opt_icld_asst_evlu_amt:String(valuation),fm_dnca_rmnd:'18000'},output3:{tot_asst_amt:'10000'}};
 data={status:200,headers:{},bodyBase64:btoa(JSON.stringify(body))};
 }
 const send=()=>window.__onefolioNativeResult(id,{ok:true,data});
 if(block&&x.action==='http'&&new URL(x.url).pathname.endsWith('/inquire-deposit')){
   block=false;
   release=send;
   return
 }
 queueMicrotask(send);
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
 const patched=source.replace('function ih(){','function ih(){let A=globalThis.hooks;').replace('let Vv=async()=>','globalThis.ui={Tt,t,Qh,Md,js,c,U,fo,Mn};let Vv=async()=>').split('yv();var Sv=')[0]+'yv();globalThis.app={ih,Hp,parts115};})();';
 globalThis.hooks=hooks;
 new Function(patched)();
 globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
 function render(){if(closed)return;scheduled=false;index=0;tree=app.ih();for(const fn of effects.splice(0))fn()}
 return {render,close(){closed=true;for(const s of slots)s?.cleanup?.();delete globalThis.document}};
}

const events=[],windows=[];
globalThis.OnefolioRecorder={
 market(end,next){windows.push([end,next])},
 configure(minutes,ask){
   events.push([minutes,ask]);
   queueMicrotask(()=>window.__recordStatus141?.(minutes?'running':'off'))
 }
};
const toggle=()=>find(tree,'백그라운드 자산 기록').props;
const diskState=()=>JSON.parse(saved);
const balanceCount=()=>requests.filter(path=>path.endsWith('/inquire-deposit')).length;
async function waitFor(fn){
 for(let i=0;i<190;i++){
  if(fn())return;
  await delay(80);
 }
 assert.fail('Timed out: '+fn.toString()+' (latest configuration '+JSON.stringify([events.at(-1),windows.at(-1)])+')')
}
function closed(until){
 assert.deepEqual(events.at(-1),[0,false]);
 assert.deepEqual(windows.at(-1),[0,Date.parse(until)]);
 assert.equal(diskState().preferences.backgroundAssets,true);
 assert.equal(diskState().preferences.assetMinutes,3);
}
async function idle(){
 const before=balanceCount();
 document.hidden=false;
 for(const timer of active())timer.fn();
 document.hidden=true;
 await window.__recordTick141?.();
 await delay(160);
 assert.equal(balanceCount(),before,'No periodic balance request while closed');
}
const run=create();
const accts=['01','08'].map((productCode,i)=>({id:crypto.randomUUID(),name:'Test '+i,environment:'real',broker:'kis',accountNumber:'0000000'+i,productCode,appKey:'example-key-'+i,appSecret:'example-secret-'+i}));
const vault=await app.Hp(accts,'sample-password');
saved=JSON.stringify({vault,accounts:accts.map(({id,name,environment,broker})=>({id,name,environment,broker,maskedAccount:'000***00'})),alerts:[],snapshots:[],watchlist:[],preferences:{assetMinutes:3,backgroundAssets:true}});
run.render();await waitFor(()=>ui.js);
ui.Md('sample-password');await delay(10);await ui.Qh();
await waitFor(()=>ui.Mn.length===2&&!ui.U);
assert(events.every(([minutes])=>minutes===0),'No service startup on Christmas');
closed('2026-12-27T23:00:00Z');
assert.equal(diskState().snapshots.length,0);
await idle();

// Explicit UI balance refresh continues to display fresh data while the market is closed.
document.hidden=false;
const before=balanceCount();
valuation=23000;
const refresh=find(tree,'잔고 및 시세 새로고침');
assert(refresh,'Expected balance refresh button');
await refresh.props.onClick();
await waitFor(()=>balanceCount()>before&&!ui.U&&ui.Mn.some(row=>row.totalKRW===valuation));
assert.equal(diskState().snapshots.length,0);
assert.equal(ui.t.snapshots.length,0);
ui.Tt('settings');await delay(30);
assert.equal(toggle()['aria-checked'],true);
assert.equal(typeof window.__marketChanged142,'function');

// Reopening keeps the configured interval and does not request permission again.
move('2026-12-27T23:00:00Z');
window.__marketChanged142();
await waitFor(()=>events.at(-1)?.[0]===3);
assert.deepEqual(events.at(-1),[3,false]);
assert.equal(windows.at(-1)[0],Date.parse('2026-12-28T22:00:00Z'));
document.hidden=true;
await window.__recordTick141();
await waitFor(()=>diskState().snapshots.length===1&&!ui.U);
assert.equal(diskState().snapshots[0].totalKRW,33000);

// Hold one response across the next maintenance break. Even if all Android
// timers run late, the completion-time guard must suppress the write.
move('2026-12-28T21:59:10Z');
valuation=25000;
block=true;
const late=window.__recordTick141();
await waitFor(()=>release!==null);
move('2026-12-28T22:00:00Z');
release();
await late;
await waitFor(()=>!ui.U);
await delay(60);
assert.equal(ui.t.snapshots.length,1);
assert.equal(diskState().snapshots.length,1);
window.__marketChanged142();
await waitFor(()=>windows.at(-1)?.[0]===0);
closed('2026-12-28T23:00:00Z');
await idle();

// A manual opt-out during a closure must cancel any scheduled restart.
document.hidden=false;
toggle().onClick();
await waitFor(()=>!diskState().preferences.backgroundAssets);
assert.deepEqual(windows.at(-1),[0,0]);
move('2026-12-28T23:00:00Z');
window.__marketChanged142?.();
await delay(100);
assert.deepEqual(events.at(-1),[0,false]);
assert.equal(toggle()['aria-checked'],false);
assert(!requests.some(path=>path.includes('/order')));
run.close();
console.log('PASS closed Christmas cold start, manual refresh, automatic restart, late response suppression, maintenance and opt-out');
process.exit(0);
