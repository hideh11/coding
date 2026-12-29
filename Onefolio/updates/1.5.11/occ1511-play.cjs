// Mobile regression against extracted WebView files. Only synthetic responses.
// CHROMIUM_PATH=/usr/bin/chromium node occ1511-play.cjs <assets/www> [HTML shell directory]
'use strict';
const {chromium}=require('playwright');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const dir=process.argv[2],shell=process.argv[3]||dir,origin='https://onefolio.local';

function fixture(){
  const storage=sessionStorage;
  const defaults=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
  window.requests=[];
  function series(root){
    const base=root==='SPY'?600:500;
    const rows=[[1,15,base-5,14,155],[1,15,base,root==='SPY'?3543:835,310],[1,15,base+5,200,0],[2,19,base,180,105]];
    return ['Series Search Results for '+root,'',
      'ProductSymbol\tyear\tMonth\tDay\tInteger\tDec\tC/P\tCall\tPut\tPosition Limit',
      ...rows.map(([month,day,strike,call,put])=>[root,'',2027,month,day,strike,'000','C P',call,put,99999].join('\t'))
    ].join('\r\n');
  }
  function chart(url){
    const symbol=decodeURIComponent(url.pathname.split('/').at(-1));
    const price={SPY:600,QQQ:500,'^IRX':4,'^GSPC':6400,'^NDX':21500,'^KS11':2700,'^KQ11':780,'GC=F':3200,'CL=F':82}[symbol];
    if(!price)return '';
    const timestamp=[7,8,9,10,11,14,15,16,17,18,21,22,23,24,28].map(day=>Date.UTC(2026,11,day,16)/1000);
    const close=timestamp.map((_,i)=>price*(1+Math.cos(i)*.01));
    const meta={symbol,regularMarketTime:Math.floor(Date.now()/1000),regularMarketPrice:price,previousClose:price*.99,
      currency:['^KS11','^KQ11'].includes(symbol)?'KRW':'USD',exchangeTimezoneName:'America/New_York',
      instrumentType:['SPY','QQQ'].includes(symbol)?'ETF':'INDEX',dataGranularity:url.searchParams.get('interval')};
    const quote={close,open:close,high:close,low:close,volume:close.map(()=>500)};
    return JSON.stringify({chart:{result:[{meta,timestamp,indicators:{quote:[quote]}}]}});
  }
  function reply(id,data){
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }
  window.OnefolioAndroid={request(id,payload){
    const msg=JSON.parse(payload),data={};
    if(msg.action==='storageGet')data.value=storage.getItem('demo-state')||defaults;
    if(msg.action==='storageSet')storage.setItem('demo-state',msg.value);
    if(msg.action==='http'){
      const url=new URL(msg.url),root=url.searchParams.get('symbol');
      const occ=url.hostname==='marketdata.theocc.com'&&url.pathname==='/series-search';
      let status=404,body='';
      if(occ&&['SPY','QQQ'].includes(root)){
        const mode=storage.getItem('demo-mode')||'online';
        if(root==='SPY')status=mode==='online'?200:403;
        if(root==='QQQ')status=mode==='retry'?503:mode==='recovered'?200:403;
        if(status===503)storage.setItem('demo-mode','recovered');
        body=status===200?series(root):'<html>Unavailable</html>';
      }else if(url.pathname.startsWith('/v8/finance/chart/')){
        body=chart(url);if(body)status=200;
      }
      window.requests.push({root,occ,status,method:msg.method,body:!!msg.body,headers:Object.keys(msg.headers||{})});
      Object.assign(data,{status,headers:{},bodyBase64:btoa(body)});
      if(occ&&status===403&&window.holdDeny){
        window.releaseDeny=()=>{window.holdDeny=false;reply(id,data)};
        return;
      }
    }
    reply(id,data);
  }};
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  const page=await browser.newPage({offline:true,locale:'ko-KR',timezoneId:'Asia/Seoul',serviceWorkers:'block',
    isMobile:true,hasTouch:true,viewport:{width:360,height:800}});
  page.setDefaultTimeout(8000);
  const errors=[],blocked=[];
  page.on('pageerror',e=>errors.push(e.message));
  const panel=page.locator('.info149'),wall=panel.locator('.walls151');
  const row=k=>wall.locator('button[data-strike="'+k+'"]');
  const quick=s=>panel.locator('.short149').getByRole('button',{name:s,exact:true});
  const retry=panel.getByRole('button',{name:'다시 시도',exact:true});
  const expiry=panel.getByLabel('만기',{exact:true});
  const ready=async()=>{
    await page.getByRole('button',{name:'메뉴 열기'}).click();
    await page.locator('.sidebar nav button').filter({hasText:'옵션 기반 정보'}).click();
    await panel.waitFor();
  };
  const waitText=s=>page.waitForFunction(t=>document.querySelector('.info149')?.innerText.includes(t),s);
  const calls=s=>page.evaluate(symbol=>window.requests.filter(c=>c.occ&&c.root===symbol).map(c=>c.status),s);
  const original=async()=>assert.match(await panel.locator('.src152').first().innerText(),/2026-12-28 13:13 ET/);
  async function check(k,count){
    await row(k).click();
    const read=wall.locator('.wRead151');
    assert.equal(await read.locator('.wCall151').innerText(),'콜 '+count.toLocaleString('en-US'));
    assert.equal(await read.locator('b').innerText(),'행사가 '+k);
    assert.equal(await row(k===500?600:500).count(),0);
    assert.doesNotMatch(await panel.innerText(),/NaN|Infinity|undefined|99,999/);
  }
  async function layout(){
    for(const width of [320,360,412,768]){
      await page.setViewportSize({width,height:800});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const extent=await panel.evaluate(p=>{
        const over=[...p.querySelectorAll('button,[role=alert],[role=status]')].filter(x=>
          x.clientWidth>0&&(x.scrollWidth>x.clientWidth+2||x.getBoundingClientRect().right>innerWidth+2));
        return [document.documentElement.scrollWidth-innerWidth,over.map(x=>x.innerText.slice(0,40))];
      });
      assert.deepEqual(extent,[0,[]],'mobile overflow at '+width);
    }
    await page.setViewportSize({width:360,height:800});
  }
  async function spyDays(){
    return page.evaluate(()=>new Promise((resolve,reject)=>{
      const opened=indexedDB.open('onefolio-option-history-152');
      opened.onerror=()=>reject(opened.error);
      opened.onsuccess=()=>{
        const db=opened.result;
        const read=db.transaction('series','readonly').objectStore('series').get('SPY|2027-01-15');
        read.onerror=()=>reject(read.error);
        read.onsuccess=()=>{db.close();resolve((read.result||[]).map(row=>row.day))};
      };
    }));
  }
  async function validate(){
    const requests=await page.evaluate(()=>window.requests);
    assert(requests.filter(c=>c.occ).every(c=>c.method==='GET'&&!c.body&&c.headers.length===0));
    assert(requests.every(c=>c.method==='GET'&&!c.body));
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  }
  try{
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),name=url.pathname.slice(1)||'index.html';
      if(url.origin===origin&&['index.html','app.js','app.css','favicon.svg'].includes(name))return route.fulfill({path:join(name==='index.html'||name==='favicon.svg'?shell:dir,name)});
      if(url.origin==='https://fonts.googleapis.com')return route.fulfill({contentType:'text/css',body:''});
      blocked.push(url.origin);return route.abort();
    });
    await page.clock.setFixedTime(new Date('2026-12-28T18:13:00Z'));
    await page.addInitScript(fixture);
    await page.goto(origin+'/');await ready();
    await check(600,3543);
    assert.deepEqual(await calls('SPY'),[200]);
    assert.equal(await expiry.inputValue(),'2027-01-15');
    await original();await layout();await validate();
    assert.deepEqual(await spyDays(),['2026-12-28']);

    // Preserve device storage across a process reload on another trading date.
    await page.evaluate(()=>sessionStorage.setItem('demo-mode','denied'));
    await page.clock.setFixedTime(new Date('2026-12-29T15:13:00Z'));
    await page.reload();
    await page.evaluate(()=>window.holdDeny=true);
    await ready();
    await page.waitForFunction(()=>!!window.releaseDeny);
    await waitText('저장본');await check(600,3543);
    await page.evaluate(()=>window.releaseDeny());
    await waitText('HTTP 403');await check(600,3543);
    assert.deepEqual(await calls('SPY'),[403]);
    assert.match(await panel.innerText(),/저장본/);await original();
    await expiry.selectOption('2027-02-19');await check(600,180);
    await layout();
    await retry.click();
    await page.waitForFunction(()=>window.requests.filter(c=>c.occ&&c.root==='SPY').length===2);
    await waitText('HTTP 403');await waitText('저장본');await check(600,180);
    assert.deepEqual(await calls('SPY'),[403,403]);

    // A different ticker has no cache. Simulate a recovery on the next manual read.
    await quick('QQQ').click();
    await page.waitForFunction(()=>window.requests.some(c=>c.occ&&c.root==='QQQ'));
    await waitText('HTTP 403');await retry.waitFor();
    assert.equal(await wall.count(),0);assert.equal(await expiry.count(),0);
    assert.doesNotMatch(await panel.innerText(),/3,543/);
    assert.deepEqual(await calls('QQQ'),[403]);await layout();
    await page.evaluate(()=>sessionStorage.setItem('demo-mode','retry'));
    await retry.click();await check(500,835);
    assert.deepEqual(await calls('QQQ'),[403,503,200]);
    assert.doesNotMatch(await panel.innerText(),/3,543|HTTP 403|HTTP 503/);
    assert.match(await panel.locator('.src152').first().innerText(),/2026-12-29 10:13 ET/);
    await quick('SPY').click();await waitText('저장본');await waitText('HTTP 403');
    await check(600,3543);await original();await validate();
    assert.deepEqual(await spyDays(),['2026-12-28'],'stale OI must not be saved as a fresh observation');
    // At the seven-day boundary a saved chain must no longer be shown.
    await page.clock.setFixedTime(new Date('2027-01-04T18:13:00Z'));
    await page.reload();await ready();await waitText('HTTP 403');await retry.waitFor();
    assert.equal(await wall.count(),0);assert.equal(await expiry.count(),0);
    assert.doesNotMatch(await panel.innerText(),/저장본|3,543/);
    assert.deepEqual(await spyDays(),['2026-12-28']);
    await validate();
    console.log('PASS offline OCC cache across reloads, source dates, expiry selection, HTTP 403, one 503 retry, symbol isolation and mobile widths');
  }catch(e){
    console.error(await page.evaluate(()=>({calls:window.requests?.filter(c=>c.occ),ui:document.querySelector('.info149')?.innerText.slice(0,450)})),errors,blocked);
    throw e;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
