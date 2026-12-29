/*
 * Run with CHROMIUM_PATH=... node news145-play.cjs path/to/extracted/assets/www
 * Empty brokerage accounts. Synthetic RSS, Treasury and EIA responses only.
 * Every browser request is intercepted, and native calls never leave memory.
 */
'use strict';
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
const www=process.argv[2];
if(!www)throw Error('Supply an extracted assets/www directory');
const origin='https://onefolio.local';
const contentTypes={'/index.html':'text/html','/app.js':'application/javascript','/app.css':'text/css','/favicon.svg':'image/svg+xml'};
const fixed=[
  'https://www.treasurydirect.gov/TA_WS/securities/upcoming?format=json',
  'https://www.treasurydirect.gov/TA_WS/securities/auctioned?pagesize=40&format=json',
  'https://www.eia.gov/dnav/pet/pet_stoc_wstk_dcu_nus_w.htm',
  'https://www.eia.gov/dnav/ng/hist/nw2_epg0_swo_r48_bcfw.htm'
];
function fixture(fixed){
  const RealDate=Date;
  const offset=RealDate.parse('2026-12-29T13:00:00Z')-RealDate.now();
  window.Date=class extends RealDate{
    constructor(...args){super(...(args.length?args:[Date.now()]))}
    static now(){return RealDate.now()+offset}
  };
  const key='onefolio.newsKeywords.v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({items:['보관된 사용자 주제'],hidden:['SKIPZ']}));
  const watchlist=[{symbol:'QXZZ',name:'Synthetic list entry',broker:'kis',verified:true,kind:'stock-us',exchange:'NASD',currency:'USD'}];
  let storage=JSON.stringify({accounts:[],watchlist,alerts:[],snapshots:[]});
  const calls=window.publicCalls145=[];
  const date=age=>new Date(Date.now()-age*3600000).toUTCString();
  const rss=(q,ko)=>{
    const term=/^IBM/i.test(q)?'IBM':/원유|crude/i.test(q)?'원유재고':/국채|Treasury/i.test(q)?'국채 경매':'미국 증시';
    const title=term+(ko?' 모의 기사':' fixture news');
    const id=ko?'ABC123':'DEF234';
    function item(head,slug,age,url='https://news.google.com/rss/articles/'){
      return '<item><title>'+head+' - Fixture</title><pubDate>'+date(age)+'</pubDate><source>Fixture</source><link>'+url+slug+'?oc=5</link></item>'
    }
    return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>'+
      item(title,id,1)+item(title,id+'dup',2)+item(title+' same link',id,3)+
      item(term+' 공통 항목','SHARED',4)+item(term+' 2일 전 자료','OLDER',48)+
      item(term+' 10일 전 자료','TEN',240)+item(term+' 40일 전 자료','STALE',960)+
      item(term+' 잘못된 링크','FAKE',1,'https://invalid.example/')+
      '</channel></rss>';
  };
  const td=(name,body)=>'<td class="'+name+'">'+body+'</td>';
  const oil=td('TitleUnit','(Thousand Barrels)')+['11/13/26','11/20/26','11/27/26','12/04/26','12/11/26','12/18/26']
    .map(x=>'<th class="Series5">'+x+'</th>').join('')+
    '<tr class="DataRow">'+td('DataStub1','Commercial Crude Oil (Excl. Lease Stock)')+
    [412000,410000,409000,403000,400000].map(n=>td('DataB',n)).join('')+
    td('Current2',401540)+td('DataHist','<a href="?n=PET&amp;s=WCESTUS1&amp;f=W">History</a>')+
    '</tr>'+td('F2','Release Date: 12/23/2026');
  const gas='<title>Lower 48 States Natural Gas Working Underground Storage (Billion Cubic Feet)</title>'+
    '<a href="../hist_xls/NW2_EPG0_SWO_R48_BCFw.xls">XLS</a><tr>'+td('B6','2026-Dec')+
    [['12/04',3700],['12/11',3640],['12/18',3500],['',''],['','']].map(([d,n])=>td('B5',d)+td('B3',n)).join('')+
    '</tr>'+td('F2','Release Date: 12/23/2026');
  const debt=(day,term)=>({competitiveAuctionCloseDate:day,competitiveAuctionCloseTime:'01:00 PM',securityType:'Note',
    securityTerm:term+'-Year',originalSecurityTerm:term+'-Year',offeringAmount:'44000000000'});
  const responses=[
    JSON.stringify([debt('2026-12-29',7)]),
    JSON.stringify([{...debt('2026-12-28',5),highYield:'3.991',bidToCoverRatio:'2.45'}]),oil,gas
  ];
  const encoded=s=>btoa(Array.from(new TextEncoder().encode(s),b=>String.fromCharCode(b)).join(''));
  window.OnefolioAndroid={request(id,payload){
    const x=JSON.parse(payload);
    let data={};
    if(x.action==='storageGet')data.value=storage;
    if(x.action==='storageSet')storage=x.value;
    if(x.action==='http'){
      const url=new URL(x.url);
      const search=url.origin==='https://news.google.com'&&url.pathname==='/rss/search';
      const q=search?url.searchParams.get('q'):'';
      const ix=fixed.indexOf(x.url);
      const status=ix>=0||search&&!/FAILNEWS/i.test(q)?200:503;
      calls.push({url:x.url,method:x.method,headers:x.headers,hasBody:'body' in x,q,status});
      const body=ix>=0?responses[ix]:status===200?rss(q,url.searchParams.get('hl')==='ko'):'';
      data={status,headers:{},bodyBase64:encoded(body)};
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
}
async function run(browser){
  const context=await browser.newContext({isMobile:true,hasTouch:true,locale:'ko-KR',viewport:{width:360,height:800},serviceWorkers:'block'});
  const errors=[],blocked=[];
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin==='https://fonts.googleapis.com'&&u.pathname==='/css2')return route.fulfill({contentType:'text/css',body:''});
    const path=u.pathname==='/'?'/index.html':u.pathname;
    if(u.origin===origin&&Object.hasOwn(contentTypes,path)){
      return route.fulfill({contentType:contentTypes[path]+';charset=UTF-8',body:readFileSync(join(www,path))});
    }
    blocked.push(u.origin);
    return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(8500);
  await page.addInitScript(fixture,fixed);
  const btn=name=>page.getByRole('button',{name,exact:true});
  const panel=page.locator('.markets138');
  const input=page.locator('input[aria-label="종목, 티커 또는 이슈 검색"]');
  const period=page.locator('select[aria-label="기사 기간"]');
  const language=page.locator('select[aria-label="기사 언어"]');
  const article=title=>panel.locator('.article138').filter({hasText:title});
  const loaded=async title=>{await article(title).first().waitFor();assert.equal(await article(title).count(),1,title)};
  const calls=()=>page.evaluate(()=>window.publicCalls145);
  const searches=async()=> (await calls()).filter(c=>c.q);
  async function sizes(){
    for(const width of [320,360,393]){
      await page.setViewportSize({width,height:800});
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      const report=await panel.evaluate(el=>({overflow:document.documentElement.scrollWidth-innerWidth,
        links:[...el.querySelectorAll('.article138')].filter(x=>x.getBoundingClientRect().right>innerWidth+1).length}));
      assert(report.overflow<=1&&report.links===0,'Overflow at '+width+'px '+JSON.stringify(report));
    }
  }
  try{
    await page.goto(origin+'/');
    await btn('메뉴 열기').click();
    await btn('시장 소식').first().click();
    await btn('발표 일정').click();
    await btn('국채 경매').click();
    await panel.locator('.row138').filter({hasText:'7년물'}).first().waitFor();
    await sizes();
    await btn('에너지').click();
    for(const event of ['원유재고','천연가스'])await panel.locator('.row138').filter({hasText:event}).first().waitFor();
    await btn('뉴스').click();
    await loaded('미국 증시 모의 기사');
    await loaded('미국 증시 fixture news');
    assert.equal(await language.inputValue(),'all');
    assert.equal(await period.inputValue(),'7');
    await btn('보관된 사용자 주제').waitFor();
    await btn('QXZZ').waitFor();
    const brief=panel.locator('.brief145');
    for(const metric of ['3.991%','2.45배','154만 배럴','140 Bcf'])await brief.getByText(metric,{exact:false}).first().waitFor();
    await sizes();
    const defaults=await searches();
    assert(defaults.some(c=>c.q==='미국 증시 when:7d')&&defaults.some(c=>c.q==='US stocks when:7d'));
    await input.fill('미제출 문자열');
    await btn('＋ 키워드 추가').click();
    await btn('미제출 문자열').waitFor();
    assert(await btn('뉴스 새로고침').isDisabled());
    await page.waitForTimeout(480);
    assert.equal((await searches()).length,defaults.length,'A draft must stay on device');
    await input.fill('ibm');
    await input.press('Enter');
    await loaded('IBM 모의 기사');
    await loaded('IBM fixture news');
    await loaded('IBM 공통 항목');
    await loaded('IBM 2일 전 자료');
    assert.equal(await article(/same link|잘못된 링크|40일 전 자료|10일 전 자료/).count(),0);
    const href=await article('IBM 모의 기사').evaluate(el=>(el.matches('a')?el:el.querySelector('a')).href);
    assert.equal(href,'https://news.google.com/rss/articles/ABC123?oc=5');
    await sizes();
    await period.selectOption('1');
    await page.waitForFunction(()=>window.publicCalls145.some(c=>/^IBM.*when:1d$/.test(c.q)));
    await article('IBM 2일 전 자료').waitFor({state:'detached'});
    await loaded('IBM 모의 기사');
    await language.selectOption('en');
    await article('IBM 모의 기사').waitFor({state:'detached'});
    await loaded('IBM fixture news');
    await period.selectOption('30');
    await loaded('IBM 10일 전 자료');
    await language.selectOption('ko');
    await article('IBM fixture news').waitFor({state:'detached'});
    await loaded('IBM 모의 기사');
    await language.selectOption('all');
    await loaded('IBM fixture news');
    await btn('원유재고').click();
    await loaded('원유재고 모의 기사');
    await loaded('원유재고 fixture news');
    await btn('국채 경매').click();
    await loaded('국채 경매 모의 기사');
    await loaded('국채 경매 fixture news');
    await input.fill('FAILNEWS');
    await btn('뉴스 검색').click();
    await page.waitForFunction(()=>window.publicCalls145.some(c=>c.status===503&&c.q.includes('FAILNEWS')));
    await panel.getByText(/불러오지 못|조회 실패|검색 실패|검색할 수 없|요청 실패|연결 실패|다시 시도|가져오지 못|접속할 수 없/).first().waitFor();
    await sizes();
    const history=await searches();
    assert(history.some(c=>c.q==='IBM when:7d')&&history.some(c=>c.q==='IBM stock when:7d'));
    for(const keyword of ['원유 재고','crude oil inventories','국채 입찰','US Treasury auction'])assert(history.some(c=>c.q.includes(keyword)),keyword);
    const all=await calls();
    for(const url of fixed)assert(all.some(c=>c.url===url),url);
    for(const c of all.filter(c=>c.q||fixed.includes(c.url))){
      assert.equal(c.method,'GET');
      assert.deepEqual(c.headers??{},{});
      assert.equal(c.hasBody,false);
      assert.doesNotMatch(decodeURIComponent(c.url),/미제출|보관된 사용자|QXZZ|SKIPZ|accountNumber|appSecret|access_token/i);
      if(c.q)assert.match(c.url,/^https:\/\/news\.google\.com\/rss\/search\?q=(?:[A-Za-z0-9._~-]|%[\da-fA-F]{2})+&(?:hl=ko&gl=KR&ceid=KR:ko|hl=en-US&gl=US&ceid=US:en)$/);
    }
    assert(!all.some(c=>c.url.includes('/trading/')));
    assert.deepEqual(blocked,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS mobile public calendar, submitted news searches, periods, languages, safe links, deduplication, failures and privacy at 320/360/393px');
  }catch(e){
    if(process.env.ONEFOLIO_DEBUG)console.error((await page.locator('body').innerText()).slice(0,1500),await calls(),errors,blocked);
    throw e;
  }finally{await context.close()}
}
(async()=>{
 const executablePath=process.env.CHROMIUM_PATH||[chromium.executablePath(),'/usr/lib/chromium/chromium'].find(p=>existsSync(p));
 const browser=await chromium.launch({headless:true,executablePath});
 try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
