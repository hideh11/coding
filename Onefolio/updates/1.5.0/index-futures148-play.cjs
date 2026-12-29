// Run against the APK's assets/www directory. No connected brokerage accounts.
// Every HTTP response in this test originates here, including WebView bridge calls.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {join}=require('node:path');
const dir=process.argv[2];
const origin='https://onefolio.local';
const prices={
  '^KS11':[2710,2700],'^KQ11':[885,890],'^GSPC':[6213,6200],'^NDX':[22510,22500],'^IRX':[4.15,4.12],
  'GC=F':[3260.1,3200],'CL=F':[71.52,72]
};
function fixture(prices){
  let storage=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
  const calls=window.calls148=[];
  const shift=sessionStorage.getItem('cashMove')==='1';
  window.OnefolioAndroid={request(id,payload){
    const msg=JSON.parse(payload);
    const data={};
    if(msg.action==='storageGet') data.value=storage;
    if(msg.action==='storageSet') storage=msg.value;
    if(msg.action==='http'){
      const u=new URL(msg.url);
      const symbol=decodeURIComponent(u.pathname.split('/').at(-1));
      const interval=u.searchParams.get('interval');
      const range=u.searchParams.get('range');
      calls.push({path:u.pathname,host:u.hostname,method:msg.method,headers:Object.keys(msg.headers||{}),
        hasBody:!!msg.body,symbol,interval,range});
      let body={};
      const valid=u.pathname.startsWith('/v8/finance/chart/') && Object.hasOwn(prices,symbol);
      if(valid){
        const [reference,previousClose]=prices[symbol];
        const price=reference+(shift&&['^GSPC','^NDX'].includes(symbol)?10:0);
        const time=Date.parse('2026-12-28T16:00:00Z')/1000;
        const step=interval==='1wk'?604800:interval==='1d'?86400:60;
        const meta={symbol,currency:/^\^K[QS]/.test(symbol)?'KRW':'USD',
          instrumentType:symbol.endsWith('=F')?'FUTURE':'INDEX',exchangeTimezoneName:'America/New_York',
          regularMarketPrice:price,regularMarketTime:time,previousClose};
        const timestamp=range==='5d'||range==='1mo' ? [21,22,23,24,28].flatMap(day=>{
          const at=Date.UTC(2026,11,day,16)/1000;
          return interval==='1d'?[at]:interval==='1m'?Array.from({length:31},(_,i)=>at-(30-i)*60):Array.from({length:7},(_,i)=>at-(6-i)*300);
        }):[time-step,time];
        const close=timestamp.map((_,i)=>{
          const left=timestamp.length-i-1;
          const movement=left*.55+Math.sin(left*.7)*3+Math.sin(left*2)*1.5;
          return price-(symbol==='^IRX'?left*.01:movement*price/6200);
        });
        const quote={close,open:close.map((x,i)=>x+(i%2?1:-1)*x*.0004),high:close.map(x=>x*1.00065),
          low:close.map(x=>x*.99925),volume:close.map(()=>230)};
        body={chart:{result:[{meta,timestamp,indicators:{quote:[quote]}}]}};
      }
      Object.assign(data,{status:valid?200:503,headers:{},bodyBase64:btoa(JSON.stringify(body))});
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',serviceWorkers:'block',
      viewport:{width:320,height:800}});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      const file=url.pathname.slice(1)||'index.html';
      if(url.origin!==origin||!['index.html','app.js','app.css','favicon.svg'].includes(file))return route.abort();
      return route.fulfill({path:join(dir,file)});
    });
    await page.clock.setFixedTime(new Date('2026-12-28T16:00:30Z'));
    await page.addInitScript(fixture,prices);
    await page.goto(origin+'/');
    const futures=page.locator('.indices114 + .panel.futures148');
    const rows=futures.locator('button.ticker114');
    const metalsAndOil=page.locator('.futures148 + .commodities147 .ticker114');
    const labels=['S&P 500 선물','나스닥 100 선물'];
    const chart=page.locator('.panel.chart148');
    const traffic=()=>page.evaluate(()=>window.calls148);
    async function narrow(width){
      await page.setViewportSize({width,height:800});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'Page overflow at '+width);
      const clipped=await page.locator('.futures148 .ticker114,.commodities147 .ticker114,.chart148,.chart148 button,.chart148 svg')
        .evaluateAll(items=>items.filter(node=>{
          const r=node.getBoundingClientRect();
          if(!r.width||!r.height)return false;
          if(r.left < -1||r.right>innerWidth+1||node.scrollWidth>node.clientWidth+1)return true;
          return node.classList.contains('ticker114') && [...node.children].some(el=>el.scrollWidth>el.clientWidth+1);
        }).map(n=>n.className.baseVal||n.className));
      assert.deepEqual(clipped,[],'Clipping at '+width+'px: '+JSON.stringify(clipped));
    }
    async function verifyRows(){
      await futures.waitFor();
      assert.equal(await rows.count(),2);
      assert.equal(await metalsAndOil.count(),2);
      assert.equal(await page.locator('.holdings-panel').count(),0);
      await page.locator('.indices114 .ticker114').filter({hasText:'S&P 500'}).waitFor();
      for(const [i,label] of labels.entries()){
        const row=rows.nth(i);
        await row.filter({hasText:label}).waitFor();
        await row.locator('strong').filter({hasText:/[0-9]/}).waitFor();
        assert.match(await row.locator('small').first().innerText(),new RegExp((i?'NQ':'ES')+' · 27[.]03'));
        assert.equal(await row.locator('.value148 small').innerText(),'12/28 11:00 ET');
        assert.doesNotMatch(await row.innerText(),/NaN|Infinity|undefined/);
      }
      for(const [i,label] of ['금 선물','WTI 원유 선물'].entries()){
        const row=metalsAndOil.nth(i);
        await row.filter({hasText:label}).waitFor();
        await row.locator('strong').filter({hasText:/[0-9]/}).waitFor();
      }
    }
    async function openWeekly(i){
      await rows.nth(i).click();
      await chart.filter({hasText:labels[i]}).waitFor();
      const svg=chart.locator('.candle-chart svg');
      await svg.waitFor();
      assert.match(await svg.getAttribute('aria-label'),/캔들 차트.*2026\.12\.2[23] .*2026\.12\.28 /);
      assert(await svg.locator('g rect').count()>1);
      assert.equal(await chart.getByRole('button',{name:'5분',exact:true}).getAttribute('aria-pressed'),'true');
      assert.equal(await chart.count(),1);
      assert.equal(await page.locator('.panel.index114').count(),0);
      assert.match(await chart.innerText(),/1\s*주/);
      assert.doesNotMatch(await chart.innerText(),/NaN|Infinity|undefined/);
      await narrow(320);
      const labelsInside=await svg.evaluate(el=>{
        const chart=el.getBoundingClientRect();
        return [...el.querySelectorAll('text')].every(text=>{
          const r=text.getBoundingClientRect();
          return r.left>=chart.left-1 && r.right<=chart.right+1 && r.top>=chart.top-1 && r.bottom<=chart.bottom+1;
        });
      });
      assert(labelsInside,'Chart labels clipped');
    }
    async function intervals(){
      const svg=chart.locator('.candle-chart svg');
      const btn=name=>chart.getByRole('button',{name,exact:true});
      for(const [index,name] of ['1분','5분','30분','1시간','일','주','월'].entries()){
        await btn(name).click();
        await svg.waitFor();
        assert.equal(await btn(name).getAttribute('aria-pressed'),'true');
        if(index<4){
          await svg.filter({has:page.locator('g rect')}).waitFor();
          await page.waitForFunction(()=>document.querySelector('.chart148 .candle-chart svg')?.getAttribute('aria-label').includes('2026.12.22'));
          await btn('오늘만').click();
          assert.equal(await btn('오늘만').getAttribute('aria-pressed'),'true');
          assert.doesNotMatch(await svg.getAttribute('aria-label'),/2026\.12\.2[234]/);
          assert.match(await svg.getAttribute('aria-label'),/2026\.12\.28/);
          await btn('전체').click();
          assert.match(await svg.getAttribute('aria-label'),/2026\.12\.22/);
        }else assert.equal(await chart.locator('.span141').count(),0);
        await narrow([320,360,393,320,360,393,320][index]);
      }
      await btn('5분').click();
      await svg.waitFor();
      await svg.tap({position:{x:70,y:80}});
      const at=await svg.getAttribute('data-selected-time');
      assert(at && !at.includes('2026-12-28'),'a past candle was selected');
      await svg.dispatchEvent('pointerleave');
      await svg.dispatchEvent('blur');
      assert.equal(await svg.getAttribute('data-selected-time'),at);
      await chart.getByRole("button",{name:/선물 차트 새로고침/}).click();
      await svg.waitFor();
      assert.equal(await svg.getAttribute('data-selected-time'),at);
      await page.getByRole('button',{name:'잔고 및 시세 새로고침'}).click();
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      await svg.waitFor();
      assert.equal(await svg.getAttribute('data-selected-time'),at);
      await svg.press('ArrowRight');
      assert.notEqual(await svg.getAttribute('data-selected-time'),at);
      await svg.press('ArrowLeft');
      assert.equal(await svg.getAttribute('data-selected-time'),at);
      await svg.press('Escape');
      assert.equal(await svg.getAttribute('data-selected-time'),null);
    }
    async function closeWeekly(){
      await chart.getByRole('button',{name:'닫기',exact:true}).click();
      await chart.waitFor({state:'detached'});
      await futures.waitFor();
    }
    function verifyTraffic(calls){
      const has=(symbol,interval,range)=>calls.some(c=>c.symbol===symbol&&c.interval===interval&&c.range===range);
      for(const symbol of ['^GSPC','^NDX']){
        assert(has(symbol,'1m','1d'),symbol+' index snapshot');
        assert(has(symbol,'5m','5d'),symbol+' five-session chart');
      }
      assert(has('^IRX','1d','1mo'));
      assert(!calls.some(c=>['ES=F','NQ=F'].includes(c.symbol)),'No delayed ES/NQ input in the cash pricing path');
      for(const call of calls){
        assert(!/trading|tokenP|oauth2|order/i.test(call.path));
        if(!call.path.startsWith('/v8/finance/chart/'))continue;
        assert(['query1.finance.yahoo.com','query2.finance.yahoo.com'].includes(call.host));
        assert.equal(call.method,'GET');
        assert(!call.hasBody&&call.headers.every(h=>/^(user-agent|accept)$/i.test(h)));
      }
    }
    await verifyRows();
    for(const width of [320,360,393,768])await narrow(width);
    await openWeekly(0);
    await intervals();
    await openWeekly(1);
    const matched=await rows.locator('strong').allInnerTexts();
    if(process.env.PREVIEW){
      const dismiss=page.locator('.toast button');
      if(await dismiss.isVisible())await dismiss.click();
      await page.evaluate(()=>window.scrollTo(0,0));
      const clip=await page.evaluate(()=>{
        const top=document.querySelector('.indices114').getBoundingClientRect().top-8;
        const end=document.querySelector('.chart148').getBoundingClientRect().bottom+8;
        return {x:0,y:top,width:innerWidth,height:end-top};
      });
      await page.screenshot({path:process.env.PREVIEW,fullPage:true,clip});
    }
    await closeWeekly();
    await openWeekly(0);
    await closeWeekly();
    for(const [i,name] of ['금 선물','WTI 원유 선물'].entries()){
      await metalsAndOil.nth(i).click();
      const prior=page.locator('.panel.index114');
      await prior.locator('.candle-chart svg').waitFor();
      assert.equal(await prior.locator('h3').innerText(),name);
      assert.equal(await chart.count(),0);
      await prior.getByRole('button',{name:'닫기',exact:true}).click();
      await prior.waitFor({state:'detached'});
    }
    verifyTraffic(await traffic());
    assert((await traffic()).some(c=>c.symbol==='^GSPC'&&c.interval==='1m'&&c.range==='5d'));
    await page.evaluate(()=>sessionStorage.setItem('cashMove','1'));
    await page.reload();
    await verifyRows();
    for(const i of [0,1]){
      await openWeekly(i);
      const price=txt=>Number(txt.replaceAll(',',''));
      const delta=price(await rows.nth(i).locator('strong').innerText())-price(matched[i]);
      assert(delta>10&&delta<10.2,'Cash-price increase must carry through to the futures quote');
      await closeWeekly();
    }
    verifyTraffic(await traffic());
    assert.deepEqual(errors,[]);
    console.log('PASS ES/NQ 7 candle intervals, Today/All, persistent touch and keyboard selection, close and switch, gold and WTI, independent of ES=F and NQ=F, 320/360/393/768px');
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
