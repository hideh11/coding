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
  for(const [day,code] of [['20261231','Z'],['20270115','F']]){
    for(const strike of Array.from({length:14},(_,k)=>195+k))for(const side of ['C','P']){
      stocks.push(fixed(344,{0:'AAPL'+code+day.slice(2,4)+' '+side+strike,37:day,82:'Synthetic Apple',132:'OPRA',
        142:'AAPL',152:code==='Z'?'5':'2',155:'2',160:'-2',165:'0.01',193:100,217:side,218:strike,
        238:'NAS',248:'AAPL',336:day.slice(0,6),342:strike===200?'A1':'I1'}));
    }
  }
  return {'ffcode.mst.zip':zip('ffcode.mst',futures),'focode.mst.zip':zip('focode.mst',options),
    'fostkcode.mst.zip':zip('fostkcode.mst',stocks)};
}
function install(files){
  let storage=JSON.stringify({accounts:[],snapshots:[],alerts:[],watchlist:[]});
  const calls=window.public151=[];
  window.OnefolioAndroid={request(id,payload){
    const msg=JSON.parse(payload),data={};
    if(msg.action==='storageGet')data.value=storage;
    if(msg.action==='storageSet')storage=msg.value;
    if(msg.action==='http'){
      const file=new URL(msg.url).pathname.split('/').at(-1);
      const body=Object.hasOwn(files,file)?files[file]:null;
      calls.push(msg.url);
      Object.assign(data,{status:body?200:503,headers:{},bodyBase64:body||btoa('{}')});
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',serviceWorkers:'block',viewport:{width:360,height:800}});
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const panel=page.locator('.contract-builder');
  const nav=async label=>{
    await page.getByRole('button',{name:'메뉴 열기'}).click();
    await page.locator('.sidebar nav button').filter({hasText:label}).click();
  };
  try{
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),file=url.pathname.slice(1)||'index.html';
      if(url.origin===origin&&['index.html','app.js','app.css','favicon.svg'].includes(file))return route.fulfill({path:join(dir,file)});
      return route.abort();
    });
    await page.clock.setFixedTime(new Date('2026-12-29T16:00:30Z'));
    await page.addInitScript(install,masters());
    await page.goto(origin+'/');
    const strike=panel.getByPlaceholder('전체 행사가');
    const find=panel.getByRole('button',{name:'상장 옵션 조회'});
    const rows=panel.locator('.contract-result');
    const pages=panel.getByRole('navigation',{name:'주식 옵션 계약 목록'});
    await nav('주식 옵션');
    assert.equal(await strike.inputValue(),'');
    assert.equal(await find.isEnabled(),true);
    await find.click();
    await pages.filter({hasText:'14개 계약'}).waitFor();
    assert.equal(await rows.count(),10);
    assert.match(await rows.first().innerText(),/26-12-31 \(목\)/);
    await pages.getByText('다음').click();
    assert.equal(await rows.count(),4);
    assert.match(await rows.last().innerText(),/AAPLZ26C208/);
    for(const width of [320,360,390]){
      await page.setViewportSize({width,height:810});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    }
    await strike.fill('-1');
    await find.click();
    await panel.getByRole('alert').filter({hasText:'행사가'}).waitFor();
    assert.equal(await rows.count(),0);
    await strike.fill('200');
    await panel.locator('.contract-fields select').selectOption('put');
    await find.click();
    await rows.filter({hasText:'AAPLZ26P200'}).waitFor();
    assert.equal(await rows.count(),1);
    await panel.locator('input[type=month]').fill('2027-01');
    await find.click();
    await rows.filter({hasText:'AAPLF27P200'}).waitFor();
    assert.match(await rows.first().innerText(),/27-01-15/);
    await panel.locator('.contract-fields input').first().fill('FAKE');
    assert.equal(await strike.inputValue(),'');
    await find.click();
    await panel.getByRole('alert').filter({hasText:'찾지 못했어요'}).waitFor();
    await nav('파생 주문');
    await panel.locator('.overseas-product strong').filter({hasText:/^ES$/}).first().click();
    await panel.locator('.overseas-contract').first().waitFor();
    await panel.getByLabel('옵션 만기 주기').selectOption('weekly');
    await panel.getByLabel('실제 상장 만기 선택').selectOption('2026-12-29');
    await panel.getByLabel('옵션 콜 풋 선택').selectOption('call');
    await panel.getByLabel('상장 행사가 직접 입력').fill('6300');
    await panel.locator('.overseas-contract').filter({hasText:/C6300/}).waitFor();
    assert.equal(await panel.locator('.overseas-contract').count(),1);
    await panel.locator('.overseas-contract button').click();
    await page.locator('.order-panel').waitFor();
    await nav('주식 옵션');
    assert.equal(await strike.inputValue(),'');
    assert.deepEqual(errors,[]);
    const calls=await page.evaluate(()=>window.public151);
    assert(calls.some(url=>url.includes('/fostkcode.mst.zip')));
    assert(calls.some(url=>url.includes('/focode.mst.zip')));
    assert(!calls.some(url=>/trading|order|oauth2/.test(url)));
    console.log('PASS public stock/derivatives option search · no account, all strikes, paging, exact put, expiry, switching, no orders');
  }catch(error){
    console.error(await panel.innerText().catch(()=>''),errors);
    throw error;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
