// Offline mobile regression. Supply a simulator at the feed boundary. All
// prices, timestamps and symbols in the test are invented for the replay.
// CHROMIUM_PATH=/path/to/chromium node chart157-play.cjs <extracted assets/www>
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const dir=process.argv[2],origin='https://onefolio.invalid';
const source=readFileSync(join(dir,'app.js'),'utf8');
const loader=/async function loadIndex148\([^)]*\)\s*\{/;
assert(loader.test(source)&&source.includes('function build157('),'Expected 1.5.7 chart loader');
const injected=source.replace(loader,text=>text+'return window.replay157(...arguments,build157,front148);');

const fixtures=[
  {root:'ES',index:7500,base:750,etf:752,strike:6000,mid:1525.25,move:4.5},
  {root:'NQ',index:28000,base:700,etf:704,strike:22400,mid:5712.5,move:15}
];
const cutoff=Date.parse('2026-12-28T16:00-05:00');
const first=Date.parse('2026-12-29T08:30:20-05:00'),minute=60000;
// Build an independent OHLC fixture with a known regular close and a
// different overnight percentage change for the two proxies.
function install({fixtures,cutoff,first,minute}){
  let stored=JSON.stringify({accounts:[],snapshots:[],alerts:[],watchlist:[]});
  window.OnefolioAndroid={request(id,payload){
    const req=JSON.parse(payload),data={};
    if(req.action==='storageGet')data.value=stored;
    if(req.action==='storageSet')stored=req.value;
    if(req.action==='http')Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
  window.replay157=async function(spec,accounts,read,active,emit,build,front){
    const f=fixtures.find(x=>x.root===spec.root),now=Date.now();
    const extra=now>first,mid=f.mid+(extra?f.move:0);
    const end=Math.floor((now-cutoff)/minute);
    const value=i=>i<0?f.index*(1+.003*(i+1)/390+.0012*Math.sin((i+1)/13)):
      f.base+(f.etf-f.base)*i/990+.56*Math.sin(i*Math.PI/90)+.27*Math.sin(i*Math.PI/33)+.11*Math.sin(i*Math.PI/15);
    const bar=(i,prev)=>{
      const close=value(i),open=prev===undefined?close:i===0?f.base:value(prev);
      const wick=(i<0?f.index:f.base)*.00013;
      return {time:cutoff+i*minute,open,high:Math.max(open,close)+wick,low:Math.min(open,close)-wick,close,volume:50};
    };
    const regular=Array.from({length:390},(_,n)=>bar(n-390,n-391));
    const after=[];
    for(let i=0;i<=end;i++)if(i%5===0||[1,479,989,end].includes(i))after.push(i);
    const cash={cutoff,close:f.index,rows:regular};
    const etf={base:f.base,price:value(end),time:now,rows:after.map((i,j)=>bar(i,after[j-1]))};
    const contract={symbol:f.root+'-C'+f.strike,underlyingSymbol:front(f.root,now).symbol,
        expiryMs:Date.parse('2026-12-29T16:00-05:00'),strike:f.strike,root:f.root};
    const option={contract,symbol:contract.symbol,frontSymbol:contract.underlyingSymbol,expiryMs:contract.expiryMs,strike:f.strike,target:f.strike,bid:mid-.25,ask:mid+.25,mid,time:now};
    const stage=build(spec,cash,etf,option,now,.04);
    if(active())emit(stage);
  };
}
async function run(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',timezoneId:'Asia/Seoul',
    serviceWorkers:'block',offline:true,viewport:{width:360,height:845}});
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const u=new URL(route.request().url()),name=u.pathname.slice(1)||'index.html';
   if(u.origin!==origin||!['app.js','app.css','index.html','favicon.svg'].includes(name))return route.abort();
   if(name==='app.js')return route.fulfill({contentType:'text/javascript',body:injected});
   return route.fulfill({path:join(dir,name)});
  });
  const setClock=ms=>page.clock.setFixedTime(new Date(ms));
  await setClock(first);
  await page.addInitScript(install,{fixtures,first,cutoff,minute});
  await page.goto(origin+'/');
  const rows=page.locator('.futures148 .ticker114'),chart=page.locator('.chart148');
  const svg=chart.locator('.candle-chart svg[role="img"]'),bodies=svg.locator(':scope > g[opacity] > rect:not([opacity])');
  const button=name=>chart.getByRole('button',{name,exact:true});
  const refresh=()=>chart.getByRole('button',{name:/선물 차트 새로고침/}).tap();
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const numeric=s=>Number(s.replaceAll(',',''));
  const closeTo=(left,right,label)=>assert(Math.abs(left-right)<.011,label+': '+left+' vs '+right);
  async function select(label){
    const b=button(label);
    if(await b.getAttribute('aria-pressed')!=='true')await b.tap();
    await settle();
    assert.equal(await b.getAttribute('aria-pressed'),'true',label);
  }
  async function dashboard(i,price){
    await page.waitForFunction(([i,price])=>Number(document.querySelectorAll('.futures148 .value148 strong')[i]?.innerText.replaceAll(',',''))===price,
      [i,price]).catch(async err=>{throw Error('Price '+price+' expected, got '+JSON.stringify(await rows.allInnerTexts())+' '+errors,{cause:err})});
  }
  async function verify(i,price,count,range){
    await svg.waitFor();
    const lab=await svg.getAttribute('aria-label');
    if(range)assert.match(lab,range);
    if(count!==null)assert.equal(await bodies.count(),count,lab);
    const last=numeric(lab.match(/종가 ([\d,.]+)$/)[1]);
    assert.equal(last,price,'The chart must close at the strike plus quote midpoint');
    assert.equal(last,numeric(await rows.nth(i).locator('.value148 strong').innerText()));
    assert.doesNotMatch(await chart.innerText(),/NaN|Infinity|undefined/);
  }
  async function inspect(index,stamp,expected){
    await bodies.nth(index).evaluate(rect=>{
      const r=rect.getBoundingClientRect();
      rect.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',clientX:r.left+r.width/2,clientY:r.top}));
    });
    await settle();
    assert.equal(await svg.getAttribute('data-selected-time'),stamp);
    const selected=svg.locator(':scope > text').first().locator('tspan').last();
    closeTo(numeric(await selected.textContent()),expected,stamp);
  }
  async function layout(root,width){
    await page.setViewportSize({width,height:845});
    await chart.evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}));
    await settle();
    const clips=await page.evaluate(()=>{
      const bad=[];
      if(document.documentElement.scrollWidth>innerWidth+1)bad.push('page');
      for(const el of document.querySelectorAll('.futures148 .ticker114,.chart148,.chart148 button,.chart148 svg')){
        const r=el.getBoundingClientRect();
        if(r.width&&(r.left< -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1))bad.push(el.tagName);
      }
      return bad;
    });
    assert.deepEqual(clips,[],'Mobile layout at '+width);
    if(process.env.QA_SCREEN_DIR){
      mkdirSync(process.env.QA_SCREEN_DIR,{recursive:true});
      await chart.screenshot({animations:'disabled',path:join(process.env.QA_SCREEN_DIR,root+'-157-'+width+'.png')});
    }
  }
  for(const [i,f] of fixtures.entries()){
    const price=f.strike+f.mid;
    await dashboard(i,price);
    await rows.nth(i).tap();
    await select('30분');
    await select('전체');
    await verify(i,price,47,/2026\.12\.28 09:30.*2026\.12\.29 08:30/);
    const bridge=price*f.base/f.etf;
    const at15=1+.003*(-30)/390+.0012*Math.sin(-30/13);
    await inspect(11,'2026-12-28T15:00',bridge*at15);
    await inspect(12,'2026-12-28T15:30',bridge);
    const at16=f.base+(f.etf-f.base)*25/990+.56*Math.sin(25*Math.PI/90)+.27*Math.sin(25*Math.PI/33)+.11*Math.sin(25*Math.PI/15);
    await inspect(13,'2026-12-28T16:00',price*at16/f.etf);
    await svg.press('Escape');
    await select('오늘만');
    await verify(i,price,34,/2026\.12\.28 16:00.*2026\.12\.29 08:30/);
    for(const width of [320,360,412,768])await layout(f.root,width);
    await page.setViewportSize({width:360,height:845});
    for(const [label,count] of [['1분',202],['5분',199],['1시간',17],['30분',34]]){
      await select(label);
      assert.equal(await button('오늘만').getAttribute('aria-pressed'),'true');
      await verify(i,price,count,/2026\.12\.28 16:00.*2026\.12\.29 08:/);
    }
    for(const label of ['일','주','월']){
      await select(label);await verify(i,price,null);
      assert.equal(await chart.locator('.span141').count(),0);
    }
    await select('30분');
    await select('오늘만');
    await svg.press('ArrowLeft');
    const pin=await svg.getAttribute('data-selected-time');
    assert.equal(pin,'2026-12-29T08:00');
    await setClock(first+30*minute);
    await refresh();
    await dashboard(i,price+f.move);
    await settle();
    await verify(i,price+f.move,35,/2026\.12\.28 16:00.*2026\.12\.29 09:00/);
    assert.equal(await svg.getAttribute('data-selected-time'),pin,'Cursor followed a new bar');
    await button('닫기').tap();
    if(i===0){await setClock(first);await page.reload()}
  }
  assert.deepEqual(errors,[]);
  console.log('PASS simulated ES and NQ, two price ratios, cutoff, date rollover, seven periods, midpoint, stable cursor and four mobile widths');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
