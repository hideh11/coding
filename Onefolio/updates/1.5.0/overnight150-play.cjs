// Reproduce an overnight Today/30m session using the unmodified APK bundle.
// All instruments, prices, credentials, bridge responses and records are local fixtures.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {crc32}=require('node:zlib');
const origin='https://onefolio.local',dir=process.argv[2];
const app=readFileSync(join(dir,'app.js'),'utf8');
const start=app.indexOf('function zp('),end=app.indexOf('async function Hp(',start);
assert(start>=0&&end>start);
const observation=Date.parse('2026-12-29T06:25Z');
const expiry=Date.parse('2026-12-29T21:00Z');
const rate=-Math.log1p(-.0425*91/360)*365/91;
function fixed(width,fields){
  const b=Buffer.alloc(width,32);
  for(const [offset,value] of Object.entries(fields))b.write(String(value),Number(offset),'ascii');
  return b;
}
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
function data(){
  const futures=[],options=[],books={};
  for(const [root,strike,target] of [['ES',100,7484.29],['NQ',18500,28228.52]]){
    const under=root+'H27',series='5'+root[0]+'B',symbol=series+'Z26 C'+strike;
    futures.push(fixed(223,{0:under,132:'CME',142:root,217:'11NN50'}));
    options.push(fixed(344,{0:symbol,37:'20261229',82:'Offline weekly',132:'CME',
      142:series,152:'4',155:'2',160:'-2',165:'0.05',193:root==='ES'?50:20,217:'C',218:strike,
      238:root,248:under,280:under,336:'202612',342:'I1'}));
    const mid=Math.round(100*(target-strike)*Math.exp(-rate*(expiry-observation)/(365*86400000)));
    books[symbol]={rt_cd:'0',output1:{quot_date:'20261229',quot_time:'152500',srs_cd:symbol,exch_cd:'CME',crc_cd:'USD'},
      output2:[{bid_price:String(mid-10),ask_price:String(mid+10),ask_qntt:'2',bid_qntt:'5'}]};
  }
  return {files:{'ffcode.mst.zip':zip('ffcode.mst',futures),'focode.mst.zip':zip('focode.mst',options)},books};
}
function install({files,books}){
  let storage=sessionStorage.getItem('account150')||JSON.stringify({accounts:[],snapshots:[],alerts:[],watchlist:[]});
  const calls=window.calls150=[];
  // Two isolated records from the previous app version are from the same Globex trading date.
  for(const root of ['ES','NQ']){
    const price=root==='ES'?7479:28194;
    const rows=['2026-12-29T01:10Z','2026-12-29T06:25Z'].map((stamp,i)=>{
      const ms=Date.parse(stamp);
      return {ms,price:price+i*5,bias:0,until:ms};
    });
    localStorage.setItem('onefolio.market148.'+root,JSON.stringify({symbol:root+'H27',rows}));
  }
  function chart(u,symbol){
    const price={'^KS11':2600,'^KQ11':875,'^GSPC':7426,'^NDX':27924.635,'^IRX':4.25,'GC=F':3600,'CL=F':80}[symbol];
    if(!price)return null;
    const interval=u.searchParams.get('interval');
    const minutes=interval==='1m'?1:5;
    const days=u.searchParams.get('range')==='1d'?[28]:[22,23,24,28];
    const timestamp=interval==='1d'?[18,21,22,23,24,28].map(d=>Date.UTC(2026,11,d,13,20)/1000):days.flatMap(day=>
      Array.from({length:(day===24?210:390)/minutes},(_,i)=>Date.UTC(2026,11,day,14,30+i*minutes)/1000));
    const close=timestamp.map((stamp,i)=>{
      const remaining=(timestamp.length-1-i)*minutes;
      const t=remaining*(symbol==='^NDX'?1.23:1);
      return symbol==='^IRX'?price:price*(1+.0019*Math.sin(t/62)-.0011*Math.sin(t/23)+
          .00047*Math.sin(t/11)+.0003*Math.sin(t/7)-.000005*remaining);
    });
    const open=close.map((x,i)=>i>0?close[i-1]:x*.9999);
    const quote={close,open,high:close.map((x,i)=>Math.max(open[i],x)*1.00024),
      low:close.map((x,i)=>Math.min(open[i],x)*.99976),volume:close.map(()=>50)};
    const meta={symbol,regularMarketPrice:price,regularMarketTime:Date.parse('2026-12-28T21:00Z')/1000,
      currency:/^\^K[QS]/.test(symbol)?'KRW':'USD',exchangeTimezoneName:'America/New_York',
      previousClose:price*.99,instrumentType:symbol.endsWith('=F')?'FUTURE':'INDEX',dataGranularity:interval};
    return {chart:{result:[{meta,timestamp,indicators:{quote:[quote]}}]}};
  }
  window.OnefolioAndroid={request(id,payload){
    const msg=JSON.parse(payload),out={};
    if(msg.action==='storageGet')out.value=storage;
    if(msg.action==='storageSet')storage=msg.value;
    if(msg.action==='http'){
      const u=new URL(msg.url);
      const symbol=decodeURIComponent(u.pathname.split('/').at(-1));
      const code=u.searchParams.get('SRS_CD');
      calls.push({symbol,code,method:msg.method});
      const file=Object.hasOwn(files,symbol)?files[symbol]:null;
      const body=u.pathname.startsWith('/v8/finance/chart/')?chart(u,symbol):
        symbol==='tokenP'?{access_token:'fixture',expires_in:86400}:
        symbol==='inquire-deposit'?{rt_cd:'0',output:{crcy_cd:'TKR'}}:
        symbol==='opt-asking-price'?books[code]:null;
      Object.assign(out,{status:file||body?200:503,headers:{},bodyBase64:file||btoa(JSON.stringify(body||{}))});
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data:out}));
  }};
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',serviceWorkers:'block',viewport:{width:360,height:800}});
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const list=page.locator('.futures148 .ticker114'),chart=page.locator('.chart148'),svg=chart.locator('.candle-chart svg');
  const button=name=>chart.getByRole('button',{name,exact:true});
  const numeric=s=>Number(s.replaceAll(',',''));
  const price=async i=>numeric(await list.nth(i).locator('strong').innerText());
  const settle=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  const debug=async()=>{if(process.env.DEBUG150)console.log(await list.allInnerTexts(),await chart.allInnerTexts(),await page.evaluate(()=>window.calls150),errors)};
  async function view(i,width,mode){
    await page.setViewportSize({width,height:800});
    await list.nth(i).click();
    await button('30분').click();
    await svg.waitFor();
    const whole=await svg.locator('g[opacity] rect').count();
    await button('오늘만').click();
    await settle();
    await debug();
    await svg.waitFor();
    const title=await chart.locator('.panel-title span').innerText();
    assert.match(title,/12\/28\s*·\s*ET/);
    assert.equal(await button('오늘만').getAttribute('aria-pressed'),'true');
    assert.equal(await list.nth(i).locator('.value148 small').innerText(),
      mode==='adjusted'?'12/29 01:25 ET':'12/28 16:00 ET');
    const label=await svg.getAttribute('aria-label');
    assert.match(label,/2026\.12\.28 09:30.*2026\.12\.28 15:30/);
    assert.doesNotMatch(label,/2026\.12\.29/);
    const rect=svg.locator('g[opacity] rect');
    assert.equal(whole,46,'Combined week must contain only genuine cash intervals');
    assert.equal(await rect.count(),13,'The last full session contains 13 half-hour candles');
    assert(await rect.evaluateAll(b=>b.filter(r=>Number(r.getAttribute('height'))>1.61).length)>=8);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    assert.equal(await svg.evaluate(el=>el.getBoundingClientRect().right>innerWidth+1),false);
    const last=numeric(label.match(/종가 ([0-9.,]+)$/)[1]);
    assert(Math.abs(last-await price(i))<.011,'Last plot close must equal the dashboard value');
    if(process.env.QA_SCREEN_DIR&&mode==='adjusted'){
      const toast=page.locator('.toast button');
      if(await toast.isVisible())await toast.click();
      for(const w of [320,width]){
        await page.setViewportSize({width:w,height:800});
        await page.evaluate(()=>window.scrollTo(0,0));
        await settle();
        await chart.screenshot({animations:'disabled',path:join(process.env.QA_SCREEN_DIR,(i?'nq':'es')+'-'+w+'.png')});
      }
    }
    await svg.press('ArrowLeft');
    const record=await svg.getAttribute('data-selected-time');
    assert.equal(record,'2026-12-28T15:00');
    const closes=[last];
    const selectedPrice=svg.locator(':scope > text').first().locator('tspan').last();
    await chart.getByRole('button',{name:/선물 차트 새로고침/}).click();
    await settle();
    assert.equal(await svg.getAttribute('data-selected-time'),record);
    // Compare each real half-hour close with its unadjusted counterpart.
    for(let m=900;m>=570;m-=30){
      if(m<900)await svg.press('ArrowLeft');
      const clock=String(Math.floor(m/60)).padStart(2,'0')+(m%60?':30':':00');
      assert.equal(await svg.getAttribute('data-selected-time'),'2026-12-28T'+clock);
      closes.push(numeric(await selectedPrice.textContent()));
    }
    await button('전체').click();
    await settle();
    assert.equal(await rect.count(),whole);
    assert.equal(await chart.locator('.panel-title span').innerText(),'1주 · ET');
    await button('닫기').click();
    return closes;
  }
  try{
    await page.route('**/*',route=>{
      const u=new URL(route.request().url()),file=u.pathname.slice(1)||'index.html';
      if(u.origin!==origin)return route.abort();
      if(file==='seed')return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
      if(!['index.html','app.js','app.css','favicon.svg'].includes(file))return route.abort();
      return route.fulfill({path:join(dir,file)});
    });
    await page.clock.setFixedTime(new Date(observation+30000));
    await page.addInitScript(install,data());
    await page.goto(origin+'/');
    await list.first().locator('strong').filter({hasText:/[0-9]/}).waitFor();
    const raw=[];
    for(const i of [0,1])raw.push(await view(i,320,'raw'));
    await page.goto(origin+'/seed');
    await page.evaluate(async source=>{
      const seal=new Function(source+';return onefolioSeal')();
      const rows=[{id:crypto.randomUUID(),name:'Offline',broker:'kis',environment:'real',productCode:'08',
          accountNumber:'00000000',appKey:'fixture_key',appSecret:'fixture_secret'}];
      const accounts=rows.map(({id,name,broker,environment})=>({id,name,broker,environment,maskedAccount:'000***00'}));
      sessionStorage.setItem('account150',JSON.stringify({accounts,vault:await seal(rows),alerts:[],snapshots:[],watchlist:[]}));
    },app.slice(start,end));
    await page.goto(origin+'/');
    await page.waitForFunction(()=>window.calls150.filter(x=>x.symbol==='opt-asking-price').length>=2);
    await settle();
    for(const i of [0,1]){
      assert(Math.abs(await price(i)-[7484.29,28228.52][i])<.02,'Simulated 0DTE call did not update '+i);
      const adjusted=await view(i,360,'adjusted');
      const delta=adjusted[0]-raw[i][0];
      assert(Math.abs(delta)>1);
      for(let j=0;j<13;j++)
        assert(Math.abs(delta-(adjusted[j]-raw[i][j]))<.021,'All observed closes share the same additive adjustment');
    }
    const calls=await page.evaluate(()=>window.calls150);
    for(const code of ['5EBZ26 C100','5NBZ26 C18500'])assert(calls.some(x=>x.symbol==='opt-asking-price'&&x.code===code));
    assert(!calls.some(x=>['ES=F','NQ=F','order','order-rvsecncl'].includes(x.symbol)));
    assert.deepEqual(errors,[]);
    console.log('PASS 01:25 ET, ES and NQ, Today 30m, one prior session, 13 candles, stale two-dot records ignored, 0DTE level adjustment and persistent cursor');
  }catch(e){await debug();throw e}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
