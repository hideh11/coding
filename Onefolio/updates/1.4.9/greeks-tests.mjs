import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(process.argv[2],"utf8");
const start=src.indexOf("function nd(e){if(e===1/0");
const end=src.indexOf("var $p=e=>",start);
const g=src.indexOf("function greeks128(");
const z=src.indexOf("\n}",g);
assert(start>=0&&end>start&&g>=0&&z>g);
const {xL,greeks128}=Function(src.slice(start,end)+"\n"+src.slice(g,z+2)+"\nreturn {xL,greeks128}")();
const compare=(a,b,label)=>assert(Math.abs(a-b)<=2e-7*Math.max(1,Math.abs(b)),label+" "+a+" vs "+b);
for(const optionType of ["call","put"]){
 for(const [spot,strike,days,vol,rate,yieldPct] of [[100,100,365,20,5,0],[80,85,123,40,3.5,1.4],[150,144,30,21,-0.3,2.6],[50,50,1,70,0,0]]){
   const f={optionType,strike};
   const actual=greeks128(f,spot,days,vol,rate,yieldPct);
   assert.deepEqual(actual,greeks128(f,...[spot,days,vol,rate,yieldPct].map(String)));
   const price=(s=spot,d=days,v=vol,r=rate)=>xL({spot:s,strike,timeToExpiryYears:d/365,volatility:v/100,riskFreeRate:r/100,dividendYield:yieldPct/100,optionType});
   const diff=(fn,h=.0001)=>(fn(h)-fn(-h))/(2*h);
   const h=spot*.0001;
   compare(actual.delta,diff(x=>price(spot+x)),"delta");
   compare(actual.gamma,(price(spot+h)-2*price()+price(spot-h))/(h*h),"gamma");
   compare(actual.theta,diff(x=>price(spot,days-x)),"theta");
   compare(actual.vega,diff(x=>price(spot,days,vol+x)),"vega");
   compare(actual.rho,diff(x=>price(spot,days,vol,rate+x)),"rho");
 }
}
const valid=[{optionType:"put",strike:100},100,365,20,0,0];
for(let i=0;i<valid.length;i++){
 for(const bad of [NaN,null,undefined,""," ",Infinity,false]){
   const args=valid.slice();args[i]=bad;
   assert.equal(greeks128(...args),null);
 }
}
for(const i of [1,2,3]){
 const args=valid.slice();args[i]=0;
 assert.equal(greeks128(...args),null);
}
console.log("PASS five Greeks against central price differences, calendar and percentage units, missing inputs");
