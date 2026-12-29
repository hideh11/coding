// Use React embedded in the release to exercise the chart in isolation.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path');
const directory=process.argv[2];
const app=readFileSync(join(directory,'app.js'),'utf8');
const standalone=app.slice(0,app.indexOf('yv();var Sv='))+`
const rows=Array.from({length:183},(_,i)=>({strike:600+i,call:{oi:((i*7)%11)**2*900},put:{oi:((i*13)%9)**2*1150},gex:((i*17)%13-6)*55555}));
const levels={support:689,resistance:695,squeezeDown:689,squeezeUp:694,pain:692};
window.selections=[];
function Demo152(){
 const [selected,pick]=A.useState(691);
 const [jumpRevision,bump]=A.useState(0);
 window.jump152=k=>{pick(k);bump(x=>x+1)};
 return A.createElement(Walls151,{rows,price:691.22,selected,levels,jumpRevision,onPick:k=>{pick(k);window.selections.push(k)}});
}
xv.createRoot(document.querySelector('.info149')).render(A.createElement(Demo152));
})();`;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({viewport:{width:360,height:850},isMobile:true,hasTouch:true,locale:'ko-KR'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(5000);
  await page.route('**/*',route=>route.fulfill({contentType:'text/css',body:''}));
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div style="padding:8px"><div class="info149"></div></div><div style="height:1300px"></div>');
  await page.addStyleTag({content:readFileSync(join(directory,'app.css'),'utf8')});
  await page.addScriptTag({content:standalone});
  const panel=page.locator('.walls151'),plot=panel.locator('.wPlot151'),spot=panel.locator('.wSpot151');
  const top=()=>plot.evaluate(el=>el.scrollTop);
  const select=()=>page.evaluate(()=>window.selections.slice());
  const mode=label=>panel.getByRole('button',{name:label,exact:true}).click();
  const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const move=async(dy,touch=false)=>{
   const rect=await plot.boundingBox(),x=Math.round(rect.x+rect.width*.65),y=Math.round(rect.y+rect.height*.5);
   if(touch){
    const dev=await page.context().newCDPSession(page);
    const dispatch=(type,offset)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:y+offset}]});
    await dispatch('touchStart',0);
    for(let i=1;i<=8;i++)await dispatch('touchMove',Math.round(dy*i/8));
    await page.waitForTimeout(120);
    await dispatch('touchEnd',dy);
    await dev.detach();
   }else{
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x,y+dy,{steps:8});await page.mouse.up();
   }
   await frame();
  };
  await plot.waitFor();
  const initial=await top();
  assert(initial>0);
  for(const width of [320,360,393,768]){
   await page.setViewportSize({width,height:850});await frame();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
   assert.equal(await plot.evaluate(e=>e.scrollWidth-e.clientWidth),0);
   assert.equal(await panel.locator('[data-level]').count(),5);
   if(process.env.QA_SCREEN_DIR)await panel.screenshot({path:join(process.env.QA_SCREEN_DIR,'oi'+width+'.png')});
  }
  await page.setViewportSize({width:360,height:850});
  await frame();
  for(const label of ['콜·풋 OI','GEX']){
   await mode(label);
   if(process.env.QA_SCREEN_DIR)await panel.screenshot({path:join(process.env.QA_SCREEN_DIR,label==='GEX'?'gex.png':'oi.png')});
   const before=await select();
   const base=await top();
   await move(-140);
   assert.equal(await top(),base+140);
   await move(105);
   assert.equal(await top(),base+35);
   await move(-160,true);
   const shifted=await top();
   assert(shifted>base+75);
   await move(170,true);
   assert((await top())<shifted-50);
   assert.deepEqual(await select(),before);
   await spot.tap();await frame();
   assert.equal(await top(),initial);
   await panel.locator('[data-strike="689"]').tap();await frame();
   assert.equal((await select()).at(-1),689);
   assert.equal(await top(),initial);
   await move(175);
   const anchor=await top();
   await mode(label==='GEX'?'콜·풋 OI':'GEX');await frame();
   assert.equal(await top(),anchor);
   await page.evaluate(()=>window.jump152(689));await frame();
   assert.equal(await top(),initial+70);
   await spot.tap();await frame();
  }
  await page.evaluate(()=>window.jump152(600));await frame();
  assert.equal(await plot.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight),0);
  await page.waitForTimeout(500);
  const pageY=await page.evaluate(()=>window.scrollY);
  // Native scrolling can latch the first gesture to the inner chart
  // after a jump. A follow-up swipe at the edge must reach the document.
  await move(-140,true);
  await page.waitForTimeout(400);
  await move(-130,true);
  await page.waitForFunction(y=>window.scrollY>y+40,pageY);
  assert.deepEqual(errors,[]);
  console.log('PASS native touch and mouse drags both ways for OI/GEX, parent page at bounds, marker taps, focus and 320/360/393/768 layouts');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
