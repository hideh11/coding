// Synthetic KIS GET responses only, no real account, token or network.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const js=readFileSync(process.argv[2],'utf8'),start=js.indexOf('let onefolioMarketQueue='),end=js.indexOf('async function dw(e,a,t)',start);
assert(start>=0&&end>start);
const calls=[],queue=[];
async function fetch(url,opts){
  calls.push([url.pathname,opts.headers.tr_id,Object.fromEntries(url.searchParams),opts.method]);
  const [status,payload]=queue.shift()??[500,{msg_cd:'INVALID_REQUEST'}];
  return new Response(typeof payload==='string'?payload:JSON.stringify({rt_cd:'0',...payload}),{status});
}
const dv=new Function('fetch','setTimeout',js.slice(start,end)+`
  const ow=()=>{},tn=()=>0,Xa=()=>{},od=async()=>({accessToken:'offline'}),iv={real:'https://example.invalid'},
    Da=x=>x==null?null:Number(x),X=x=>Number(x)||0,da=x=>Array.isArray(x)?x[0]:x,bn=x=>x||[],
    mt=()=>'20271221',Zu=x=>x,Ml=()=>'',uw=(obj,status)=>'HTTP '+status,td=async()=>({priceScale:1});
  return dv;
`)(fetch,(fn,ms)=>ms===2200?null:queueMicrotask(fn));
const req=(action='quote',id='',symbol='MESH27')=>dv({action,credentials:{id,productCode:'08',environment:'real',appKey:'mock',appSecret:'mock'},
  params:{instrument:{symbol,exchange:'CME',kind:'future-us'}}});
const book=[200,{output1:[{last_price:'5700.25',prev_price:'5600',lowp_rice:'5510'}],output2:[{ask_price:'5710',bid_price:'5699'}]}];
queue.push([500,'oops'],[500,'oops'],book);
const value=(await req()).data;
assert.equal(value.price,5700.25);
assert.equal(value.change,100.25);
assert.equal(value.low,5510);
assert.equal(value.symbol,'MESH27');
assert.match(value.source,/호가/);
assert.deepEqual(calls.at(-1),['/uapi/overseas-futureoption/v1/quotations/inquire-asking-price','HHDFC86000000',{SRS_CD:'MESH27'},'GET']);
calls.length=0;
queue.push([500,{msg_cd:'SERVER_TEMP'}],book);
const [q,b]=await Promise.all([req('quote','a'),req('book','a')]);
assert.equal(q.data.price,5700.25);assert.equal(b.data.asks[0].price,5710);assert.equal(calls.length,2);
queue.push([200,{output1:{last_price:''}}],[200,{output1:{last_price:'-2'}}]);
assert.equal((await req('quote','other')).data.price,-2);
queue.push([200,{}],[200,{output1:{last_price:1,srs_cd:'OTHER'}}]);
await assert.rejects(req(),/종목코드 불일치/);
queue.push([500,''],[500,''],[200,{output1:{ask_price:20,bid_price:19}}]);
await assert.rejects(req(),/선물 현재가.*500.*선물 호가.*현재가 없음/);
calls.length=0;
queue.push([500,{msg_cd:'PERMISSION_DENIED'}],[403,{msg1:'접근 권한 없음'}]);
await assert.rejects(req(),/선물 현재가/);
await assert.rejects(req(),/403/);
assert.equal(calls.length,2);
assert.equal(queue.length,0);
console.log('PASS futures last trade fallback, book sharing, account isolation, missing price and permission checks');
