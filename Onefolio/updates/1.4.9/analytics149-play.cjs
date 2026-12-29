// Offline smoke test for the shipped WebView. All series, volumes and prices
// are generated below. The fixture has no accounts or provider credentials.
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
  for(const [day,code] of [['20270115','F'],['20270219','G']]){
    for(const strike of [195,200,205])for(const side of ['C','P']){
      stocks.push(fixed(344,{0:'AAPL'+code+'27 '+side+strike,37:day,82:'Synthetic Apple',132:'OPRA',
        142:'AAPL',152:'2',155:'2',160:'-2',165:'0.01',193:100,217:side,218:strike,
        238:'NAS',248:'AAPL',336:day.slice(0,6),342:strike===200?'A1':'I1'}));
    }
  }
  return {'ffcode.mst.zip':zip('ffcode.mst',futures),'focode.mst.zip':zip('focode.mst',options),
    'fostkcode.mst.zip':zip('fostkcode.mst',stocks)};
}
function install(files){
  let storage=JSON.stringify({accounts:[],snapshots:[],alerts:[],watchlist:[]});
  const calls=window.analyticsCalls=[];
  const occ=['Series Search Results for AAPL',
    'ProductSymbol year Month Day Integer Dec C/P Call Put Position Limit',
    'AAPL\t\t2027\t1\t15\t195\t000\tCP\t15\t22\t99999',
    'AAPL\t\t2027\t1\t15\t200\t000\tCP\t1200\t305\t99999',
    'AAPL\t\t2027\t1\t15\t205\t000\tCP\t1\t0\t99999',
    'AAPL\t\t2027\t2\t19\t200\t000\tCP\t77\t88\t99999'
  ].join('\r\n');
  function chart(url){
    const symbol=decodeURIComponent(url.pathname.split('/').at(-1));
    const prices={'^GSPC':6240,'^NDX':22390,'^IRX':4.2,'^KS11':2510,'^KQ11':781,
      'ES=F':6300,'NQ=F':22500,'GC=F':3250,'CL=F':72,AAPL:200};
    if(!Object.hasOwn(prices,symbol))return null;
    const price=prices[symbol],time=Date.parse('2026-12-28T16:00Z')/1000;
    const interval=url.searchParams.get('interval');
    const timestamp=interval==='1d'?[7,8,9,10,11,14,15,16,17,18,21,22,23,24,28].map(day=>Date.UTC(2026,11,day,16)/1000):
      [22,23,24,28].flatMap(day=>Array.from({length:8},(_,i)=>Date.UTC(2026,11,day,16)/1000-(7-i)*(interval==='1m'?60:300)));
    const close=timestamp.map((_,i)=>price*(1+Math.sin((timestamp.length-i-1)*2)*(symbol==='AAPL'?.017:.0002)));
    const quote={close,open:close.map(x=>x*.999),high:close.map(x=>x*1.002),
      low:close.map(x=>x*.998),volume:close.map(()=>200)};
    const meta={symbol,regularMarketPrice:price,previousClose:price*.99,regularMarketTime:time,
      currency:/^\^K[QS]/.test(symbol)?'KRW':'USD',exchangeTimezoneName:'America/New_York',
      instrumentType:symbol.endsWith('=F')?'FUTURE':symbol==='AAPL'?'EQUITY':'INDEX',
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
      if(url.origin==='https://marketdata.theocc.com'&&path==='/series-search'&&url.searchParams.get('symbol')==='AAPL')text=occ;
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
  const strikes=panel.locator('.strikes149');
  const stats=panel.locator('.stats149');
  const detail=panel.locator('.detail149');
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
        const clipped=[...p.querySelectorAll('.stats149 strong,.detail149 strong,button,label')]
          .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2)
          .map(el=>el.innerText.slice(0,90));
        return {overflow:document.documentElement.scrollWidth-innerWidth,clipped};
      });
      assert.equal(result.overflow,0,'Page overflow at '+width);
      assert.deepEqual(result.clipped,[],'Clipped at '+width+': '+JSON.stringify(result.clipped));
    }
    await page.setViewportSize({width:360,height:810});
  };
  const checkTotals=async(a,b)=>{
    for(const [index,expected] of [a,b].entries()){
      const text=expected.toLocaleString('en-US');
      await stats.locator('strong').nth(index).filter({hasText:text}).waitFor();
      assert.equal(await stats.locator('strong').nth(index).innerText(),text);
    }
    assert.doesNotMatch(await stats.innerText(),/NaN|Infinity|undefined/);
  };
  const checkTheory=async()=>{
    const pair=detail.locator('.trio149').filter({hasText:'이론가'}).locator('strong');
    await pair.first().filter({hasText:/\d/}).waitFor();
    assert.equal(await pair.count(),2);
    for(const amount of await pair.allInnerTexts())assert.match(amount,/^[\d,]+\.\d{2}$/);
  };
  const choose=async date=>{
    await expiry.locator('option[value="'+date+'"]').waitFor({state:'attached'});
    await expiry.selectOption(date);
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
    await page.getByRole('button',{name:'메뉴 열기'}).click();
    await page.locator('.sidebar nav button').filter({hasText:'옵션 기반 정보'}).click();
    await panel.waitFor();
    await choose('2026-12-29');
    await strikes.filter({hasText:/6,?300/}).waitFor();
    await show();
    assert.match(await panel.innerText(),/S&P 500 선물/);
    assert.match(await panel.innerText(),/나스닥 100 선물/);
    const manual=panel.locator('details').filter({hasText:'미결제약정 가져오기'});
    await manual.locator('summary').click();
    const paste=manual.locator('textarea');
    const apply=manual.getByRole('button',{name:'표 적용',exact:true});
    await paste.fill('6250,20,30\n6300,100,90\n6350,7,3');
    await capture('entry');
    await apply.click();
    await checkTotals(127,123);
    assert.match(await panel.locator('.foot149').innerText(),/풋.콜 비율 0[.]969/);
    assert.match(await stats.locator('strong').nth(3).innerText(),/^\+[0-9.]+M$/);
    await paste.fill('6300,100,90\n6300,20,10');
    await apply.click();
    await manual.locator('[role=status]').filter({hasText:'확인'}).waitFor();
    await checkTotals(127,123);
    assert.match(await panel.locator('.foot149').innerText(),/풋.콜 비율 0[.]969/);
    assert.match(await stats.locator('strong').nth(3).innerText(),/^\+[0-9.]+M$/);
    await paste.fill('');
    await manual.locator('summary').click();
    await strikes.locator('button').filter({hasText:'6,250'}).click();
    await detail.locator('h3').filter({hasText:'6,250'}).waitFor();
    await panel.getByRole('button',{name:'등가격',exact:true}).click();
    await detail.locator('h3').filter({hasText:'6,300'}).waitFor();
    await show();
    await checkTheory();
    await dimensions();
    await capture('es');
    await choose('2026-12-30');
    await strikes.filter({hasText:/6,?300/}).waitFor();
    assert.equal(await stats.locator('strong').first().innerText(),'—');
    await panel.locator('button').filter({hasText:'나스닥 100 선물'}).first().click();
    await strikes.filter({hasText:/22,?500/}).waitFor();
    assert.doesNotMatch(await strikes.innerText(),/\b6,?300\b/);
    await search.fill('aapl');
    await panel.locator('button').filter({hasText:'AAPL'}).first().click();
    await choose('2027-01-15');
    await strikes.filter({hasText:/195/}).waitFor();
    await checkTotals(1216,327);
    await stats.locator('strong').nth(3).filter({hasText:'+946.77K'}).waitFor();
    assert.match(await panel.locator('.foot149').innerText(),/풋.콜 비율 0[.]269/);
    await panel.getByLabel('행사가 찾기',{exact:true}).fill('204.8');
    await panel.getByRole('button',{name:'이동',exact:true}).click();
    await detail.locator('h3').filter({hasText:'205'}).waitFor();
    await panel.getByRole('button',{name:'등가격',exact:true}).click();
    await detail.locator('h3').filter({hasText:'200'}).waitFor();
    for(const name of ['노출','이론가','약정']){
      const btn=panel.locator('.modes149').getByRole('button',{name,exact:true});
      await btn.click();
      assert.equal(await btn.getAttribute('aria-pressed'),'true');
      const values=await strikes.locator('button[aria-pressed=true] b').allInnerTexts();
      if(name==='노출')assert(values.some(v=>v.startsWith('+')));
      if(name==='이론가')assert.deepEqual(values,['6.18','5.75']);
      if(name==='약정')assert.deepEqual(values,['1,200','305']);
    }
    await show();
    await checkTheory();
    assert.doesNotMatch(await panel.innerText(),/NaN|Infinity|undefined|99,?999/);
    await dimensions();
    await capture('aapl');
    await choose('2027-02-19');
    await checkTotals(77,88);
    assert.doesNotMatch(await stats.innerText(),/1,216/);
    const calls=await page.evaluate(()=>window.analyticsCalls);
    for(const suffix of ['ffcode.mst.zip','focode.mst.zip','fostkcode.mst.zip']){
      assert(calls.some(c=>c.url.endsWith('/'+suffix)));
    }
    assert(calls.some(c=>c.url==='https://marketdata.theocc.com/series-search?symbol=AAPL&symbolType=O&exchange=ALL&submit=Go'));
    assert(calls.some(c=>c.url.includes('/chart/AAPL?interval=1d&range=3mo')));
    assert(calls.every(c=>!c.hasBody&&c.method==='GET'&&c.headers.every(h=>/^(user-agent|accept)$/i.test(h))));
    assert(!calls.some(c=>/\/trading\/|order|oauth2|tokenP|barchart|apikey|appsecret|accountNumber|6300,100,90/i.test(decodeURIComponent(c.url))));
    assert.deepEqual(errors,[]);
    assert.deepEqual(blocked,[]);
    console.log('PASS analytics offline ES/NQ, manual OI, AAPL OCC by expiry, pricing, no order routes and mobile widths 320/360/393/768');
  }catch(err){
    if(process.env.ONEFOLIO_DEBUG)console.error((await page.locator('body').innerText()).slice(0,3500),errors,blocked,await page.evaluate(()=>window.analyticsCalls));
    throw err;
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
