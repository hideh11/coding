import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv[2],"utf8");
const original=src.split('yv();var Sv=')[0]+'yv();globalThis.api={ww,guard124,history124,inst124,Orders124};})();';
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.local/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
new Function(original)();
const credentials={id:crypto.randomUUID(),name:"Mock",productCode:"01",broker:"kis",accountNumber:"00000000",appKey:"example-key-simulation",appSecret:"example-secret-simulation",environment:"real"};
const o={symbol:"XYZ",id:"0012",side:"buy",price:100,status:"부분체결",quantity:10,filledQuantity:4,remaining124:6,canRevise124:true,canCancel124:true,priceOnly124:true,createdAt:"2026-12-21T00:00:00Z",cancelInfo:{kind:"stock-us",exchange:"NASD",ordDate:"20261221"}};
const instrument=await api.inst124(o,credentials);
const payload={credentials,instrument,orderId:o.id,expectedCreatedAt:o.createdAt,expectedOrdDate:o.cancelInfo.ordDate,expectedSide124:"buy",expectedQty124:10,expectedFilled124:4,expectedLeft124:6,expectedPrice124:100,confirmation:"revise",revision124:{quantity:6,price:102},requestId:crypto.randomUUID()};
const requests=[],calls=[];
let rows=[o];
const gate=api.ww(async (k,p)=>{calls.push(k);return {status:"claimed"}},async x=>{
 requests.push(x);return {data:x.action==="orders"?rows:{id:"fake"}}
});
const run=async obj=>{const result=await gate("/api/cancellations","POST",obj);const data=await result.json();return [result.status,data.error]};
assert.deepEqual(await run(payload),[200,undefined]);
assert.deepEqual(requests.map(x=>x.action),["orders","cancelOrder"]);
assert.deepEqual(requests[1].params.revision124,payload.revision124);
assert.deepEqual(calls,["intentPrepare","intentClaim","intentFinish"]);
requests.length=0;calls.length=0;
for(rows of [[],[o,o],[{...o,symbol:"ABC"}],[{...o,side:"sell"}],[{...o,price:99}],[{...o,remaining124:5,filledQuantity:5}],[{...o,remaining124:0,filledQuantity:10}],[{...o,status:"취소"}]]){
 assert.notEqual((await run(payload))[0],200)
}
rows=[o];
for(const p of [{confirmation:"cancel"},{revision124:{price:120,quantity:1}},{revision124:{price:100,quantity:6}},{expectedSide124:"sell"}]){
 assert.notEqual((await run({...payload,...p}))[0],200)
}
assert(!requests.some(x=>x.action==="cancelOrder"));assert.equal(calls.length,0);
assert.deepEqual(await run({...payload,revision124:undefined,confirmation:"cancel",requestId:crypto.randomUUID()}),[200,undefined]);
assert.equal(requests.at(-1).params.revision124,undefined);
const us=await api.history124(credentials,async (action,params)=>{if(!params.market)throw Error("unavailable");return [o]});
assert.equal(us.rows.length,1);assert.equal(us.errors.length,1);
const both=await api.history124({broker:"toss"},async (action,params)=>params.status==="OPEN"?[o]:[{...o,id:"2",status:"FILLED"}]);
assert.equal(both.rows.length,2);
console.log("PASS simulated order revision, cancellation, fresh checks, rejection before mutation and account history");
const state=[],effects=[];let index=0;
const hooks={
 useRef(init){return state[index++]??={current:init}},
 useState(init){const k=index++;if(!(k in state))state[k]=init;return [state[k],v=>state[k]=typeof v==="function"?v(state[k]):v]},
 useEffect(fn){if(!state[index++]){state[index-1]=true;effects.push(fn)}}
};
globalThis.document={addEventListener(){},removeEventListener(){},hidden:false};
const jsx=(type,props,key)=>({type,props,key});
const widget=new Function("A","o","re",src.slice(src.indexOf("function left124("),src.indexOf("function ih(){"))+";return Orders124")(hooks,{jsx,jsxs:jsx,Fragment:"div"},String);
let page,mutations=0;
const finished={...o,id:"987",status:"체결",filledQuantity:10,remaining124:0,completed124:"2026-12-21 15:10:45",canRevise124:false,canCancel124:false};
const props={account:credentials,read:async (a,p)=>p.market?[o,finished]:[],mutate:async(d,r)=>{mutations++;assert.equal(d.id,o.id);assert.deepEqual(r,{price:103,quantity:6});return {}},epoch:{current:1},refresh:()=>{}};
const walk=node=>Array.isArray(node)?node.flatMap(walk):node?.props?[node,...walk(node.props.children)]:[];
function render(){index=0;page=walk(widget(props))}
const btn=label=>page.find(v=>v.type==="button"&&v.props.children===label);
const row=n=>page.filter(v=>v.props.className==="orderRow124")[n];
render();const stop=effects[0]();await new Promise(r=>setImmediate(r));render();
row(1).props.onClick();render();
assert(page.some(n=>n.props.children==="체결 완료 · 2026-12-21 15:10:45"));assert(!btn("잔량 취소"));
row(0).props.onClick();render();assert(btn("잔량 취소"));assert(btn("주문 정정").props.disabled);
page.find(n=>n.type==="input").props.onChange({target:{value:"103"}});render();
assert(!btn("주문 정정").props.disabled);btn("주문 정정").props.onClick();render();
assert.equal(mutations,0);
const submit=btn("정정 요청 전송").props.onClick;
await Promise.all([submit(),submit()]);assert.equal(mutations,1);
stop();console.log("PASS completed detail, open controls, review, and rapid double tap");
