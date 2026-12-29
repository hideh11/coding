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
 const body=new URL(x.url).searchParams.get("CANO")==="00000003"?{rt_cd:"1",msg_cd:"OPSQ2000",msg1:"rejected"}:path.includes('tokenP')?{access_token:'mock-bearer-'+requests.length,expires_in:86400}:{rt_cd:'0',output1:[],output2:[{tot_evlu_amt:'10000'}],output:{tot_evlu_amt:'10000'}};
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
 const patched=source.replace('function ih(){','function ih(){let A=globalThis.hooks;').replace('let Vv=async()=>','globalThis.ui={Qh,Md,js,c,Zs,C,to,jd,Hv,fo,xa,zv,m,p,Z};let Vv=async()=>').split('yv();var Sv=')[0]+'yv();globalThis.app={ih,Hp,onefolioSeal,od,Bu,onefolioForgetAccount,onefolioRead};})();';
 globalThis.hooks=hooks;
 new Function(patched)();
 globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
 function render(){if(closed)return;scheduled=false;index=0;app.ih();for(const fn of effects.splice(0))fn()}
 return {render,close(){closed=true;for(const s of slots)s?.cleanup?.();delete globalThis.document}};
}
globalThis.confirm=()=>true;
const run=create();
const accts=['01','08','01'].map((productCode,i)=>({id:crypto.randomUUID(),name:'Test '+i,environment:'real',broker:'kis',accountNumber:'0000000'+(i+1),productCode,appKey:'example-key-'+(i===2?'other':'shared'),appSecret:'example-secret-'+(i===2?'other':'shared')}));
const vault=await app.onefolioSeal(accts);
saved=JSON.stringify({vault,accounts:accts.map(({id,name,environment,broker})=>({id,name,environment,broker,maskedAccount:'000***00'})),alerts:[],snapshots:[],watchlist:[]});
const until=async (condition,name)=>{
 for(let i=0;i<300;i++){if(condition())return;await delay(50)}
 throw Error('timeout '+name+' '+JSON.stringify([ui.Zs,ui.to,ui.C.length,requests]));
};
const tokens=()=>requests.filter(p=>p.includes('tokenP')).length;
run.render();
await until(()=>ui.c.length===3,'restore');
await ui.fo();
await delay(25);
assert(ui.to[accts[2].id]);
assert.equal(tokens(),2);
console.log('balances',ui.C.map(x=>x.accountId),ui.to);
assert(ui.C.some(row=>row.accountId===accts[1].id));
const remove=async acct=>{
 ui.jd(acct.id);await delay(20);
 assert.equal(ui.Z.id,acct.id);
 await ui.Hv();await delay(20);
 assert(!ui.Zs);
 assert(!ui.c.find(x=>x.id===acct.id));
};
ui.p(accts[1].id);
await delay(25);
await remove(accts[0]);
assert.equal(ui.m,accts[1].id);
await ui.fo();await delay(25);
assert(ui.C.some(row=>row.accountId===accts[1].id));
assert(ui.to[accts[2].id]);
assert.equal(tokens(),2);
assert.equal(disk.size,2);
await remove(accts[2]);
await ui.fo();await delay(25);
assert.equal(ui.C.length,1);
assert.equal(ui.C[0].accountId,accts[1].id);
assert.equal(tokens(),2);
assert.equal(disk.size,1);
assert.deepEqual(await app.onefolioRead(JSON.parse(saved).vault),[accts[1]]);
assert(!/example-secret|example-key|mock-bearer/.test(saved+JSON.stringify([...disk])));
run.close();
const fresh=create();fresh.render();
await until(()=>ui.C.length===1,'remaining balance after restart');
assert.equal(tokens(),2);
assert(!requests.some(p=>p.includes('order')));
console.log('PASS unrelated balance rejection, shared token delete, independent token purge, remaining account reload w/o token reissue');
fresh.close();
const makeSession=async revoke=>{
 const account={...accts[0],appKey:crypto.randomUUID()};
 let release,calls=0;
 const mint=()=>new Promise(resolve=>{calls++;release=()=>resolve({accessToken:'mock'+calls,expiresAt:Date.now()+3600000})});
 const a=app.od({credentials:account},mint);
 await until(()=>!!release,'pending authentication');
 app.Bu(true);
 await app.onefolioForgetAccount(account,revoke?[]:[{...account,id:crypto.randomUUID()}]);
 let b;
 if(!revoke)b=app.od({credentials:account},mint);
 const failed=assert.rejects(a);
 release();
 await failed;
 if(!revoke)assert.equal((await b).accessToken,'mock1');
 assert.equal(calls,1);
};
await makeSession(false);const size=disk.size;
await makeSession(true);assert.equal(disk.size,size);
console.log('PASS pending issuance protected, stale caller refused, deleted credential cannot repopulate storage');
process.exit(0);
