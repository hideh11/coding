import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const src=readFileSync(process.argv[2],"utf8");
const state=[];
let i=0;
const dt={useMemo:f=>f(),useState:v=>{const k=i++;return [state[k]??v,x=>state[k]=x]}};
const h=(type,props)=>({type,...props});
const draw=Function("dt","VL","V",src.slice(src.indexOf("const assetKinds115="),src.indexOf("function XL(",src.indexOf("function oh(")))+src.slice(src.indexOf("function cashMatches144("),src.indexOf("function verifiedCash140("))+";return oh")(dt,()=>({width:330}),{jsx:h,jsxs:h});
function record(id,stocks,live125=false){
 const totalKRW=stocks+75;
 return {id,direct139:true,timestamp:new Date(1000*id).toISOString(),totalKRW,accounts:[{totalKRW,parts:{cash:25,derivatives:50,stocks}}],live125};
}
let snapshots=[record(2,25,true),record(1,0)];
const nodes=x=>Array.isArray(x)?x.flatMap(nodes):x?.type?[x,...nodes(x.children)]:[];
function view(height=120){i=0;return nodes(draw({height,snapshots}))}
const btn=label=>view().find(n=>n.type==="button"&&(n["aria-label"]===label||n.children===label));
function check(status,value){
 for(const height of [120,220]){
 const tree=view(height);
 assert(tree.some(n=>n.type==="strong"&&n.children===status));
 assert.equal(tree.find(n=>n.className==="stock125").children,value);
 assert.match(tree.find(n=>n.type==="time").children,/1970-01-01 09:00:/);
 }
}
check("현재","25원");
view().find(n=>n.type==="svg").onPointerMove({pointerType:"mouse",buttons:0});
check("현재","25원");
btn("이전 기록").onClick();
snapshots.push(record(3,50,true));
check("과거 기록","0원");
btn("현재로").onClick();
check("현재","50원");
snapshots=[record(1,0),record(2,25)];
check("최근 기록","25원");
btn("이전 기록").onClick();
btn("최신으로").onClick();
check("최근 기록","25원");
console.log("PASS dashboard and asset chart dates, stock values, current vs saved selection, return to latest");
snapshots=[record(1,35),{...record(2,75),note:"추정 포함 · 주식 체결가 · 미확인 현금 제외"}];
check("최근 기록","75원");
snapshots.push(record(3,90,true));
btn("이전 기록").onClick();
check("과거 기록","75원");
assert(!src.includes("추정 포함 · 자동 기록 보류"));
let revision135="first";
function render135(){i=0;return nodes(draw({height:185,snapshots,revision135}))}
const chart135=()=>render135().find(n=>n.type==="svg");
const event135={pointerType:"touch",buttons:1,clientX:10,currentTarget:{getBoundingClientRect:()=>({left:0,width:330})}};
assert.equal(chart135().onPointerDown,undefined);
chart135().onPointerMove(event135);
assert.equal(render135().find(n=>n.className==="stock125").children,"90원");
chart135().onClick(event135);
assert.equal(render135().find(n=>n.className==="stock125").children,"35원");
assert(render135().some(n=>n.children==="기록 합계"));
revision135="next";
assert.equal(render135().find(n=>n.className==="stock125").children,"90원");
console.log("PASS touch scroll, tap, historical label, refresh");

snapshots=[{...record(4,45,true),estimate129:true}];
check("현재","45원");
assert(!JSON.stringify(view()).includes("추정"));
const message136=Function(src.slice(src.indexOf("function assetMessage136("),src.indexOf("function stockLine125("))+"return assetMessage136")();
const option136={estimated127:true,partial:true,totalKRW:123,note:"최종 체결가 기준 추정"};
assert.equal(message136(option136),"");
assert.equal(message136({...option136,stale133:true}),"이전 잔고");
const stock137={...option136,stocks129:true,cashKRW:null,note:"주식 최종 체결가 추정 · 미확인 현금 제외"};
assert.equal(message136(stock137),"");
assert.equal(message136({...stock137,missing129:true}),"일부 종목 제외");
assert.equal(message136({...stock137,cached129:true}),"이전 잔고");
assert.equal(message136({...stock137,cached129:true,missing129:true}),"이전 잔고 · 일부 종목 제외");
assert.equal(message136({...stock137,totalKRW:null}),"평가 불가");
assert.equal(stock137.cashKRW,null);
assert.match(stock137.note,/미확인 현금 제외/);
assert.equal(message136({...option136,totalKRW:null}),"평가 불가");
assert.equal(message136({...option136,estimated127:false,note:"국내 주식 잔고 미확인"}),"국내 주식 잔고 조회 불가");
assert.equal(option136.note,"최종 체결가 기준 추정");
console.log("PASS compact asset notices and unchanged source notes");
