// Offline smoke test for the shipped WebView. All series, volumes and prices
// are generated below. All requests are served by an offline in-memory fixture.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {crc32}=require('node:zlib');
const origin='https://onefolio.local';
const dir=process.argv[2];
if(!dir)throw Error('Supply the extracted assets/www directory');

function fixed(width,fields){
  const b=Buffer.alloc(width,32);
  for(const [offset,value] of Object.entries(fields))b.write(String(value),Number(offset),'ascii');
  return b;
}
// A single stored member per archive, just as expected by the master reader.
function zip(filename,rows){
  const name=Buffer.from(filename);
  const bytes=Buffer.concat(rows.flatMap(row=>[row,Buffer.from('\r\n')]));
  const file=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
  file.writeUInt32LE(0x04034b50);file.writeUInt16LE(20,4);
  file.writeUInt32LE(crc32(bytes),14);file.writeUInt32LE(bytes.length,18);file.writeUInt32LE(bytes.length,22);
  file.writeUInt16LE(name.length,26);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);file.copy(central,6,4,30);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(central.length+name.length,12);end.writeUInt32LE(file.length+name.length+bytes.length,16);
  return Buffer.concat([file,name,bytes,central,name,end]).toString('base64');
}
function masters(){
  const futures=[],options=[],stocks=[];
  for(const root of ['ES','NQ']){
    const under=root+'H27';
    futures.push(fixed(223,{0:under,132:'CME',142:root,217:'11NN50'}));
    for(const [day,code] of [['20261229','B'],['20261230','C']]){
      const series='5'+root[0]+code;
      for(const strike of (root==='ES'?[6250,6300,6350]:[22400,22500,22600])){
        for(const side of ['C','P']){
          options.push(fixed(344,{0:series+'Z26 '+side+strike,37:day,82:'Fixture weekly',132:'CME',
            142:series,152:'4',155:'2',160:'-2',165:'0.05',193:root==='ES'?50:20,217:side,218:strike,
            238:root,248:under,280:under,336:'202612',342:strike%100===0?'A1':'I1'}));
        }
      }
    }
  }
  for(const [root,base,name] of [['AAPL',200,'Apple'],['SPY',620,'S&P 500'],['QQQ',560,'Nasdaq']]){
    for(const [day,code] of [['20270115','F'],['20270219','G']]){
      for(const strike of [base-5,base,base+5])for(const side of ['C','P']){
        stocks.push(fixed(344,{0:root+code+'27 '+side+strike,37:day,82:'Synthetic '+name,132:'OPRA',
          142:root,152:'2',155:'2',160:'-2',165:'0.01',193:100,217:side,218:strike,
          238:root==='SPY'?'AMS':'NAS',248:root,336:day.slice(0,6),342:strike===base?'A1':'I1'}));
      }
    }
  }
  return {'ffcode.mst.zip':zip('ffcode.mst',futures),'focode.mst.zip':zip('focode.mst',options),
    'fostkcode.mst.zip':zip('fostkcode.mst',stocks)};
}
function install(files){
  let storage=JSON.stringify({accounts:[],snapshots:[],alerts:[],watchlist:[]});
  const calls=window.analyticsCalls=[];
  window.fixtureStorage=()=>storage;
  let unavailable=true;
  function occ(root){
    if(root==='QQQ'&&unavailable){unavailable=false;return null}
    const base={SPY:620,AAPL:200,QQQ:560}[root];
    return ['Series Search Results for '+root,
      'ProductSymbol year Month Day Integer Dec C/P Call Put Position Limit',
      ...[[1,15,base-5,15,420],[1,15,base,{SPY:3210,AAPL:1200,QQQ:823}[root],305],[1,15,base+5,1,0],[2,19,base,77,88]]
        .map(([m,d,k,c,p])=>[root,'',2027,m,d,k,'000','CP',c,p,99999].join('\t'))
    ].join('\r\n');
  }
  function chart(url){
    const symbol=decodeURIComponent(url.pathname.split('/').at(-1));
    const prices={'^GSPC':6240,'^NDX':22390,'^IRX':4.2,'^KS11':2510,'^KQ11':781,
      'ES=F':6300,'NQ=F':22500,'GC=F':3250,'CL=F':72,AAPL:200,SPY:620,QQQ:560};
    if(symbol==='SPY270115P00615000'){
      const timestamp=[16,17,18,21,22,23,24].map(day=>Date.UTC(2026,11,day,16)/1000);
      const meta={symbol,currency:'USD',instrumentType:'OPTION',exchangeTimezoneName:'America/New_York'};
      return {chart:{result:[{meta,timestamp,indicators:{quote:[{volume:[20,20,20,20,20,20,360]}]}}]}};
    }
    if(!Object.hasOwn(prices,symbol))return null;
    const price=prices[symbol],time=Date.parse('2026-12-28T16:00Z')/1000;
    const interval=url.searchParams.get('interval');
    const timestamp=interval==='1d'?[7,8,9,10,11,14,15,16,17,18,21,22,23,24,28].map(day=>Date.UTC(2026,11,day,16)/1000):
      [22,23,24,28].flatMap(day=>Array.from({length:8},(_,i)=>Date.UTC(2026,11,day,16)/1000-(7-i)*(interval==='1m'?60:300)));
    const close=timestamp.map((_,i)=>price*(1+Math.sin((timestamp.length-i-1)*2)*(['SPY','QQQ','AAPL'].includes(symbol)?.017:.0002)));
    const quote={close,open:close.map(x=>x*.999),high:close.map(x=>x*1.002),
      low:close.map(x=>x*.998),volume:close.map(()=>200)};
    const meta={symbol,regularMarketPrice:price,previousClose:price*.99,regularMarketTime:time,
      currency:/^\^K[QS]/.test(symbol)?'KRW':'USD',exchangeTimezoneName:'America/New_York',
      instrumentType:symbol.endsWith('=F')?'FUTURE':['SPY','QQQ','AAPL'].includes(symbol)?'EQUITY':'INDEX',
      shortName:symbol.slice(0,2)+' Mar 2027',dataGranularity:interval};
    return {chart:{result:[{meta,timestamp,indicators:{quote:[quote]}}]}};
  }
  window.OnefolioAndroid={request(id,payload){
    const msg=JSON.parse(payload);
    const data={};
    if(msg.action==='storageGet')data.value=storage;
    if(msg.action==='storageSet')storage=msg.value;
    if(msg.action==='http'){
      const url=new URL(msg.url),path=url.pathname;
      const filename=path.split('/').at(-1);
      const file=Object.hasOwn(files,filename)?files[filename]:null;
      let text=null;
      if(url.origin==='https://marketdata.theocc.com'&&path==='/series-search'&&['AAPL','SPY','QQQ'].includes(url.searchParams.get('symbol')))text=occ(url.searchParams.get('symbol'));
      if(path.startsWith('/v8/finance/chart/')){
        const feed=chart(url);
        if(feed)text=JSON.stringify(feed);
      }
      calls.push({url:msg.url,method:msg.method,hasBody:!!msg.body,headers:Object.keys(msg.headers||{})});
      Object.assign(data,{status:file||text?200:503,headers:{},bodyBase64:file||btoa(text??'')});
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',serviceWorkers:'block',viewport:{width:360,height:800}});
  page.setDefaultTimeout(8000);
  const errors=[],blocked=[];
  page.on('pageerror',error=>errors.push(error.message));
  const panel=page.locator('.info149');
  const search=panel.locator('input[type=search]');
  const expiry=panel.locator('select[aria-label="만기"]');
  const wall=panel.locator('.walls151');
  const read=wall.locator('.wRead151');
  const spot=wall.locator('.wSpot151 strong');
  const row=k=>wall.locator('button[data-strike="'+k+'"]');
  const button=name=>panel.getByRole('button',{name,exact:true});
  const quick=root=>panel.locator('.short149 button').filter({hasText:new RegExp('^'+root+'$')}).click();
  async function capture(name){
    if(!process.env.QA_SCREEN_DIR)return;
    await page.evaluate(()=>window.scrollTo(0,0));
    for(const width of [320,360]){
      await page.setViewportSize({width,height:820});
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      await page.screenshot({animations:'disabled',fullPage:true,path:join(process.env.QA_SCREEN_DIR,name+'-'+width+'.png')});
    }
  }
  const show=async()=>{if(process.env.ONEFOLIO_DEBUG)console.log(await panel.innerText())};
  const dimensions=async()=>{
    for(const width of [320,360,393,768]){
      await page.setViewportSize({width,height:810});
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      const result=await panel.evaluate(p=>{
        const clipped=[...p.querySelectorAll('.wRead151 span,.wPeaks151 strong,.wPlot151 b,button,label')]
          .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2)
          .map(el=>el.innerText.slice(0,90));
        return {overflow:document.documentElement.scrollWidth-innerWidth,clipped};
      });
      assert.equal(result.overflow,0,'Page overflow at '+width);
      assert.deepEqual(result.clipped,[],'Clipped at '+width+': '+JSON.stringify(result.clipped));
    }
    await page.setViewportSize({width:360,height:810});
  };
  const choose=async date=>{
    await expiry.locator('option[value="'+date+'"]').waitFor({state:'attached'});
    await expiry.selectOption(date);
  };
  const check=async(k,call,put)=>{
    await row(k).click();
    assert.equal(await row(k).getAttribute('aria-pressed'),'true');
    const show=n=>n.toLocaleString('en-US');
    assert.equal(await read.locator('b').innerText(),'행사가 '+show(k));
    assert.equal(await read.locator('.wCall151').innerText(),'콜 '+show(call));
    assert.equal(await read.locator('.wPut151').innerText(),'풋 '+show(put));
    assert.doesNotMatch(await panel.innerText(),/NaN|Infinity|undefined|99,?999/);
  };
  try{
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin==='https://fonts.googleapis.com'&&url.pathname==='/css2')return route.fulfill({contentType:'text/css',body:''});
      const file=url.pathname.slice(1)||'index.html';
      if(url.origin===origin&&['index.html','app.js','app.css','favicon.svg'].includes(file))return route.fulfill({path:join(dir,file)});
      blocked.push(url.origin);return route.abort();
    });
    await page.clock.setFixedTime(new Date('2026-12-28T16:00:30Z'));
    await page.addInitScript(install,masters());
    await page.goto(origin+'/');
    await page.evaluate(()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open("onefolio-option-history-152",1);
      req.onupgradeneeded=()=>{
        req.result.createObjectStore("series");req.result.createObjectStore("sizes",{keyPath:"key"});
      };
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction("series","readwrite");
        tx.objectStore("series").put([{root:"SPY",expiry:"2027-01-15",day:"2026-12-24",close:610,
          rows:[[615,15,276,null,null],[620,3100,305,null,null],[625,0,0,null,null]]}],"SPY|2027-01-15");
        tx.oncomplete=()=>{db.close();resolve()};
        tx.onabort=()=>reject(tx.error);
      };
    }));
    await page.getByRole('button',{name:'메뉴 열기'}).click();
    await page.locator('.sidebar nav button').filter({hasText:'옵션 기반 정보'}).click();
    await panel.waitFor();
    assert.deepEqual(await panel.locator('.short149 button').allInnerTexts(),['SPY','QQQ']);
    await row(620).waitFor();
    assert.equal(await expiry.inputValue(),'2027-01-15');
    assert.equal(await panel.locator('textarea,.stats149,.totals149,.matrix149,.detail149,.strikes149,.import149').count(),0);
    await show();
    await check(620,3210,305);
    assert.equal(await spot.innerText(),'620');
    assert.equal(await wall.locator('.wPeaks151 .wCall151 strong').innerText(),'620');
    assert.equal(await wall.locator('.wPeaks151 .wPut151 strong').innerText(),'615');
    assert.deepEqual(await wall.locator('.wPlot151 b').allInnerTexts(),['625','620','615']);
    await wall.locator('.wLine151').waitFor();
    await dimensions();
    await capture('spy-oi');
    await button('GEX').click();
    assert.equal(await button('GEX').getAttribute('aria-pressed'),'true');
    await check(615,15,420);
    await panel.locator('.flow152 .alert152').filter({hasText:'동시 관측'}).waitFor();
    assert.match(await panel.locator('.flow152').innerText(),/18(?:.00)?배/);
    assert.match(await panel.locator('.hotList152').innerText(),/[+]144계약/);
    assert.match(await panel.innerText(),/가격 상승 · OI 증가/);
    assert.equal(await panel.locator('[data-marker=support] strong').innerText(),'615');
    assert.equal(await panel.locator('[data-marker=resistance] strong').innerText(),'625');
    assert.equal(await panel.locator('[data-marker=pain] strong').innerText(),'620');
    await panel.locator('select[aria-label="현재가 주변 범위"]').selectOption("2");
    assert.match(await read.innerText(),/순 GEX -[\d,.]+ USD/);
    assert.equal(await row(615).locator('.wPut151 i').count(),1);
    assert.equal(await row(615).locator('.wCall151 i').count(),0);
    await wall.locator('.wSpot151').click();
    assert.equal(await row(620).getAttribute('aria-pressed'),'true');
    assert.match(await read.innerText(),/순 GEX \+[\d,.]+ USD/);
    await capture('spy-gex');
    await dimensions();
    await choose('2027-02-19');
    await check(620,77,88);
    assert.equal(await row(615).count(),0);
    assert.doesNotMatch(await read.innerText(),/3,210/);
    await quick('QQQ');
    await page.waitForFunction(()=>window.analyticsCalls.some(c=>c.url.includes('/series-search?symbol=QQQ&')));
    await wall.waitFor({state:'detached'});
    await panel.getByRole('alert').filter({hasText:/OCC.*QQQ/}).waitFor();
    await show();
    await button('다시 시도').click();
    await check(560,823,305);
    assert.equal(await row(620).count(),0);
    await search.fill('aapl');
    await panel.locator('.hits149 button').filter({hasText:'AAPL'}).first().click();
    await choose('2027-01-15');
    await check(200,1200,305);
    await check(205,1,0);
    await choose('2027-02-19');
    await check(200,77,88);
    await panel.locator('.help152 summary').click();
    assert.match(await panel.locator('.help152').innerText(),/신규/);
    assert.match(await panel.locator('.help152').innerText(),/숏 커버링/);
    await dimensions();
    await panel.locator('.help152 summary').click();
    for(const ticker of ['ES','NQ']){
      await search.fill(ticker);
      await page.waitForTimeout(370);
      assert(!(await panel.locator('.hits149 b').allInnerTexts()).includes(ticker));
    }
    const calls=await page.evaluate(()=>window.analyticsCalls);
    for(const ticker of ['AAPL','SPY','QQQ']){
      assert(calls.some(c=>c.url==='https://marketdata.theocc.com/series-search?symbol='+ticker+'&symbolType=O&exchange=ALL&submit=Go'));
      assert(calls.some(c=>c.url.includes('/chart/'+ticker+'?interval=1d&range=3mo')));
    }
    assert(!calls.some(c=>c.url.includes('getFuturesOptions')));
    assert(calls.every(c=>!c.hasBody&&c.method==='GET'&&c.headers.every(h=>/^(user-agent|accept)$/i.test(h))));
    assert.deepEqual(errors,[]);
    assert.deepEqual(blocked,[]);
    console.log('PASS SPY, QQQ and AAPL OCC, equities-only, history, consecutive OI, volume spike, OI/GEX, provider errors, help and mobile widths');
  }catch(err){
    if(process.env.ONEFOLIO_DEBUG)console.error((await page.locator('body').innerText()).slice(0,2500),errors,blocked,await page.evaluate(()=>window.analyticsCalls?.map(c=>c.url)));
    throw err;
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
