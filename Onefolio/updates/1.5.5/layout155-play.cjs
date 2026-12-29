// Offline visual and interaction checks for the packaged stock ticket.
// Only synthetic names, positions and price data are supplied to the UI.
// Run with node layout155-play.cjs <extracted assets/www directory>.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const root=process.argv[2],origin='https://onefolio.local';
const code=readFileSync(join(root,'app.js'),'utf8')
 .replace('let Vv=async()=>','window.panel155={set:i,accounts:c,open:Tt,selected:W?.id};let Vv=async()=>')
 .replace(/let (?:At|direct153)=async\(d,x=\{\},b=W\)=>\{/,part=>part+'return window.read155(d,x,b);')
 .replace('await mL({kind:item.kind,market:stock?undefined:item.exchange},false,item.symbol)','await window.resolve155(item)');
function install(){
 let stored=JSON.stringify({accounts:[],snapshots:[],watchlist:[],alerts:[]});
 window.OnefolioAndroid={request(id,payload){
   const req=JSON.parse(payload),data={};
   if(req.action==='storageGet')data.value=stored;
   if(req.action==='storageSet')stored=req.value;
   if(req.action==='http')Object.assign(data,{status:503,headers:{},bodyBase64:btoa('{}')});
   queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
 }};
 window.demo155=[{id:'left',broker:'kis',name:'한국투자증권',productCode:'01',environment:'real'},
   {id:'right',broker:'toss',name:'토스증권',environment:'real'}];
 window.pl155=8;
 window.extra155=[];
 window.resolve155=async row=>[{...row,exchange:'NASD',verified:true}];
 window.read155=async(action,params,owner)=>{
   const symbol=params.instrument?.symbol,asOf=new Date().toISOString();
   if(action==='quote')return {symbol,price:100,asOf,bid:99.99,ask:100.01,changePercent:1.25};
   if(action==='book')return {symbol,bids:[{price:99.99,quantity:130}],asks:[{price:100.01,quantity:200}],asOf};
   if(action==='buyingPower')return {amount:owner.id==='left'?12345.67:0,currency:'USD'};
   if(action==='balance'){
     const quantity=owner.id==='left'?1.5:2.5;
     return {accountId:owner.id,asOf,currency:'KRW',allocationType:'equity',stockRead153:{USD:true,KRW:true},
       holdings:[{symbol:'SPY',kind:'stock-us',currency:'USD',quantity,averagePrice:100,
         marketValue:quantity*(100+window.pl155),profit:window.pl155*quantity}]};
   }
   if(action==='symbols')return [{symbol:params.query,name:'SPY',kind:'stock-us',verified:true,currency:'USD',exchange:'NASDAQ'}];
   if(['candles','contracts','orders'].includes(action))return [];
   window.extra155.push(action);
   throw Error('Unexpected action');
 };
}
// Convert computed CSS colors to sRGB. Include translucent highlights and
// WebView text-fill overrides when evaluating the rendered text contrast.
function measure(card){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const rgb=css=>{
    ctx.clearRect(0,0,1,1);
    ctx.fillStyle=css;ctx.fillRect(0,0,1,1);
    return Array.from(ctx.getImageData(0,0,1,1).data);
 };
 const mix=(under,over)=>under.map((v,i)=>v+(over[i]-v)*over[3]/255);
 const background=el=>{
   const parts=[];
   for(let node=el;node;node=node.parentElement){
     const fill=rgb(getComputedStyle(node).backgroundColor);
     parts.push(fill);
     if(fill[3]===255)break;
   }
   return parts.reverse().reduce(mix,[255,255,255]);
 };
 const lum=channels=>channels.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
   .reduce((v,c,i)=>v+c*[.2126,.7152,.0722][i],0);
 const paint=el=>{
   const css=getComputedStyle(el),bg=background(el);
   const fg=mix(bg,rgb(css.webkitTextFillColor||css.color));
   const [lo,hi]=[lum(fg),lum(bg)].sort((a,b)=>a-b);
   return {fg,contrast:(hi+.05)/(lo+.05)};
 };
 const panel=card.closest('.order-panel'),frame=card.getBoundingClientRect();
 const bad=[],clip=[];
 for(const el of [card,...card.querySelectorAll('*')]){
   const r=el.getBoundingClientRect();
   if(!r.width||!r.height||el.closest('svg'))continue;
   const label=el.textContent.slice(0,30);
   if((el.clientWidth&&el.scrollWidth>el.clientWidth+1)||r.right>frame.right+1||r.left<frame.left-1)clip.push(label);
   if(!Array.from(el.childNodes).some(x=>x.nodeType===3&&x.textContent.trim()))continue;
   const c=paint(el);
   if(c.contrast<4.49)bad.push([label,c.contrast]);
 }
 const holding=type=>{
   const node=card.querySelector('[data-holding='+type+']');
   return paint(node.querySelector('strong')||node).fg;
 };
 return {clip,bad,panelDark:lum(background(panel))<.3,cardDark:lum(background(card))<.3,
   fits:frame.left>=0&&frame.right<=innerWidth+.5,
   profit:holding('profit'),rate:holding('rate'),
   heights:Array.from(card.querySelectorAll('.acct153'),x=>x.getBoundingClientRect().height)};
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
   const errors=[];
   const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ko-KR',viewport:{width:360,height:845},serviceWorkers:'block'});
   page.setDefaultTimeout(9000);
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{
     const u=new URL(route.request().url()),name=u.pathname.slice(1)||'index.html';
     if(u.origin!==origin||!['index.html','app.js','app.css','favicon.svg'].includes(name))return route.abort();
     if(name==='app.js')return route.fulfill({contentType:'text/javascript',body:code});
     return route.fulfill({path:join(root,name)});
   });
   await page.clock.setFixedTime(new Date('2026-12-29T16:00:00Z'));
   await page.addInitScript(install);
   await page.goto(origin+'/');
   await page.waitForFunction(()=>window.panel155);
   await page.evaluate(()=>window.panel155.set(window.demo155));
   await page.waitForFunction(()=>window.panel155.accounts.length===2);
   await page.evaluate(()=>window.panel155.open('trading'));
   const panel=page.locator('.order-panel').first(),card=panel.locator('.stock153');
   const balances=card.locator('[data-power]'),rows=card.locator('button.acct153');
   const profit=card.locator('[data-holding=profit]');
   await balances.last().filter({hasText:'0.00 USD'}).waitFor();
   assert.deepEqual(await balances.allInnerTexts(),['12,345.67 USD','0.00 USD']);
   assert.equal(await panel.locator(':scope > .panel-title:visible, .buying-power-summary:visible, .order-body > select:visible').count(),0);
   assert.equal(await panel.getByText('계좌 설정 확인',{exact:true}).count(),0);
   assert.equal(await rows.count(),2);
   assert.equal(await rows.first().getAttribute('aria-pressed'),'true');
   assert.equal(await rows.last().getAttribute('aria-pressed'),'false');
   for(const [i,label] of ['한국투자증권','토스증권'].entries()){
     const el=rows.nth(i);
     assert.equal((await el.innerText()).split(label).length,2);
     assert.equal(await el.locator('button, a, input, select').count(),0);
     assert.equal(await el.getAttribute('type'),'button');
   }
   assert.match(await card.locator('[data-holding=quantity]').innerText(),/4주/);
   const refresh=card.getByRole('button',{name:'보유량 및 주문가능금액 새로고침'});
   for(const scheme of ['light','dark']){
     await page.emulateMedia({colorScheme:scheme});
     for(const [width,pl] of [[360,8],[320,-5],[412,0],[768,8]]){
       await page.setViewportSize({width,height:845});
       await page.evaluate(v=>window.pl155=v,pl);
       await refresh.click();
       await profit.filter({hasText:(pl*4).toFixed(2)+' USD'}).waitFor();
       await balances.first().filter({hasText:'12,345.67 USD'}).waitFor();
       await balances.last().filter({hasText:'0.00 USD'}).waitFor();
       await page.evaluate(()=>document.fonts.ready);
       const m=await card.evaluate(measure);
       assert(m.fits&&m.panelDark===m.cardDark,JSON.stringify(m));
       assert.deepEqual(m.clip,[]);assert.deepEqual(m.bad,[]);
       assert(m.heights.every(px=>px>=44));
       for(const [r,g,b] of [m.profit,m.rate]){
         if(pl>0)assert(r>g+24&&r>b+24,'positive return should be red');
         if(pl<0)assert(b>r+24&&b>g+24,'negative return should be blue');
         if(!pl)assert(Math.max(r,g,b)-Math.min(r,g,b)<40,'zero return should be neutral');
       }
       if(process.env.QA_SCREEN_DIR){
         await panel.evaluate(el=>el.scrollIntoView({block:'start'}));
         await page.waitForTimeout(350);
         await page.screenshot({path:join(process.env.QA_SCREEN_DIR,'stock155-'+scheme+'-'+width+'.png')});
       }
     }
   }
   await page.setViewportSize({width:360,height:845});
   await balances.last().tap();
   await page.waitForFunction(()=>window.panel155.selected==='right');
   assert.equal(await rows.last().getAttribute('aria-pressed'),'true');
   assert.equal(await rows.first().getAttribute('aria-pressed'),'false');
   await rows.first().focus();
   await page.keyboard.press('Enter');
   await page.waitForFunction(()=>window.panel155.selected==='left');
   assert.equal(await rows.first().getAttribute('aria-pressed'),'true');
   assert.deepEqual(await page.evaluate(()=>window.extra155),[]);
   assert.deepEqual(errors,[]);
   console.log('PASS stock ticket, both system palettes, mobile and tablet widths, text contrast, signed returns, touch and keyboard selection');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
