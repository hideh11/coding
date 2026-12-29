// Offline UI regression for the stock chart in the packaged order screen.
// CHROMIUM_PATH=/path/to/chromium node clock159-play.cjs <extracted assets/www>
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
hook('let Vv=async()=>', 'window.panel159={set:i,accounts:c,open:Tt,selected:W?.id};let Vv=async()=>');
hook(/let direct153=async\(d,x=\{\},b=W\)=>\{/, part => part+'return window.read159(d,x,b);');
hook('await mL({kind:item.kind,market:stock?undefined:item.exchange},false,item.symbol)',
     'await window.resolve159(item)');

function install({previous,day,zone,last}) {
  let stored = JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
  window.OnefolioAndroid = {request(id,payload) {
    const req = JSON.parse(payload), data = {};
    if (req.action === 'storageGet') data.value = stored;
    if (req.action === 'storageSet') stored = req.value;
    if (req.action === 'http') Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
    queueMicrotask(() => window.__onefolioNativeResult(id,{ok:true,data}));
  }};
  window.demo159 = [
    {id:'first',broker:'kis',name:'한국투자증권',productCode:'01',environment:'real'},
    {id:'second',broker:'toss',name:'토스증권',environment:'real'}
  ];
  window.resolve159 = async row => [{...row,exchange:'NASD',verified:true}];
  // The API supplies the minute's exclusive end. 19:59 precedes the trading day.
  const make = (t,i) => ({
    time:t+':00'+zone, open:100+i, high:102+i, low:99+i, close:101+i, volume:20+i
  });
  const daily = [make(previous+'T00:00',0)];
  const minute = [previous+'T20:00',previous+'T20:01',day+'T00:16',day+'T04:39',day+'T'+last].map(make);
  window.unexpected159 = [];
  window.read159 = async (action, p, owner) => {
    const symbol = p.instrument?.symbol, asOf = new Date().toISOString();
    if (action === 'candles') {
      if (owner?.broker !== 'toss' || p.chart156 !== true || p.count !== 200 ||
          symbol !== 'SPY' || p.instrument?.kind !== 'stock-us' || !['1m','1d'].includes(p.interval) ||
          p.before != null) {
        window.unexpected159.push('invalid chart request');
        throw Error('Unexpected chart request');
      }
      if (p.interval === '1d') return {rows:daily,nextBefore:null};
      return {rows:minute,nextBefore:null};
    }
    if (action === 'quote') return {symbol,price:105,currency:'USD',asOf,bid:104.99,ask:105.01,changePercent:1.25};
    if (action === 'book') return {symbol,bids:[{price:104.99,quantity:130}],asks:[{price:105.01,quantity:200}],asOf};
    if (action === 'buyingPower') return {amount:owner.id==='first'?1000:0,currency:'USD'};
    if (action === 'balance') return {accountId:owner.id,asOf,currency:'KRW',allocationType:'equity',
      stockRead153:{USD:true,KRW:true},holdings:[]};
    if (action === 'symbols') return [{symbol:p.query,name:'SPY',kind:'stock-us',verified:true,currency:'USD',exchange:'NASDAQ'}];
    if (['contracts','orders'].includes(action)) return [];
    window.unexpected159.push(action);
    throw Error('Unexpected action');
  };
}

// Explicit expected values are independent of the application's time conversion.
// The last minute in the final fixture starts on New Year's Day in Seoul.
const examples = [
  {previous:'2026-12-28', day:'2026-12-29', zone:'-05:00', last:'08:59',
   at:'2026-12-29T13:58:18Z',device:'Asia/Seoul',date:'2026.12.29',end:'2026.12.29',
   ticks:['10:00','14:15','18:38','22:58']},
  {previous:'2026-07-06', day:'2026-07-07', zone:'-04:00', last:'08:59',
   at:'2026-07-07T12:58:18Z',device:'America/New_York',date:'2026.07.07',end:'2026.07.07',
   ticks:['09:00','13:15','17:38','21:58']},
  {previous:'2026-12-30', day:'2026-12-31', zone:'-05:00', last:'10:01',
   at:'2026-12-31T15:00:18Z',device:'UTC',date:'2026.12.31',end:'2027.01.01',
   ticks:['10:00','14:15','18:38','00:00']}
];
async function check(browser,example) {
  const {device,at,date,end,ticks,previous}=example;
  const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',timezoneId:device,
    viewport:{width:390,height:845},serviceWorkers:'block',offline:true});
  try {
    const errors = [];
    page.setDefaultTimeout(9000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url()), name = url.pathname.slice(1) || 'index.html';
      if (url.origin !== origin || !['index.html','app.js','app.css','favicon.svg'].includes(name)) return route.abort();
      if (name === 'app.js') return route.fulfill({contentType:'text/javascript',body:code});
      return route.fulfill({path:join(root,name)});
    });
    await page.clock.setFixedTime(new Date(at));
    await page.addInitScript(install,example);
    await page.goto(origin+'/');
    await page.waitForFunction(() => window.panel159);
    await page.evaluate(() => window.panel159.set(window.demo159));
    await page.waitForFunction(() => window.panel159.accounts.length === 2);
    await page.evaluate(() => window.panel159.open('trading'));

    const svg=page.locator('.candle-chart svg[role="img"]');
    const bars='.candle-chart svg > g > rect:not([opacity])';
    const stamp=page.locator('.quoteStamp158');
    const current=async()=> (await svg.locator('text').first().textContent()).trim();
    async function choose(label,n){
      const b=page.locator('.periods141').getByRole('button',{name:label,exact:true});
      if(await b.getAttribute('aria-pressed')!=='true')await b.tap();
      await page.waitForFunction(([css,count])=>document.querySelectorAll(css).length===count,[bars,n]);
      assert.equal(await b.getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('.chartSource156:visible').count(),0);
      assert.doesNotMatch(await page.locator('body').innerText(),/차트 · 토스|데이장 \d+봉|프리장 \d+봉|ET · 1분봉/);
    }
    await page.locator('.stock153 [data-power]').first().filter({hasText:'1,000.00 USD'}).waitFor();
    await choose('일',1);
    assert((await current()).startsWith(previous.slice(5).replace('-','.')),'daily trading date');
    await choose('1분',5);
    await choose('오늘만',4);
    const title=await svg.getAttribute('aria-label');
    assert(title.includes(date+' '+ticks[0])&&title.includes(end+' '+ticks[3]),title);
    const axis=await svg.locator('text[text-anchor]').allTextContents();
    assert.deepEqual(axis,ticks);
    const latest=end.slice(5)+' '+ticks[3];
    assert((await current()).startsWith(latest),await current());
    const time=(await stamp.innerText()).replace(/\s/g,'');
    assert(time.includes(end.slice(5)+'.'+ticks[3]+':18'),time);
    for(let i=2;i>=0;i--){
      await svg.press('ArrowLeft');
      const selected=date.slice(5)+' '+ticks[i];
      assert((await current()).startsWith(selected),await current());
      const row=await page.locator('.selection158').innerText();
      assert(row.includes(selected),row);
      assert.equal((await stamp.innerText()).replace(/\s/g,''),time);
      assert.equal(await page.locator('.readout158[data-kind="bar"] [data-stat="volume"] b').innerText(),String(21+i));
    }
    await page.locator('.selection158 button').tap();
    assert((await current()).startsWith(latest),await current());
    await choose('전체',5);
    assert((await current()).startsWith(latest),await current());
    // Aggregate on the exchange clock before displaying Korean time.
    // The first regular US hourly candle starts at 09:30 ET.
    const grouped=end===date?[
      ['5분',end.slice(5)+' '+ticks[3].slice(0,3)+'55'],
      ['30분',end.slice(5)+' '+ticks[3].slice(0,3)+'30'],
      ['1시간',end.slice(5)+' '+ticks[3].slice(0,3)+'00']
    ]:[['1시간','12.31 23:30']];
    for(const [period,when] of grouped){
      await choose(period,5);
      await page.waitForFunction(value=>document.querySelector('.candle-chart svg text')?.textContent.trim().startsWith(value),when);
      assert((await current()).startsWith(when),await current());
    }
    await choose('일',1);
    assert((await current()).startsWith(previous.slice(5).replace('-','.')),'daily date unchanged');
    assert.deepEqual(await page.evaluate(()=>window.unexpected159),[]);
    assert.deepEqual(errors,[]);
  } finally {await page.close()}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try {
    for(const example of examples)await check(browser,example);
    console.log('PASS Seoul stock labels, cursor, clock, accessible range, winter, summer, year rollover, US trading day and source row removal');
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
