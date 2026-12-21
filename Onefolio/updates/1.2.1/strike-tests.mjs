// Run on the patched APK's assets/www/app.js. No broker traffic.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync(process.argv[2]||'app.js','utf8');
const start=source.indexOf('function QL({onSelect:'),end=source.indexOf('var o=pa(_l()',start);
assert(start>=0&&end>start);
let cleared=0,state=[],cursor=0,pending=[],nodes=[],calls=[],selected;
const Me={
 useState(x){const idx=cursor++;if(!(idx in state))state[idx]=x;return [state[idx],v=>state[idx]=typeof v==='function'?v(state[idx]):v]},
 useMemo:f=>f(),
 useEffect(f,deps){const idx=cursor++;if(JSON.stringify(deps)!==state[idx]){state[idx]=JSON.stringify(deps);pending.push(f)}}
};
function element(tag,props){return {tag,...props}}
const N={jsx:element,jsxs:element,Fragment:'f'};
const prices=[0.125,...Array.from({length:22},(_,i)=>4900+i*10)];
async function ZL(req){
 if(req.action==="products")return {products:[{kind:"option-us",symbol:"GC",name:"Gold",exchange:"CME",expiries:["2027-06","2027-09"]}]};
 calls.push(req);
 const items=prices.filter(v=>req.strike===undefined||req.strike===v).map(strike=>({underlying:"GC",kind:req.kind,optionType:req.optionType||"call",expiry:req.expiry||"2027-06",strike,symbol:"OGCM27 C"+strike}));
 if(req.strike===5000)items.unshift({...items[0],expiry:"2026-09",symbol:"OTHER"});
 return {...req,total:items.length,strikes:prices,items};
}
const QL=new Function('Me','N','ZL','Cn','yl','ut','Pt','xl','YL','one114Title','one114Meta','setTimeout',source.slice(source.indexOf('const names116='),source.indexOf('function one114Title('))+';return '+source.slice(start,end))(Me,N,ZL,x=>x.symbol,'i','i','i','i',String,x=>x.symbol,x=>String(x.strike),f=>{f();return 0});
function walk(x){if(Array.isArray(x))x.forEach(walk);else if(x&&typeof x==='object'){nodes.push(x);walk(x.children)}}
async function render(){
 for(let i=0;i<4;i++){
 cursor=0;nodes=[];
 walk(QL({kind:'option-us',onSelect:x=>selected=x,onFilterChange:()=>cleared++}));
 pending.splice(0).forEach(f=>f());
 await new Promise(ok=>setImmediate(ok));
 }
}
const css=cls=>nodes.filter(n=>n.className?.split(' ').includes(cls));
async function click(el){assert(el&&!el.disabled);el.onClick();await render()}
const label=name=>nodes.find(x=>x["aria-label"]===name);
const entry=()=>label("상장 행사가 직접 입력");
const type=async value=>{entry().onChange({target:{value}});await render()};
await render();await click(css("overseas-product")[0]);
assert.equal(css("overseas-contract").length,5);
label("실제 상장 만기 선택").onChange({target:{value:"2027-06"}});await render();
label("옵션 콜 풋 선택").onChange({target:{value:"call"}});await render();
assert(!entry().disabled);
await click(css("entry117")[0].children[2]);
assert.equal(css("price117").length,10);
assert(css("nav117")[0].children[0].disabled);
await click(css("nav117")[0].children[2]);assert.equal(css("price117").length,10);
await click(css("nav117")[0].children[2]);assert.equal(css("price117").length,3);assert(css("nav117")[0].children[2].disabled);
await click(css("price117")[2]);assert.equal(calls.at(-1).strike,5110);assert.equal(css("price117").length,0);
const n=calls.length;
for(const raw of ["1e3","-0.125","0","4,9900","1.2.3", "5,001","2.30.9","4900."]){
 await type(raw);assert(entry()["aria-invalid"]);assert.equal(css("overseas-contract").length,0);assert.equal(calls.length,n)
}
await type(".125");assert.equal(calls.at(-1).strike,.125);
await type("5,000");assert.equal(calls.at(-1).strike,5000);
assert.equal(calls.at(-1).expiry,"2027-06");assert.equal(calls.at(-1).optionType,"call");
assert.equal(css("overseas-contract").length,1);
await click(css("overseas-contract")[0].children.at(-1));assert.equal(selected.symbol,"OGCM27 C5000");
const prev=cleared;
label("실제 상장 만기 선택").onChange({target:{value:"2027-09"}});await render();
assert(cleared>prev);assert.equal(entry().value,"");assert.equal(calls.at(-1).strike,undefined);
assert.equal(calls.at(-1).expiry,"2027-09");
console.log("PASS direct strike, decimal, malformed and unlisted input, 10/10/3 pages, changed expiry, stale contracts and filter notification");
