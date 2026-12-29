// Standalone exercise of the equity option ticket. Local fixtures only.
'use strict';
const {chromium}=require('playwright'),{join}=require('node:path');
const assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const dir=process.argv[2],origin='https://onefolio.invalid';
const js=readFileSync(join(dir,'app.js'),'utf8')
 .replace('let Vv=async()=>','window.screen1510={account:i,ready:!!c.length,pick:Dr};let Vv=async()=>')
 .replace('let direct153=async(d,x={},b=W)=>{','let direct153=async(d,x={},b=W)=>{return window.data1510(d,x);')
 .replace('function Jp(e,a){','function Jp(e,a){if(e.symbol==="DEMO"&&a==="1d")return window.prices1510;');
function install(){
 let stored=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
 window.OnefolioAndroid={request(id,payload){
   const m=JSON.parse(payload),data={};
   if(m.action==='storageGet')data.value=stored;
   if(m.action==='storageSet')stored=m.value;
   if(m.action==='http')Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
   queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
 }};
 window.actions=[];window.sparse=false;
 const times=['2026-12-18','2026-12-21','2026-12-23','2026-12-29'];
 window.prices1510=times.map((time,i)=>({time,close:[100,100,103,104][i]}));
 window.data1510=async(action,params)=>{
   const symbol=params.instrument?.symbol,asOf=new Date().toISOString();
   window.actions.push([action,symbol,params.interval]);
   if(action==='quote')return {symbol,bid:3,ask:4,price:245,asOf,expiry:'2027-01-15'};
   if(action==='book')return {symbol,bids:[{price:3,quantity:10}],asks:[{price:4,quantity:5}],asOf};
   if(action==='buyingPower')return {amount:300,currency:'USD'};
   if(action==='candles'&&params.interval==='1d'){
     if(!window.sparse)await new Promise(resolve=>window.giveDaily1510=resolve);
     const amounts=[2.209617605345367,3.131434671921149,2.5,9];
     return times.map((time,i)=>({time,open:1,low:.5,high:10,close:amounts[i],volume:i===2||i===1&&window.sparse?0:120}));
   }
   if(['candles','contracts','symbols','orders'].includes(action))return [];
   throw Error('Unexpected fixture action');
 };
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 const errors=[];
 const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:360,height:800},
   timezoneId:"Asia/Seoul",locale:'ko-KR',serviceWorkers:'block'});
 try{
   page.setDefaultTimeout(6500);
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',route=>{
     const u=new URL(route.request().url()),file=u.pathname.slice(1)||'index.html';
     if(u.origin!==origin||!['index.html','app.js','app.css','favicon.svg'].includes(file))return route.abort();
     if(file==='app.js')return route.fulfill({contentType:'text/javascript',body:js});
     return route.fulfill({path:join(dir,file)});
   });
   await page.clock.setFixedTime(new Date('2026-12-29T16:00:00Z'));
   await page.addInitScript(install);await page.goto(origin+'/');
   await page.waitForFunction(()=>!!window.screen1510);
   await page.evaluate(()=>window.screen1510.account([{id:'demo',broker:'kis',name:'Offline',productCode:'08',environment:'real'}]));
   await page.waitForFunction(()=>window.screen1510.ready);
   const pick=symbol=>page.evaluate(symbol=>{
     window.screen1510.pick({symbol,name:'Fixture',kind:'option-us',currency:'USD',expiry:'2027-01-15',
       underlying:'DEMO',strike:100,optionType:'call',verified:true,optionUnderlyingType:'stock',exchange:'OPRA'});
   },symbol);
   await pick('DEMOF27 C100');
   await page.waitForFunction(()=>!!window.giveDaily1510);
   const field=page.getByLabel('이론가 연 변동성',{exact:true});
   const panel=page.locator('.option-theory');
   await page.locator('.periods141').getByRole('button',{name:'5분',exact:true}).click();
   await page.evaluate(()=>window.giveDaily1510());
   await panel.getByText(/30일 평균 IV · 2일/).first().waitFor({state:'attached'});
   assert(Math.abs(Number(await field.inputValue())-25)<.02,await field.inputValue());
   assert.equal(await page.evaluate(()=>window.actions.filter(v=>v[0]==='candles'&&v[2]==='1d').length),1);
   assert.equal(await page.getByLabel('주문 가격',{exact:true}).inputValue(),'3.5');
   await page.evaluate(()=>window.sparse=true);
   await pick('NEWF27 C100');
   await panel.getByText(/30일 역사적 변동성/).first().waitFor({state:'attached'});
   const expected=100*Math.log(1.03)*Math.sqrt(252/2);
   assert(Math.abs(Number(await field.inputValue())-expected)<.01);
   assert.deepEqual(errors,[]);
   assert(!await page.evaluate(()=>window.actions.some(v=>/placeOrder|cancelOrder/.test(v[0]))));
   console.log("PASS equity option daily IV on an intraday chart, one daily request, stock HV, unchanged bid/ask midpoint");
 }catch(e){
   console.error(errors,await page.evaluate(()=>[window.actions?.slice(-12),document.querySelector('.option-theory')?.textContent]));
   throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
