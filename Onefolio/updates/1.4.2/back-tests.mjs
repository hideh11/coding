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
 const body=path.includes('tokenP')?{access_token:'mock-bearer-'+requests.length,expires_in:86400}:{rt_cd:'0',output1:[],output2:[{tot_evlu_amt:'10000'}],output:path.includes('inquire-unpd')?[]:{fm_opt_icld_asst_evlu_amt:'22000'},output3:{tot_asst_amt:'10000'}};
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
 const patched=source.replace('function ih(){','function ih(){let A=globalThis.hooks;').replace('let Vv=async()=>','globalThis.ui={Qh,Md,js,c,Zs,t,e,Ev,Tt,Dr,idx114,f,Bh,Wu,Nu,kv,In,Ma,kr,wr,Fs,pe,ja,no,Cv,Gs,bv,Xs,setIdx114,subview115};let Vv=async()=>').split('yv();var Sv=')[0]+'yv();globalThis.app={ih,Hp};})();';
 globalThis.hooks=hooks;
 new Function(patched.replace("async function Eu(e){","async function Eu(e){return {symbol:e.symbol,changePercent:1,price:222,delayed:true};"))();
 globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
 function render(){if(closed)return;scheduled=false;index=0;globalThis.tree=app.ih();for(const fn of effects.splice(0))fn()}
 return {render,close(){closed=true;for(const s of slots)s?.cleanup?.();delete globalThis.document}};
}
const listeners=new Set();
globalThis.addEventListener=(type,fn)=>{if(type==='popstate')listeners.add(fn)};
globalThis.removeEventListener=(type,fn)=>{if(type==='popstate')listeners.delete(fn)};
let exits=0,pushes=0;
globalThis.history={
 state:null,scrollRestoration:"auto",
 pushState(val){assert(!this.state);assert.deepEqual(val,{onefolioChild115:true});pushes++;this.state=val},
 back(){assert(this.state);this.state=null;queueMicrotask(()=>listeners.forEach(fn=>fn()))}
};
const press=()=>history.state?history.back():exits++;
const idle=()=>delay(5);
const run=create();
run.render();await idle();
assert.equal(ui.e,'dashboard');
assert.equal(history.state,null);
assert.equal(listeners.size,1);
for(const page of ['markets138','assets','watch','derivatives','stock-options','orders','trading','settings']){
 ui.Tt(page);await idle();assert.equal(ui.e,page);
 assert(history.state);assert.equal(pushes,1);
}
const stamp=ui.no.current;
ui.Ma(true);ui.wr(true);ui.In(true);await idle();
press();await idle();
assert.equal(ui.e,'dashboard');assert.equal(ui.subview115,false);
assert.equal(history.state,null);assert.equal(exits,0);
assert(ui.no.current>stamp);
for(const open of [ui.Ma,ui.wr,ui.In,ui.Gs,ui.Xs,()=>ui.setIdx114({symbol:"SPX"})]){
 open(true);await idle();assert(history.state);
 press();await idle();assert(!ui.subview115);assert(!history.state);
}
ui.Tt('trading');await idle();
ui.ja({draft:{instrument:ui.Nu[0],price:100,quantity:1,side:"buy",accountId:"example"},intentId:"example"});
await idle();assert(ui.pe);const latest=ui.no.current;
press();await idle();assert.equal(ui.pe,null);assert(ui.no.current>latest);
assert.equal(ui.e,'dashboard');assert.equal(history.state,null);
ui.Tt('settings');await idle();
ui.Tt('dashboard');await idle();assert.equal(history.state,null);
ui.Dr(ui.Nu[0]);await idle();assert(history.state);
press();press();await idle();
assert.equal(ui.e,'dashboard');assert.equal(exits,1);
assert(!requests.some(p=>p.includes("order")));
run.close();assert.equal(listeners.size,0);
console.log("PASS child views, nested screens, modal cleanup, no order, root exit, rapid back");
process.exit(0);
