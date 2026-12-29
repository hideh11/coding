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
const rows=[{accountId:"a",totalKRW:60,currency:"KRW",allocationType:"equity",stockValueKRW:40,cashKRW:20},{accountId:"b",totalKRW:40,currency:"KRW",allocationType:"derivative",holdings:[{kind:"future-us",quantity:1,currency:"KRW",profit:10}],cashKRW:30}];
const first=f.add(initial,rows,1000,"one");
const one=first.snapshots[0];
assert.deepEqual(f.parts115(one),[10,40,50]);assert.equal(one.cash151,true);
assert.equal(f.add(first,rows,5000,"two"),first);
const legacy={...one,id:"old",accounts:one.accounts.map(({parts,...a})=>a)};
assert.equal(f.parts115(legacy),null);
assert.equal(f.add({...initial,snapshots:[legacy]},rows,6000,"new").snapshots.length,2);
const second=f.add(first,[{...rows[0],stockValueKRW:44},rows[1]],10000,"two");
assert.equal(second.snapshots.length,2);assert.equal(one.direct139,true);
assert.deepEqual(f.parts115(second.snapshots[1]),[10,44,50]);
const negative=f.add(second,[rows[0],{...rows[1],cashKRW:50,ledger140:{pnl:-10}}],20000,"three");
const {lo,hi,rows:series}=f.stack115(negative.snapshots,true);
assert.equal(lo,-10);assert.equal(hi,110);
assert.deepEqual(series[2].bands,[[0,-10],[0,40],[40,110]]);
const zero=f.add(initial,[rows[0],{...rows[1],ledger140:{pnl:-90},totalKRW:-60}],30000,"zero").snapshots[0];
assert.equal(f.stack115([zero],true).rows[0].bands,null);
assert.equal(f.parts115({...one,totalKRW:123}),null);
const csv=f.allocationCsv115([legacy,one,zero]);
assert(csv.includes(",100,,,,,,,live,"));assert(csv.includes(",100,10,40,50,10.0000,40.0000,50.0000,live,"));
function draw(snapshots){cursor=0;return f.oh({snapshots,height:225})}
function nodes(x){return Array.isArray(x)?x.flatMap(nodes):x?.props?[x,...nodes(x.props.children)]:[]}
const tree=draw(negative.snapshots);
assert.equal(nodes(tree).filter(n=>n.type==="path").length,3);
const svg=nodes(tree).find(n=>n.type==="svg");
svg.props.onClick({clientX:13,currentTarget:{getBoundingClientRect:()=>({left:0,width:330})}});
assert.equal(state[0],"one");
const btn=label=>nodes(draw(negative.snapshots)).find(n=>n.type==="button"&&(n.props["aria-label"]===label||n.props.children===label));
btn("다음 기록").props.onClick();assert.equal(state[0],"two");
btn("비중").props.onClick();assert.equal(state[1],true);
assert(JSON.stringify(draw(negative.snapshots)).includes("42.31%"));
for(const set of [[],[legacy],[one],[zero],Array(2000).fill(one)])assert(!/NaN|Infinity/.test(JSON.stringify(draw(set))));
console.log("PASS same-total allocation changes, signed stacking, CSV, legacy records, touch and percentage selection");
const totalOnly=rows.map(({accountId,totalKRW,currency})=>({accountId,totalKRW,currency}));
assert.equal(f.add(initial,totalOnly,10000,"noParts"),initial);
assert.equal(f.add(first,totalOnly,500000,"noParts"),first);
const mixed=f.add(initial,[rows[0],totalOnly[1]],20000,"mixed");
assert.equal(mixed,initial);
assert(JSON.stringify(draw([{...one,accounts:[one.accounts[0],legacy.accounts[1]]}])).includes("구성 내역 없음"));
console.log("PASS skip incomplete new records and retain old records");
const closed=f.add(first,[rows[0],{...rows[1],holdings:[]}],3000,"closed");
assert.equal(closed.snapshots.length,2);
assert.deepEqual(f.parts115(closed.snapshots[0]),[10,40,50]);
assert.deepEqual(f.parts115(closed.snapshots[1]),[0,40,50]);
assert.equal(f.stack115(closed.snapshots,true).rows.at(-1).amounts[0],0);
assert(f.allocationCsv115(closed.snapshots).includes(",100,0,40,50,"));
console.log("PASS close without changing total, preserve earlier history and preserve the reported deposit after closure");
const export133=f.allocationCsv115([{...one,note:"추정 포함 · 주식 체결가 · 미확인 현금 제외"}]);
assert(export133.includes("미확인 현금 제외")&&export133.includes("추정 포함 · 주식 체결가"));
for(const min of [1,3,5,10,15,30,60]){
 const base={...first,preferences:{assetMinutes:min}};
 assert.equal(f.add(base,rows,1000+min*10000,"early"),base);
 assert.equal(f.add(base,rows,1000+min*60000,"due").snapshots.length,2);
}
