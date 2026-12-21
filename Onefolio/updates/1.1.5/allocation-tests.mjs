import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const s=readFileSync(process.argv[2],"utf8");
function section(a,b){const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)}
const state=[];
let cursor=0;
const hooks={useState(init){const n=cursor++;return [state[n]??init,v=>state[n]=v]},useMemo:fn=>fn()};
const h=(type,props,key)=>({type,props,key});
const f=new Function("dt","VL","V",section("const assetKinds115=","function XL(")+section("function onefolioAssetFull(","const assetBusy=")+section("function one115Parts(","async function tw(")+
'return {oh,parts115,stack115,allocationCsv115,add:onefolioAssetAppend}')(hooks,()=>({width:330}),{jsx:h,jsxs:h});
const initial={vault:{},accounts:["a","b"].map(id=>({id,name:id,environment:"real"})),snapshots:[]};
const rows=[{accountId:"a",totalKRW:60,currency:"KRW",allocationType:"equity",stockValueKRW:40},{accountId:"b",totalKRW:40,currency:"KRW",allocationType:"derivative",cashKRW:30}];
const first=f.add(initial,rows,1000,"one");
const one=first.snapshots[0];
assert.deepEqual(f.parts115(one),[10,40,50]);
assert.equal(f.add(first,rows,5000,"two"),first);
const legacy={...one,id:"old",accounts:one.accounts.map(({parts,...a})=>a)};
assert.equal(f.parts115(legacy),null);
assert.equal(f.add({...initial,snapshots:[legacy]},rows,6000,"new").snapshots.length,2);
const second=f.add(first,[{...rows[0],stockValueKRW:44},rows[1]],10000,"two");
assert.equal(second.snapshots.length,2);
assert.deepEqual(f.parts115(second.snapshots[1]),[10,44,46]);
const negative=f.add(second,[rows[0],{...rows[1],cashKRW:50}],20000,"three");
const {lo,hi,rows:series}=f.stack115(negative.snapshots,true);
assert.equal(lo,-10);assert.equal(hi,110);
assert.deepEqual(series[2].bands,[[0,-10],[0,40],[40,110]]);
const zero=f.add(initial,[rows[0],{...rows[1],totalKRW:-60}],30000,"zero").snapshots[0];
assert.equal(f.stack115([zero],true).rows[0].bands,null);
assert.equal(f.parts115({...one,totalKRW:123}),null);
const csv=f.allocationCsv115([legacy,one,zero]);
assert(csv.includes(",100,,,,,,,live,"));assert(csv.includes(",100,10,40,50,10.0000,40.0000,50.0000,live,"));
function draw(snapshots){cursor=0;return f.oh({snapshots,height:225})}
function nodes(x){return Array.isArray(x)?x.flatMap(nodes):x?.props?[x,...nodes(x.props.children)]:[]}
const tree=draw(negative.snapshots);
assert.equal(nodes(tree).filter(n=>n.type==="path").length,3);
const svg=nodes(tree).find(n=>n.type==="svg");
svg.props.onPointerDown({clientX:13,currentTarget:{getBoundingClientRect:()=>({left:0,width:330})}});
assert.equal(state[0],"one");
const btn=label=>nodes(draw(negative.snapshots)).find(n=>n.type==="button"&&(n.props["aria-label"]===label||n.props.children===label));
btn("다음 기록").props.onClick();assert.equal(state[0],"two");
btn("비중").props.onClick();assert.equal(state[1],true);
assert(JSON.stringify(draw(negative.snapshots)).includes("44.00%"));
for(const set of [[],[legacy],[one],[zero],Array(2000).fill(one)])assert(!/NaN|Infinity/.test(JSON.stringify(draw(set))));
console.log("PASS same-total allocation changes, signed stacking, CSV, legacy records, touch and percentage selection");
