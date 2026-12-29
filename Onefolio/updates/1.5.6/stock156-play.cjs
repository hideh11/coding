// Offline UI regression for the stock chart in the packaged order screen.
// CHROMIUM_PATH=/path/to/chromium node stock156-play.cjs <extracted assets/www>
// Uses a fresh browser context. All UI data is synthetic and all network access is blocked.
'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require('playwright');
const root = process.argv[2];
const origin = 'https://onefolio.local';
let code = readFileSync(join(root, 'app.js'), 'utf8');
function hook(match, replacement) {
  const next = code.replace(match, replacement);
  assert.notEqual(next, code, 'Missing test hook ' + String(match));
  code = next;
}
hook('let Vv=async()=>', 'window.panel156={set:i,accounts:c,open:Tt,selected:W?.id};let Vv=async()=>');
hook(/let direct153=async\(d,x=\{\},b=W\)=>\{/, part => part+'return window.read156(d,x,b);');
hook('await mL({kind:item.kind,market:stock?undefined:item.exchange},false,item.symbol)',
     'await window.resolve156(item)');

function install() {
  let stored = JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
  window.OnefolioAndroid = {request(id,payload) {
    const req = JSON.parse(payload), data = {};
    if (req.action === 'storageGet') data.value = stored;
    if (req.action === 'storageSet') stored = req.value;
    if (req.action === 'http') Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
    queueMicrotask(() => window.__onefolioNativeResult(id,{ok:true,data}));
  }};
  window.demo156 = [
    {id:'first',broker:'kis',name:'한국투자증권',productCode:'01',environment:'real'},
    {id:'second',broker:'toss',name:'토스증권',environment:'real'}
  ];
  window.resolve156 = async row => [{...row,exchange:'NASD',verified:true}];
  const value = i => Math.round((100.01+i*.01+.4*Math.sin((i-207)*.13)+.22*Math.sin((i-207)*.53))*100)/100;
  const bar = (time,i) => {
    const open=value(i-1),close=value(i);
    return {time,open,close,high:Math.max(open,close)+.03,low:Math.min(open,close)-.04,
      volume:Math.round(100+Math.abs(Math.sin(i*.21))*i*(i%5===0?4:1))};
  };
  const daily = ['11-30','12-01','12-08','12-21','12-28','12-29']
    .map((d,i) => bar('2026-'+d+'T00:00:00-05:00',i));
  // ET candle starts. The API labels each minute with its exclusive end.
  // One prior-session bar, five overnight, 112 pre-market, 90 regular.
  const starts = [-252,-240,-239,-1,0,229,240,241,...Array.from({length:200},(_,i) => 460+i)];
  const minute = starts.map((m,i) => bar(
    new Date(Date.UTC(2026,11,29,0,m+1)).toISOString().slice(0,19)+'-05:00',i
  ));
  const cursor = minute[7].time;
  window.calls156 = [];
  window.unexpected156 = [];
  window.read156 = async (action, p, owner) => {
    const symbol = p.instrument?.symbol, asOf = new Date().toISOString();
    window.calls156.push({action,symbol,broker:owner?.broker,interval:p.interval,before:p.before});
    if (action === 'candles') {
      if (owner?.broker !== 'toss' || p.chart156 !== true || p.count !== 200 ||
          symbol !== 'SPY' || p.instrument?.kind !== 'stock-us' || !['1m','1d'].includes(p.interval) ||
          (p.before != null && (p.interval !== '1m' || p.before !== cursor))) {
        window.unexpected156.push('invalid chart request');
        throw Error('Unexpected chart request');
      }
      if (p.interval === '1d') return {rows:daily,nextBefore:null};
      if (p.before === cursor) return {rows:minute.slice(0,8),nextBefore:null};
      return {rows:minute.slice(8),nextBefore:cursor};
    }
    if (action === 'quote') return {symbol,price:102.08,open:100.01,high:102.72,low:99.94,volume:51230,currency:'USD',asOf,bid:102.07,ask:102.09,changePercent:1.25};
    if (action === 'book') return {symbol,bids:[{price:102.07,quantity:130}],asks:[{price:102.09,quantity:200}],asOf};
    if (action === 'buyingPower') return {amount:owner.id==='first'?1000:0,currency:'USD'};
    if (action === 'balance') return {accountId:owner.id,asOf,currency:'KRW',allocationType:'equity',
      stockRead153:{USD:true,KRW:true},holdings:[]};
    if (action === 'symbols') return [{symbol:p.query,name:'SPY',kind:'stock-us',verified:true,currency:'USD',exchange:'NASDAQ'}];
    if (['contracts','orders'].includes(action)) return [];
    window.unexpected156.push(action);
    throw Error('Unexpected action');
  };
}

async function run() {
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try {
    const errors = [];
    const page = await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',timezoneId:'Asia/Seoul',
      viewport:{width:360,height:845},serviceWorkers:'block',offline:true});
    page.setDefaultTimeout(9000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url()), name = url.pathname.slice(1) || 'index.html';
      if (url.origin !== origin || !['index.html','app.js','app.css','favicon.svg'].includes(name)) return route.abort();
      if (name === 'app.js') return route.fulfill({contentType:'text/javascript',body:code});
      return route.fulfill({path:join(root,name)});
    });
    await page.clock.setFixedTime(new Date('2026-12-29T16:00:00Z'));
    await page.addInitScript(install);
    await page.goto(origin+'/');
    await page.waitForFunction(() => window.panel156);
    await page.evaluate(() => window.panel156.set(window.demo156));
    await page.waitForFunction(() => window.panel156.accounts.length === 2);
    await page.evaluate(() => window.panel156.open('trading'));

    const card = page.locator('.order-panel .stock153').first();
    const accounts = card.locator('button.acct153');
    const source = page.locator('.chartSource156[data-provider="toss"]');
    const svg = page.locator('.candle-chart svg[role="img"]');
    const period = label => page.locator('.periods141').getByRole('button',{name:label,exact:true});
    const bodySelector = '.candle-chart svg > g > rect:not([opacity])';
    const checkSelection = async () => {
      assert.equal(await page.evaluate(() => window.panel156.selected),'first');
      assert.equal(await accounts.first().getAttribute('aria-pressed'),'true');
      assert.equal(await accounts.last().getAttribute('aria-pressed'),'false');
    };
    async function checkBars(label, count) {
      const button = period(label);
      if (await button.getAttribute('aria-pressed') !== 'true') await button.tap();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      await page.waitForFunction(([s,n]) => document.querySelectorAll(s).length === n,
        [bodySelector,count]).catch(async err => {
          const actual = await page.locator(bodySelector).count();
          const unexpected = await page.evaluate(() => window.unexpected156);
          throw Error(label+' expected '+count+' candle bodies, rendered '+actual+
            ', unexpected requests '+JSON.stringify(unexpected),{cause:err});
        });
      assert.equal(await svg.locator('g > rect[opacity]').count(),count,'volume bars '+label);
      await checkSelection();
    }
    await card.locator('[data-power]').first().filter({hasText:'1,000.00 USD'}).waitFor();
    await checkBars('일',6);
    const price=page.getByLabel('주문 가격',{exact:true}),qty=page.getByLabel('주문 수량',{exact:true});
    await price.fill('99.25');
    await qty.fill('3');
    await checkBars('주',4);
    await checkBars('월',2);
    await checkBars('1분',208);
    await source.waitFor();
    await source.locator('[data-session="day"]').filter({hasText:/\b5\b/}).waitFor();
    await source.locator('[data-session="pre"]').filter({hasText:/\b112\b/}).waitFor();
    assert.match(await svg.getAttribute('aria-label'),/12\.28 19:48.*12\.29 10:59.*102\.08/);
    await checkBars('오늘만',207);
    assert.match(await svg.getAttribute('aria-label'),/12\.28 20:00.*12\.29 10:59/);
    assert.match(await svg.textContent(),/20:00/);
    await svg.press('ArrowLeft');
    assert.equal(await svg.getAttribute('data-selected-time'),'2026-12-29T10:58');
    await svg.press('Escape');
    await svg.evaluate(el=>el.blur());
    for (const width of [320,360,412,768]) {
      await page.setViewportSize({width,height:845});
      await page.evaluate(() => document.fonts.ready);
      await source.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const clipped = await page.evaluate(() => {
        const failures = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) failures.push('viewport');
        for (const el of document.querySelectorAll('.chartSource156,.chartSource156 *,.candle-chart,.stock153')) {
          const r = el.getBoundingClientRect();
          if (r.width && (r.left < -1 || r.right > innerWidth + 1 ||
              (el.clientWidth && el.scrollWidth > el.clientWidth+1))) failures.push(el.className || el.nodeName);
        }
        return failures;
      });
      assert.deepEqual(clipped,[],'overflow at '+width+'px '+JSON.stringify(clipped));
      if (process.env.QA_SCREEN_DIR) await page.screenshot({path:join(process.env.QA_SCREEN_DIR,'stock156-'+width+'.png')});
    }
    await checkBars('전체',208);
    await checkBars('5분',46);
    await checkBars('30분',13);
    await checkBars('1시간',11);
    await checkBars('1분',208);
    await page.getByRole('button',{name:'차트 새로고침',exact:true}).tap();
    await page.waitForFunction(()=>window.calls156.filter(r=>r.action==='candles'&&!!r.before).length>=2);
    await checkBars('1분',208);
    assert.equal(await price.inputValue(),'99.25');
    assert.equal(await qty.inputValue(),'3');
    const calls = await page.evaluate(() => window.calls156);
    assert(calls.some(r => r.action==='candles' && r.broker==='toss' && r.interval==='1d'));
    assert(calls.some(r => r.action==='candles' && r.broker==='toss' && r.interval==='1m' && !!r.before));
    assert(calls.some(r => r.action==='quote' && r.broker==='toss'));
    const books = calls.filter(r => r.action==='book');
    assert(books.length && books.every(r => r.broker==='kis'),'order book must follow selected account');
    assert.deepEqual(await page.evaluate(() => window.unexpected156),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS synthetic Toss stock candles, 7 periods, 2 pages, ET boundaries, session counts, today/all, KIS order selection and 320/360/412/768px layouts');
  } finally {
    await browser.close();
  }
}
run().catch(err => {console.error(err);process.exitCode=1});
