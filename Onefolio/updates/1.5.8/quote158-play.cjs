// Offline UI regression for the stock chart in the packaged order screen.
// CHROMIUM_PATH=/path/to/chromium node quote158-play.cjs <extracted assets/www>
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
  // The API timestamp is the exclusive end of the minute.
  const make=([time,open,high,low,close,volume]) => ({time:"2026-"+time+":00-05:00",open,high,low,close,volume});
  const daily = [
    ['12-18T00:00',98,103,97,100,800],
    ['12-21T00:00',123,126,110,124,2000],
    ['12-22T00:00',124,130,119,129,4000],
    ['12-28T00:00',128,135,93,101,3600]
  ].map(make);
  const minute = [
    ['12-28T20:00',130,149,92,102,600],
    ['12-28T20:01',101,103,100,102,100],
    ['12-29T04:01',102,105,101,103,300],
    ['12-29T08:30',103,104,102,102.08,450]
  ].map(make);
  window.calls156 = [];
  window.unexpected156 = [];
  window.read156 = async (action, p, owner) => {
    const symbol = p.instrument?.symbol, asOf = new Date().toISOString();
    window.calls156.push({action,symbol,broker:owner?.broker,interval:p.interval,before:p.before});
    if (action === 'candles') {
      if (owner?.broker !== 'toss' || p.chart156 !== true || p.count !== 200 ||
          symbol !== 'SPY' || p.instrument?.kind !== 'stock-us' || !['1m','1d'].includes(p.interval) ||
          p.before != null) {
        window.unexpected156.push('invalid chart request');
        throw Error('Unexpected chart request');
      }
      if (p.interval === '1d') return {rows:daily,nextBefore:null};
      return {rows:minute,nextBefore:null};
    }
    if (action === 'quote') return {symbol,price:102.08,currency:'USD',asOf,bid:102.07,ask:102.09,changePercent:1.25};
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
    await page.clock.setFixedTime(new Date('2026-12-29T13:30:00Z'));
    await page.addInitScript(install);
    await page.goto(origin+'/');
    await page.waitForFunction(() => window.panel156);
    await page.evaluate(() => window.panel156.set(window.demo156));
    await page.waitForFunction(() => window.panel156.accounts.length === 2);
    await page.evaluate(() => window.panel156.open('trading'));

    const card = page.locator('.order-panel .stock153').first();
    const accounts = card.locator('button.acct153');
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
    await checkBars('일',4);

    const state=kind=>page.locator('.readout158[data-kind="'+kind+'"]');
    const expectStats=async(kind,expected)=>{
      const cells=state(kind).locator('[data-stat] b');
      await cells.first().filter({hasText:expected[0]}).waitFor();
      assert.deepEqual(await cells.allInnerTexts(),expected);
    };
    const today=['101.00','105.00','100.00','850'];
    await expectStats('session',today);
    await checkBars('주',3);
    await expectStats('session',today);
    await svg.press('ArrowLeft');
    await expectStats('bar',['123.00','130.00','110.00','6,000']);
    if(process.env.QA_SCREEN_DIR)await page.screenshot({path:join(process.env.QA_SCREEN_DIR,'week158.png')});
    await state('bar').getByRole('button',{name:'선택 해제하고 현재 시세 보기'}).tap();
    await expectStats('session',today);
    await checkBars('1분',4);
    await checkBars('오늘만',3);
    await expectStats('session',today);
    const clock=page.locator('.tools158 .quoteStamp158');
    const text=await clock.innerText();
    assert.match(text,/12\.\s*29\.\s*22:30:00/);
    assert.doesNotMatch(text,/토스|한투/);
    for(const width of [320,360,390,412,768]){
      await page.setViewportSize({width,height:845});
      const bounds=await clock.boundingBox(),span=await page.locator('.tools158 .span141').boundingBox();
      assert(bounds.x>span.x+span.width&&bounds.x+bounds.width<=width);
      assert(Math.abs(bounds.y+bounds.height/2-span.y-span.height/2)<2);
    }
    await svg.press('ArrowLeft');
    await expectStats('bar',['102.00','105.00','101.00','300']);
    await svg.press('Escape');
    await expectStats('session',today);
    assert.deepEqual(await page.evaluate(()=>window.unexpected156),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS sparse price, overnight and premarket, weekly and minute selection, clear, time alignment');
  } finally {await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
