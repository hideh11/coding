/* node assets146-play.cjs extracted/assets/www
 * A failed second account used to bring back the redundant stock subtotal.
 * The browser uses the APK assets as-is, with only synthetic bridge responses.
 */
'use strict';
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const dir = process.argv[2];
const read = name => readFileSync(join(dir, name), 'utf8');
const app = read('app.js');
const start = app.indexOf('function zp(');
const end = app.indexOf('async function Hp(', start);
assert(start >= 0 && end > start);
const origin = 'https://onefolio.local';

function fixture(){
  let storage = sessionStorage.getItem('fixture');
  const stock = {pdno:'TEST',prdt_name:'MOCK FUND',buy_crcy_cd:'USD',ovrs_excg_cd:'NASD',
    cblc_qty13:'5',ccld_qty_smtl1:'5',avg_unpr3:'120',ovrs_now_pric1:'124',
    frcr_pchs_amt:'600',frcr_evlu_amt2:'620',bass_exrt:'1250'};
  const won = {...stock,avg_unpr3:'150000',ovrs_now_pric1:'155000',frcr_pchs_amt:'750000',frcr_evlu_amt2:'775000'};
  const output2 = [{crcy_cd:'USD',frst_bltn_exrt:'1250',frcr_dncl_amt_2:'0'}];
  window.OnefolioAndroid = {request(id,payload){
    const x = JSON.parse(payload);
    const data = {};
    if(x.action==='storageGet') data.value=storage;
    if(x.action==='storageSet') storage=x.value;
    if(x.action==='http'){
      const url = new URL(x.url);
      const code = url.searchParams.get('WCRC_FRCR_DVSN_CD');
      const path = url.pathname;
      const response = path.endsWith('/tokenP') ? {access_token:'synthetic',expires_in:86400} :
        path.endsWith('/inquire-present-balance') ? {
          output1:[code==='02'?stock:won],output2,output3:{tot_asst_amt:'800000',tot_dncl_amt:'25000'}} :
        path.endsWith('/domestic-stock/v1/trading/inquire-balance') ?
          {output1:[],output2:[{evlu_amt_smtl_amt:'0',dnca_tot_amt:'25000'}]} :
        path.endsWith('/overseas-stock/v1/trading/inquire-balance') ? {output1:[]} :
        path.endsWith('/inquire-ccnl') ? {output:[]} : null;
      data.status=response?200:503;
      data.headers={};
      data.bodyBase64=btoa(JSON.stringify(response?{rt_cd:'0',...response}:{}));
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
}

(async()=>{
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',serviceWorkers:'block',
      viewport:{width:360,height:780}});
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url = new URL(route.request().url());
      if(url.origin!==origin) return route.abort();
      const file = url.pathname.slice(1) || 'index.html';
      if(file==='seed') return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
      if(!['index.html','app.js','app.css','favicon.svg'].includes(file)) return route.abort();
      return route.fulfill({path:join(dir,file)});
    });
    await page.goto(origin+'/seed');
    await page.evaluate(async source=>{
      const seal = new Function(source+';return onefolioSeal')();
      const rows = ['01','08'].map((productCode,i)=>({
        id:crypto.randomUUID(),name:'Fixture '+i,broker:'kis',environment:'real',
        productCode,accountNumber:'0000000'+i,appKey:'mock-key-'+i,appSecret:'mock-secret-'+i
      }));
      const accounts = rows.map(({id,name,broker,environment})=>({id,name,broker,environment,maskedAccount:'000***00'}));
      sessionStorage.setItem('fixture', JSON.stringify({accounts,vault:await seal(rows),alerts:[],snapshots:[],watchlist:[]}));
    },app.slice(start,end));
    await page.addInitScript(fixture);
    await page.goto(origin+'/');
    const table = page.getByRole('table',{name:'주식 보유 종목'});
    await page.locator('.portfolio-number').filter({hasText:'800,000'}).waitFor();
    assert.equal(await page.locator('.holdings-panel').count(),0);
    assert.equal(await table.count(),0);
    await page.getByRole('button',{name:'자산 자세히 보기'}).click();
    await table.waitFor();
    await page.locator('.portfolio-footer').waitFor();
    const text = async locator=>(await locator.innerText()).replace(/\s/g,'');
    if(process.env.ONEFOLIO_DEBUG) console.log(await page.locator('body').innerText());
    for(const width of [360,393]){
      await page.setViewportSize({width,height:800});
      assert.equal(await page.locator('.holdings125').count(),0,'Unexpected stock subtotal');
      assert.doesNotMatch(await text(page.locator('body')),/현재보유주식/);
      assert.match(await text(page.locator('.hero-chart')),/계좌잔고재조회필요/);
      assert.match(await text(page.locator('.portfolio-footer')),/현금일부25,000원/);
      assert.match(await text(table),/TEST/);
      const total = page.locator('.portfolio-number button.amount118');
      const stock = table.locator('button.amount118').first();
      assert.match(await text(total),/800,000원/);
      assert.match(await text(stock),/620\.00USD/);
      await total.click();
      assert.match(await text(total),/640\.00USD/);
      await stock.click();
      assert.match(await text(stock),/775,000KRW/);
      await total.click();
      await stock.click();
      assert.match(await text(total),/800,000원/);
      assert.match(await text(stock),/620\.00USD/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS assets, second account unavailable, stock subtotal removed, total and stock currency toggles at 360px and 393px');
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
