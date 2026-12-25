// node history141-tests.mjs path/to/app.js [path/to/app.css]
// Set CHROMIUM_PATH to also exercise the packaged UI on a simulated phone.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';

const source=readFileSync(process.argv[2],'utf8');
const beforeUI=source.split('yv();var Sv=')[0];
assert(beforeUI.length<source.length);
assert(source.includes('o.jsx(History141,{state:t,update:l,unlocked:c'));
const accounts=['a','b','p'].map((id,i)=>({id,name:'Demo '+i,environment:i===2?'paper':'real',broker:'kis'}));
const snap=(id,timestamp,ids=['b','a'])=>({
 id,timestamp,source:'live',direct139:true,totalKRW:ids.length*100,
 accounts:ids.map(id=>({id,name:id,totalKRW:100,parts:{derivatives:0,stocks:80,cash:20}}))
});
const early='2024-02-28T14:59:59.999Z',midnight='2024-02-28T15:00:00.000Z';
const rows=[
 snap('before',early),snap('seoul','2024-02-28T23:59:59+09:00',['a','b']),
 snap('at',midnight),snap('after','2024-02-29T00:00:01+09:00'),snap('subset',early,['a']),
 snap('other',early,['b','x']),snap('duplicate',early,['a','a']),snap('superset',early,['a','b','p']),
 snap('separator',early,['a|b']),snap('bad','2024-02-30T00:00:00Z'),snap('unknown','2024-02-28T14:59:59'),
 {...snap('legacy','2024-02-28T14:59:59Z'),direct139:undefined}
];
const state={accounts,alerts:[],watchlist:[],preferences:{assetMinutes:10},snapshots:rows};
const expected=rows.slice(2,-1),date='2024-02-29';
const previousFetch=globalThis.fetch;
let disk,writes=0,fail=false;
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.local/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.OnefolioAndroid={request(id,payload){
 const x=JSON.parse(payload);
 assert.equal(x.key,'state');
 let data={};
 if(x.action==='storageSet'){
   if(fail){queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:false,error:'test'}));return}
   writes++;disk=x.value
 }else if(x.action==='storageGet')data.value=disk;
 else throw Error('Unexpected request '+x.action);
 queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
}};
function boot(){
 globalThis.fetch=previousFetch;
 new Function(beforeUI+'yv();globalThis.api141={historyReal141,historyDelete141,historyCutoff141,Qc,Jx};})();')();
 return globalThis.api141
}
const {historyReal141:group,historyDelete141:remove,historyCutoff141:cutoff,Qc,Jx}=boot();
const id=group(accounts);
assert.equal(id,group(accounts.toReversed()));
assert.equal(cutoff(date),Date.parse(midnight));
for(const bad of ['','20240229','2024-2-29','2023-02-29','2024-00-00','0000-01-01']){
 assert(Number.isNaN(cutoff(bad)));
 assert.equal(remove(state,id,bad),state);
}
for(const wrong of [null,group(accounts.slice(2)),group(accounts.slice(1)),group([accounts[0],accounts[0]])]){
 assert.equal(remove(state,wrong,date),state);
}
const changed={...state,accounts:accounts.slice(1)};
assert.equal(remove(changed,id,date),changed);
const demo={...snap('demo',early),source:'demo'};
const withDemo={...state,snapshots:[demo]};
assert.equal(remove(withDemo,id,date),withDemo);
const next=remove(state,id,date);
assert.deepEqual(next.snapshots,expected);
assert.deepEqual(remove(state,id,date,true).snapshots,[rows[2],rows[3],rows[9],rows[10]]);
assert.equal(remove(changed,id,date,true),changed);
assert.equal(remove(withDemo,id,date,true),withDemo);
assert.equal(remove(next,id,date),next);
assert.equal(state.snapshots[0].id,'before');
assert.deepEqual(remove({...state,snapshots:[rows[9],rows[10]]},id,'2025-01-01').snapshots,[rows[9],rows[10]]);
const concurrent=snap('fresh','2024-03-01T00:00:00Z');
const fresh={...state,snapshots:[...rows,concurrent],preferences:{...state.preferences,assetMinutes:1}};
const updated=remove(fresh,id,date);
assert.deepEqual(updated.snapshots,[...expected,concurrent]);
assert.equal(updated.preferences.assetMinutes,1);
const capped={...state,snapshots:Array.from({length:2000},(_,i)=>snap(String(i),i?midnight:early))};
assert.equal(remove(capped,id,date).snapshots.length,1999);
await Qc(state);
assert.equal((await Jx()).snapshots.length,rows.length);
fail=true;
await assert.rejects(Qc(next));
assert.equal((await Jx()).snapshots.length,rows.length);
fail=false;
await Promise.all([Qc(fresh),Qc(updated)]);
assert.equal(writes,3);
assert.deepEqual(await boot().Jx(),updated);
globalThis.fetch=previousFetch;
for(const k of ['window','location','OnefolioAndroid','addEventListener','removeEventListener','__onefolioNativeResult','api141'])delete globalThis[k];
console.log('PASS history KST cutoff, group isolation, concurrent updates, capacity, storage failure and restart');

if(process.env.CHROMIUM_PATH){
 const {chromium}=createRequire(import.meta.url)('playwright');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
   const context=await browser.newContext({isMobile:true,hasTouch:true,locale:'ko-KR',timezoneId:'America/Los_Angeles',viewport:{width:360,height:780}});
   const origin='https://onefolio.local',dir=dirname(process.argv[2]);
   const paths={'/':['text/html',join(dir,'index.html')],'/app.js':['application/javascript',process.argv[2]],
     '/app.css':['text/css',process.argv[3]||join(dir,'app.css')],'/favicon.svg':['image/svg+xml',join(dir,'favicon.svg')]};
   await context.route('**/*',route=>{
     const url=new URL(route.request().url());
     if(url.origin!==origin)return route.abort();
     if(url.pathname==='/seed')return route.fulfill({contentType:'text/html',body:'<title>Test</title>'});
     const file=paths[url.pathname];
     return file?route.fulfill({contentType:file[0]+';charset=UTF-8',body:readFileSync(file[1])}):route.abort()
   });
   const page=await context.newPage();
   page.setDefaultTimeout(10000);
   const errors=[];page.on('pageerror',err=>errors.push(err.message));
   await page.goto(origin+'/seed');
   const seed=source.slice(source.indexOf('function zp('),source.indexOf('async function Hp('));
   await page.evaluate(async ({seed,state})=>{
     const seal=new Function(seed+';return onefolioSeal')();
     const accts=state.accounts.slice(0,2).map((acct,i)=>({...acct,id:crypto.randomUUID(),productCode:'01',accountNumber:'0000000'+i,
       appKey:'example-key-'+i,appSecret:'example-secret-'+i}));
     const vault=await seal(accts);
     const accounts=accts.map(({name,environment,id,broker})=>({name,environment,id,broker}));
     const snapshots=state.snapshots.map(row=>({...row,accounts:row.accounts.map(a=>({...a,id:({a:accounts[0].id,b:accounts[1].id})[a.id]??a.id}))}));
     sessionStorage.setItem('state',JSON.stringify({...state,vault,accounts,snapshots}));
   },{seed,state:{...state,snapshots:[rows[0],rows[2],rows[4]]}});
   await page.addInitScript(()=>{
     window.OnefolioAndroid={request(id,payload){
       const x=JSON.parse(payload);let data={};
       if(x.action==='storageGet')data.value=sessionStorage.getItem(x.key);
       if(x.action==='storageSet')sessionStorage.setItem(x.key,x.value);
       if(x.action==='http')data={status:503,headers:{},bodyBase64:btoa('{}')};
       queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}))
     }}
   });
   await page.goto(origin+'/');
   const widget=page.locator('details.history141');
   const input=widget.getByLabel('삭제 기준일');
   const button=name=>widget.getByRole('button',{name,exact:true});
   const choose=button('기준일 이전 기록 삭제');
   const read=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('state')).snapshots.map(row=>row.id));
   const open=async()=>{
     await page.getByRole('button',{name:'자산 자세히 보기'}).click();
     await widget.locator('summary').click();
     await input.waitFor();
     assert.match(await widget.innerText(),/Demo 0 · Demo 1/);
     assert(await choose.isDisabled());
     await input.fill(date)
   };
   await open();
   await choose.click();
   assert.match(await widget.innerText(),/2024-02-29 00:00/);
   assert.match(await widget.innerText(),/복구할 수 없습니다/);
   await button('취소').click();
   assert.deepEqual(await read(),['before','at','subset']);
   await choose.click();
   await input.fill('2024-02-28');
   assert.equal(await button('삭제 확인').count(),0);
   assert(await choose.isDisabled());
   await input.fill(date);await choose.click();
   await widget.locator('summary').click();
   await widget.locator('summary').click();
   await choose.click();
   for(const width of [320,360,393]){
     await page.setViewportSize({width,height:780});
     assert(await widget.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth));
   }
   await button('삭제 확인').click();
   await widget.getByText('기준일 이전 기록이 없습니다.').waitFor();
   await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem('state')).snapshots.length===2);
   await page.reload();
   await open();
   assert(await choose.isDisabled());
   assert.deepEqual(await read(),['at','subset']);
   const include=widget.getByRole('checkbox',{name:'이전 계좌 조합의 기록도 포함'});
   assert(!await include.isChecked());
   await include.check();
   await choose.click();
   assert.match(await widget.innerText(),/모든 실전 계좌 조합에 적용합니다/);
   await include.uncheck();
   assert.equal(await button('삭제 확인').count(),0);
   await include.check();
   await choose.click();
   await button('삭제 확인').click();
   await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem('state')).snapshots.length===1);
   assert.deepEqual(await read(),['at']);
   assert.deepEqual(errors,[]);
   console.log('PASS mobile grouped history review, cancel, date reset, collapse, delete and full restart in non-Korean time zone');
 }finally{await browser.close()}
}
