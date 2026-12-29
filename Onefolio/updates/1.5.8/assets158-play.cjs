// Offline mobile layout test. Supply synthetic chart observations only.
// CHROMIUM_PATH=/path/to/chromium node assets158-play.cjs <assets/www>
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const folder=process.argv[2],origin='https://onefolio.invalid';
let code=readFileSync(join(folder,'app.js'),'utf8');
function swap(from,to){
  assert.equal(code.split(from).length,2,from);
  code=code.replace(from,to);
}
swap('series125=liveAssets125(jh,Mn,Bv,Gd)','series125=window.samples158');
swap('function profitSummary151(rows,accounts,rate){',
  'function profitSummary151(rows,accounts,rate){return {value:-26000,partial:true};');
swap('function History141({state,update,unlocked,ready}){',
  'function History141({state,update,unlocked,ready}){state={...state,accounts:[{id:"sample",name:"예시",environment:"real"}]};');
assert(code.includes('자산 자동 저장 간격'));
assert(code.includes('백그라운드 자산 기록'));
function offline(){
  const latest=Date.parse('2026-12-29T11:00:00Z');
  window.samples158=Array.from({length:25},(_,i)=>{
    const stocks=610000+i*1000,cash=50000,derivatives=300000,totalKRW=stocks+cash+derivatives;
    return {id:String(i),timestamp:new Date(latest-(24-i)*300000).toISOString(),
      source:'live',live125:i===24,direct139:true,cash151:true,partialCash151:true,totalKRW,
      accounts:[{id:'sample',totalKRW,parts:{stocks,cash,derivatives}}]};
  });
  let value=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
  window.OnefolioAndroid={request(id,payload){
    const req=JSON.parse(payload),data={};
    if(req.action==='storageGet')data.value=value;
    if(req.action==='storageSet')value=req.value;
    if(req.action==='http')Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
}
async function run(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({isMobile:true,hasTouch:true,timezoneId:'Asia/Seoul',locale:'ko-KR',
      serviceWorkers:'block',offline:true,viewport:{width:360,height:820}});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url()),file=u.pathname.slice(1)||'index.html';
      if(u.origin!==origin||!['app.js','app.css','index.html','favicon.svg'].includes(file))
        return route.abort();
      if(file==='app.js')return route.fulfill({contentType:'text/javascript',body:code});
      return route.fulfill({path:join(folder,file)});
    });
    await page.addInitScript(offline);
    await page.goto(origin+'/');
    const hero=page.locator('.balance-hero').first(),chart=hero.locator('.a115');
    const read=async loc=>(await loc.innerText()).replace(/\s/g,'');
    const click=name=>hero.getByRole('button',{name,exact:true}).tap();
    const settle=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
    for(const view of ['dashboard','assets']){
      if(view==='assets'){
        await click('자산 자세히 보기');
        await hero.locator('.history141 summary').waitFor();
        assert.equal(await read(hero.locator('.portfolio-footer')),'이전기록삭제');
        assert.equal(await hero.locator('.portfolio-footer > *').count(),1);
        for(const label of ['1W','1M','3M','1Y','전체']){
          await click(label);
          assert.match(await hero.getByRole('button',{name:label,exact:true}).getAttribute('class'),/active/);
        }
      }
      await chart.locator('.legend115').waitFor();
      assert.equal(await read(hero.locator('.pnl151')),'총평가손익-26,000원');
      assert.equal(await hero.locator('.pnl151 small,.stamp125,.deposit139,.a115 time').count(),0);
      assert.equal(await read(chart.locator('.head115')),'금액비중');
      assert.match(await read(chart.locator('.legend115')), /현금일부50,000원5\.08%/);
      assert.match(await read(chart.locator('.nav115')), /현재총액984,000원/);
      assert.doesNotMatch(await read(hero),/확인분|일부현금미확인|비중기준|2026-12-29|저장간격|최근저장|CSV내보내기/);
      for(const width of [320,360,412,768]){
        await page.setViewportSize({width,height:820});
        await settle();
        const clips=await hero.evaluate(card=>Array.from(card.querySelectorAll(
          '.pnl151,.head115,.nav115,.legend115,.portfolio-footer,.history141'
        )).filter(el=>{
          const r=el.getBoundingClientRect();
          return r.left< -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1;
        }).map(el=>el.className));
        assert.deepEqual(clips,[],view+' at '+width+' px');
      }
      await page.setViewportSize({width:360,height:820});
      await click('비중');
      await chart.getByRole('img',{name:/시점별 자산 구성 · 비중/}).waitFor();
      await click('이전 기록');
      const readout=chart.locator('time');
      assert.equal(await read(readout),'과거기록·2026-12-2919:55:00');
      assert.equal(await readout.evaluate(el=>!!el.closest('.head115')),false);
      assert.match(await read(chart.locator('.nav115')), /기록합계983,000원/);
      await click('현재로');
      assert.equal(await readout.count(),0);
      await click('금액');
      if(view==='assets'){
        await hero.locator('.history141 summary').tap();
        await hero.locator('.history141 input[type="date"]').waitFor();
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS simplified asset cards, P/L, amount and weight controls, timeline selection, period tabs and history management at 320/360/412/768px');
  }finally{await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1});
