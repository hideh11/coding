// Synthetic raw DEFLATE archives and a disconnected Android bridge.
import {readFileSync} from "node:fs";
import {crc32,deflateRawSync} from "node:zlib";
import assert from "node:assert/strict";
const src=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail("Unexpected network");
const row=(fields)=>{
 const data=Buffer.alloc(344,32);
 for(const [offset,value] of Object.entries(fields))data.write(String(value),+offset);
 return Buffer.concat([data,Buffer.from("\n")]);
};
const archive=(file,contents,bad=false)=>{
 const name=Buffer.from(file),compressed=deflateRawSync(contents);
 const a=Buffer.alloc(30),c=Buffer.alloc(46),e=Buffer.alloc(22);
 a.writeUInt32LE(0x04034b50);a.writeUInt16LE(20,4);a.writeUInt16LE(8,8);
 a.writeUInt32LE(bad?0:crc32(contents),14);a.writeUInt32LE(compressed.length,18);a.writeUInt32LE(contents.length,22);
 a.writeUInt16LE(name.length,26);
 c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);a.copy(c,6,4,30);
 e.writeUInt32LE(0x06054b50);e.writeUInt16LE(1,8);e.writeUInt16LE(1,10);
 e.writeUInt32LE(c.length+name.length,12);e.writeUInt32LE(a.length+name.length+compressed.length,16);
 return Buffer.concat([a,name,compressed,c,name,e]).toString("base64");
};
const file="focode.mst",stock="fostkcode.mst";
const option=row({0:'5EBZ26 C7500',37:'20261229',82:'Demo',132:'CME',142:'5EB',152:4,155:2,160:'-2',
 165:'0.05',193:50,217:'C',218:7500,238:'ES',248:'ESH27',280:'ESH27',336:202612,342:'A1'});
const stocks=Buffer.concat(Array.from({length:360},(_,i)=>row({0:'5SPYZ26 C'+(i+300),37:'20261231',82:'Demo',132:'OPRA',
 142:'5SPY',152:'5',155:'2',160:'0',165:'0.01',193:100,217:'C',218:i+300,238:'AMS',248:'SPY',336:202612,342:'A1'})));
const replies={[file]:[archive(file,option,true),archive(file,option)],[stock]:[archive(stock,stocks)]};
const calls=[];
globalThis.OnefolioAndroid={request(id,s){
 const msg=JSON.parse(s);let data={};
 if(msg.action==="http"){
   const name=new URL(msg.url).pathname.split('/').at(-1).slice(0,-4);
   assert.equal(msg.method,"GET");assert.deepEqual(msg.headers,{});calls.push(name);
   const body=replies[name]?.shift();
   data={status:body?200:503,headers:{},bodyBase64:body||""};
 }
 queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
}};
globalThis.DecompressionStream=undefined;
new Function(src.split("yv();var Sv=")[0]+'yv();globalThis.tests151={pL,gr,$c,Kp,Yp};})();')();
const {pL,gr,$c,Kp,Yp}=tests151;
const [a,b]=await Promise.all([pL(),pL()]);
assert.equal(a.products.length,1);assert.equal(b.products[0].symbol,"ES");
assert.equal(calls.filter(x=>x===file).length,2);
assert.equal(calls.filter(x=>x==="ffcode.mst").length,2);
assert(!Kp.has("ffcode.mst"));
const query={market:"stock-option",kind:"option-us",underlying:"SPY",expiry:"202612",optionType:"call"};
const all=await gr(query);
assert.equal(all.length,360);assert.equal(all.at(-1).strike,659);
assert.equal((await gr({...query,strike:458})).length,1);
assert.equal(calls.filter(x=>x===stock).length,1);
Kp.delete(file);
assert((await Yp(["5SPYZ26 C450"],"option-us")).has("5SPYZ26 C450"));
assert(!Kp.has(file));
await assert.rejects($c(file));
assert(!Kp.has(file));
console.log("PASS broken CRC retry, in-flight sharing, optional futures failure, offline DEFLATE compatibility and 360 stock option strikes");
