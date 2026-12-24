import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const js=readFileSync(process.argv[2],"utf8");
const start=js.indexOf("const assetKinds115="), end=js.indexOf("function XL(",start);
assert(start>=0&&end>start);
const jsx=(type,props,key)=>({type,props,key});
const hooks={useState:v=>[v,()=>{}],useMemo:f=>f()};
const {parts115,stack115,allocationCsv115,oh}=new Function("dt","VL","V",
  js.slice(start,end)+"return {parts115,stack115,allocationCsv115,oh};"
)(hooks,()=>({width:320}),{jsx,jsxs:jsx});
const record=cash=>({
  id:"sample",direct139:true,totalKRW:1000,timestamp:new Date(0).toISOString(),source:"live",
  accounts:[
    {id:"a",totalKRW:800,parts:{derivatives:0,stocks:500,cash}},
    {id:"b",totalKRW:200,parts:{derivatives:50,stocks:0,cash:150}},
  ]
});
const screen=row=>JSON.stringify(oh({snapshots:[row],height:190}));
const csv=row=>allocationCsv115([row]).split("\r\n")[1].split(",");

// The deposit differs from total less positions. Its value and share must survive intact.
const direct=record(400), missing=record(null);
assert.deepEqual(parts115(direct),[50,500,550]);
assert.deepEqual(csv(direct).slice(1,8),["1000","50","500","550","5.0000","50.0000","55.0000"]);
assert.match(screen(direct),/550원/);
assert.match(screen(direct),/55\.00%/);
assert.match(screen(direct),/항목 합계와 총액/);
const future=record(null);
future.accounts[1].parts.derivatives=null;
assert.deepEqual(parts115(future),[null,500,null]);
assert.match(screen(future),/파생상품 순평가액/);
assert.doesNotMatch(screen(future),/NaN|Infinity/);
assert.equal(stack115([direct],true).hi,110);
assert.equal(stack115([record(0)],false).hi,1000);
assert.equal(stack115([record(-300)],false).lo,-150);
assert.deepEqual(parts115(record(-150)),[50,500,0]);
assert.deepEqual(csv(record(-150)).slice(4,8),["0","5.0000","50.0000","0.0000"]);
assert.doesNotMatch(screen(record(300)),/항목 합계와 총액|미확인/);

// If one account lacks a deposit the overall cash amount is unknown. Keep the other bands.
assert.deepEqual(parts115(missing),[50,500,null]);
assert.deepEqual(stack115([missing],true).rows[0].bands,[[0,5],[5,55],null]);
assert.deepEqual(csv(missing).slice(1,8),["1000","50","500","","5.0000","50.0000",""]);
assert.match(screen(missing),/미확인/);
assert.match(screen(missing),/50\.00%/);
assert.doesNotMatch(screen(missing),/NaN|Infinity|150원|"0원"/);
assert.deepEqual(parts115({...missing,accounts:[...missing.accounts].reverse()}),[50,500,null]);

// Previous versions had balancing amounts. Retain total-only history without scaling to them.
const old=record(-499700);
delete old.direct139;
old.accounts[0].parts.stocks=500500;
assert.equal(parts115(old),null);
assert.deepEqual(csv(old).slice(1,8),["1000","","","","","",""]);
assert.equal(stack115([old,missing],false).hi,1000);
assert.equal(stack115([old,missing],false).lo,0);
assert.match(screen(old),/총액만 표시/);
assert.match(screen(old),/1,000원/);
assert.doesNotMatch(screen(old),/500,500|499,700/);
assert.equal(parts115({...direct,totalKRW:9999}),null);
assert.equal(parts115(record("400")),null);
assert.equal(parts115(record(NaN)),null);
console.log("PASS queried deposits, missing cash, signed amounts, legacy totals, chart scale and CSV");
