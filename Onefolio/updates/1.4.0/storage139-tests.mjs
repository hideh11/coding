import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const bundle=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
const load=()=>{new Function(bundle.split("yv();var Sv=")[0]+
  "yv();globalThis.offline139={ww,parts115};})();")();return globalThis.offline139};
let disk;
async function storage(action,{value}){
  if(action==="storageSet"){disk=value;return {}}
  if(action==="storageGet")return {value:disk};
  throw Error("Unexpected action");
}
const sample=(i,cash)=>({
 id:"record-"+i,timestamp:new Date(i*1000).toISOString(),totalKRW:100,source:"live",
 ...(i?{direct139:true}:{}),accounts:[{id:"a",name:"Demo",totalKRW:100,parts:{stocks:80,derivatives:0,cash}}]
});
const records=[sample(0,20),sample(1,0),sample(2,null),sample(3,-10),sample(4,200)];
records[1].accounts[0].parts.stocks=100;
records[3].accounts[0].parts.stocks=110;
records.push(sample(5,null));records[5].accounts[0].parts.derivatives=null;
const request=load().ww(storage);
const saved=await request("/api/state","PUT",{accounts:[],alerts:[],watchlist:[],snapshots:records});
assert.equal(saved.status,200);
const {ww,parts115}=load();
const reopened=await ww(storage)("/api/state","GET");
const result=(await reopened.json()).state.snapshots;
assert.deepEqual(result,records);
assert.deepEqual(result.map(parts115),[null,[0,100,0],[0,80,null],[0,110,-10],[0,80,null],[null,80,null]]);
console.log("PASS persistence of legacy totals, zero, missing, signed and unreconciled deposits after reload");
