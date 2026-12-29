/*
 * Mobile smoke test. Usage: node browser-check.cjs path/to/www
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
  const missing=scenario==='stockMissing';
  const balance = {
    output1: [{pdno:'TEST', prdt_name:'MOCK FUND', buy_crcy_cd:'USD', ovrs_excg_cd:'NASD',
      cblc_qty13:'0', ccld_qty_smtl1:'5', thdt_buy_ccld_qty1:'5', avg_unpr3:'120.125', ovrs_now_pric1:'123.456',
      frcr_pchs_amt:'600.625', frcr_evlu_amt2:'617.280', bass_exrt:'1250.00'}],
    output2:[{crcy_cd:'USD', frst_bltn_exrt:'1250.00', frcr_dncl_amt_2:missing ? '' : '12.50'}],
    output3:{}
  };
  // The equity ledger contains 771,600 in shares and 56,625 in cash.
  // A 4,163 KRW difference is over 0.5% of 832,388 for this account,
  // even though it is less than 0.5% of the combined portfolio.
  const equityTotal=({different:'828250',outsideTolerance:'832388'})[scenario]??'828225';
  const wonBalance = {
    output1:[{...balance.output1[0],avg_unpr3:'150156', ovrs_now_pric1:'154320',
      frcr_pchs_amt:'750781',frcr_evlu_amt2:'771600'}],
    output2:balance.output2,
    output3:{tot_asst_amt:equityTotal, ...(missing ? {} : {tot_dncl_amt:'41000'})}
  };
  const domestic = {output1:[], output2:[{evlu_amt_smtl_amt:'0', ...(missing ? {} : {dnca_tot_amt:'41000'})}]};
  const supplemental = {output1:[{ovrs_pdno:'TEST', ovrs_cblc_qty:'0', tr_crcy_cd:'USD',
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
  window.postFill=()=>{
    balance.output1.push({...balance.output1[0],pdno:'NEWBUY',prdt_name:'NEW FUND',avg_unpr3:'120.125'});
    wonBalance.output1.push({...wonBalance.output1[0],pdno:'NEWBUY',prdt_name:'NEW FUND'});
    wonBalance.output3.tot_asst_amt='1599825';
  };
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
          path.endsWith('/inquire-ccnl') ? {output:[{ord_dt:url.searchParams.get('ORD_END_DT'),odno:'123',pdno:scenario==='pending'?'NEWBUY':'TEST',
            ovrs_excg_cd:'NYSE',tr_crcy_cd:'USD',sll_buy_dvsn_cd:'02',ft_ord_qty:'7',ft_ccld_qty:'5',ft_ccld_unpr3:'120.125'}]} :
          path.endsWith('/inquire-deposit') ? deposit :
          path.endsWith('/inquire-unpd') ? position :
          path.endsWith('/opt-price') ? optPrice :
          path.endsWith('/inquire-asking-price') ? {output2:{pbid1:'123.45',vbid1:'6',
            ...(scenario==='stockMissing'?{}:{pask1:'123.48',vask1:'4'})}} :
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
    await page.addInitScript(installFixture,{scenario:name,master:optionMaster()});
    await page.goto(origin+'/');
    await page.locator('.portfolio-number').filter({hasText:/1,91\d,/}).waitFor();
    const watchPattern=name==='stockMissing'?/123\.456체결가\+2\.88%/:/123\.465\+2\.89%/;
    await page.locator('.watch114 .ticker114').filter({hasText:/123\.4/}).waitFor();
    for(const view of ['dashboard','assets']) {
      if(view==='assets') {
        await page.getByRole('button',{name:'자산 자세히 보기'}).click();
        await page.getByRole('table',{name:'주식 보유 종목'}).waitFor();
        await page.getByRole('table',{name:'옵션 보유 종목'}).waitFor();
        assert.equal(await page.locator('.commodities147, .futures148').count(),0);
        await page.locator('.portfolio-footer').filter({hasText:'결제 반영 현금'}).waitFor();
        await page.locator('details.deposit139 summary').click();
        await page.locator('details.deposit139[open] > div').first().waitFor();
      }
      for (const width of [360,393]) {
        await page.setViewportSize({width,height:800});
        await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
        const result = await page.evaluate(()=>{
          const get = selector=>document.querySelector(selector)?.innerText.replace(/\s/g,'')||'';
          return {pending:get('.pending143'),hero:get('.portfolio-number'), holding:get('table[aria-label="주식 보유 종목"]'),
            option:get('table[aria-label="옵션 보유 종목"]'), allocation:get('.legend115'),
            watch:get('.watch114 .ticker114'),chart:get('.hero-chart'),footer:get('.portfolio-footer'),detail:get('.deposit139[open]'),
            overflow:document.documentElement.scrollWidth - innerWidth};
        });
        if(process.env.ONEFOLIO_DEBUG) console.log({view,width,name,...result});
        assert.doesNotMatch(Object.values(result).join(' '), /NaN|Infinity|undefined/);
        assert.equal(result.overflow,0,view+' width '+width+' overflows');
        if(view==='dashboard') {
          assert.match(result.watch,watchPattern);
          assert.equal(await page.locator('.holdings-panel').count(),0);
          assert.equal(result.holding,'');
          assert.equal(result.option,'');
          const futures=page.locator('.indices114 + section.panel.futures148');
          const contracts=futures.locator('button.ticker114');
          assert.equal(await contracts.count(),2);
          assert.match(await contracts.nth(0).innerText(),/S&P 500 선물/);
          assert.match(await contracts.nth(1).innerText(),/나스닥 100 선물/);
          const panel=page.locator('.futures148 + section.panel.commodities147');
          const rows=panel.locator('.line114 > button.ticker114');
          assert.equal(await rows.count(),2);
          assert.match(await rows.nth(0).innerText(),/금\s*선물/);
          assert.match(await rows.nth(1).innerText(),/WTI\s*원유\s*선물/);
          const [indices,quotes,commodities,watch]=await Promise.all([
            page.locator('.indices114').boundingBox(),futures.boundingBox(),
            panel.boundingBox(),page.locator('.watch114').boundingBox()
          ]);
          assert(indices && quotes && commodities && watch);
          assert(indices.y+indices.height<=quotes.y+1);
          assert(quotes.y+quotes.height<=commodities.y+1 && commodities.y+commodities.height<=watch.y+1);
          assert(commodities.x>=0 && commodities.x+commodities.width<=width+1);
          assert(await rows.evaluateAll(nodes=>nodes.every(node=>{
            const box=node.getBoundingClientRect();
            return box.height>0 && box.width>0 && node.scrollWidth<=node.clientWidth+1;
          })));
        } else {
          assert.equal(await page.locator('.holdings-panel').count(),1);
          if(name==='pending')assert.match(result.pending,/잔고반영대기NEWBUY·최근순매수5주·평균120.125USD/);
          else assert.equal(result.pending,'');
          assert.match(result.holding,/123\.456/);
          assert.match(result.holding,/120\.125/);
          assert.match(result.holding,/617\.28USD/);
          assert.match(result.option,/800\.00USD/);
        }
        assert.match(result.hero,({different:/1,915,250원/,outsideTolerance:/1,919,388원/})[name]??/1,915,225원/);
        assert.match(result.allocation,/주식771,600원/);
        assert.match(result.allocation,/파생상품1,000,000원/);
        assert.doesNotMatch(result.allocation,/962,000원|1,018,625원/);
        if(view==='assets') {
          assert.match(result.detail,/당일예수금962,000원/);
          if(name!=='settlementMissing') assert.match(result.detail,/D\+1예수금87,000원/);
          if(name!=='stockMissing'){
            assert.match(result.detail,/56,625원/);
            assert.match(result.detail,/41,000KRW·12\.50USD/);
          }
        }
        if(name==='normal'||name==='different') {
          assert.match(result.allocation,/(?:현금|예수금)[^0-9]*143,625원/);
          if(view==='assets') assert.match(result.footer,/결제반영현금143,625원/);
          const percentages=Array.from(result.allocation.matchAll(/([\d.]+)%/g),m=>+m[1]);
          assert.equal(percentages.length,3);
          assert.equal(percentages[2],7.50);
          assert.doesNotMatch(result.allocation,/현금일부|143,650원/);
          assert(Math.abs(percentages.reduce((sum,p)=>sum+p,0)-100)<0.02);
          assert.doesNotMatch(result.chart,/항목합계와총액이다릅니다/);
        } else {
          const partial=name==='settlementMissing'?/현금일부56,625원—/:/현금일부87,000원—/;
          assert.match(result.allocation,partial);
          assert.equal(result.allocation.match(/%/g).length,2);
          if(view==='assets') assert.match(result.footer,name==='settlementMissing'?/현금일부56,625원/:/현금일부87,000원/);
        }
        if(view!=='assets') continue;
        const convert = page.locator('table[aria-label="주식 보유 종목"] button.amount118').first();
        await convert.click();
        assert.match((await convert.innerText()).replace(/\s/g,''),/771,600KRW/);
        await convert.click();
        assert.match((await convert.innerText()).replace(/\s/g,''),/617\.28USD/);
      }
    }
    if(name==='pending'){
      await page.evaluate(()=>window.postFill());
      await page.getByRole('button',{name:'잔고 새로고침'}).click();
      await page.locator('.pending143').waitFor({state:'detached'});
      const stocks=page.locator('table[aria-label="주식 보유 종목"] tbody tr');
      assert.equal(await stocks.count(),2);
      assert.match(await stocks.last().innerText(),/NEWBUY/);
      assert.match((await page.locator('.legend115').innerText()).replace(/\s/g,''),/현금143,625원/);
    }
    // Return from Assets to the dashboard, then open the standalone watchlist.
    await page.evaluate(()=>history.back());
    await page.locator('.commodities147').waitFor();
    assert.equal(await page.locator('.holdings-panel').count(),0);
    await page.locator('.watch114 .panel-title button').first().click();
    await page.locator('.portfolio-number').waitFor({state:'detached'});
    const ticker=page.locator('.watch114 .ticker114').first();
    await ticker.waitFor();
    for(const width of [360,393]){
      await page.setViewportSize({width,height:800});
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      const watch=await ticker.evaluate(element=>{
        const price=element.querySelector('strong'),box=price.getBoundingClientRect();
        const remove=element.parentElement.querySelector('.remove114').getBoundingClientRect();
        return {text:element.innerText.replace(/\s/g,''),overflow:document.documentElement.scrollWidth-innerWidth,
          clipped:price.scrollWidth>price.clientWidth+1,overlap:box.right>remove.left+1};
      });
      if(process.env.ONEFOLIO_DEBUG) console.log({name,width,watch});
      assert.match(watch.text,watchPattern);
      assert.equal(watch.overflow,0);
      assert.equal(watch.clipped,false);
      assert.equal(watch.overlap,false);
    }
    const calls = await page.evaluate(()=>window.mockCalls);
    assert(calls.some(c=>c.path.endsWith('/inquire-present-balance') && c.mode==='02'));
    assert(calls.some(c=>c.path.endsWith('/inquire-present-balance') && c.mode==='01'));
    assert(calls.some(c=>c.path.endsWith('/inquire-deposit')&&c.currency==='TKR'));
    assert(calls.some(c=>c.path.endsWith('/opt-price')));
    assert(calls.some(c=>c.path.endsWith('/inquire-ccnl')));
    assert(calls.some(c=>c.path.endsWith('/inquire-asking-price')));
    assert(!calls.some(c=>c.path.includes('/order')));
    assert.deepEqual(outside,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS 360px and 393px dashboard index/commodities order, holdings in assets and watchlist, '+name);
  } catch(err) {
    if(process.env.ONEFOLIO_DEBUG) console.error(await page.locator('body').innerText(),await page.evaluate(()=>window.mockCalls),errors,outside);
    throw err;
  } finally {await context.close()}
}
(async()=>{
  const executablePath = process.env.CHROMIUM_PATH || [chromium.executablePath(),'/usr/lib/chromium/chromium'].find(p=>existsSync(p));
  const browser = await chromium.launch({headless:true,executablePath});
  try {await Promise.all(['normal','stockMissing','settlementMissing','different','outsideTolerance','pending'].map(name=>scenario(browser,name)))} finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
