// Render only public quote observations and synthetic comparison dates.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path');
const dir=process.argv[2],src=readFileSync(join(dir,'app.js'),'utf8').split('yv();var Sv=')[0];
const mount=src+`
window.renderIV153=()=>{
 const read=()=>Promise.reject(Error('offline'));
 const root="DEMO",expiry="2027-01-15",strike=100;
 for(const [date,cv,pv] of [["2026-12-24",19,22],["2026-12-28",22,21],["2026-12-29",18,26]]){
   const row=(iv,spread)=>({iv,day:date,stamp:Date.parse(date+'T16:00Z'),spread});
   saveIv153(root,expiry,strike,{call:row(cv,4),put:row(pv,15)},localStorage);
 }
 const lines=[{side:"call",flag:true},{side:"put",flag:true}];
 const panel=A.createElement(Iv153,{root,expiry,strike,account:null,market:null,read,refDay:"2026-12-28",lines});
 xv.createRoot(document.querySelector(".flow152")).render(panel);
};
})();`;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
   const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',viewport:{width:320,height:840}});
   const errors=[];page.on("pageerror",e=>errors.push(String(e)));
   page.setDefaultTimeout(9000);
   await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width"><div class="info149"><section class="panel flow152"></section></div>'}));
   await page.clock.setFixedTime(new Date("2026-12-29T16:03:00Z"));
   await page.goto('https://onefolio.local/');
   await page.addStyleTag({content:readFileSync(join(dir,'app.css'),'utf8')});
   await page.addScriptTag({content:mount});
   await page.evaluate(()=>window.renderIV153());
   const panel=page.locator('.iv153');
   await panel.getByText('콜 · 거래량·OI 증가와 IV 상승 동반',{exact:true}).waitFor();
   assert.match(await panel.innerText(),/풋 · 호가 간격이 10%를 넘어 IV 판단 보류/);
   assert.match(await panel.innerText(),/전일 대비\s+-4(?:.00)?%p/);
   assert.match(await panel.innerText(),/기준일 변화\s+\+3(?:.00)?%p/);
   for(const width of [320,360,393,768]){
     await page.setViewportSize({width,height:840});
     assert(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   }
   assert.deepEqual(errors,[]);
   console.log('PASS IV display, same-day matches vs latest, wide spreads and four mobile widths');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
