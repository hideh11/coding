/*
 * Mobile smoke test. Usage: node settings-news141.cjs path/to/www
 * Playwright serves local files at a virtual origin. The app bundle runs
 * unmodified and all Android bridge traffic is fulfilled in memory.
 */
'use strict';
const { chromium } = require('playwright');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const directory = process.argv[2];
if (!directory) throw Error('Supply the extracted assets/www directory');
const origin = 'https://onefolio.local';
const mime = {'/index.html':'text/html','/app.js':'application/javascript','/app.css':'text/css','/favicon.svg':'image/svg+xml'};
const bundle = readFileSync(join(directory, 'app.js'), 'utf8');
const start = bundle.indexOf('function zp(');
const end = bundle.indexOf('async function Hp(', start);
assert(start >= 0 && end > start, 'Expected Onefolio vault helper');
const seed = bundle.slice(start, end);

// Build a ZIP containing a single synthetic KIS option definition. This tests
// the production symbol parser as well as multiplier and USD conversions.
function optionMaster() {
  const name = Buffer.from('focode.mst');
  const row = Buffer.alloc(345,32);
  for(const [offset,value] of [[0,'ESZ30C6000'],[82,'Example Option'],[132,'CME'],
      [160,'0'],[165,'0.25'],[193,'50'],[217,'C'],[218,'6000'],[238,'ES'],[336,'203012']])
    row.write(value,offset);
  row[344]=10;
  const file=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
  const crc=require('node:zlib').crc32(row);
  file.writeUInt32LE(0x04034b50); file.writeUInt16LE(20,4);
  file.writeUInt32LE(crc,14);file.writeUInt32LE(row.length,18);file.writeUInt32LE(row.length,22);
  file.writeUInt16LE(name.length,26);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);file.copy(central,6,4,30);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(central.length+name.length,12);end.writeUInt32LE(file.length+name.length+row.length,16);
  return Buffer.concat([file,name,row,central,name,end]).toString('base64');
}
function installFixture({scenario,master}) {
  window.serviceEvents=[];
  window.marketWindows=[];
  window.OnefolioRecorder={market(end,next){window.marketWindows.push([end,next])},configure(period,ask){
    window.serviceEvents.push([period,ask]);
    queueMicrotask(()=>window.__recordStatus141?.(period?'running':'off'));
  }};
  const missing=scenario==='stockMissing';
  const balance = {
    output1: [{pdno:'TEST', prdt_name:'MOCK FUND', buy_crcy_cd:'USD', ovrs_excg_cd:'NASD',
      cblc_qty13:'5', avg_unpr3:'120.125', ovrs_now_pric1:'123.456',
      frcr_pchs_amt:'600.625', frcr_evlu_amt2:'617.280', bass_exrt:'1250.00'}],
    output2:[{crcy_cd:'USD', frst_bltn_exrt:'1250.00', frcr_dncl_amt_2:missing ? '' : '12.50'}],
    output3:{}
  };
  const wonBalance = {
    output1:[{...balance.output1[0],avg_unpr3:'150156', ovrs_now_pric1:'154320',
      frcr_pchs_amt:'750781',frcr_evlu_amt2:'771600'}],
    output2:balance.output2,
    output3:{tot_asst_amt:scenario==='different'?'828250':'828225', ...(missing ? {} : {tot_dncl_amt:'41000'})}
  };
  const domestic = {output1:[], output2:[{evlu_amt_smtl_amt:'0', ...(missing ? {} : {dnca_tot_amt:'41000'})}]};
  const supplemental = {output1:[{ovrs_pdno:'TEST', ovrs_cblc_qty:'5', tr_crcy_cd:'USD',
    ovrs_item_name:'MOCK FUND', now_pric2:'123.456', pchs_avg_pric:'120.125',
    frcr_pchs_amt1:'600.625', ovrs_stck_evlu_amt:'617.280', ovrs_excg_cd:'NASD'}]};
  // 1 contract x $14 x 50 x 1,250 = 875,000 KRW paid. The current-day
  // 962,000 KRW deposit still includes this premium. D+1 cash is 87,000.
  const deposit = {output:{crcy_cd:'TKR',fm_dnca_rmnd:'962000',fm_opt_icld_asst_evlu_amt:'1087000',
      fm_tot_asst_evlu_amt:'87000',fm_opt_evlu_amt:'1000000',
      ...(scenario==='settlementMissing'?{}:{fm_nxdy_dncl_amt:'87000'})}};
  const position={output:[{ovrs_futr_fx_pdno:'ESZ30C6000',fm_ustl_qty:'1',sll_buy_dvsn_cd:'02',
      fm_ccld_avg_pric:'14',fm_now_pric:'16',fuop_dvsn:'02',fm_opt_evlu_amt:'800',crcy_cd:'USD'}]};
  const optPrice={output1:{crc_cd:'USD',last_price:'16',bid_price:'15.75',ask_price:'16.25'}};
  const calls = window.mockCalls = [];
  let storage = sessionStorage.getItem('fixture');
  window.OnefolioAndroid = {
    request(id, payload) {
      const x = JSON.parse(payload);
      let data = {};
      if (x.action==='storageGet') data.value = storage;
      else if (x.action==='storageSet') storage = x.value;
      else if (x.action==='http') {
        const url = new URL(x.url), path = url.pathname;
        calls.push({path,mode:url.searchParams.get('WCRC_FRCR_DVSN_CD'),currency:url.searchParams.get('CRCY_CD')});
        const reply = path.endsWith('/tokenP') ? {access_token:'synthetic-'+calls.length, expires_in:86400} :
          path.endsWith('/inquire-present-balance') ? (url.searchParams.get('WCRC_FRCR_DVSN_CD')==='02' ? balance : wonBalance) :
          path.endsWith('/domestic-stock/v1/trading/inquire-balance') ? domestic :
          path.endsWith('/overseas-stock/v1/trading/inquire-balance') ? supplemental :
          path.endsWith('/inquire-deposit') ? deposit :
          path.endsWith('/inquire-unpd') ? position :
          path.endsWith('/opt-price') ? optPrice :
          path.endsWith('/inquire-asking-price') ? {output2:{pbid1:'123.45',vbid1:'6',
            ...(scenario==='stockMissing'?{}:{pask1:'123.48',vask1:'4'})}} :
          path.endsWith('/news-title') ? {outblock1:[{title:'AI GPU Forecast',source:'Fixture',symb:'TEST',data_dt:'20261223',data_tm:'131245'},{title:'Other mock headline',source:'Fixture'}]} :
          path.endsWith('/price-detail') ? {output:{curr:'USD',t_rate:'1250.00',last:'123.456',base:'120.00'}} : null;
        data = path.endsWith('/focode.mst.zip') ? {status:200,headers:{},bodyBase64:master} :
          {status:reply?200:503,headers:{},bodyBase64:btoa(JSON.stringify(reply?{rt_cd:'0',...reply}:{}))};
      }
      queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
    }
  };
}
async function scenario(browser, name) {
  const context = await browser.newContext({isMobile:true, hasTouch:true, locale:'ko-KR',
    viewport:{width:360,height:780}, serviceWorkers:'block'});
  const outside = [], errors = [];
  await context.route('**/*', route=>{
    const url = new URL(route.request().url());
    if (url.origin==='https://fonts.googleapis.com' && url.pathname==='/css2') {
      return route.fulfill({contentType:'text/css',body:'/* use local fonts */'});
    }
    if (url.origin===origin) {
      if (url.pathname==='/seed') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Seed</title>'});
      const key = url.pathname==='/' ? '/index.html' : url.pathname;
      if (Object.hasOwn(mime,key)) return route.fulfill({contentType:mime[key]+';charset=UTF-8',body:readFileSync(join(directory,key))});
    }
    outside.push(url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', err=>errors.push(err.message));
  try {
    await page.goto(origin+'/seed');
    // Use the app's own helper to initialize a fresh browser-only test vault.
    await page.evaluate(async source=>{
      const seal = new Function(source+';return onefolioSeal')();
      const rows = ['01','08'].map((productCode,i)=>({
        id:crypto.randomUUID(), name:'Fixture '+i, broker:'kis', environment:'real',
        productCode, accountNumber:'0000000'+i, appKey:'demo-app-key-'+i, appSecret:'demo-app-secret-'+i
      }));
      const vault = await seal(rows);
      const accounts = rows.map(({id,name,broker,environment})=>({id,name,broker,environment,maskedAccount:'000***00'}));
      const watchlist=[{symbol:'TEST',name:'MOCK FUND',kind:'stock-us',exchange:'NASD',
        currency:'USD',broker:'kis',verified:true}];
      sessionStorage.setItem('fixture', JSON.stringify({accounts,vault,alerts:[],snapshots:[],watchlist}));
    },seed);
    // Use a live clock starting mid-session so real public holidays do not invalidate this test.
    await page.addInitScript(()=>{
      const actual=Date; let delta=actual.parse('2026-12-22T16:00:00Z')-actual.now();
      window.travel142=iso=>{delta=actual.parse(iso)-actual.now();window.__marketChanged142()};
      window.Date=class extends actual{
        static now(){return actual.now()+delta}
        constructor(...args){super(...(args.length?args:[Date.now()]))}
      };
    });
    await page.addInitScript(installFixture,{scenario:name,master:optionMaster()});
    await page.goto(origin+'/');
    await page.locator('.portfolio-number').filter({hasText:'1,915,225'}).waitFor();
    await page.getByRole("button",{name:"메뉴 열기"}).click();
    await page.getByRole("button",{name:"설정",exact:true}).click();
    const toggle=page.getByRole("switch",{name:"백그라운드 자산 기록"});
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute('aria-checked'),'false');
    await toggle.click();
    await page.getByText('5분 간격으로 조회합니다.',{exact:false}).waitFor();
    await page.getByRole('combobox',{name:'자산 자동 저장 간격'}).selectOption("3");
    await page.getByText('3분 간격으로 조회합니다.',{exact:false}).waitFor();
    for(const width of [320,360,393,450,768]){
      await page.setViewportSize({width,height:800});
      await page.waitForTimeout(70);
      const dimensions=await toggle.evaluate(el=>({delta:document.documentElement.scrollWidth-innerWidth,
        width:el.clientWidth, height:el.clientHeight, checked:el.getAttribute("aria-checked")}));
      assert.equal(dimensions.delta,0);assert.equal(dimensions.checked,"true");
      assert(dimensions.width>=44 && dimensions.height>=44);
    }
    await toggle.click();
    await page.waitForFunction(()=>window.serviceEvents.at(-1)?.[0]===0);
    const events=await page.evaluate(()=>window.serviceEvents);
    assert.deepEqual(events.slice(-3),[[5,true],[3,false],[0,false]]);
    await page.evaluate(()=>window.travel142("2026-12-25T10:00:00Z"));
    await page.setViewportSize({width:320,height:800});
    await toggle.click();
    await page.getByText(/휴장 중.*12\/28 08:00/).waitFor();
    assert.equal(await toggle.getAttribute('aria-checked'),'true');
    assert.equal(await page.evaluate(()=>window.serviceEvents.at(-1)[0]),0);
    assert.deepEqual(await page.evaluate(()=>window.marketWindows.at(-1)),[0,Date.parse('2026-12-27T23:00Z')]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    await page.evaluate(()=>window.travel142("2026-12-27T23:00:00Z"));
    await page.getByText('3분 간격으로 조회합니다.',{exact:false}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.serviceEvents.at(-1)),[3,false]);
    await toggle.click();
    console.log("PASS mobile interval, Christmas closure, next open, restart and opt-out");
    const go=async()=>{
      await page.setViewportSize({width:360,height:800});
      await page.getByRole('button',{name:'메뉴 열기'}).click();
      await page.getByRole('button',{name:'시장 소식'}).click();
      await page.getByRole('button',{name:'뉴스',exact:true}).click();
    };
    await go();
    const btn=text=>page.getByRole("button",{name:text,exact:true});
    const input=page.getByRole("textbox",{name:"종목, 티커 또는 이슈 검색"});
    const first="AI GPU",long="Z".repeat(80);
    await input.fill(first);
    await btn('＋ 키워드 추가').click();
    await btn(first).waitFor();
    await btn('키워드 편집').click();
    await btn('나스닥 키워드 삭제').click();
    await btn('TEST 키워드 삭제').click();
    await btn('완료').click();
    await page.reload();
    await page.locator('.portfolio-number').filter({hasText:'1,915,225'}).waitFor();
    await go();
    await btn(first).click();
    assert.equal(await input.inputValue(),first);
    assert.equal(await btn('TEST').count(),0);
    assert.equal(await btn('나스닥').count(),0);
    await page.locator('.article138').filter({hasText:'AI GPU Forecast'}).waitFor(); assert.equal(await page.locator('.article138').count(),1);
    await input.fill(long);
    await btn('＋ 키워드 추가').click();
    for(const edit of [false,true]){
      if(edit)await btn('키워드 편집').click();
      for(const width of [320,360,393,450,768]){
        await page.setViewportSize({width,height:800});
        await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
        const overflow=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.markets138 .topics138 button, .markets138 .external138, .markets138 .keywords141 button')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent)]);

        assert.deepEqual(overflow,[0]);
      }
    }
    await btn(first+' 키워드 삭제').click();
    await btn(long+' 키워드 삭제').click();
    await btn('완료').click();
    assert.deepEqual(errors,[]);
    assert.deepEqual(outside,[]);assert.equal(await page.locator('.article138').count(),2);
    console.log("PASS mobile 320,360,393,450,768 news keyword editing, watchlist preservation, persistence, 80-character wrapping");
  } catch(err) {
    if(process.env.ONEFOLIO_DEBUG) console.error(await page.locator('body').innerText(),await page.evaluate(()=>window.mockCalls),errors,outside);
    throw err;
  } finally {await context.close()}
}
(async()=>{
  const executablePath = process.env.CHROMIUM_PATH || [chromium.executablePath(),'/usr/lib/chromium/chromium'].find(p=>existsSync(p));
  const browser = await chromium.launch({headless:true,executablePath});
  try {await Promise.all(['normal'].map(name=>scenario(browser,name)))} finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
