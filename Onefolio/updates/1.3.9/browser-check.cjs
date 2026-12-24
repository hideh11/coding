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

function installFixture(missing) {
  // Synthetic KIS response. The totals deliberately differ from securities
  // plus cash by 25 won, so a residual would fail the cash assertion.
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
    output3:{tot_asst_amt:'828250', ...(missing ? {} : {tot_dncl_amt:'41000'})}
  };
  const domestic = {output1:[], output2:[{evlu_amt_smtl_amt:'0', ...(missing ? {} : {dnca_tot_amt:'41000'})}]};
  const supplemental = {output1:[{ovrs_pdno:'TEST', ovrs_cblc_qty:'5', tr_crcy_cd:'USD',
    ovrs_item_name:'MOCK FUND', now_pric2:'123.456', pchs_avg_pric:'120.125',
    frcr_pchs_amt1:'600.625', ovrs_stck_evlu_amt:'617.280', ovrs_excg_cd:'NASD'}]};
  const deposit = {output:{crcy_cd:'TKR',fm_dnca_rmnd:'87000',fm_opt_icld_asst_evlu_amt:'87000',
      fm_tot_asst_evlu_amt:'87000',fm_opt_evlu_amt:'0'}};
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
        calls.push({path,mode:url.searchParams.get('WCRC_FRCR_DVSN_CD')});
        const reply = path.endsWith('/tokenP') ? {access_token:'synthetic-'+calls.length, expires_in:86400} :
          path.endsWith('/inquire-present-balance') ? (url.searchParams.get('WCRC_FRCR_DVSN_CD')==='02' ? balance : wonBalance) :
          path.endsWith('/domestic-stock/v1/trading/inquire-balance') ? domestic :
          path.endsWith('/overseas-stock/v1/trading/inquire-balance') ? supplemental :
          path.endsWith('/inquire-deposit') ? deposit :
          path.endsWith('/inquire-unpd') ? {output:[]} :
          path.endsWith('/price-detail') ? {output:{curr:'USD',t_rate:'1250.00',last:'123.456'}} : null;
        data = {status:reply?200:503,headers:{},bodyBase64:btoa(JSON.stringify(reply?{rt_cd:'0',...reply}:{}))};
      }
      queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
    }
  };
}
async function scenario(browser, missing) {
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
      sessionStorage.setItem('fixture', JSON.stringify({accounts,vault,alerts:[],snapshots:[],watchlist:[]}));
    },seed);
    await page.addInitScript(installFixture,missing);
    await page.goto(origin+'/');
    await page.locator('.of-positions').filter({hasText:'TEST'}).first().waitFor();
    for(const view of ['dashboard','assets']) {
      if(view==='assets') {
        await page.getByRole('button',{name:'자산 자세히 보기'}).click();
        await page.locator('.portfolio-footer').filter({hasText:'예수금'}).waitFor();
        await page.locator('details.deposit139 summary').click();
        await page.locator('details.deposit139[open] > div').first().waitFor();
      }
      for (const width of [360,393]) {
        await page.setViewportSize({width,height:800});
        await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
        const result = await page.evaluate(()=>{
          const get = selector=>document.querySelector(selector)?.innerText.replace(/\s/g,'')||'';
          return {hero:get('.portfolio-number'), holding:get('.of-positions'), allocation:get('.legend115'),
            chart:get('.hero-chart'),footer:get('.portfolio-footer'),detail:get('.deposit139[open]'),
            overflow:document.documentElement.scrollWidth - innerWidth};
        });
        if(process.env.ONEFOLIO_DEBUG) console.log({view,width,missing,...result});
        assert.doesNotMatch(Object.values(result).join(' '), /NaN|Infinity|undefined/);
        assert.equal(result.overflow,0,view+' width '+width+' overflows');
        assert.match(result.holding,/123\.456/);
        assert.match(result.holding,/120\.125/);
        assert.match(result.holding,/617\.28USD/);
        assert.match(result.hero,/915,250원/);
        assert.match(result.allocation,/주식771,600원/);
        if(view==='assets') assert.match(result.detail,/Fixture187,000원/);
        if(!missing) {
          assert.match(result.allocation,/(?:현금|예수금)[^0-9]*143,625원/);
          assert.match(result.chart,/항목합계와총액이다릅니다.예수금은증권사조회액입니다/);
          if(view==='assets') {
            assert.match(result.footer,/예수금143,625원/);
            assert.match(result.detail,/Fixture056,625원/);
            assert.match(result.detail,/41,000KRW·12\.50USD/);
          }
        } else {
          assert.match(result.allocation,/현금미확인—/);
          assert.match(result.chart,/예수금미확인/);
          if(view==='assets') {
            assert.match(result.footer,/예수금미확인/);
            assert.match(result.detail,/Fixture0미확인/);
          }
        }
        const convert = page.locator('.of-positions button.amount118').first();
        await convert.click();
        assert.match((await convert.innerText()).replace(/\s/g,''),/771,600KRW/);
        await convert.click();
        assert.match((await convert.innerText()).replace(/\s/g,''),/617\.28USD/);
      }
    }
    const calls = await page.evaluate(()=>window.mockCalls);
    assert(calls.some(c=>c.path.endsWith('/inquire-present-balance') && c.mode==='02'));
    assert(calls.some(c=>c.path.endsWith('/inquire-present-balance') && c.mode==='01'));
    assert(calls.some(c=>c.path.endsWith('/inquire-deposit')));
    assert(!calls.some(c=>c.path.includes('/order')));
    assert.deepEqual(outside,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS 360px and 393px dashboard and assets, '+(missing?'unavailable cash':'three-decimal prices and direct cash'));
  } catch(err) {
    if(process.env.ONEFOLIO_DEBUG) console.error(await page.locator('body').innerText(),await page.evaluate(()=>window.mockCalls),errors,outside);
    throw err;
  } finally {await context.close()}
}
(async()=>{
  const executablePath = process.env.CHROMIUM_PATH || [chromium.executablePath(),'/usr/lib/chromium/chromium'].find(p=>existsSync(p));
  const browser = await chromium.launch({headless:true,executablePath});
  try {for(const missing of [false,true]) await scenario(browser,missing)} finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
