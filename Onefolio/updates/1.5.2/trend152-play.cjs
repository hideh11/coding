// Offline rendering of synthetic option observations using the release's React.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path');
const directory=process.argv[2];
const app=readFileSync(join(directory,'app.js'),'utf8');
const render=app.slice(0,app.indexOf('yv();var Sv='))+`
function TestTrend152(){
 const [size,resize]=A.useState(1);
 window.resizeTrend152=resize;
 const history=[];
 let day="2026-12-29";
 for(let i=0;i<size;i++){
   history.unshift({day,close:621.1-i,rows:[[610,35555-i*24,27183+i*27],[620.125,635602-i*5600,235043-i*2330]]});
   day=previousDay152(day);
 }
 return A.createElement(Trend152,{history,strike:620.125});
}
xv.createRoot(document.querySelector(".info149")).render(A.createElement(TestTrend152));
})();`;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
   const page=await browser.newPage({viewport:{width:320,height:820},isMobile:true,hasTouch:true,locale:'ko-KR'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(4000);
   await page.route('**/*',route=>route.fulfill({contentType:'text/css',body:''}));
   await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div style="padding:16px"><div class="info149"></div></div>');
   await page.addStyleTag({content:readFileSync(join(directory,'app.css'),'utf8')});
   await page.addScriptTag({content:render});
   const panel=page.locator(".trend152"),choice=panel.getByLabel("OI 조회일"),graph=panel.locator("svg");
   await panel.waitFor();
   assert.match(await panel.innerText(),/다른 거래일/);
   assert.equal(await graph.count(),0);
   await page.evaluate(()=>window.resizeTrend152(60));
   await graph.waitFor();
   assert.equal(await choice.locator("option").count(),20);
   assert.match(await panel.innerText(),/가격 상승 · OI 증가/);
   assert.equal(await choice.inputValue(),"2026-12-29");
   await panel.getByRole("button",{name:"5회",exact:true}).click();
   assert.equal(await choice.locator("option").count(),5);
   await panel.getByRole("button",{name:"이전 조회일"}).click();
   assert.equal(await choice.inputValue(),"2026-12-28");
   await panel.getByRole("button",{name:"다음 조회일"}).click();
   await panel.getByRole("button",{name:"행사가 620.125"}).click();
   assert.match(await panel.innerText(),/635,602/);
   await panel.getByRole("button",{name:"60회",exact:true}).click();
   assert.equal(await choice.locator("option").count(),60);
   await graph.tap({position:{x:3,y:80}});
   assert.equal(await choice.evaluate(e=>e.selectedIndex),0);
   assert.match(await panel.innerText(),/첫 관측/);
   await panel.getByRole("button",{name:"만기 전체"}).click();
   for(const width of [320,360,393,768]){
     await page.setViewportSize({width,height:850});
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
     const overflow=await panel.evaluate(p=>[document.documentElement.scrollWidth-innerWidth,
       ...[...p.querySelectorAll("div,button,strong")].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.innerText)]);
     assert.deepEqual(overflow,[0]);
     if(process.env.QA_SCREEN_DIR&&width===320)await panel.screenshot({path:join(process.env.QA_SCREEN_DIR,"trend320.png")});
   }
   assert.deepEqual(errors,[]);
   console.log('PASS OI trend at 320/360/393/768, single observation, linked strike, observation dates, history windows and four-quadrant interpretation');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
