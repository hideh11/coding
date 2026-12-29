"""Separate overseas option, equity-option and futures master failures."""
from pathlib import Path

def patch(source):
    def sub(old,new):
        nonlocal source
        if source.count(old)!=1: raise ValueError(old)
        source=source.replace(old,new)
    def read(name):
        return Path(__file__).with_name(name).read_text(encoding="utf8")
    sub('let y=new ReadableStream({start(g){g.enqueue(T),g.close()}});return{stream:s===8?y.pipeThrough(new DecompressionStream("deflate-raw")):y,expectedBytes:i}',
        'return{crc:t.getUint32(r+16,true),stream:s===8?rawStream151(T,i):new ReadableStream({start(g){g.enqueue(T),g.close()}}),expectedBytes:i}')
    i=source.index('async function $c(e,a=!1){')
    j=source.index('async function*ed(',i)
    fallback='function inflater151(){const exports={},module={exports};\n'+read("pako-inflate-2.1.0.js")+'\nreturn exports}\n'
    source=source[:i]+fallback+read("masters151.js")+'\n'+source[j:]
    sub('let e=new Map,a=[];for(let r of["ffcode.mst","focode.mst"]){let{stream:n,expectedBytes:u,at:s}=await $c(r);',
        '''let e=new Map,a=[];
const optional=optionalFront151($c("ffcode.mst"));
const required=await $c("focode.mst");
for(let r of["focode.mst","ffcode.mst"]){
 const master=r==="focode.mst"?required:await optional;
 if(!master)continue;
 let{stream:n,expectedBytes:u,at:s}=master;''')
    sub('return Wc={at:Date.now(),data:l},l','if(a.length===2)Wc={at:Date.now(),data:l};return l')
    sub('async function nearest149(){','''async function optionalFront151(promise){
  let timer;
  const deadline=new Promise(done=>{timer=setTimeout(()=>done(null),1800)});
  try{return await Promise.race([promise.catch(()=>null),deadline])}finally{clearTimeout(timer)}
}
async function nearest149(){''')
    sub('const near=stock?null:await nearest149();',
        'const near=stock?null:(await optionalFront151(nearest149())??{front:new Map(),at:Date.now()-Zp+30000});')
    sub('s=[];for(let c of fL(e.kind,e.market)){let{stream:i,expectedBytes:m,at:p}=await $c(c,a);',
        '''s=[];
const files151=fL(e.kind,e.market),max151=e.market==="stock-option"&&n&&u.length===6?500000:200;
let failed151=null;
for(let c of files151){
 let master;
 try{master=await $c(c,a)}catch(err){
   if(e.kind!=="option-us"||files151.length===1)throw err;
   failed151=err;continue;
 }
 let{stream:i,expectedBytes:m,at:p}=master;''')
    sub('if(s.push(h),s.length>=200)break}}if(s.length>=200)break}return s.sort(',
        'if(s.push(h),s.length>=max151)break}}if(s.length>=max151)break}if(failed151&&!s.length)throw failed151;return s.sort(')
    sub('for(let r of fL(a)){let{stream:n,expectedBytes:u,at:s}=await $c(r,!1);',
        '''let error151=null;
for(let r of fL(a)){
 let master;
 try{master=await $c(r,!1)}catch(err){
   if(a!=="option-us")throw err;
   error151=err;continue;
 }
 let{stream:n,expectedBytes:u,at:s}=master;''')
    sub('l.size===t.size))return l}}return l}var Wc,Is,','l.size===t.size))return l}}if(error151&&!l.size)throw error151;return l}var Wc,Is,')
    return source
