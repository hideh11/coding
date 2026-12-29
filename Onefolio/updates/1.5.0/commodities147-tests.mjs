import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(process.argv[2],'utf8');
const from=js.indexOf('var Dk={'),end=js.indexOf('async function SL(){',from);
assert(from>0&&end>from);
let now=1000, tick, visibility, outcome="normal", pending, current={};
const calls=[];
const appWindow={
 setInterval(callback,ms){assert.equal(ms,30000);tick=callback;return 1},
 clearInterval(id){assert.equal(id,1);tick=null}
};
const doc={hidden:false,
 addEventListener(key,cb){assert.equal(key,"visibilitychange");visibility=cb},
 removeEventListener(key,cb){assert.equal(key,"visibilitychange");assert.equal(cb,visibility);visibility=null}
};
async function get(url,options){
 const u=new URL(url), symbol=u.pathname.split("/").at(-1);
 calls.push(symbol);
 assert.equal(options.credentials,"omit");
 assert.deepEqual(Object.keys(options.headers).sort(),["Accept","User-Agent"]);
 assert(["GC=F","CL=F"].includes(symbol));
 if(outcome==="lag"&&symbol==="GC=F") await new Promise(ok=>pending=ok);
 const meta={instrumentType:"FUTURE",symbol,currency:"USD",regularMarketPrice:symbol==="GC=F"?3150:72,regularMarketTime:1788573900};
 if(outcome==="mixup")meta.symbol="OTHER";
 if(outcome==="equity")meta.instrumentType="EQUITY";
 if(outcome==="fx")meta.currency="EUR";
 return {ok:true,json:async()=>({chart:{result:[{meta}]}})};
}
const {watchCommodities147,Eu,Ok,commodities147}=Function("fetch","window","document","Date",
 js.slice(from,end)+";return {watchCommodities147,Eu,Ok,commodities147}")(get,appWindow,doc,class extends Date {static now(){return now}});
const [gold,oil]=commodities147;
assert.equal(Ok(gold),"GC=F");assert.equal(Ok(oil),"CL=F");
assert.equal(Ok({kind:"stock-us",symbol:"CL"}),"CL");
assert.throws(()=>Ok({...gold,symbol:"GC/escape"}));
const drain=()=>new Promise(r=>setImmediate(r));
const stop=watchCommodities147(update=>{current=update(current)});
now+=100;await drain();
assert.equal(current.GC.price,3150);
assert.equal(current.CL.price,72);
assert.equal(current.GC.changePercent,undefined);
assert.equal(calls.length,2);
now+=29900;tick();await drain();
assert.equal(calls.length,4,"First 30-second tick must retrieve both quotes");
doc.hidden=true;now+=30000;tick();await drain();assert.equal(calls.length,4);
doc.hidden=false;visibility();await drain();assert.equal(calls.length,6);
for(const value of ["mixup","equity","fx"]){
 outcome=value;await assert.rejects(Eu(gold));
}
outcome="lag";current={};tick();await drain();
assert.equal(current.CL.price,72);
assert.equal(current.GC,undefined);
stop();pending();await drain();
assert.equal(current.GC,undefined);
assert.equal(tick,null);assert.equal(visibility,null);
console.log("PASS 30s foreground poll, independent responses, symbol, currency, instrument, missing close and teardown");
