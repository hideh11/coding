// Offline KIS overseas futures request-contract and retry tests.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const js=readFileSync(process.argv[2],'utf8'),start=js.indexOf('let onefolioMarketQueue='),end=js.indexOf('async function dw(e,a,t)',start);
assert(start>=0&&end>start);
const calls=[];
let responses=[];
async function fetch(url,opts){
  calls.push([url.pathname,opts.headers.tr_id,Object.fromEntries(url.searchParams),opts.method]);
  const [status=200,payload={}]=responses.shift()||[];
  return new Response(typeof payload==='string'?payload:JSON.stringify({rt_cd:'0',...payload}),{status});
}
const dv=new Function('fetch',js.slice(start,end)+`
  const ow=()=>{},tn=()=>0,Xa=()=>{},od=async()=>({accessToken:'offline'}),iv={real:'https://example.invalid'},
    Da=x=>x==null?null:Number(x),X=x=>Number(x)||0,da=x=>Array.isArray(x)?x[0]:x,bn=x=>x||[],
    mt=()=>'20261221',Zu=x=>x,Ml=()=>'',uw=(obj,status)=>'HTTP '+status,td=async()=>({priceScale:1}),
    pw=(_,params,request)=>request('/uapi/overseas-futureoption/v1/trading/order','OTFM3001U',{},'POST');
  return dv;
`)(fetch);
const request=(action,kind='future-us')=>dv({action,credentials:{productCode:'08',environment:'real',appKey:'mock',appSecret:'mock'},
  params:{instrument:{symbol:kind==='future-us'?'ESM27':'OESM27 C4000',exchange:'CME',kind},count:80}});
const row=(data_date)=>({data_date,last_price:'52'});
responses=[[200,{output1:{index_key:'next'},output2:[row('20261220'),row('20261219')]}],
           [200,{output1:[{index_key:'next'}],output2:[row('20261219'),row('20261218')]}]];
assert.deepEqual((await request('candles')).data.map(x=>x.time),['20261218','20261219','20261220']);
assert.equal(calls.length,2);
assert.deepEqual(calls[0],['/uapi/overseas-futureoption/v1/quotations/daily-ccnl','HHDFC55020100',
  {SRS_CD:'ESM27',EXCH_CD:'CME',START_DATE_TIME:'',CLOSE_DATE_TIME:'20261221',QRY_TP:'Q',QRY_CNT:'40',QRY_GAP:'',INDEX_KEY:''},'GET']);
assert.equal(calls[1][2].INDEX_KEY,'next');assert.equal(calls[1][2].QRY_TP,'P');
responses=[[200,{output2:[row('20261220')]}]];
await request('candles','option-us');
assert.equal(calls.at(-1)[2].CLOSE_DATE_TIME,'');assert.equal(calls.at(-1)[2].SRS_CD,'OESM27 C4000');
calls.length=0;
responses=[[500,'not JSON'],[200,{output1:{last_price:'17.5'}}]];
assert.equal((await request('quote')).data.price,17.5);assert.equal(calls.length,2);
assert.deepEqual(calls[0],calls[1]);
calls.length=0;
responses=[[500,''],[500,'']];
await assert.rejects(request('book'),/선물 호가.*500/);assert.equal(calls.length,2);
calls.length=0;
responses=[[500,{msg_cd:'PERMISSION_DENIED'}]];
await assert.rejects(request('quote'),/선물 현재가/);assert.equal(calls.length,1);
calls.length=0;
responses=[[500,'']];
await assert.rejects(request('placeOrder'),/500/);assert.equal(calls.length,1);assert.equal(calls[0][3],'POST');
console.log('PASS futures daily, continuation, quote retry, error labels, option contract, no order retry');
