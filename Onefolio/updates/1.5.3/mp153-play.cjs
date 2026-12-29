// Offline mobile rendering. Set QA_SCREEN_DIR to save optional browser captures.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path');
const dir=process.argv[2],app=readFileSync(join(dir,'app.js'),'utf8');
const render=app.split('yv();var Sv=')[0]+`
function MpDemo153(){
 const [size,setSize]=A.useState(35),[selected,choose]=A.useState(0);
 const groups=new Map(),books=new Map(),root='SPY';
 window.resizeMp153=n=>{setSize(n);choose(0)};
 window.selectMp153=choose;
 const dates=[];
 for(let i=0;i<size;i++){
  const day=new Date(Date.UTC(2026,11,29+i*3)).toISOString().slice(0,10);
  const k=735.125+Math.floor(7*Math.sin(i*.7)),pair=i===2;
  const legs=[];
  dates.push(day);
  for(const strike of pair?[k,k+5]:[k])for(const side of ["call","put"]){
    const symbol=[day,strike,side].join("|");
    legs.push({root,symbol,expiry:day,strike,side});
    books.set(symbol,{oi:i===4?0:50});
  }
  groups.set(day,legs);
 }
 window.selectedMp153=selected;
 return A.createElement(Mp153,{root,groups,books,price:size===1?null:738.58,expiry:dates[selected],onSelect:day=>choose(dates.indexOf(day))});
}
xv.createRoot(document.querySelector('.info149')).render(A.createElement(MpDemo153));
})();`;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',viewport:{width:320,height:820}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4000);
  await page.route('**/*',r=>r.fulfill({contentType:'text/css',body:''}));
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div style="padding:16px"><div class="info149"></div></div>');
  await page.addStyleTag({content:readFileSync(join(dir,'app.css'),'utf8')});
  await page.addScriptTag({content:render});
  const panel=page.locator('.mp153'),track=panel.getByRole('slider'),points=track.locator('[data-expiry]');
  const step=(name)=>panel.getByRole('button',{name,exact:true});
  const index=async i=>page.waitForFunction(v=>window.selectedMp153===v,i);
  const tick=async()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const shot=async name=>{if(process.env.QA_SCREEN_DIR)await panel.screenshot({path:join(process.env.QA_SCREEN_DIR,'mp'+name+'.png')})};
  await panel.waitFor();
  assert.equal(await points.count(),35);
  assert(await step("이전 만기").isDisabled());
  assert.match(await panel.innerText(),/735\.125/);
  assert.equal(await track.locator('.mpSpot153').count(),1);
  await shot('all');
  const box=await track.boundingBox();
  await track.tap({position:{x:Math.floor(box.width)-2,y:60}});
  await index(34);
  assert(await step("다음 만기").isDisabled());
  await step("확대").click();
  assert.equal(await points.count(),5);
  await step("이전 만기").click();
  await index(33);
  await track.press("Home");await index(0);
  await track.press("ArrowRight");await index(1);
  await step("다음 만기").click();await index(2);
  assert.match(await panel.innerText(),/741\.125~746\.125/);
  assert.equal(await points.nth(2).locator('b').count(),2);
  await shot('zoom');
  await page.evaluate(()=>window.selectMp153(4));await tick();
  assert.match(await panel.innerText(),/OI 부족/);
  await page.evaluate(()=>window.selectMp153(17));await tick();
  assert.equal(await points.nth(2).getAttribute('data-active'),'true');
  const rect=await track.boundingBox();
  await page.mouse.move(rect.x+10,rect.y+40);await page.mouse.down();
  await page.mouse.move(rect.x+rect.width-5,rect.y+45,{steps:5});
  assert.equal(await page.evaluate(()=>window.selectedMp153),17);
  await page.mouse.up();await index(19);
  for(const n of [1,2,3,4,5,35]){
    await page.evaluate(v=>window.resizeMp153(v),n);await tick();
    if(n===1)assert.equal(await track.locator('.mpSpot153').count(),0);
    for(const width of [320,360,393,768]){
      await page.setViewportSize({width,height:850});await tick();
      const overflow=await panel.evaluate(p=>[document.documentElement.scrollWidth-innerWidth,
        ...[...p.querySelectorAll("button,strong,.mpRead153")].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.innerText)]);
      assert.deepEqual(overflow,[0]);
      const labels=await panel.locator('.mpDates153 span').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
      assert(labels.every((x,i)=>!i||labels[i-1].right<=x.left),JSON.stringify(labels));
      assert.doesNotMatch(await panel.innerText(),/NaN|undefined|Infinity/);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS expiry chart 320/360/393/768, current line, OI gaps, ties, tap, drag, previous and next, keyboard, selection and zoom');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
