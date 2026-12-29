import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv[2],'utf8');
const start=src.indexOf('var gw="https://openapi.tossinvest.com"'),end=src.indexOf('async function yh(e)',start);
assert(start>0&&end>start);
const calls=[];
let fx=null;
const base={orderId:'order-1',symbol:'TEST',orderedAt:'2026-02-02T00:00:00Z',status:'PARTIAL_FILLED',side:'BUY',orderType:'LIMIT',price:'12.32',currency:'USD',quantity:'8',execution:{filledQuantity:'3',filledAt:'2026-02-02T00:00:11Z'}};
const {hv,Lw}=new Function('network',src.slice(start,end)+`
const tn=()=>1,Xa=()=>{},od=async()=>({accessToken:"offline"}),Bs=()=>[];
pv=network;
return {hv,Lw}`)(async(path,opts)=>{
 calls.push({path,opts});
 if(path.includes('holdings'))return {result:{items:[{symbol:"TEST",currency:"USD",marketCountry:"US",quantity:"3",averagePurchasePrice:"12",lastPrice:"13",marketValue:{amount:"39"},profitLoss:{amount:"3"}}]}};
 if(path.includes('exchange-rate')){if(!fx)throw Error('no FX');return {result:{midRate:fx}}}
 if(path.includes('orders?'))return {result:{orders:[base]}};
 return {result:{orderId:'updated'}};
});
const invoke=(action,params={})=>hv({action,credentials:{environment:'real',id:'acct',accountSeq:'1'},params}).then(r=>r.data);
const [us]=await invoke('orders');
assert.deepEqual(us,Lw(base));
assert(us.canRevise124&&us.canCancel124&&us.priceOnly124);
assert.equal(us.remaining124,5);
assert.equal(us.completed124,null);
assert.equal(Lw({...base,status:'FILLED'}).completed124,"2026-02-02 09:00:11 KST");
assert.equal(Lw({...base,status:'CANCELED',canceledAt:"2026-02-03T21:00:02+09:00"}).completed124,"2026-02-03 21:00:02 KST");
assert.equal(Lw({...base,status:'FILLED',execution:{}}).completed124,null);
const change=(order,revision124,instrument=order.instrument124)=>invoke("cancelOrder",{order,instrument,revision124});
const revision={price:12.33,quantity:5};
assert.equal((await change(us,revision)).id,"updated");
assert.equal(calls.at(-1).path,"/api/v1/orders/order-1/modify");
assert.equal(calls.at(-1).opts.method,"POST");
assert.deepEqual(JSON.parse(calls.at(-1).opts.body),{orderType:"LIMIT",price:"12.33",confirmHighValueOrder:false});
const kr=Lw({...base,currency:'KRW',symbol:'123456',price:'5000'});
await change(kr,{quantity:4,price:5050});
assert.deepEqual(JSON.parse(calls.at(-1).opts.body),{orderType:"LIMIT",quantity:"4",price:"5050",confirmHighValueOrder:false});
const before=calls.length;
for(const status of ['PENDING_CANCEL','PENDING_REPLACE','FILLED','CANCELED','REJECTED','REPLACED','OTHER']){
 const row=Lw({...base,status});assert(!row.canRevise124&&!row.canCancel124);await assert.rejects(change(row,revision));
}
for(const patch of [null,{...revision,price:12.333},{...revision,quantity:4},{...revision,quantity:6}])await assert.rejects(change(us,patch));
await assert.rejects(change(kr,{quantity:6,price:5050}));
await assert.rejects(change(us,revision,kr.instrument124));
assert.equal(calls.length,before);
await change(us,undefined);assert.equal(calls.at(-1).path,"/api/v1/orders/order-1/cancel");
const partial=await invoke('balance');
assert.equal(partial.holdings[0].quantity,3);assert.equal(partial.totalKRW,null);
fx=1400;assert.equal((await invoke('balance')).totalKRW,54600);
console.log("PASS Toss completion times, pending-only mutations, US price-only, KR quantity, FX fallback");
