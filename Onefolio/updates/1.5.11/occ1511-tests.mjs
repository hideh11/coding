// Run with Node 24 and the APK's extracted assets/www/app.js.
// This test uses the production fetch bridge, entirely synthetic tabular data
// and a local virtual clock. No access to any account, network or stored data.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setImmediate as turn} from 'node:timers/promises';

const source=readFileSync(process.argv[2],'utf8');
const stop=source.indexOf('yv();var Sv=');
assert(stop>0,'Expected Onefolio entry point');
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.invalid/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>{throw Error('External requests disabled')};
const start=Date.parse('2026-12-29T14:00:00Z');
let now=start;
Date.now=()=>now;

const timers=new Map(),delays=[];
let counter=0;
globalThis.setTimeout=(fn,ms,...args)=>{
  const key=++counter;
  timers.set(key,{fn,ms,args,at:now+ms});
  delays.push(ms);
  return key;
};
globalThis.clearTimeout=key=>timers.delete(key);
async function pass(ms){
  const target=now+ms;
  for(let count=0;count<100;++count){
    const entry=[...timers].filter(([,v])=>v.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];
    if(!entry){now=target;await turn();return}
    const [key,{fn,args,at}]=entry;
    now=at;timers.delete(key);fn(...args);
    await turn();
  }
  assert.fail('Unexpected timer loop');
}

const requests=[];
const replies=[];
function send(id,{status=200,text=''}) {
  const data={status,headers:{'content-type':'application/octet-stream'},
    bodyBase64:Buffer.from(text).toString('base64')};
  window.__onefolioNativeResult(id,{ok:true,data});
}
window.OnefolioAndroid={request(id,raw){
  requests.push({id,at:now,message:JSON.parse(raw)});
  const response=replies.shift();
  if(response?.wait)return;
  queueMicrotask(()=>send(id,response??{status:418}));
}};
const api=new Function(source.slice(0,stop)+
  'yv();globalThis.occTest1511={parseOcc149,occChain151};})();return globalThis.occTest1511')();
const parse=api.parseOcc149;
const load=(symbol,force=false)=>api.occChain151(symbol,()=>true,force);
const title=root=>'Series Search Results for '+root;
const columns='ProductSymbol\tyear\tMonth\tDay\tInteger\tDec\tC/P\tCall\tPut\tPosition Limit\t';
const line=(root,k,call,put,side='C P')=>
  [root+'  ','',2027,1,15,k,'000',side,call,put,9000000].join('\t');
function report(root){
  return ['\uFEFF   ', '  '+title(root)+'  ','','Products for this option symbol are traded on: ',
    'CBOE','', '\t\tSeries/contract\t\tStrike\t\t\tOpen Interest\t',columns,
    line(root,100,17,23),line(root,101,0,''),line(root,102,'',9),
    line(root,103,5,99,'C'),line(root,104,'',''),line(root+'1',105,300,301),
    line('OTHER',106,999,999)].join('\r\n')+'\r\n';
}
const sample=report('SPY');
const expected=new Map([
 ['2027-01-15|100000|call',17],['2027-01-15|100000|put',23],
 ['2027-01-15|101000|call',0],['2027-01-15|102000|put',9],
 ['2027-01-15|103000|call',5]
]);
assert.deepEqual(parse('SPY',sample),expected,'BOM, leading spaces, empty fields, zero OI and standard symbols');
assert.equal(parse('QQQ',sample).size,0);
function valid(chain,root) {
  assert.equal(chain.rows.length,expected.size);
  assert.equal(chain.books.size,expected.size);
  for(const item of chain.rows) {
    assert.equal(item.root,root);assert.equal(item.kind,'stock');
    const key=[item.expiry,item.strike*1000,item.side].join('|');
    assert.equal(chain.books.get(item.symbol)?.oi,expected.get(key),key);
  }
}
function check(startAt,root,n){
  assert.equal(requests.length-startAt,n,root+' request count');
  for(const {message:q} of requests.slice(startAt)){
    assert.equal(q.action,'http');assert.equal(q.method,'GET');
    assert.equal(q.url,'https://marketdata.theocc.com/series-search?symbol='+root+'&symbolType=O&exchange=ALL&submit=Go');
    assert.deepEqual(q.headers,{});assert.equal('body' in q,false);
  }
}
// A response delayed by 25.5 seconds must reach both callers without a retry.
replies.push({wait:true});
const first=load('SPY'),shared=load('SPY');
await turn();check(0,'SPY',1);
assert(delays.includes(50000),'50-second OCC timeout');
await pass(25500);
send(requests[0].id,{text:sample});
for(const chain of await Promise.all([first,shared]))valid(chain,'SPY');
valid(await load('SPY'),'SPY');check(0,'SPY',1);

// Return real HTTP codes to the caller. Never retry access denial or throttling.
for(const [root,status] of [['META',403],['QQQ',429]]){
  const offset=requests.length;
  replies.push({status});
  const rejection=assert.rejects(load(root,true),new RegExp('HTTP\\s*'+status));
  await turn();await pass(1800);await rejection;
  check(offset,root,1);
}
{
  const root='NVDA',offset=requests.length;
  replies.push({status:503},{text:report(root)});
  const pending=load(root);
  await turn();await pass(799);check(offset,root,1);
  await pass(1);valid(await pending,root);check(offset,root,2);
  assert.equal(requests[offset+1].at-requests[offset].at,800);
}
{
  const root='IBM',offset=requests.length;
  replies.push({wait:true},{text:report(root)});
  const pending=load(root);
  await turn();await pass(49999);check(offset,root,1);
  await pass(1);await pass(800);
  valid(await pending,root);check(offset,root,2);
  assert.equal(requests[offset+1].at-requests[offset].at,50800);
  // An old native response must not replace the successful retry.
  send(requests[offset].id,{text:report('OTHER')});
  await turn();valid(await load(root),root);check(offset,root,2);
}
{
  // Even a persistent server-side failure gets only one retry.
  const root='INTC',offset=requests.length;
  replies.push({status:503},{status:503});
  const failed=assert.rejects(load(root,true),/HTTP\s*503/);
  await turn();await pass(2800);await failed;
  check(offset,root,2);
}
for(const [root,bad,reason] of [
 ['AMD','<!doctype html><html><body>Service unavailable</body></html>',/웹페이지/],
 ['MSFT',title('MSFT')+'\n\n'+columns+'\n',/미결제약정|옵션 목록/],
 ['GOOG',report('SPY'),/미결제약정|응답/],
 ['TSLA','No series found for TSLA.',/목록이 없/],
 ['CSCO','',/비어/],
 ['BABA',report('BABA').replaceAll('2027','2026'),/만기/]
]){
  const offset=requests.length;
  replies.push({text:bad});
  const rejected=assert.rejects(load(root),reason);
  await turn();await pass(2000);await rejected;
  check(offset,root,1);
  replies.push({text:report(root)});
  valid(await load(root),root);
  check(offset,root,2);
}
assert.equal(replies.length,0);
assert.equal(timers.size,0,'No hanging timeouts');
console.log('PASS OCC native GET, 25.5s response, timeout and 503 retry, 403/429 handling, tabular parsing, bad responses and cache recovery');
