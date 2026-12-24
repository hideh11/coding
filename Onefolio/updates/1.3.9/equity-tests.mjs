import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(process.argv[2],"utf8");
function part(a,b){const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)}
const {recover127,marked118,onefolioAssetAppend,liveAssets125,parts115}=Function(
 part("var $p=e=>","var ot=new Map")+part("function fxRate118(","function one114Holdings(")+part("function onefolioAssetFull(","const assetBusy=")+part("function one115Parts(","function localValue125(")+part("function liveAssets125(","function allocationCsv115(")+
 "return {recover127,marked118,onefolioAssetAppend,liveAssets125,parts115}")();
const stamp=new Date(5000).toISOString();
const equity={accountId:"a",asOf:stamp,currency:"KRW",allocationType:"equity",partial:true,brokerTotal129:90000,totalKRW:null,cashKRW:90000,stockValueKRW:55000,holdings:[{symbol:"ABC",kind:"stock-us",currency:"USD",exchange:"AMS",quantity:2,price:22,last129:23,averagePrice:18,marketValue:44}]};
const deriv={accountId:"b",asOf:stamp,currency:"KRW",allocationType:"derivative",partial:false,totalKRW:180000,usdKrw118:1250,cashKRW:10000,holdings:[]};
const accounts=["a","b"].map(id=>({id,environment:"real",broker:"kis"}));
const ok=value=>({status:"fulfilled",value});
const query=async (action,{instrument},account)=>{assert.equal(action,"quote");assert.equal(account.id,"a");return {symbol:instrument.symbol,price:24}};
const raw=await recover127(accounts,[ok(equity),ok(deriv)],[],query,()=>true,5000);
const marked=marked118(raw,"ask");
assert.equal(marked[0].totalKRW,60000);assert.equal(marked[0].cashKRW,90000);assert(marked[0].cashSeparate139);
assert.equal(marked[0].holdings[0].profit,12);assert.equal(marked[0].holdings[0].price,24);
const past=[{id:"old",timestamp:new Date(0).toISOString(),totalKRW:120000,accounts:[]}];
const chart=liveAssets125(past,marked,"a|b",true);
assert.equal(chart.length,2);assert.equal(chart[1].totalKRW,240000);assert.deepEqual(parts115(chart[1]),[0,60000,100000]);
assert(chart[1].estimate129);assert.equal(past.length,1);
const state={vault:{},accounts,snapshots:past};
const added=onefolioAssetAppend(state,marked,5000,"est");
const record=added.snapshots.at(-1);
assert.equal(record.totalKRW,240000);assert.deepEqual(parts115(record),[0,60000,100000]);
assert.match(record.note,/예수금 별도 표시/);
assert.equal(onefolioAssetAppend(added,marked,6000,"dup"),added);
assert.equal(onefolioAssetAppend(added,marked,305000,"next").snapshots.length,3);
const same=[{...marked[0],estimated127:false,partial:false,cashKRW:0},marked[1]];
assert.equal(onefolioAssetAppend(added,same,6000,"verified").snapshots.length,3);
for(const field of ["missing129","incomplete133","cached129","stale133"]){
 assert.equal(onefolioAssetAppend(state,[{...marked[0],[field]:true},marked[1]],5000,"bad"),state)
}
assert.equal(onefolioAssetAppend(state,[marked[0]],5000,"missing"),state);
assert.equal(onefolioAssetAppend(state,[{...marked[0],totalKRW:null},marked[1]],5000,"invalid"),state);
assert.equal(marked118([equity,deriv],"mid")[0].totalKRW,57500);
assert.equal(marked118([equity],"mid")[0].totalKRW,null);
const retry=await recover127(accounts,[{status:"rejected"},ok(deriv)],raw,async()=>{throw Error()},()=>true,6000);
assert.equal(marked118(retry,"mid")[0].totalKRW,60000);
const confirmed={...equity,partial:false,totalKRW:125000,stockValueKRW:55000};
assert.equal(marked118([confirmed,deriv],"mid")[0].totalKRW,125000);
const toss={...equity,allocationType:undefined,totalKRW:55000,cashKRW:null};
assert.equal(marked118([toss,deriv],"mid")[0].totalKRW,57500);
assert.equal(marked118([{...equity,holdings:[]},deriv],"mid")[0].totalKRW,null);
console.log("PASS fresh and cached partial equities, quote precedence, matched account FX, live stack and no duplicate cash or history");
