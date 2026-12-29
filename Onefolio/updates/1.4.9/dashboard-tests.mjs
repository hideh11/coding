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
 const patched=source.replace('function ih(){','function ih(){let A=globalThis.hooks;').replace('let Vv=async()=>','globalThis.ui={k,Mn,mi,Qh,Md,js,c,Zs,t,e,Ev,Tt,Dr,idx114,f,Bh,Wu,Nu};let Vv=async()=>').split('yv();var Sv=')[0]+'yv();globalThis.app={ih,Hp};})();';
 globalThis.hooks=hooks;
 new Function(patched.replace("async function Eu(e){","async function Eu(e){return {symbol:e.symbol,changePercent:1,price:222,delayed:true};"))();
 globalThis.document={hidden:false,addEventListener(){},removeEventListener(){}};
 function render(){if(closed)return;scheduled=false;index=0;globalThis.tree=app.ih();for(const fn of effects.splice(0))fn()}
 return {render,close(){closed=true;for(const s of slots)s?.cleanup?.();delete globalThis.document}};
}
function walk(node,p){
 if(!node||typeof node!=="object")return [];
 if(Array.isArray(node))return node.flatMap(x=>walk(x,p));
 return [...(p(node)?[node]:[]),...walk(node.props?.children,p)]
}
function visible136(node){
 if(Array.isArray(node))return node.map(visible136).join(" ");
 return typeof node==="string"?node:node?.props?visible136(node.props.children):""
}
const byClass=name=>walk(tree,x=>x.props?.className===name);
const byLabel=name=>walk(tree,x=>x.props?.["aria-label"]===name);
const run=create();run.render();await delay(100);
const order121=["overview-grid","panel indices114","panel futures148","panel commodities147","panel watch114"];
function check121(){
 assert.equal(byClass("panel holdings-panel").length,0);
 assert.doesNotMatch(visible136(tree),/현재\s*보유\s*종목/);
 const metalsAndOil=byClass("panel commodities147")[0];
 assert.deepEqual(walk(metalsAndOil,n=>n.props?.className==="ticker114").map(n=>visible136(n.props.children[0]).trim()),["금 선물","WTI 원유 선물"]);
 assert.deepEqual(walk(tree,node=>order121.includes(node.props?.className)).map(node=>node.props.className),order121);
}
check121();
assert.equal(ui.t.watchlist.length,0);
ui.Wu([{symbol:"SPX",name:"S&P 500",changePercent:1,price:123,delayed:true}]);await delay(10);
byClass("ticker114")[0].props.onClick();await delay(10);
check121();assert.equal(ui.idx114.symbol,"SPX");
assert.equal(walk(tree,x=>x.type?.name==="index114").length,1);
const item=ui.Nu[0];ui.Ev(item);await delay(30);
assert.equal(ui.Bh[item.symbol].price,222);
byLabel("관심종목")[0].props.onClick();await delay(20);
assert.equal(ui.e,"watch");assert.equal(byClass("panel indices114").length,0);assert.equal(byClass("panel watch114").length,1);assert.equal(byClass("ticker114").length,1);
byClass("ticker114")[0].props.onClick();await delay(30);
assert.equal(ui.e,"trading");assert.equal(ui.f.symbol,item.symbol);assert.equal(byClass("panel holdings-panel").length,1);
assert.equal(byClass("panel chart-panel").length,1);
ui.Tt("watch");await delay(20);
byClass("remove114")[0].props.onClick();await delay(800);
assert.equal(ui.t.watchlist.length,0);assert.equal(JSON.parse(saved).watchlist.length,0);
ui.Dr(item);await delay(10);
ui.Tt("trading");await delay(10);assert.equal(ui.f.symbol,"SPY");
const opt={kind:"option-us",optionType:"call",optionUnderlyingType:"future",symbol:"OGCM27 C5000",currency:"USD",underlying:"GC",expiry:"2027-06",exchange:"CME",strike:5000};
ui.Ev(opt);await delay(10);
ui.Tt("trading");await delay(10);assert.equal(ui.f.symbol,"SPY");
ui.Ev(ui.Nu[2]);await delay(10);ui.Ev(item);await delay(10);
ui.Tt("trading");await delay(10);assert.equal(ui.f.symbol,ui.Nu[2].symbol);
ui.Dr(opt);await delay(15);
assert.equal(ui.e,"derivatives");
assert.equal(byClass("panel chart-panel").length,1);
const picker=walk(tree,n=>n.type?.name==="QL")[0];
picker.props.onFilterChange();await delay(10);
assert.equal(byClass("panel chart-panel").length,0);
assert.equal(byClass("trading-order")[0].props.children.props.className,"panel");
ui.Tt("trading");await delay(10);assert.equal(ui.f.symbol,ui.Nu[2].symbol);
assert(!requests.some(p=>p.includes('order')));
console.log("PASS dashboard, index, watch price, chart navigation and persistent removal");
ui.Tt("assets");await delay(10);
ui.k([{accountId:"example",method118:"value",currency:"KRW",usdKrw118:1300,brokerOptions118:1300000,totalKRW:1310000,cashKRW:10000,allocationType:"derivative",holdings:[{instrument:opt,symbol:opt.symbol,kind:"option-us",side:"long",averagePrice:10,last:12,bid:9,ask:15,multiplier:50,quantity:2,currency:"USD"}]}]);
await delay(20);
assert.equal(ui.Mn[0].totalKRW,1570000);
assert.match(byClass("fx118")[0].props.children,/1,300/);
assert.equal(byClass("gain118")[0].props.children[1].props.children," (+20.00%)");
let stopped=false;
const amount=byLabel("평가금액 원화로 전환")[0];
assert.equal(amount.props.children[0],"1,200.00");
amount.props.onClick({stopPropagation:()=>stopped=true});await delay(10);
assert(stopped);assert.equal(ui.e,"assets");
assert.equal(byLabel("평가금액 달러로 전환")[0].props.children[0],"1,560,000");
assert.equal(byClass("gain118")[0].props.children[0],"+260,000");
byClass("amount118")[0].props.onClick();await delay(10);
assert.match(byClass("amount118")[0].props.children[1].props.children,/USD/);
console.log("PASS conversion, selected valuation and profit with return");
ui.k([{accountId:"demo",asOf:new Date().toISOString(),partial:true,stockValueKRW:26000,holdings:[{symbol:"TEST",name:"TEST",kind:"stock-us",currency:"USD",quantity:2,marketValue:20,price:10}]}]);await delay(25);
for(const page of ["assets","dashboard"]){
 ui.Tt(page);await delay(25);
 assert.equal(byClass("holdings125").length,0);
 assert.equal(byClass("panel holdings-panel").length,page==="assets"?1:0);
 assert.equal(byClass("panel commodities147").length,page==="dashboard"?1:0);
 assert.doesNotMatch(visible136(tree),/현재\s*보유\s*주식/);
 assert.equal(byClass("portfolio-number").length,1);
 assert.equal(byClass("hero-chart").length,1);
 assert.equal(ui.Mn[0].holdings[0].symbol,"TEST");
 assert.equal(ui.Mn[0].holdings[0].quantity,2);
}
console.log("PASS partial holdings retained without a separate stock total box");
const two=["a","b"].map(id=>({id,broker:"kis",environment:"real",name:id,maskedAccount:"demo"}));
ui.c.push(...two);ui.t.accounts.push(...two);
const asOf=new Date().toISOString();
const mockResponse=()=>ui.k([{accountId:"a",asOf,currency:"KRW",allocationType:"equity",partial:true,totalKRW:null,cashKRW:200000,holdings:[{symbol:"ABC",name:"ABC",kind:"stock-us",currency:"USD",quantity:2,marketValue:36,price:18,last129:20}]},
{accountId:"b",asOf,currency:"KRW",allocationType:"derivative",usdKrw118:1200,totalKRW:150000,cashKRW:20000,holdings:[]}]);
mockResponse();
await delay(20);
assert.equal(ui.mi,198000);
for(const page of ["dashboard","assets"]){
 ui.Tt(page);await delay(15);
 mockResponse();await delay(20);assert.equal(ui.mi,198000);
 assert.doesNotMatch(visible136(tree),/추정|주기 미확인|현재\s*보유\s*주식/);
 assert.match(visible136(byClass("portfolio-label")[0]),/평가금액/);
 assert.doesNotMatch(visible136(tree),/현금 제외/);
 if(page==="assets")assert.equal(byClass("notice").length,0);
 assert.equal(byClass("holdings125").length,0);assert.equal(byClass("portfolio-number").length,1);
 if(page==="dashboard"){
   const header=byClass("portfolio-change")[0];
   assert.equal(walk(header,n=>n.props?.className==="secondary").length,0);
   assert.match(byClass("fx118")[0].props.children,/1,200.00원/);
   assert(!source.includes("주식 합산 · 미확인 현금 제외"));
 }
 const series=walk(tree,x=>x.type?.name==="oh")[0].props.snapshots;
 assert.equal(series.at(-1).totalKRW,198000);
 assert.equal(series.at(-1).accounts.find(a=>a.id==="a").parts.stocks,48000);
 const flat=series.at(-1).accounts.find(a=>a.id==="b").parts;assert.equal(flat.derivatives,0);assert.equal(flat.cash,null);assert.equal(series.at(-1).accounts[0].parts.cash,null);
}
console.log("PASS combined dashboard and asset chart with partial stock balance");
run.close();process.exit(0);
