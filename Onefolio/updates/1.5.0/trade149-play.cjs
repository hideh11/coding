// Synthetic, offline user flow from the APK's assets/www directory.
// Stub only listings and feed data. Never access a real account or network.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const dir=process.argv[2],origin='https://onefolio.local';
const fixture=()=>{
 let storage=JSON.stringify({accounts:[],snapshots:[],alerts:[],watchlist:[]});
 window.calls=[];
 window.OnefolioAndroid={request(id,payload){
   const msg=JSON.parse(payload),data={};
   if(msg.action==="storageGet")data.value=storage;
   if(msg.action==="storageSet")storage=msg.value;
   if(msg.action==="http"){
     window.calls.push(msg.url);
     Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
   }
   queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
 }};
};
const js=readFileSync(join(dir,'app.js'),'utf8')
  .replace('let Vv=async()=>','window.pick149=Dr;let Vv=async()=>')
  .replace('function subscribe148(', 'function unusedSubscribe148(')
  .replace('function ih(){',
    'function subscribe148(accounts,read,update){const value=root=>({ms:Date.now(),contract:front148(root,Date.now()),price:root==="ES"?7500:25000,vol:.2,rate:.035});update({ES:value("ES"),NQ:value("NQ")})}\nfunction ih(){')
  .replace('const task=indexed?chain149(', 'const task=indexed?window.chainFixture(')
  .replace('}):otherListing149(item,active);','}):window.otherFixture(item);');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
   const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:800},locale:'ko-KR',serviceWorkers:'block'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(5000);
   await page.route('**/*',r=>{
     const url=new URL(r.request().url()),file=url.pathname.slice(1)||'index.html';
     if(url.origin!==origin||!['index.html','app.js','app.css','favicon.svg'].includes(file))return r.abort();
     if(file==='app.js')return r.fulfill({contentType:'text/javascript',body:js});
     return r.fulfill({path:join(dir,file)});
   });
   await page.clock.setFixedTime(new Date('2026-12-29T16:00:00Z'));
   await page.addInitScript(fixture);
   await page.goto(origin+'/');
   await page.waitForFunction(()=>typeof window.pick149==='function');
   const pick=(root,option=true)=>page.evaluate(({root,option})=>{
      const strike={ES:7500,NQ:24900,GC:2700}[root],side=root==="NQ"?"put":"call";
      const isGC=root==="GC",symbol=option?"O"+root+(isGC?"M27 ":"H27 ")+(side==="put"?"P":"C")+strike:root+"H27";
      const item={kind:option?"option-us":"future-us",name:root+" Test",currency:"USD",symbol,underlying:root,
        expiry:isGC?"2027-06":"2027-03",verified:true,exchange:"CME",...(option?{strike,optionUnderlyingType:"future",optionType:side}:{})};
      const row={symbol,root,side,strike,expiryMs:Date.parse("2027-03-19T13:30Z"),underlyingSymbol:root+"H27",multiplier:root==="ES"?50:20};
      window.chainFixture=async(root,active,now,allMonths)=>allMonths?[row]:[];
      window.otherFixture=async()=>({...row,other:true,underlyingSymbol:"GCM27",expiry:"2027-05-25",civil:Date.parse("2027-05-25T00:00Z")});
      window.pick149(item);
   },{root,option});
   await pick("ES",false);
   await page.getByText('선물은 시세 조회만 가능합니다.').waitFor();
   await page.locator('.chart-panel').waitFor();
   assert.equal(await page.locator('.order-submit,.overseas-kind-switch,.theory149').count(),0);
   const panel=page.locator('.theory149');
   const value=panel.locator('.theory-price strong');
   const future=panel.locator('input').first();
   for(const root of ['ES','NQ']){
     await pick(root);
     await panel.getByText(new RegExp(root+'H27 선물가')).waitFor();
     const original=await value.innerText();
     assert.match(original,/[\d,]+(?:[.]\d+)? pt/);
     assert.equal(await page.locator('.order-submit').count(),1);
     assert.equal(await panel.locator('.greeks128 dd').count(),5);
     assert.equal(await panel.locator('.theory-inputs input').count(),4);
     await panel.locator('summary').click();
     assert.equal(await future.inputValue(),root==='ES'?'7500':'25000');
     await future.fill(root==='ES'?'7200':'24000');
     assert.notEqual(await value.innerText(),original);
     await panel.getByText('자동 입력').click();
     assert.equal(await value.innerText(),original);
     for(const width of [320,360,390,430,700,720,920,1120,1280]){
       await page.setViewportSize({width,height:800});
       await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
       const issues=await panel.evaluate(el=>{
         const bounds=el.getBoundingClientRect();
         return [el,...el.querySelectorAll('*')].filter(n=>{
           const r=n.getBoundingClientRect();
           return r.width>0&&r.height>0&&(r.left<bounds.left-1||r.right>bounds.right+1||
              n.scrollWidth>n.clientWidth+1&&getComputedStyle(n).display!=='inline');
         }).map(n=>[n.tagName,n.className,n.clientWidth,n.scrollWidth]);
       });
       assert.deepEqual(issues,[],width+'px ['+root+'] '+JSON.stringify(issues));
     }
   }
   await pick("GC");await panel.getByText(/GCM27 선물 시세/).waitFor();
   assert.equal(await value.innerText(),'—');
   await panel.locator('summary').click();await future.fill("2800");
   assert.match(await value.innerText(),/pt/);
   assert.deepEqual(errors,[]);
   assert(!(await page.evaluate(()=>window.calls)).some(url=>/trading|order|oauth2/.test(url)));
   console.log("PASS 9 viewport widths, read-only futures, ES + NQ pricing and reset, GC manual pricing, no broker trading");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
