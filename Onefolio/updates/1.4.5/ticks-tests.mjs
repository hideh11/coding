import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(process.argv[2],"utf8");
function part(a,b){const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)}
const master={symbol:"4EBZ27C7000",underlying:"ES",currency:"USD",exchange:"CME",kind:"option-us",optionUnderlyingType:"future",tickSize:.05,tickIncreaseThreshold:5,tickIncreaseMultiplier:2};
const {tick131,step131,offTick131,pw}=Function("master",part("function bands131(","function ih()")+part("async function pw(","async function hw(")+
 'const ca=()=>({}),da=x=>x,td=async()=>master,mt=()=>"20270101",hh=x=>x.instrument,Ml=()=>"";return {tick131,step131,offTick131,pw}')(master);
for(const underlying of ["ES","MES","NQ","MNQ"]){
 const f={...master,underlying};
 const expected=underlying.endsWith("ES")?[[5,4.95,5.1],[20,19.9,20.25],[100,99.75,100.5]]:[[5,4.95,5.25],[100,99.75,100.5],[500,499.5,501]];
 for(const [price,down,up] of [...expected,[29.25,29,29.5]]){
   assert.equal(step131(f,price,-1),down);assert.equal(step131(f,price,1),up);
   assert.equal(step131(f,down,1),price);assert.equal(step131(f,up,-1),price);
   for(const p of [down,price,up])assert(!offTick131(f,p,tick131(f,p)));
 }
 assert.equal(tick131(f,29.25),.25);
 assert.equal(step131(f,29.1,1),29.25);assert.equal(step131(f,29.1,-1),29);
}
for(const patch of [{underlying:"GC"},{kind:"future-us"},{optionUnderlyingType:"stock"},{exchange:"CBOE"}])assert.equal(tick131({...master,...patch},29.25),.1);
const calls=[];
const order=(price,side)=>pw({productCode:"08"},{instrument:master,price,quantity:1,side},async(...args)=>{calls.push(args);return {output:{odno:"demo"}}});
for(const p of [29.1,29.26,29.251,20.1,100.25])await assert.rejects(order(p,"sell"),/호가단위/);
assert.equal(calls.length,0);
for(const side of ["buy","sell"]){
 await order(29.25,side);
 assert.equal(calls.at(-1)[2].FM_LIMIT_ORD_PRIC,"29.25");
 assert.equal(calls.at(-1)[2].SLL_BUY_DVSN_CD,side==="buy"?"02":"01");
}
assert.equal(calls.length,2);
console.log("PASS premium tiers, boundaries, unrelated instruments, simulated buy/sell and no rounding");
