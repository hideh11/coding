// Run on an extracted bundle. --legacy verifies the 1.4.3 failure on the same fixtures.
// All figures are synthetic. No credentials, broker calls or order submission.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const source=readFileSync(process.argv[2],"utf8");
const legacy=process.argv.includes("--legacy");
const start=source.indexOf("function onefolioAssetFull(");
const end=source.indexOf("const assetBusy=",start);
const entry=source.indexOf("yv();var Sv=");
assert(start>0&&end>start&&entry>end);
globalThis.location=new URL("https://onefolio.local/");
globalThis.window=globalThis;
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=()=>assert.fail("Network disabled in unit tests");
new Function(source.slice(0,entry)+source.slice(start,end)+
  "yv();globalThis.api144={one115Parts,verifiedCash140,sumCash140,parts115,allocationCsv115,liveAssets125,onefolioAssetAppend,stack115};})();")();
const {one115Parts:parts,verifiedCash140:verified,sumCash140:sum,parts115:chart,
  allocationCsv115:exportCsv,liveAssets125:live,onefolioAssetAppend:append,stack115:stack}=globalThis.api144;
const accounts=["a","b"].map(id=>({id,name:id,environment:"real"}));
const asOf=new Date(123000).toISOString();
const equity=delta=>({accountId:"a",currency:"KRW",allocationType:"equity",asOf,
    totalKRW:1000000,stockValueKRW:880000,cashKRW:120000+delta});
const option=delta=>({accountId:"b",currency:"KRW",allocationType:"derivative",method118:"value",asOf,
    holdings:[{kind:"option-us",quantity:1}],totalKRW:400000,brokerOptions118:310000,
    markedOptionKRW139:310000,cashKRW:90000+delta});
const state={accounts,vault:{},snapshots:[]};
const csvFields=row=>exportCsv([row]).split("\r\n")[1].split(",");
for(const [row,limit] of [[equity,5000],[option,2000]]){
  for(const sign of [-1,1]){
    for(const delta of [0,1,2,limit-1,limit,limit+1]){
      const r=row(sign*delta);
      const expected=delta<=(legacy?1:limit)?r.cashKRW:null;
      const description=r.allocationType+" delta "+(sign*delta);
      assert.equal(parts(r).cash,expected,description);
      assert.equal(verified(r),expected,description+" verified");
    }
  }
}
// Base the tolerance on the account total, not the cash balance, computed
// subtotal or combined portfolio. Fractional percentage cutoffs stay exact.
assert.equal(verified({...equity(0),totalKRW:1000199,cashKRW:125200}),null);
assert.equal(verified({...equity(0),totalKRW:100,stockValueKRW:51,cashKRW:50}),50);
assert.equal(verified({...equity(0),totalKRW:100,stockValueKRW:52,cashKRW:50}),null);
assert.equal(verified({...equity(0),stockValueKRW:995000,cashKRW:0}),legacy?null:0);
assert.equal(verified({...equity(0),stockValueKRW:1002000,cashKRW:-7000}),legacy?null:-7000);
for(const raw of [null,undefined,NaN,Infinity,"120000"]){
  assert.equal(verified({...equity(0),cashKRW:raw}),null);
}
for(const flag of ["stale133","cached129","incomplete133","missing129","partial","cashSeparate139"]){
  assert.equal(verified({...equity(0),[flag]:true}),null,flag);
}
assert.equal(verified({...equity(0),currency:"USD"}),null);
assert.equal(verified({...equity(0),stockValueKRW:null}),null);
assert.equal(sum(accounts,[equity(0)]),null);
assert.equal(sum(accounts,[equity(0),{...option(0),cashKRW:null}]),null);
for(const sign of [-1,1]){
  const rows=[equity(sign*5000),option(sign*2000)];
  const brokerCash=210000+sign*7000;
  const expected=legacy?null:brokerCash;
  assert.equal(sum(accounts,[...rows].reverse()),expected);
  const point=live([],rows,"a|b",false)[0];
  assert.deepEqual(chart(point),[310000,880000,expected]);
  assert.equal(point.totalKRW,1400000);
  const added=append(state,rows,123001,"new");
  assert.equal(added.snapshots.length,1);
  const record=JSON.parse(JSON.stringify(added.snapshots[0]));
  assert.equal(record.totalKRW,1400000);
  assert.deepEqual(chart(record),chart(point));
  assert.equal(record.accounts[0].parts.cash,legacy?null:rows[0].cashKRW);
  assert.equal(record.accounts[1].parts.cash,legacy?null:rows[1].cashKRW);
  assert.equal(stack([record],false).rows[0].amounts[2],expected);
  const fields=csvFields(record);
  assert.equal(fields[1],"1400000");
  assert.equal(fields[4],legacy?"":String(brokerCash));
  assert.equal(fields[7],legacy?"":(brokerCash*100/1400000).toFixed(4));
  assert.equal(chart({...record,totalKRW:1400001}),null,"record total integrity stays strict");
}
// Opposite errors cancel numerically, but the second account is outside its own tolerance.
const offset=[equity(2500),option(-2500)];
assert.equal(sum(accounts,offset),null);
const offRecord=append(state,offset,123001,"offset").snapshots[0];
assert.equal(chart(offRecord)[2],null);
assert.equal(csvFields(offRecord)[4],"");
const altered=structuredClone(offRecord);
altered.accounts[0].parts.cash=122500;
altered.accounts[1].parts.cash=87500;
assert.equal(chart(altered)[2],null);
assert.equal(csvFields(altered)[4],"");
// The old record never contained a confirmed cash value. Never fill that
// historical gap from the difference, even when new data would now pass.
const history={id:"old",source:"live",direct139:true,timestamp:new Date(1000).toISOString(),totalKRW:1400000,
  accounts:[{id:"a",totalKRW:1000000,parts:{stocks:880000,derivatives:0,cash:null}},
            {id:"b",totalKRW:400000,parts:{stocks:0,derivatives:310000,cash:90000}}]};
const before=structuredClone(history);
const withOld={...state,snapshots:[history]};
const next=append(withOld,[equity(4999),option(0)],123001,"after");
assert.deepEqual(next.snapshots[0],before);
assert.deepEqual(chart(next.snapshots[0]),[310000,880000,null]);
assert.equal(csvFields(next.snapshots[0])[4],"");
assert.equal(chart({...history,direct139:false}),null);
for(const flag of ["stale133","cached129","missing129","incomplete133"]){
  assert.equal(append(state,[{...equity(0),[flag]:true},option(0)],123001,"bad"),state);
}
console.log(legacy?"PASS reproduced 1.4.3 one-won-only cash check":"PASS inclusive ±0.5% per-account cash, unchanged totals, no offsetting, history and CSV");
