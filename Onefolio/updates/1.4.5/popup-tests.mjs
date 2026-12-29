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
 const patched=source.replace('function ih(){','function ih(){let A=globalThis.hooks;').replace('let Vv=async()=>','globalThis.ui={oa,kr,It,yt,Gt,Qh,Md,js,c,Zs,t,e,Ev,Tt,Dr,idx114,f,Bh,Wu,Nu};let Vv=async()=>').split('yv();var Sv=')[0]+'yv();globalThis.app={ih,Hp,ad,popupStock116};})();';
 globalThis.hooks=hooks;
 new Function(patched.replace("return rd(query,Oa);","return window.mockStocks(query);").replace("()=>futures116(query)","()=>window.mockContracts(query)").replace("async function Eu(e){","async function Eu(e){return {symbol:e.symbol,changePercent:1,price:222,delayed:true};"))();
 globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
 function render(){if(closed)return;scheduled=false;index=0;globalThis.tree=app.ih();for(const fn of effects.splice(0))fn()}
 return {render,close(){closed=true;for(const s of slots)s?.cleanup?.();delete globalThis.document}};
}
function walk(node,p){
 if(!node||typeof node!=="object")return [];
 if(Array.isArray(node))return node.flatMap(x=>walk(x,p));
 return [...(p(node)?[node]:[]),...walk(node.props?.children,p)]
}
const byClass=name=>walk(tree,x=>x.props?.className===name);
const byLabel=name=>walk(tree,x=>x.props?.["aria-label"]===name);
const gold={symbol:"GCZ29",kind:"future-us",name:"Gold",currency:"USD",underlying:"GC",exchange:"COMEX",expiry:"2029-12",verified:true};
const apple={symbol:"AAPL",kind:"stock-us",name:"애플",currency:"USD",exchange:"NASD",verified:true};
let release;
globalThis.mockStocks=async q=>{
 if(q==="미응답")return new Promise(resolve=>release=resolve);
 if(q==="오류"||q==="금 선물")throw Error("failed");
 return q==="Apple"?[apple]:[]
};
globalThis.mockContracts=async q=>{
 if(q==="오류") throw Error("failed");
 return ["금 선물","GC"].includes(q)?[gold]:[]
};
const run=create();run.render();await delay(30);
const row=app.ad("nasmst.cod",new TextEncoder().encode("\t\t\t\tAAPL\t\tTest\tAPPLE INC\t2\tUSD"));
assert.equal(row.name,"Test");
assert(app.popupStock116(row,"apple inc"));assert(app.popupStock116(row,"aapL"));
assert(!JSON.stringify(row).includes("APPLE INC"));
byLabel("종목 검색").find(v=>v.type==="input").props.onFocus();await delay(10);
const input=()=>byLabel("종목명 또는 티커")[0];
assert(input().props.autoFocus);assert(byClass("search-result").length>0);
assert.equal(byClass("search-title")[0].props.children[0].props.children,"종목 검색");
async function search(query,ms=340){
 input().props.onChange({target:{value:query}});await delay(ms);
 assert.equal(input().props.value,query);
 assert.equal(byLabel("종목 검색").find(v=>v.type==="input").props.value,query)
}
await search("삼성 전자",15);assert.equal(ui.oa[0].symbol,"005930");
await search("Apple");assert.equal(ui.oa[0].symbol,"AAPL");
await search("오류");assert(ui.yt);assert.equal(ui.oa.length,0);
await search("미응답");assert(ui.Gt);
await search("금 선물");assert(ui.yt.includes("주식"));assert.equal(ui.oa[0],gold);
release([apple]);await delay(30);assert.deepEqual(ui.oa,[gold]);
await search("GC");assert.equal(ui.yt,"");
byClass("search-result")[0].props.onClick();await delay(35);
assert.equal(ui.kr,false);assert.equal(ui.e,"derivatives");assert.equal(ui.f,gold);assert.equal(ui.It,"");
assert(!requests.some(p=>p.includes("order")));
run.close();console.log("PASS editable lookup, Korean, English, tickers, stale responses, partial failure and contract navigation");
process.exit(0);
