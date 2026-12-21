import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const src=readFileSync(process.argv[2],"utf8");
const segment=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const data=Array.from({length:220},(_,n)=>({kind:"future-us",symbol:"NQ"+n,underlying:"NQ",expiry:"2030-03"}));
data.push(...["ES","GC","CL","MES"].map(underlying=>({underlying,symbol:underlying+"H27",kind:"future-us",expiry:"2027-03",name:"TEST",exchange:"CME"})));
const api=new Function("data",segment("function one114Class(","function one114Groups(")+segment("function Tk(","async function pL(")+
  'const Zp=60000,$c=async()=>({stream:data,at:Date.now()}),ed=x=>x,ad=(k,x)=>x;return {names116,one114Meta,one114Title,futures116};')(data);
const {names116,one114Meta,one114Title,futures116}=api;
const codes=JSON.parse(src.match(/wk=new Set\((\[.*?\])\),_k=/)[1]).concat(["DX","VX","SPX","SPXW","VIX"]);
assert.deepEqual(Object.keys(names116).sort(),codes.sort());
for(const code of codes){
 const item={kind:"option-us",underlying:code,optionType:"put",strike:123.45,expiry:"2030-01-02"};
 assert.equal(one114Meta(item),names116[code][0]+" P, 30-01-02, 123.45");
}
const contract=Object.freeze({symbol:"4EBZ26 C7400",kind:"option-us",underlying:"ES",optionUnderlyingType:"future",strike:7400,optionType:"call",expiry:"2026-12"});
const h={instrument:contract};
assert.equal(one114Title(h),"4EBZ26C7400");
assert.equal(one114Meta(h,{expiry:"20261207"}),"S&P 선물지수 C, 26-12-22 (화) · 만기 불일치, 7400");
assert.equal(one114Meta(h,{expiry:"20260230"}),"S&P 선물지수 C, 26-12-22 (화), 7400");
assert.equal(one114Meta({...contract,optionUnderlyingType:"stock"}),"ES C, 26-12 (월), 7400");
assert.equal(one114Meta({kind:"future-us",symbol:"CLH27"}),"WTI, —");
for(const [term,symbol] of [["S&P 500","ESH27"],["WTI","CLH27"],["금 선물","GCH27"],["Gold","GCH27"],["esh27","ESH27"],["마이크로 에스앤피","MESH27"]]){
 const result=await futures116(term);
 assert.equal(result[0].symbol,symbol);
 assert(result[0].masterUpdatedAt);
}
console.log("PASS 40 codes, Korean aliases, US equity collision, option metadata and master lookup past 200 rows");
