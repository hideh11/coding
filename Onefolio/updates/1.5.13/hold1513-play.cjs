// Exercise the APK's actual holdings and order components. Use fabricated
// data at the account/market boundary and block every external request.
'use strict';
const {chromium}=require('playwright'),{join}=require('node:path');
const assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const dir=process.argv[2],origin='https://onefolio.invalid';
let js=readFileSync(join(dir,'app.js'),'utf8');
function inject(mark,body){
  assert.equal(js.split(mark).length,2,mark);
  js=js.replace(mark,()=>body);
}
inject('let Vv=async()=>','window.qa1513={accounts:c,assign:i,go:Tt,balances:k,page:e,stock:f,selected:W,qty:Ju};let Vv=async()=>');
const boundary='let direct153=async(d,x={},b=W)=>{';
inject(boundary,boundary+'return window.read1513(d,x,b);');
inject('await mL({kind:item.kind,market:stock?undefined:item.exchange},false,item.symbol)','await window.resolve1513(item)');
function install(){
  let storage=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
  const actions=window.actions1513=[];
  window.OnefolioAndroid={request(id,payload){
    const m=JSON.parse(payload),data={};
    if(m.action==='storageGet')data.value=storage;
    if(m.action==='storageSet')storage=m.value;
    if(m.action==='http'){
      const url=new URL(m.url);
      actions.push(url.pathname);
      Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
  const account={id:'unit-a',broker:'kis',name:'Synthetic A',environment:'real',productCode:'01'};
  window.accounts1513=[account,{...account,id:'unit-b',broker:'toss',accountSeq:'fixture-b',name:'Synthetic B'}];
  const stock=(symbol,name,q,cost,price,exchange)=>({
    kind:'stock-us',currency:'USD',symbol,name,quantity:q,averagePrice:cost,price,
    marketValue:q*price,profit:q*(price-cost),exchange
  });
  const holdings=[
    [stock('QAEX','SAMPLE EXAMPLE INTERNATIONAL FUND',3,12,21,'NASD')],
    [stock('QAEX','표본 종목',7,18,21,'NASDAQ'),stock('QAZZ','두번째 종목',4,10,9,'NYSE')]
  ];
  window.balances1513=window.accounts1513.map((a,i)=>({
    accountId:a.id,asOf:new Date().toISOString(),allocationType:'equity',currency:'KRW',
    cashKRW:10000,usdKrw118:1300,totalKRW:10000+holdings[i].reduce((n,r)=>n+r.marketValue*1300,0),
    holdings:holdings[i]
  }));
  const listing=(symbol,kind='stock-us')=>({kind,symbol,currency:'USD',exchange:symbol==='QAEX'?'NASD':'NYSE',name:'Example',verified:true});
  window.resolve1513=async item=>[listing(item.symbol,item.kind)];
  window.read1513=async(action,params,owner)=>{
    actions.push(action);
    const symbol=params.instrument?.symbol,asOf=new Date().toISOString();
    if(action==='quote')return {price:symbol==='QAEX'?21:9,symbol,asOf,currency:'USD',bid:8,ask:22};
    if(action==='book')return {symbol,bids:[],asks:[],asOf};
    if(action==='buyingPower')return {amount:575,currency:'USD'};
    if(action==='balance')return window.balances1513.find(a=>a.accountId===owner?.id);
    if(action==='symbols')return [listing(params.query)];
    if(['orders','candles','contracts'].includes(action))return [];
    throw Error('Unsupported action '+action);
  };
}
async function run(browser){
  const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',timezoneId:'Asia/Seoul',
    viewport:{width:360,height:800},serviceWorkers:'block'});
  page.setDefaultTimeout(6500);
  const errors=[],blocked=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const u=new URL(route.request().url()),file=u.pathname.slice(1)||'index.html';
    if(u.origin==='https://fonts.googleapis.com')return route.fulfill({contentType:'text/css',body:''});
    if(u.origin!==origin||!['index.html','app.js','app.css','favicon.svg'].includes(file)){
      blocked.push(u.origin);return route.abort();
    }
    if(file==='app.js')return route.fulfill({contentType:'text/javascript;charset=UTF-8',body:js});
    return route.fulfill({path:join(dir,file)});
  });
  const table=page.getByRole('table',{name:'주식 보유 종목'});
  const rows=table.locator('tbody tr');
  const shares=ticker=>rows.filter({has:page.locator('.of-position-name button').filter({hasText:ticker})});
  async function assets(){
    await page.evaluate(()=>window.qa1513.go('assets'));
    await page.waitForFunction(()=>window.qa1513.page==='assets');
    await page.evaluate(()=>window.qa1513.balances(window.balances1513));
    await rows.first().waitFor();
  }
  async function verifyPositions(){
    assert.equal(await rows.count(),2,'count tickers, not account positions');
    assert.equal(await page.locator('.holdings-panel .panel-title .tag').first().innerText(),'2','panel count also uses unique tickers');
    assert.equal(await table.locator('xpath=ancestor::section[1]').locator('h4 span').innerText(),'2');
    assert.deepEqual((await rows.locator('.of-position-name button').allTextContents()).sort(),['QAEX','QAZZ']);
    assert.doesNotMatch(await table.innerText(),/SAMPLE EXAMPLE|표본 종목|두번째 종목|NaN|Infinity|undefined/);
    const merged=shares('QAEX'),single=shares('QAZZ');
    assert.equal(await merged.locator('.of-position-name button').getAttribute('aria-label'),'QAEX 주문 화면 열기');
    assert.match(await merged.locator('.of-position-name small').innerText(),/USD · 계좌 2개/);
    assert.doesNotMatch(await merged.locator('.of-position-name small').innerText(),/QAEX/);
    const cells=async row=>(await row.locator('td').allTextContents()).map(s=>s.replace(/[\s,]/g,''));
    const [,q,basis,price,value,gain]=await cells(merged);
    assert.equal(+q,10);
    assert.equal(+basis,16.2);
    assert.equal(+price,21);
    assert.match(value,/^210\.00USD/);
    assert.equal(gain,'+48.00(+29.63%)');
    const [,only,,,usd,loss]=await cells(single);
    assert.equal(+only,4);assert.match(usd,/^36\.00USD/);
    assert.equal(loss,'-4.00(-10.00%)');
    const toggle=merged.locator('.amount118');
    await toggle.click();
    assert.equal(await page.evaluate(()=>window.qa1513.page),'assets');
    assert.match((await cells(merged))[4],/^273000KRW/);
    assert.equal((await cells(merged))[5],'+62400(+29.63%)');
    assert.match((await cells(single))[4],/^36\.00USD/);
    await toggle.click();
    for(const width of [320,360,412]){
      await page.setViewportSize({width,height:800});
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      const report=await table.evaluate(el=>({
        horizontal:document.documentElement.scrollWidth-innerWidth,
        clipped:[...el.querySelectorAll('.of-position-name button,.gain118,.amount118')].filter(x=>
          x.clientWidth>0&&(x.scrollWidth>x.clientWidth+2||x.getBoundingClientRect().right>innerWidth+2)).map(x=>x.innerText)
      }));
      assert.deepEqual(report,{horizontal:0,clipped:[]},'mobile clipping at '+width+'px '+JSON.stringify(report));
    }
  }
  try{
    await page.clock.setFixedTime(new Date('2026-12-30T16:00:00Z'));
    await page.addInitScript(install);await page.goto(origin+'/');
    await page.waitForFunction(()=>!!window.qa1513);
    await page.evaluate(()=>window.qa1513.assign(window.accounts1513));
    await page.waitForFunction(()=>window.qa1513.accounts.length===2);
    await assets();
    await verifyPositions();
    for(const [ticker,selectedId] of [['QAEX','unit-a'],['QAZZ','unit-b'],['QAEX','unit-b']]){
      if(selectedId==='unit-b')await assets();
      const row=shares(ticker);
      if(ticker==='QAEX')await row.locator('.of-position-name button').click();
      else await row.locator('td').nth(1).click();
      await page.waitForFunction(s=>window.qa1513.page==='trading'&&window.qa1513.stock.symbol===s&&window.qa1513.stock.verified,ticker);
      const summary=page.locator('.stock153');
      await summary.locator('.holding-order151').filter({hasText:ticker}).waitFor();
      const qty=ticker==='QAEX'?'10':'4';
      await summary.locator('[data-holding="quantity"] strong').filter({hasText:qty+'주'}).waitFor();
      assert.equal(await summary.locator('.acct153').count(),2);
      const report=await summary.locator('[data-holding="profit"] strong').first().innerText();
      assert.equal(report,ticker==='QAEX'?'+48.00 USD':'-4.00 USD');
      assert.equal(await summary.locator('[data-holding="rate"]').first().innerText(),
        ticker==='QAEX'?'+29.63%':'-10.00%');
      const raw=await page.evaluate(()=>window.balances1513.map(x=>x.holdings.map(h=>h.quantity)));
      assert.deepEqual(raw,[[3],[7,4]],'combine only on display');
      const selected=await page.evaluate(()=>window.qa1513.selected?.id);
      assert.ok(['unit-a','unit-b'].includes(selected),'selected account is a genuine fixture account');
      assert.equal(selected,selectedId,'prefer the currently selected holder');
      assert.equal(await page.evaluate(()=>window.qa1513.qty),'1','holding shares must not become order quantity');
    }
    assert.deepEqual(await page.evaluate(()=>window.actions1513.filter(x=>/(?:placeOrder|cancelOrder|\/trading\/order)/i.test(x))),[]);
    assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
    console.log('PASS multi-account ticker holdings, weighted cost, totals, returns, FX, account routing and 320/360/412px widths');
  }catch(e){
    if(process.env.ONEFOLIO_DEBUG)console.error((await page.locator('body').innerText()).slice(-1380),errors,blocked,
      await page.evaluate(()=>[window.qa1513?.page,window.qa1513?.stock?.symbol,window.actions1513?.slice(-12)]));
    throw e;
  }
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
