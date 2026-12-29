// Offline React UI check against the APK's actual futures option panel.
// CHROMIUM_PATH=/path/to/chromium node vol1510-play.cjs <extracted assets/www>
// Only the component mount, market sources and contract listings are mocked.
'use strict';
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=process.argv[2],origin='https://onefolio.invalid';
const js=readFileSync(join(root,'app.js'),'utf8');
const stop=js.indexOf('yv();var Sv=');
assert(stop>0);
const testCode=js.slice(0,stop)+`
const testRoot=(0,xv.createRoot)(document.getElementById('root'));
td=async (symbol,kind)=>kind==='future-us'?window.market1510.lookup(symbol):null;
chain149=async (root,active)=>active()?[window.market1510.row(root)]:[];
otherListing149=async item=>window.market1510.row(item.underlying);
Jp=async (item,interval)=>window.market1510.index(item,interval);
window.mount1510=(root)=>{
 const fixture=window.market1510, row=fixture.row(root), item=fixture.option(root);
 const data=['ES','NQ'].includes(root)?{
   contract:front148(root,Date.now()),ms:Date.now(),price:row.strike,rate:.035,
   vol:.98 // Defunct intraday measure must never override daily inputs.
 }:undefined;
 testRoot.render((0,Lv.jsx)(futureTheory149,{item,data,limit:'12',
    rateHint:.035,account:fixture.account,read:fixture.read},item.symbol));
};
})();`;
function market(){
 const account={id:'simulated',productCode:'08',environment:'real',broker:'kis'};
 const specs={
   ES:['H27',7500,'2027-03-19','call'],
   NQ:['H27',25000,'2027-03-19','put'],
   GC:['M27',2700,'2027-05-25','call'],
   CL:['M27',75,'2027-05-17','put']
 };
 function option(root){
   const [code,strike,expiry,optionType]=specs[root];
   return {kind:'option-us',exchange:'CME',underlying:root,optionUnderlyingType:'future',currency:'USD',verified:true,
     expiry:expiry.slice(0,7),strike,optionType,name:'Fixture '+root,symbol:'O'+root+code+' '+optionType[0].toUpperCase()+strike};
 }
 function lookup(symbol){
   const root=symbol.slice(0,2);
   if(!specs[root]||symbol!==root+specs[root][0])return null;
   return {symbol,kind:'future-us',exchange:'CME',currency:'USD',name:'Fixture',underlying:root,verified:true};
 }
 function row(root){
   const [code,strike,expiry,side]=specs[root];
   const symbol=option(root).symbol,underlyingSymbol=root+code;
   const other=['GC','CL'].includes(root);
   return {root,strike,side,expiry,other,underlyingSymbol,symbol,civil:Date.parse(expiry),
    expiryMs:Date.parse(expiry+'T13:30:00Z'),kind:'future',exchange:'CME',multiplier:50,priceScale:1,
    ...(other?{instrument:lookup(underlyingSymbol)}:{})};
 }
 const days=['2026-11-27','2026-12-18','2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-29'];
 const bars=(closes,option=false)=>closes.map((close,k)=>({
   time:days[k],open:close,low:close,high:close,close,
   volume:option&&k>2&&k<6?0:101
 })).filter(x=>x.close>0);
 // ATM Black-76 fixture prices from F exp(-rT) erf(sigma sqrt(T/8)).
 // Only Dec 18 and 21 count. Other bars are stale, open or have no trades.
 const prices={
   ES:[1317.115472,310.868202,422.116875,1037.677908,null,null,1228.275547], // 21% and 29%
   GC:[592.643140,243.772893,268.989535,491.884874,null,null,591.987093], // 35% and 39%
   NQ:[null,789.658243,null,null,null,null,null] // one IV sample is insufficient
 };
 const history=[.6,1,1.01,1.005,1.02,1.01,1.7];
 const waits={},calls=[],errors=[];
 const bad=reason=>{errors.push(reason);throw Error(reason)};
 const request=async(action,params,owner)=>{
   const item=params.instrument,root=item.underlying;
   calls.push([action,item.symbol,params.interval]);
   if(owner?.id!==account.id||!specs[root])return bad('wrong instrument or owner');
   const {strike,symbol,underlyingSymbol}=row(root);
   if(action==='quote'&&item.symbol===underlyingSymbol)return {price:strike,symbol:underlyingSymbol};
   if(action!=='candles'||params.interval!=='1d')return bad('expected daily candles');
   if(item.kind==='future-us'&&item.symbol===underlyingSymbol){
     if(root==='CL'||window.noFuture1510===root)return [];
     return bars((root==='NQ'?history:[1,1,1,1,1,1,1]).map(x=>x*strike));
   }
   if(item.kind!=='option-us'||item.symbol!==symbol)return bad('wrong contract');
   if(window.hold1510===root)await new Promise(done=>{waits[root]=done});
   return bars(prices[root]||[],true);
 };
 const index=(item,interval)=>{
   if(item.kind!=='index'||interval!=='1d'||!['SPX','NDX'].includes(item.symbol))return bad('wrong index fallback');
   calls.push(['index',item.symbol,interval]);
   return bars([.6,1,1.02,1.01,1.03,1.02,1.7].map(x=>x*4000));
 };
 window.market1510={account,row,option,lookup,index,read:request,calls,waits,errors};
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({locale:'ko-KR',isMobile:true,hasTouch:true,viewport:{width:360,height:805},
    offline:true,timezoneId:'Asia/Seoul',serviceWorkers:'block'});
  page.setDefaultTimeout(6500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),file=url.pathname.slice(1)||'index.html';
    if(url.origin!==origin||!['index.html','app.css','app.js','favicon.svg'].includes(file))return route.abort();
    return file==='app.js'?route.fulfill({contentType:'text/javascript',body:testCode}):route.fulfill({path:join(root,file)});
  });
  await page.clock.setFixedTime(new Date('2026-12-29T16:00:00Z'));
  await page.addInitScript(market);
  const panel=page.locator('.theory149'),vol=panel.getByLabel('이론가 연 변동성 (%)',{exact:true});
  const price=panel.locator('.theory-price strong');
  async function start(){
    await page.goto(origin+'/');
    await page.waitForFunction(()=>!!window.mount1510);
  }
  async function select(root){
    await page.evaluate(id=>window.mount1510(id),root);
    await panel.locator('p').filter({hasText:root+(/ES|NQ/.test(root)?'H27':'M27')}).first().waitFor();
  }
  async function value(expected){
    const actual=await vol.inputValue();
    assert(actual!==''&&Math.abs(Number(actual)-expected)<.015,JSON.stringify({actual,expected,ui:await panel.innerText()}));
    assert.match(await price.innerText(),/pt/);
  }
  const flush=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  const checkErrors=async()=>assert.deepEqual(await page.evaluate(()=>window.market1510.errors),[]);
  try{
    await start();
    await select('ES');
    await panel.getByText(/30일 평균 IV/).first().waitFor({state:'attached'});
    await panel.locator('summary').click();
    await value(25);
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:805});
      await flush();
      const clipped=await panel.evaluate(el=>[el,...el.querySelectorAll('p,label')].filter(n=>
        n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.tagName));
      assert.deepEqual(clipped,[],width+'px panel overflow');
    }
    assert.deepEqual((await page.evaluate(()=>window.market1510.calls)).filter(row=>row[0]==='candles').map(row=>row[1]).sort(),
      ['ESH27','OESH27 C7500']);
    const automatic=await price.innerText();
    await vol.fill('32.9');await value(32.9);
    assert.notEqual(await price.innerText(),automatic);
    await panel.getByText('자동 입력',{exact:true}).click();await value(25);
    assert.equal(await price.innerText(),automatic);
    await select('NQ');
    await panel.getByText(/30일 역사적 변동성/).first().waitFor({state:'attached'});
    await value(18.6807416);
    await page.evaluate(()=>window.hold1510='GC');
    await select('GC');
    await page.waitForFunction(()=>!!window.market1510.waits.GC);
    await panel.locator('summary').click();
    await vol.fill('41.3');
    await page.evaluate(()=>window.market1510.waits.GC());
    await flush();await value(41.3);
    await panel.getByText('자동 입력',{exact:true}).click();await value(37);
    await select('CL');
    await panel.getByText(/30일 자료 부족/).first().waitFor({state:'attached'});
    assert.equal(await vol.inputValue(),'');assert.equal(await price.innerText(),'—');
    await panel.locator('summary').click();await vol.fill('31');await value(31);
    await checkErrors();
    await start();
    await page.evaluate(()=>{window.hold1510='ES';window.noFuture1510='NQ'});
    await select('ES');await page.waitForFunction(()=>!!window.market1510.waits.ES);
    await select('NQ');
    await panel.getByText(/30일 역사적 변동성/).first().waitFor({state:'attached'});
    await value(27.046529);
    assert((await page.evaluate(()=>window.market1510.calls)).some(([act,id])=>act==='index'&&id==='NDX'));
    await page.evaluate(()=>window.market1510.waits.ES());
    await flush();await value(27.046529);
    await checkErrors();assert.deepEqual(errors,[]);
    console.log('PASS daily futures IV, HV, exact underlying, sparse or missing data, manual override, late response and index fallback');
  }catch(err){
    console.error(await page.evaluate(()=>({calls:window.market1510?.calls,errors:window.market1510?.errors,
      text:document.querySelector('.theory149')?.textContent})),errors);
    throw err;
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
