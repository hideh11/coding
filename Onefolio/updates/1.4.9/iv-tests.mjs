import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const s=readFileSync(process.argv[2],"utf8");
const part=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const {xL,day126,mean126,volatility123,iv126}=Function(part("function nd(e){if(e===1/0","var $p=")+part("function volatility123(","function term123(")+"return {xL,day126,mean126,volatility123,iv126}")();
const end=Date.parse("2026-03-31")/86400000,day=86400000;
const bar=(offset,close)=>({time:new Date((end+offset)*day).toISOString().slice(0,10),close,volume:5});
assert.equal(day126(Date.parse("2026-03-31T19:59:00Z"),true),end-1);
assert.equal(day126(Date.parse("2026-03-31T20:01:00Z"),true),end);
const prices=[bar(-29,100),bar(-25,102),bar(-24,98)];
assert.equal(volatility123(prices,end),volatility123([bar(-39,700),...prices,bar(1,800)],end));
assert.equal(volatility123([bar(-31,120),bar(-30,130)],end),null);
for(const optionType of ["call","put"]){
 const item={optionType,strike:100};
 const params={...item,spot:100,riskFreeRate:.04,dividendYield:.01,timeToExpiryYears:1};
 assert.equal(iv126(params,500),null);
 const offsets=[-35,-30,-29,-3,0,1];
 const series=offsets.map(i=>bar(i,100));
 const options=offsets.map((i,j)=>bar(i,xL({...params,volatility:[.9,.8,.2,.3,.4,.7][j],timeToExpiryYears:(50-i)/365})));
 const read=()=>mean126(series,options,item,end+50,4,1,end);
 assert.deepEqual(read(),[30,3]);
 options[4].volume=0;
 assert.deepEqual(read(),[25,2]);
 series.splice(2,1);assert.equal(read(),null);
}
console.log("PASS daily IV call and put inversion, matched dates, calendar limits, US close, missing data");
