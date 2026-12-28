import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const src=readFileSync(process.argv[2]||"app.js","utf8");
const segment=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const data=[], es={kind:"option-us",underlying:"ES",exchange:"CME",expiry:"2026-12",optionType:"call"};
for(const [root,k] of [["4EB",7400],["4EC",100],["ESM",100],["ESM",1400],["ESM",1600],["OTHER",8500]])
 data.push({...es,symbol:root+"Z26 C"+k,strike:k});
const {one114Meta,stockCycle118,cycle118,hL}=new Function("data",
 segment("function one114Class(","function one114Groups(")+segment("async function hL(","var Dk=")+
 'const ws=new Map,jp=new Map,Ye=(x,n)=>n===132?x.exchange:x.underlying,Zp=60000,cL="",dL="",Tk=(a,b)=>a.strike-b.strike,$c=async()=>({stream:data,at:Date.now()}),ed=x=>x,ad=(k,x)=>x;return {one114Meta,stockCycle118,cycle118,hL};')(data);
assert.match(one114Meta({instrument:data[0]},undefined,true),/26-12-22 \(화\), 7400 · Weekly/);
assert.match(one114Meta(data[2],undefined,true),/26-12, 100 · Monthly/);
assert.match(one114Meta(data[5],undefined,true),/26-12, 8500$/);
assert.match(one114Meta({...data[5],name:"Quarterly"},undefined,true),/8500 · 분기물$/);
assert(!src.includes("주기 미확인")&&!src.includes("기타 · 미확인"));
const oil=one114Meta({...es,symbol:"OCLJ27C100.0",underlying:"CL",expiry:"2027-04",strike:100},undefined,true);
assert.match(oil,/WTI C, 27-04, 100$/);
assert.equal(cycle118({name:"4W(Tue) E-mini S&P500"}),"weekly");
assert.equal(cycle118({name:"EOM E-mini S&P500"}),"monthly");
assert.equal(cycle118({name:"Quarterly"}),"other");
assert.equal(cycle118({...es,symbol:"ESM27C123"}),"other");
assert.equal(cycle118({...es,symbol:"OGCM27 C5000",underlying:"GC"}),"monthly");
assert.equal(cycle118({...data[0],optionUnderlyingType:"stock"}),"other");
assert.equal(cycle118(stockCycle118("002")),"monthly");
assert.equal(cycle118(stockCycle118(" 5 ")),"weekly");
const base={...es,limit:1,query:"ES"};
for (const [cycle,total,strikes] of [[undefined,6,[100,1400,1600,7400,8500]],["monthly",3,[100,1400,1600]],["weekly",2,[100,7400]],["other",1,[8500]]]){
 const result=await hL({...base,cycle});
 assert.equal(result.total,total);
 assert.deepEqual(result.strikes,strikes);
 assert.equal(result.items.length,1);
 assert.equal(result.hasMore,total>1);
 if(cycle)assert.equal(cycle118(result.items[0]),cycle)
}
assert.equal((await hL({...base,cycle:"weekly",offset:1})).items[0].strike,7400);
assert.equal((await hL({...base,cycle:"weekly",strike:1400})).total,0);
assert.equal((await hL({...base,cycle:"monthly",strike:1400})).total,1);
console.log("PASS KIS weekly/monthly class, ES names/roots, stock isolation, cache, strike sets and page counts");
const states=[],effects=[],nodes=[],requests=[];
let n=0,clears=0;
const Me={
 useState(value){const i=n++;if(!(i in states))states[i]=value;return [states[i],f=>states[i]=typeof f==="function"?f(states[i]):f]},
 useMemo:f=>f(),
 useEffect(f,keys){const i=n++,hash=JSON.stringify(keys);if(states[i]!==hash){states[i]=hash;effects.push(f)}}
};
const jsx=(tag,props)=>({tag,...props});
async function search(req){
 if(req.action==="products")return {products:[{kind:es.kind,symbol:"ES",name:"S&P",exchange:es.exchange,expiries:[es.expiry]}]};
 requests.push(req);
 return hL(req)
}
const renderPicker=new Function("Me","N","ZL","Cn","yl","ut","Pt","xl","YL","one114Title","one114Meta","setTimeout",segment("const names116=","function one114Title(")+";return "+segment("function QL({onSelect:","var o=pa(_l()"))(Me,{jsx,jsxs:jsx,Fragment:"f"},search,x=>x.symbol,"i","i","i","i",String,x=>x.symbol,one114Meta,f=>{f();return 0});
function walk(x){if(Array.isArray(x))x.forEach(walk);else if(x&&typeof x==="object"){nodes.push(x);walk(x.children)}}
async function render(){
 for(let i=0;i<4;i++){
 n=0;nodes.length=0;
 walk(renderPicker({kind:es.kind,onFilterChange:()=>clears++}));
 effects.splice(0).forEach(f=>f());
 await new Promise(ok=>setImmediate(ok));
 }
}
await render();
nodes.find(n=>n.className?.split(" ").includes("overseas-product")).onClick();await render();
const label=name=>nodes.find(x=>x["aria-label"]===name);
const count=()=>nodes.filter(n=>n.className?.split(" ").includes("overseas-contract")).length;
assert.equal(count(),5);
for(const [value,expected] of [["weekly",2],["monthly",3],["other",1],["",5]]){
 const prev=clears;
 label("옵션 만기 주기").onChange({target:{value}});await render();
 assert.equal(requests.at(-1).cycle,value||undefined);
 assert(clears>prev);
 assert.equal(count(),expected);
 if(value==="weekly"){
   label("상장 행사가 직접 입력").onChange({target:{value:"7400"}});await render();
   assert.equal(count(),1)
 }else assert.equal(label("상장 행사가 직접 입력").value,"")
}
console.log("PASS Weekly/Monthly/other in picker, strike reset and selection invalidation");
label("옵션 만기 주기").onChange({target:{value:"weekly"}});await render();
const chooseDay=()=>label("실제 상장 만기 선택");
assert.deepEqual(chooseDay().children[1].map(o=>o.children),["2026-12-22 (화)","2026-12-23 (수)"]);
chooseDay().onChange({target:{value:"2026-12-22"}});await render();
assert.equal(requests.at(-1).expiry,"2026-12-22");
assert.equal(count(),1);
assert.deepEqual((await hL({...base,cycle:"weekly",expiry:"2026-12-22"})).strikes,[7400]);
assert.deepEqual((await hL({...base,cycle:"weekly",expiry:"2026-12-23"})).strikes,[100]);
assert.equal((await hL({...base,cycle:"weekly",expiry:"2026-12-07"})).total,0);
assert.equal((await hL({...base,cycle:"weekly",query:"2026-12-22"})).total,1);
await assert.rejects(hL({...base,cycle:"weekly",expiry:"2026-02-29"}));
label("옵션 만기 주기").onChange({target:{value:"monthly"}});await render();
assert.equal(requests.at(-1).expiry,undefined);assert.equal(count(),3);
for(const [sym,day] of [["4EAZ26P100","28"],["4EBZ26C100","22"],["4ECZ26C100","23"],["4EDZ26P100","24"],["1ESZ26C100","04"],["EW2Z26P100","11"],["E5BZ26C100","29"]]){
 assert(one114Meta({...es,symbol:sym},null,true).includes("26-12-"+day))
}
assert(one114Meta({...es,symbol:"5EDF27C100",expiry:"2027-01"},null,true).includes("—"));
assert(one114Meta({...es,symbol:"TESTZ26C100",name:"4W(Tue) Demo"},null,true).includes("26-12-22"));
console.log("PASS weekly exact dates, weekday codes, month reset, UI and strike scoping");
