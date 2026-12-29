// Offline WebView test. All accounts and quotes are synthetic. No broker connection.
'use strict';
const {chromium}=require('playwright'),{join}=require('node:path');
const assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const dir=process.argv[2],origin='https://onefolio.local';
const js=readFileSync(join(dir,'app.js'),'utf8')
 .replace('let Vv=async()=>','window.nav151={account:i, accounts:c, balances:k, go:Tt, pick:Dr, page:e, stock:f, acct:W, qty:Ju,price:wt,valid:Rs.safeParse(f).success};let Vv=async()=>')
 .replace(/let (?:At|direct153)=async\(d,x=\{\},b=W\)=>\{/,start=>start+'return window.navRead(d,x,b);')
 .replace('await mL({kind:item.kind,market:stock?undefined:item.exchange},false,item.symbol)','await window.navResolve(item)');
function install(){
 let stored=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
 window.OnefolioAndroid={request(id,payload){
  const m=JSON.parse(payload),data={};
  if(m.action==='storageGet')data.value=stored;
  if(m.action==='storageSet')stored=m.value;
  if(m.action==='http')Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
  queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
 }};
 window.actions=[];
 window.moves=[];
 const first={id:'first',broker:'kis',name:'연금 외 종합',productCode:'01',environment:'real'};
 window.accs=[first,{...first,id:'second',name:'토스증권',broker:'toss'},
   {...first,id:'third',name:'모의',environment:'paper'},{...first,id:'fourth',name:'파생',productCode:'08'}];
 const item={symbol:'SPY',kind:'stock-us',currency:'USD',averagePrice:100,price:125};
 const holdings=[
   [{...item,quantity:2,marketValue:250,profit:50},{...item,symbol:'AAPL',quantity:99000,profit:9999}],
   [{...item,quantity:0.5,marketValue:62.5,profit:12.5}],
   [{...item,quantity:30,marketValue:3750,profit:750}],[]];
 window.bal=window.accs.map((acc,i)=>({accountId:acc.id,asOf:new Date().toISOString(),currency:'KRW',usdKrw118:1300,
   allocationType:i===3?'derivative':'equity',holdings:holdings[i],stockRead153:{USD:true,KRW:true}}));
 window.navResolve=async item=>[{...item,exchange:item.kind==='stock-kr'?'KOSDAQ':'NASD',verified:true}];
 window.navRead=async(action,params,account)=>{
   window.actions.push(action);
   const symbol=params.instrument?.symbol,asOf=new Date().toISOString();
   if(action==='quote')return {symbol,price:account.broker==='toss'?83:64,asOf,bid:1,ask:2};
   if(action==='book')return {symbol,bids:[],asks:[],asOf};
   if(action==='buyingPower'){
     window.moves.push([symbol,account.id,params.price]);
     if(params.price===200&&account.id==='third')await new Promise(ok=>window.release153=ok);
     if(params.price===202&&account.id==='second')throw Error('unavailable');
     return {amount:account.id==='first'?1400:account.id==='second'?0:params.price,
       currency:params.price===203&&account.id==='third'?'KRW':'USD'};
   }
   if(action==='balance')return window.bal.find(x=>x.accountId===account.id);
   if(action==='symbols')return [{symbol:params.query,name:'Toss',kind:'stock-us',verified:true,currency:'USD',exchange:'NASDAQ'}];
   if(['candles','contracts','orders'].includes(action))return [];
   throw Error('Unsupported fixture action');
 };
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 const errors=[];
 try{
   const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:800},locale:'ko-KR',serviceWorkers:'block'});
   page.setDefaultTimeout(12000);
   page.on('pageerror',e=>{errors.push(String(e));console.error(String(e))});
   await page.route('**/*',route=>{
     const u=new URL(route.request().url()),file=u.pathname.slice(1)||'index.html';
     if(u.origin!==origin||!['index.html','app.js','app.css','favicon.svg'].includes(file))return route.abort();
     if(file==='app.js')return route.fulfill({contentType:'text/javascript',body:js});
     return route.fulfill({path:join(dir,file)});
   });
   await page.clock.setFixedTime(new Date('2026-12-29T16:00:00Z'));
   await page.addInitScript(install);
   await page.goto(origin+'/');
   await page.waitForFunction(()=>!!window.nav151);
   await page.evaluate(()=>window.nav151.account(window.accs));
   await page.waitForFunction(()=>window.nav151.accounts.length===4);
   await page.evaluate(()=>window.nav151.go('trading'));
   await page.waitForFunction(()=>window.nav151.page==='trading'&&window.nav151.stock.symbol==='SPY');
   const panel=page.locator('.stock153').first();
   await panel.waitFor();
   const cells=panel.locator('[data-power]');
   await cells.last().filter({hasText:'83.00 USD'}).waitFor();
   assert.deepEqual(await cells.allInnerTexts(),['1,400.00 USD','0.00 USD','83.00 USD']);
   assert.deepEqual(await panel.locator('[data-holding=quantity] strong').allInnerTexts(),['2.5주','30주']);
   assert.deepEqual(await panel.locator('[data-holding=profit] strong').allInnerTexts(),['+62.50 USD','+750.00 USD']);
   assert.deepEqual(await panel.locator('[data-holding=rate]').allInnerTexts(),['+25.00%','+25.00%']);
   assert.equal(await page.evaluate(()=>window.nav151.acct.id),'first');
   assert.match(await page.locator('.quote-source').first().innerText(),/토스/);
   const price=page.getByLabel('주문 가격',{exact:true});
   assert.equal(await price.inputValue(),'83');
   await price.fill('200');
   await page.waitForFunction(()=>window.moves.some(q=>q[1]==='third'&&q[2]===200));
   await price.fill('201');
   await cells.last().filter({hasText:'201.00 USD'}).waitFor();
   await page.evaluate(()=>window.release153());
   await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
   assert.equal(await cells.last().innerText(),'201.00 USD');
   await price.fill('202');
   await cells.nth(1).filter({hasText:'—'}).waitFor();
   assert.equal(await cells.first().innerText(),'1,400.00 USD');
   await price.fill('203');
   await cells.last().filter({hasText:'—'}).waitFor();
   assert(!await page.evaluate(()=>window.moves.some(x=>x[1]==='fourth')));
   assert(!await page.evaluate(()=>window.actions.some(x=>/order/i.test(x)&&x!=='orders')));
   await panel.getByRole('button',{name:'보유량 및 주문가능금액 새로고침'}).click();
   await cells.last().filter({hasText:'—'}).waitFor();
   for(const width of [320,360,393,768]){
     await page.setViewportSize({width,height:850});
     const clips=await panel.evaluate(el=>[el,...el.querySelectorAll('strong,small,button')].filter(node=>
       node.clientWidth&&node.scrollWidth>node.clientWidth+1).map(x=>x.textContent.slice(0,40)));
     assert.deepEqual(clips,[]);
     if(process.env.QA_SCREEN_DIR)await panel.screenshot({path:join(process.env.QA_SCREEN_DIR,'stock153-'+width+'.png')});
   }
   await page.evaluate(()=>window.nav151.account([]));
   await panel.getByText('연결된 주식 계좌가 없습니다.').waitFor();
   assert.deepEqual(errors,[]);
   console.log('PASS stock order panel, separated simulations, zero power, refresh, partial failure, price change cancellation, mobile widths, no submission');
 } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
