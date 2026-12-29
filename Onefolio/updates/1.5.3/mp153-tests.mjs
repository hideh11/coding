// Check all expiries against a direct payoff sum using thousandths of a dollar.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const app=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
new Function(app.split("yv();var Sv=")[0]+"yv();globalThis.mpTest={mpSeries153,mpPlot153};})();")();
const {mpSeries153:series,mpPlot153:plot}=mpTest;
const root="SPY",groups=new Map(),books=new Map();
function add(day,rows){
 const legs=[];
 for(const [strike,c,p] of rows)for(const [side,oi] of [["call",c],["put",p]]){
   const symbol=[root,day,strike,side].join("|");
   legs.push({root,expiry:day,side,strike,symbol});
   if(oi!=null)books.set(symbol,{oi});
 }
 groups.set(day,legs);
}
const a="2026-12-30",b="2027-01-04",c="2027-01-06",d="2027-01-12",e="2027-02-16";
add(b,[[100,3,1],[101,10,null]]);
add(a,[[99.125,2,0],[103.375,0,2]]);
add(d,[[80,0,0]]);
add(c,[[123.125,30,20],[128,10,12]]);
add(e,[[130,0,200],[132,100,200]]);
add("2027-02-29",[[111,10,10]]);
const rows=series(root,groups,books);
assert.deepEqual(rows.map(p=>[p.day,p.low,p.high]),[[a,99.125,103.375],[b,null,null],[c,123.125,123.125],[d,null,null],[e,132,132]]);
const chart=plot(rows,0,false,150);
assert(chart.ticks[0]>150&&chart.ticks[4]<99.125);
assert(chart.spotY>=0&&chart.spotY<chart.visible[4].upper);
assert(!chart.lowPath.includes("L"));
assert.notEqual(chart.lowPath,chart.highPath);
assert.equal(plot(rows,1,false,null).spotY,null);
assert.equal(plot(rows.slice(3,4),0,false,30).ticks.length,0);
assert.equal(plot(rows.slice(2,3),0,false,null).visible[0].x,50);
groups.clear();books.clear();
const expected=[];
for(let i=0;i<72;i++){
 const day=new Date(Date.UTC(2027,1,1+i*4)).toISOString().slice(0,10);
 const positions=Array.from({length:25},(_,k)=>[100+k*1.125,(k+3)*(i+7)%102,(k+9)*(i+1)%135]);
 const costs=positions.map(([p])=>positions.reduce((s,[k,c,v])=>s+Math.max(p-k,0)*c+Math.max(k-p,0)*v,0));
 const min=Math.min(...costs);
 expected.push({day,low:positions[costs.indexOf(min)][0],high:positions[costs.lastIndexOf(min)][0]});
 add(day,positions.reverse());
}
const all=series(root,groups,books);
assert.deepEqual(all,expected);
for(const i of [0,1,2,4,15,55,70,71]){
 const z=plot(all,i,true,119);
 assert.equal(z.visible.length,5);
 assert.equal(z.visible[i-z.start].day,expected[i].day);
 assert(!/NaN|Infinity/.test(z.lowPath+z.highPath));
}
assert.equal(plot(all,66,false,119).visible.length,72);
console.log("PASS expiry curve, 72 direct intrinsic sums, tie ranges, fractional strikes, absent OI, bounds and zoom");
