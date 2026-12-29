// Isolated mobile UI check. The price, account and confirmation read paths
// are simulated in memory. External network, order submission and device
// storage are unavailable in this test.
'use strict';
const {chromium}=require('playwright'),{join}=require('node:path');
const assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const dir=process.argv[2],origin='https://onefolio.local';
const js=readFileSync(join(dir,'app.js'),'utf8')
 .replace('let Vv=async()=>','window.state155={setAccounts:i,accounts:c,go:Tt,pick:Dr,page:e,stock:f,acct:W,qty:Ju,price:wt,confirmed:pe,active:An.current,power:ma,busy:_r,valid:Rs.safeParse(f).success};let Vv=async()=>')
 .replace(/let direct153=async\(d,x=\{\},b=W\)=>\{/,start=>start+'return window.market155(d,x,b);')
 .replace('await mL({kind:item.kind,market:stock?undefined:item.exchange},false,item.symbol)','await window.symbol155(item)')
 .replace('await aL(I,W,Ea.current.get(W.id))','await window.preview155(I,W)')
 .replace('await tL(pe.intentId,pe.draft,d,Ea.current.get(d.id))','await window.forbidden155()');
for(const name of ['state155','market155','preview155','forbidden155'])assert(js.includes('window.'+name));
function install(){
 let stored=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
 window.calls155=[];window.previews155=[];window.blocked155=0;
 window.forbidden155=()=>{window.blocked155++;throw Error('Submission blocked')};
 window.OnefolioAndroid={request(id,payload){
  const m=JSON.parse(payload),data={};
  if(m.action==='storageGet')data.value=stored;
  if(m.action==='storageSet')stored=m.value;
  if(m.action==='http')Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
  queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
 }};
 const first={id:'one',broker:'kis',name:'주식 계좌',productCode:'01',environment:'real'};
 window.accounts155=[first,{...first,id:'two',name:'주식 계좌',broker:'toss'},
   {...first,id:'three',name:'연습용',environment:'paper'},{...first,id:'four',name:'파생',productCode:'08'}];
 const item={symbol:'SPY',kind:'stock-us',currency:'USD',averagePrice:100,price:125};
 const shares=[1,2,50,0];
 const balances=window.accounts155.map((a,i)=>({accountId:a.id,asOf:new Date().toISOString(),currency:'KRW',usdKrw118:1300,
   allocationType:i===3?'derivative':'equity',stockRead153:{USD:true,KRW:true},
   holdings:[{...item,quantity:shares[i],marketValue:125*shares[i],profit:25*shares[i]}]}));
 window.symbol155=async item=>[{...item,exchange:'NASD',verified:true}];
 window.preview155=async(draft,a)=>{
   window.previews155.push({owner:a.id,id:draft.accountId,price:draft.price,qty:draft.quantity,symbol:draft.instrument.symbol});
   return {intentId:'display-only'};
 };
 window.market155=async(action,params,account)=>{
   const symbol=params.instrument?.symbol,asOf=new Date().toISOString(),id=account.id;
   window.calls155.push([action,id,symbol,params.price]);
   if(action==='quote'){
     if(window.holdQuote155===id)await new Promise(ok=>window.resumeQuote155=ok);
     return {symbol,price:account.broker==='toss'?83:64,asOf,bid:1,ask:2};
   }
   if(action==='book')return {symbol,bids:[],asks:[],asOf};
   if(action==='buyingPower'){
     const amount=window.cash155[id];
     if(window.hold155===id&&params.price===171)await new Promise(ok=>window.resume155=ok);
     if(window.fail155===id)throw Error('금액 조회 불가');
     return {amount,currency:params.instrument.kind==="stock-kr"?"KRW":"USD",asOf};
   }
   if(action==='balance')return balances.find(x=>x.accountId===id);
   if(action==='symbols')return [{symbol:params.query,name:'주식',kind:'stock-us',verified:true,currency:'USD',exchange:'NASDAQ'}];
   if(['candles','contracts','orders'].includes(action))return [];
   if(/order/i.test(action))window.forbidden155();
   throw Error('Unexpected action '+action);
 };
 window.cash155={one:1400,two:0,three:250};
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 const errors=[];
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:800},locale:'ko-KR',serviceWorkers:'block'});
 try{
   page.setDefaultTimeout(9000);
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
   await page.waitForFunction(()=>!!window.state155);
   await page.evaluate(()=>window.state155.setAccounts(window.accounts155));
   await page.waitForFunction(()=>window.state155.accounts.length===4);
   await page.evaluate(()=>window.state155.go('trading'));
   await page.waitForFunction(()=>window.state155.page==='trading'&&window.state155.stock.symbol==='SPY');
   const panel=page.locator('.stock153').first(),ticket=page.locator('.order-panel').first();
   await panel.waitFor();
   const rows=panel.locator('button.acct153'),cells=panel.locator('[data-power]');
   await cells.last().filter({hasText:'250.00 USD'}).waitFor();
   assert.equal(await rows.count(),3);
   assert.match(await rows.nth(0).innerText(),/주식 계좌 1/);
   assert.match(await rows.nth(1).innerText(),/주식 계좌 2/);
   assert.equal(await ticket.locator('select[aria-label="주문 및 조회 계좌"]').count(),0);
   assert.equal(await ticket.locator('.buying-power-summary').count(),0);
   assert.deepEqual(await cells.allInnerTexts(),['1,400.00 USD','0.00 USD','250.00 USD']);
   const price=page.getByLabel('주문 가격',{exact:true}),qty=page.getByLabel('주문 수량',{exact:true});
   const confirm=ticket.locator('button.order-submit');
   const settle=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
   async function selected(n){
     const id=['one','two','three'][n];
     await page.waitForFunction(id=>window.state155.acct.id===id,id);
     assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(p=>p.getAttribute('aria-pressed'))),
       [0,1,2].map(i=>String(n===i)));
     assert.equal(await panel.locator('.chosen153').count(),1);
     assert.equal(await panel.locator('.chosen153').getAttribute('aria-pressed'),'true');
   }
   await selected(0);
   await price.fill('171');
   await qty.fill('4');
   await rows.first().tap();
   await settle();
   assert.equal(await price.inputValue(),'171','tapping the selected account preserves the price');
   assert.equal(await qty.inputValue(),'4');
   await page.evaluate(()=>window.hold155='one');
   await price.fill('172');
   await price.fill('171');
   await page.waitForFunction(()=>!!window.resume155);
   await page.evaluate(()=>window.cash155.one=2200);
   await rows.nth(1).locator('[data-power]').tap();
   await selected(1);
   await cells.first().filter({hasText:'2,200.00 USD'}).waitFor();
   await page.evaluate(()=>window.resume155());
   await settle();
   assert.deepEqual(await cells.allInnerTexts(),['2,200.00 USD','0.00 USD','250.00 USD']);
   assert.equal(await page.evaluate(()=>window.state155.power.data.amount),0,'zero is a valid confirmed response');
   assert.equal(await page.evaluate(()=>window.calls155.filter(x=>x[0]==='book').at(-1)[1]),'two');
   await page.evaluate(()=>{window.hold155=null;window.cash155.two=777});
   await rows.nth(2).focus();
   await page.keyboard.press('Enter');
   await selected(2);
   await cells.nth(1).filter({hasText:'777.00 USD'}).waitFor();
   assert.equal(await page.evaluate(()=>window.state155.power.data.amount),250);
   assert.equal(await page.evaluate(()=>window.calls155.filter(x=>x[0]==='book').at(-1)[1]),'three');
   // A pending quote and a visible confirmation both lock account selection.
   const modal=page.locator('.modal-backdrop').filter({has:page.locator('.confirm-instrument')});
   const disabled=async()=>assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(p=>p.disabled)),[true,true,true]);
   await rows.first().tap();
   await selected(0);
   await cells.first().filter({hasText:'2,200.00 USD'}).waitFor();
   await page.evaluate(()=>window.holdQuote155='one');
   await confirm.click();
   await page.waitForFunction(()=>!!window.resumeQuote155);
   await disabled();
   await rows.nth(1).evaluate(node=>node.click());
   await settle();
   await selected(0);
   assert.deepEqual(await page.evaluate(()=>window.previews155),[]);
   assert.equal(await modal.count(),0);
   await page.evaluate(()=>{window.holdQuote155=null;window.resumeQuote155()});
   await modal.waitFor();
   await disabled();
   await rows.nth(1).evaluate(node=>node.click());
   await settle();
   await selected(0);
   assert.equal(await page.evaluate(()=>window.previews155.length),1);
   assert.equal(await page.evaluate(()=>window.previews155[0].id),'one');
   assert.match(await modal.locator('.confirm-instrument + .secondary').innerText(),/주식 계좌 1/);
   await modal.getByLabel('닫기').click();
   await rows.nth(1).tap();
   await selected(1);
   await cells.nth(1).filter({hasText:'777.00 USD'}).waitFor();
   await price.fill('100');
   await qty.fill('2');
   await confirm.click();
   await page.locator('.confirm-instrument').waitFor();
   assert.deepEqual(await page.evaluate(()=>window.previews155.slice(1)),
     [{owner:'two',id:'two',price:100,qty:2,symbol:'SPY'}]);
   assert.match(await page.locator('.confirm-instrument + .secondary').innerText(),/주식 계좌 2/);
   await modal.getByLabel('닫기').click();
   assert.equal(await page.locator('.confirm-instrument').count(),0);
   // A failed buying-power lookup must leave the other account selectable.
   await page.evaluate(()=>window.fail155='one');
   await price.fill('130');
   await cells.first().filter({hasText:'—'}).waitFor();
   assert.equal(await cells.nth(1).innerText(),'777.00 USD');
   assert.equal(await rows.first().locator('button,a,select').count(),0);
   await rows.first().tap();
   await selected(0);
   await cells.first().filter({hasText:'—'}).waitFor();
   await cells.nth(1).filter({hasText:'777.00 USD'}).waitFor();
   assert.equal(await page.evaluate(()=>window.previews155.length),2);
   assert(!await page.evaluate(()=>window.calls155.some(x=>x[0]==='buyingPower'&&x[1]==='four')));
   // Holding shortcuts preserve the explicit account for Korean stocks too.
   await page.evaluate(()=>{
     window.fail155=null;
     window.state155.pick({kind:'stock-kr',name:'국내 예시',exchange:'KOSDAQ',symbol:'123456',currency:'KRW',verified:true},'two',true);
   });
   await selected(1);
   await cells.nth(1).filter({hasText:'777원'}).waitFor();
   await rows.first().tap();
   await selected(0);
   await cells.nth(0).filter({hasText:'2,200원'}).waitFor();
   // The derivative ticket still needs its own account list.
   await page.evaluate(()=>window.state155.pick({kind:'option-us',symbol:'5EBZ26 C7500',name:'상품 예시',
     strike:7500,optionUnderlyingType:'future',currency:'USD',expiry:'2026-12',
     underlying:'ES',exchange:'CME',verified:true,optionType:'call'},'four'));
   await page.waitForFunction(()=>window.state155.page==='derivatives'&&window.state155.acct.id==='four');
   await ticket.locator('select[aria-label="주문 및 조회 계좌"]').waitFor();
   assert.equal(await ticket.locator('.buying-power-summary').count(),1);
   assert.equal(await page.locator('.stock153').count(),0);
   assert.equal(await page.evaluate(()=>window.blocked155),0);
   assert.deepEqual(errors,[]);
   console.log('PASS tap and keyboard, zero and updated balances, late buying power, failed reads, preflight and modal lock, selected-account confirmation only, KR/US, derivative selector, no submission');
 } catch(error){
   console.error(await page.evaluate(()=>({state:window.state155,body:document.querySelector('.order-panel')?.innerText,calls:window.calls155?.slice(-10)})));
   throw error;
 } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
