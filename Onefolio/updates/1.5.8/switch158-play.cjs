// CHROMIUM_PATH=/path/to/chromium node switch158-play.cjs <extracted assets/www>
// In-memory brokerage data only. Both the transport and order submission are blocked.
'use strict';
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const root=process.argv[2],origin='https://onefolio.invalid';
let bundle=readFileSync(join(root,'app.js'),'utf8');
function hook(from,to){
  const next=bundle.replace(from,to);
  assert.notEqual(next,bundle,'Missing UI fixture hook '+from);
  bundle=next;
}
hook('let Vv=async()=>','window.view158={set:i,accounts:c,go:Tt,pick:Dr,page:e,stock:f,owner:W?.id};let Vv=async()=>');
hook(/let direct153=async\(d,x=\{\},b=W\)=>\{/,start=>start+'return window.read158(d,x,b);');
hook('await mL({kind:item.kind,market:stock?undefined:item.exchange},false,item.symbol)','await window.symbol158(item)');
hook('await aL(I,W,Ea.current.get(W.id))','await window.preview158(I,W)');
hook('await tL(pe.intentId,pe.draft,d,Ea.current.get(d.id))','await window.forbidden158()');

function fixture(){
  let store=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
  // Isolate changes caused by clicks from periodic background activity.
  const interval=window.setInterval.bind(window);
  window.setInterval=(fn,ms,...args)=>ms>=5000?0:interval(fn,ms,...args);
  window.OnefolioAndroid={request(id,raw){
    const request=JSON.parse(raw),data={};
    if(request.action==='storageGet')data.value=store;
    if(request.action==='storageSet')store=request.value;
    if(request.action==='http')Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
  const equity={broker:'kis',name:'주식 계좌',productCode:'01',environment:'real'};
  window.list158=[
    {...equity,id:'alpha'},
    {...equity,id:'beta',broker:'toss'},
    {...equity,id:'gamma',environment:'paper',name:'모의 계좌'},
    {...equity,id:'delta',productCode:'08',name:'파생 계좌'}
  ];
  window.actions158=[];window.previews158=[];window.blocked158=0;
  window.cash158={alpha:1200,beta:850,gamma:0};
  window.forbidden158=()=>{window.blocked158++;throw Error('Order request blocked')};
  window.symbol158=async item=>[{...item,exchange:'NASD',verified:true}];
  window.preview158=async(draft,a)=>{
    window.previews158.push([draft.accountId,a.id,draft.instrument.symbol,draft.price,draft.quantity]);
    return {intentId:'preview-only'};
  };
  const bar=(time,i)=>({time,open:80+i/10,high:82+i/10,low:79+i/10,close:81+i/10,volume:300+i});
  const daily=['21','22','23','24','28','29'].map((d,i)=>bar('2026-12-'+d+'T00:00:00-05:00',i));
  const minutes=Array.from({length:30},(_,i)=>bar(new Date(Date.UTC(2026,11,29,15,31+i)).toISOString(),i));
  window.read158=async(action,params,a)=>{
    const key=a.id,symbol=params.instrument?.symbol,asOf=new Date().toISOString();
    const currency=params.instrument?.kind==='stock-kr'?'KRW':'USD';
    window.actions158.push([action,key,symbol,params.interval,params.price]);
    if(action==='buyingPower'){
      const amount=window.cash158[key];
      if(window.delayPower158===key)await new Promise(done=>window.resumePower158=done);
      if(window.failPower158===key)throw Error('금액 조회 불가');
      return {amount,currency,asOf};
    }
    if(action==='quote'){
      if(key===window.waitQuote158)await new Promise(done=>window.resumeQuote158=done);
      if(key===window.badQuote158)throw Error('시세를 확인하지 못했습니다.');
      return {symbol,currency,asOf,price:83,open:80,high:85,low:79,volume:51200,change:1,changePercent:1.22};
    }
    if(action==='book')return {symbol,bids:[{price:82.9,quantity:22}],asks:[{price:83.1,quantity:11}],asOf};
    if(action==='balance'){
      const shares=({alpha:1,beta:2,gamma:50,delta:0})[key];
      return {accountId:key,asOf,currency:'KRW',allocationType:key==='delta'?'derivative':'equity',
        usdKrw118:1300,stockRead153:{KRW:true,USD:true},holdings:[{symbol:'SPY',kind:'stock-us',currency:'USD',
          quantity:shares,averagePrice:80,price:83,marketValue:shares*83,profit:shares*3}]};
    }
    if(action==='candles')return params.chart156?{rows:params.interval==='1m'?minutes:daily,nextBefore:null}:daily;
    if(action==='symbols')return [{symbol:params.query,name:'주식',kind:'stock-us',currency:'USD',verified:true,exchange:'NASDAQ'}];
    if(['contracts','orders'].includes(action))return [];
    if(/order/i.test(action))return window.forbidden158();
    throw Error('Unexpected action '+action);
  };
}

async function run(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:845},
      locale:'ko-KR',timezoneId:'Asia/Seoul',serviceWorkers:'block',offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.setDefaultTimeout(8000);
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),name=url.pathname.slice(1)||'index.html';
      if(url.origin!==origin||!['index.html','app.js','app.css','favicon.svg'].includes(name))return route.abort();
      if(name==='app.js')return route.fulfill({contentType:'text/javascript',body:bundle});
      return route.fulfill({path:join(root,name)});
    });
    await page.clock.setFixedTime(new Date('2026-12-29T16:00:00Z'));
    await page.addInitScript(fixture);
    await page.goto(origin+'/');
    await page.waitForFunction(()=>!!window.view158);
    await page.evaluate(()=>window.view158.set(window.list158));
    await page.waitForFunction(()=>window.view158.accounts.length===4);
    await page.evaluate(()=>window.view158.go('trading'));
    await page.waitForFunction(()=>window.view158.page==='trading'&&window.view158.stock.symbol==='SPY');
    const ticket=page.locator('.order-panel').first();
    const summary=ticket.locator('.stock153'),rows=summary.locator('button.acct153');
    const cells=summary.locator('[data-power]'),quantities=summary.locator('[data-holding="quantity"] strong');
    const price=page.getByLabel('주문 가격',{exact:true}),qty=page.getByLabel('주문 수량',{exact:true});
    const submit=ticket.locator('button.order-submit');
    const modal=page.locator('.modal-backdrop').filter({has:page.locator('.confirm-instrument')});
    const svg=page.locator('.candle-chart svg[role="img"]').first();
    const period=s=>page.locator('.periods141').getByRole('button',{name:s,exact:true});
    const ids=['alpha','beta','gamma'];
    const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    async function selected(i){
      await page.waitForFunction(id=>window.view158.owner===id,ids[i]);
      await settle();
      assert.deepEqual(await rows.evaluateAll(els=>els.map(el=>el.getAttribute('aria-pressed'))),ids.map((_,j)=>String(j===i)));
      assert.equal(await summary.locator('.chosen153').count(),1);
    }
    const values=['1,200.00 USD','850.00 USD','0.00 USD'];
    await cells.last().filter({hasText:values[2]}).waitFor();
    await selected(0);
    assert.equal(await rows.count(),3);
    assert.match(await rows.first().innerText(),/주식 계좌 1/);
    assert.match(await rows.nth(1).innerText(),/주식 계좌 2/);
    assert.deepEqual(await cells.allInnerTexts(),values);
    assert.deepEqual(await quantities.allInnerTexts(),['3주','50주']);
    await period('5분').tap();
    await period('오늘만').tap();
    await svg.waitFor();
    await svg.press('ArrowLeft');
    const pin=await svg.getAttribute('data-selected-time');
    assert(pin,'must have a selected candle');
    await price.fill('81.25');await qty.fill('4');
    // Wait beyond the original 350 ms/425 ms query debounce before measuring.
    await page.waitForTimeout(750);
    assert.deepEqual(await cells.allInnerTexts(),values);
    await page.evaluate(()=>{
      window.actions158.length=0;
      window.switchIssues158=[];
      const root=document.querySelector('.order-panel .stock153');
      const chart=document.querySelector('.candle-chart svg[role="img"]');
      const snapshot=root.querySelector('.hold153').textContent;
      window.observer158=new MutationObserver(()=>{
        const nodes=Array.from(root.querySelectorAll('[data-power]'));
        if(!root.isConnected||!chart.isConnected)window.switchIssues158.push('chart or summary unmounted');
        if(nodes.length!==3||nodes.some(x=>x.getAttribute('aria-busy')==='true'||x.textContent.includes('조회 중')))
          window.switchIssues158.push('power reset');
        if(root.querySelector('.hold153')?.textContent!==snapshot)window.switchIssues158.push('holding reset');
      });
      window.observer158.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-busy']});
      window.originalChart158=chart;
    });
    // Expire both the 1.8s spot and 15s chart caches. A re-read would now be visible.
    await page.clock.setFixedTime(new Date('2026-12-29T16:00:16Z'));
    for(const i of [1,0,1,2,0,1]){
      if(i===2){await rows.nth(i).focus();await page.keyboard.press('Enter')}
      else await rows.nth(i).locator('[data-power]').tap();
      await selected(i);
      assert.equal(await price.inputValue(),'81.25','switch must preserve entered price');
      assert.equal(await qty.inputValue(),'4','switch must preserve order quantity');
      assert.deepEqual(await cells.allInnerTexts(),values);
      assert.deepEqual(await quantities.allInnerTexts(),['3주','50주']);
      assert.equal(await period('5분').getAttribute('aria-pressed'),'true');
      assert.equal(await period('오늘만').getAttribute('aria-pressed'),'true');
      assert.equal(await svg.getAttribute('data-selected-time'),pin);
    }
    await page.waitForTimeout(750);
    const switched=await page.evaluate(()=>{
      window.observer158.disconnect();
      return {events:window.actions158,issues:window.switchIssues158,
        sameChart:window.originalChart158===document.querySelector('.candle-chart svg[role="img"]')};
    });
    assert.deepEqual(switched.issues,[]);
    assert(switched.sameChart);
    assert.deepEqual(switched.events.filter(([type])=>['balance','buyingPower','quote','candles'].includes(type)),[]);
    const bad=await page.evaluate(()=>{
      const nodes=document.querySelectorAll('.stock153,.stock153 [data-power],.stock153 button,.quoteStamp158,.quote-stats');
      return Array.from(nodes).filter(el=>{
        const r=el.getBoundingClientRect();
        return r.width&&(r.left < -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1);
      }).map(el=>el.className);
    });
    assert.deepEqual(bad,[],'360px mobile layout');
    // A preview must use the selected account and preserve its identity through confirmation.
    await submit.click();
    await modal.waitFor();
    assert.match(await modal.locator('.confirm-instrument + .secondary').innerText(),/주식 계좌 2/);
    assert.deepEqual(await page.evaluate(()=>window.previews158),[['beta','beta','SPY',81.25,4]]);
    assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(n=>n.disabled)),[true,true,true]);
    await rows.first().evaluate(el=>el.click());
    await selected(1);
    await modal.getByLabel('닫기').click();
    await rows.first().tap();
    await selected(0);
    // The source of the displayed price is Toss. Checking KIS must use the actual KIS account.
    await page.evaluate(()=>window.waitQuote158='alpha');
    await submit.click();
    await page.waitForFunction(()=>!!window.resumeQuote158);
    assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(n=>n.disabled)),[true,true,true]);
    await rows.nth(1).evaluate(el=>el.click());
    await selected(0);
    assert.equal(await modal.count(),0);
    await page.evaluate(()=>{window.waitQuote158=null;window.resumeQuote158()});
    await modal.waitFor();
    assert.match(await modal.locator('.confirm-instrument + .secondary').innerText(),/주식 계좌 1/);
    assert.deepEqual(await page.evaluate(()=>window.previews158.at(-1)),['alpha','alpha','SPY',81.25,4]);
    await modal.getByLabel('닫기').click();
    await page.evaluate(()=>window.badQuote158='alpha');
    await submit.click();
    await settle();
    assert.equal(await modal.count(),0);
    assert.equal(await page.evaluate(()=>window.previews158.length),2,'failed price verification must block preview');
    await page.evaluate(()=>{window.badQuote158=null;window.cash158.beta=900});
    await summary.getByRole('button',{name:'보유량 및 주문가능금액 새로고침'}).click();
    await cells.nth(1).filter({hasText:'900.00 USD'}).waitFor();
    assert.equal(await cells.first().innerText(),values[0]);
    await page.evaluate(()=>{window.delayPower158='alpha';window.cash158.alpha=2100});
    await price.fill('82');
    await page.waitForFunction(()=>!!window.resumePower158);
    await rows.nth(1).tap();
    await selected(1);
    await page.evaluate(()=>{window.delayPower158=null;window.resumePower158()});
    await cells.first().filter({hasText:'2,100.00 USD'}).waitFor();
    assert.equal(await cells.nth(1).innerText(),'900.00 USD');
    await page.evaluate(()=>window.failPower158='alpha');
    await price.fill('82.5');
    await cells.first().filter({hasText:'—'}).waitFor();
    await cells.nth(1).filter({hasText:'900.00 USD'}).waitFor();
    assert(!await page.evaluate(()=>window.actions158.some(x=>x[0]==='buyingPower'&&x[1]==='delta')));
    await page.evaluate(()=>{
      window.failPower158=null;
      window.view158.pick({kind:'stock-kr',name:'국내 예시',exchange:'KOSDAQ',symbol:'123456',currency:'KRW',verified:true},'beta',true);
    });
    await selected(1);
    await cells.nth(1).filter({hasText:'900원'}).waitFor();
    await rows.first().tap();
    await selected(0);
    await cells.first().filter({hasText:'2,100원'}).waitFor();
    await page.evaluate(()=>window.view158.pick({kind:'option-us',symbol:'5EBZ26 C7500',name:'상품 예시',strike:7500,
      optionUnderlyingType:'future',currency:'USD',expiry:'2026-12',underlying:'ES',exchange:'CME',verified:true,optionType:'call'},'delta'));
    await page.waitForFunction(()=>window.view158.page==='derivatives'&&window.view158.owner==='delta');
    await ticket.locator('select[aria-label="주문 및 조회 계좌"]').waitFor();
    assert.equal(await ticket.locator('.buying-power-summary').count(),1);
    assert.equal(await ticket.locator('.stock153').count(),0);
    assert.equal(await page.evaluate(()=>window.blocked158),0);
    assert.deepEqual(errors,[]);
    console.log('PASS stock switches reuse loaded data, preserve price, quantity, chart and cursor, manual refresh, isolated preflight, failed and pending reads, KR/US, derivative selector and no order submission');
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
