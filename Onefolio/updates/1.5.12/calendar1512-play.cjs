// Exercise the extracted APK WebView with offline fixture responses only.
// CHROMIUM_PATH=/path/to/chromium node calendar1512-play.cjs assets/www
'use strict';
const {chromium}=require("playwright");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const assert=require("node:assert/strict");
const dir=process.argv[2],origin="https://onefolio.local";
const paths={
 bls:"https://www.bls.gov/schedule/news_release/bls.ics",
 bea:"https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics",
 fed:"https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
 eiaOil:"https://www.eia.gov/petroleum/supply/weekly/schedule.php",
 eiaGas:"https://ir.eia.gov/ngs/schedule.html",
 marketlight:"https://marketlight.ai/api/public/economic-calendar",
 forex:"https://nfs.faireconomy.media/ff_calendar_thisweek.json",
 earnCal:"https://earnings.beavern.com/ics/all.ics",
 earnDay:"https://api.nasdaq.com/api/calendar/earnings?date="
};
function fixture(paths){
  const watchlist=[{symbol:"QXZZ",name:"Synthetic identity",kind:"stock-us",exchange:"NASD",currency:"USD"}];
  let state=JSON.stringify({accounts:[],watchlist,snapshots:[],alerts:[]});
  const requests=window.calendarRequests=[];
  window.mockPhase="first";
  const ics=(...events)=>["BEGIN:VCALENDAR","VERSION:2.0",...events.map(([uid,start,summary,description])=>
    ["BEGIN:VEVENT","UID:"+uid,start,"SUMMARY:"+summary,"DESCRIPTION:"+(description||""),"END:VEVENT"].join("\r\n")),
    "END:VCALENDAR",""].join("\r\n");
  const data=(key,actual,previous,unit="%")=>({key,unit,actual,previous});
  const indicator=(type,day,values)=>({type,country:"US",etDate:day,etTime:"08:30",period:"2026-11",
    t:Date.parse(day+"T13:30:00Z"),sourceUrl:"javascript:alert(1)",values});
  const quote=(title,day,forecast,previous)=>({title,country:"USD",date:day+"T08:30:00-05:00",forecast,previous});
  const rfc=day=>"DTSTART;TZID=America/New_York:"+day+"T083000";
  function response(key,date,phase){
    const moved=phase==="second";
    switch(key){
      case "bls":
        if(phase==="failure")return null;
        return ics(["fixture-cpi",rfc("20261230"),"Consumer Price Index"],
          ["fixture-jobs",rfc("20261229"),"Employment Situation"],
          ["fixture-jolts",rfc(moved?"20270106":"20270104"),"Job Openings and Labor Turnover Survey"]);
      case "bea": return ics(["fixture-pce","DTSTART:20270111T133000Z","Personal Income and Outlays, December 2026"]);
      case "marketlight":
        if(phase==="failure")return null;
        return JSON.stringify({source:"Marketlight",license:"CC BY 4.0",v:1,
          recent:[indicator("nfp","2026-12-29",[data("payrolls_change",moved?321:123,0,"k")])],
          upcoming:[indicator("cpi","2026-12-30",[data("headline_mom",null,-0.2)])]});
      case "forex":return JSON.stringify([
        quote("CPI m/m","2026-12-30","0.7%","-0.2%"),
        quote("Non-Farm Employment Change","2026-12-29","154K","0K")]);
      case "earnCal":return ics(["fixture-future","DTSTART;VALUE=DATE:20270106",
        "PZFX Example Industries (Pre-market) earnings","Symbol: PZFX\\nReporting: Pre-market\\nEPS forecast: $1.31"]);
      case "earnDay":return JSON.stringify({status:{rCode:200},data:{rows:[
        {symbol:date==="2026-12-31"?"TSTY":"TSTX",date,time:"time-after-hours",name:"Synthetic Labs",
         fiscalQuarterEnding:"Sep/2026",epsForecast:"$0.75",eps:date==="2026-12-31"?null:"($0.25)",lastYearEPS:"$0.00"}
      ]}});
      case "news":return '<rss version="2.0"><channel><item><title>Calendar QA article - Fixture</title><pubDate>'+
        new Date(Date.now()-60e3).toUTCString()+'</pubDate><source>Fixture</source><link>https://news.google.com/rss/articles/FIX123?oc=5</link></item></channel></rss>';
      default:return null;
    }
  }
  window.OnefolioAndroid={request(id,payload){
    const m=JSON.parse(payload);
    let data={};
    if(m.action==="storageGet")data.value=state;
    if(m.action==="storageSet")state=m.value;
    if(m.action==="http"){
      const url=new URL(m.url),key=Object.keys(paths).find(k=>m.url===paths[k])||
        (m.url.startsWith(paths.earnDay)?"earnDay":url.hostname==="news.google.com"?"news":"other");
      const date=url.searchParams.get("date"),phase=window.mockPhase;
      const body=response(key,date,phase);
      requests.push({key,date,phase,url:m.url,method:m.method,headers:m.headers,body:"body" in m,status:body===null?503:200});
      data={status:body===null?503:200,headers:{},bodyBase64:btoa(body||"")};
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
  }};
}
async function run(browser){
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,locale:"ko-KR",timezoneId:"Asia/Seoul",
    viewport:{width:360,height:800},serviceWorkers:"block"});
  const blocked=[],errors=[];
  const pages={"/index.html":"text/html","/favicon.svg":"image/svg+xml","/app.js":"application/javascript","/app.css":"text/css"};
  await ctx.route("**/*",route=>{
    const u=new URL(route.request().url()),path=u.pathname==="/"?"/index.html":u.pathname;
    if(u.origin===origin&&Object.hasOwn(pages,path))
      return route.fulfill({contentType:pages[path]+";charset=UTF-8",body:readFileSync(join(dir,path))});
    if(u.origin==="https://fonts.googleapis.com")return route.fulfill({contentType:"text/css",body:""});
    blocked.push(u.origin);return route.abort();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(6500);
  page.on("pageerror",e=>errors.push(e.message));
  const panel=page.locator(".markets138");
  const button=name=>page.getByRole("button",{name,exact:true}).first();
  const item=pattern=>panel.locator(".event138").filter({has:page.locator(".row138").filter({hasText:pattern})});
  const requests=()=>page.evaluate(()=>window.calendarRequests);
  const waitForCall=(key,phase)=>page.waitForFunction(({key,phase})=>window.calendarRequests.some(x=>x.key===key&&x.phase===phase),{key,phase});
  async function detail(pattern){
    const event=item(pattern).first(),row=event.locator(".row138");
    await row.waitFor();
    if(await row.getAttribute("aria-expanded")!=="true")await row.click();
    return event;
  }
  async function stats(pattern,expects){
    const event=await detail(pattern);
    for(const regex of expects)await event.locator(".stats1512").filter({hasText:regex}).first().waitFor();
    return event;
  }
  async function layout(){
    for(const width of [320,360,412]){
      await page.setViewportSize({width,height:820});
      await page.evaluate(()=>new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f))));
      const report=await panel.evaluate(el=>({
        overflow:document.documentElement.scrollWidth-innerWidth,
        cut:[...el.querySelectorAll(".stats1512,button,input,summary,.sources1512")].filter(x=>
          x.clientWidth>0&&(x.getBoundingClientRect().right>innerWidth+1||x.getBoundingClientRect().left< -1))
          .map(x=>x.className+" "+x.innerText.slice(0,18))}));
      assert(report.overflow<=1&&!report.cut.length,"Mobile layout "+width+"px "+JSON.stringify(report));
    }
  }
  const sources=panel.locator(".sources1512").first();
  async function showSources(){
    if(!await sources.evaluate(x=>x.open))await sources.locator("summary").click();
    await sources.getByText(/Marketlight/).first().waitFor();
    await sources.getByText(/Forex Factory/).first().waitFor();
  }
  async function refresh(phase){
    await page.evaluate(phase=>window.mockPhase=phase,phase);
    await panel.getByRole("button",{name:/일정 갱신|공식 일정 새로고침/}).first().click();
    await waitForCall("marketlight",phase);await waitForCall("bls",phase);
  }
  try{
    await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
    await page.addInitScript(fixture,paths);
    await page.goto(origin+"/");
    await button("메뉴 열기").click();
    await button("시장 소식").click();
    await button("발표 일정").click();
    for(const k of ["bls","marketlight","forex"])await waitForCall(k,"first");
    await showSources();await layout();
    await button("금리·연준").click();
    const minutes=await detail(/의사록/);
    assert.match(await minutes.innerText(),/저장된 기본 일정/);
    await button("경제지표").click();
    assert.match(await (await detail("JOLTS")).innerText(),/2027-01-04/);
    const cpi=await stats("CPI",[/0\.7%/,/[-−]0\.2%/]);
    assert.match(await cpi.innerText(),/22:30/);
    assert.equal(await cpi.locator('[data-field="actual"]').innerText(),"—");
    assert.equal(await item("CPI").filter({hasText:/0\.7%/}).count(),1);
    await layout();
    await button("지난 일정").click();
    const nfp=await stats("NFP",[/123,000명/,/154,000명/,/0명/]);
    const getFields=el=>el.locator(".stats1512 [data-field]").evaluateAll(nodes=>Object.fromEntries(nodes.map(x=>[x.dataset.field,x.innerText])));
    assert.deepEqual(await getFields(nfp),{actual:"123,000명",forecast:"154,000명",previous:"0명"});
    for(const name of ["Marketlight","Forex Factory"])await nfp.getByRole("link",{name:new RegExp(name)}).waitFor();
    await button("예정").click();
    await button("실적").click();
    const date=panel.locator('input[aria-label="실적 발표일"]');
    await date.waitFor();
    const multi=await stats("PZFX",[/1\.31/]);
    assert.match(await multi.innerText(),/장 전/);
    await date.fill("2026-12-30");
    const earnings=await stats("TSTX",[/0\.75/,/0\.25/,/0\.00/,/전년 동기/]);
    assert.deepEqual(await getFields(earnings),{actual:"−$0.25",forecast:"$0.75",previous:"$0.00"});
    await layout();
    await date.fill("2026-12-31");
    await stats("TSTY",[/0\.75/]);
    assert.equal(await item("TSTX").count(),0);
    await button("전체").click();
    await refresh("second");
    await button("경제지표").click();
    assert.match(await (await detail("JOLTS")).innerText(),/2027-01-06/);
    await button("지난 일정").click();
    await stats("NFP",[/321,000명/]);
    await button("예정").click();
    await button("전체").click();
    await refresh("failure");
    await showSources();
    const report=sources.locator('.report1512>div');
    for(const id of [/BLS/,/Marketlight/])await report.filter({hasText:id}).filter({hasText:/저장본.*503/}).waitFor();
    await button("경제지표").click();
    await button("지난 일정").click();
    await stats("NFP",[/321,000명/]);
    await layout();
    await button("뉴스").click();
    await panel.locator(".article138").filter({hasText:"Calendar QA article"}).first().waitFor();
    await button("발표 일정").click();
    // Cached records must survive a new document even after expiry of the short refresh interval.
    await page.clock.setFixedTime(new Date("2026-12-30T20:00:00Z"));
    const priorCalls=await requests();
    await page.reload();
    await page.evaluate(()=>window.mockPhase="failure");
    await button("메뉴 열기").click();
    await button("시장 소식").click();
    await button("발표 일정").click();
    await showSources();
    await panel.locator(".report1512>div").filter({hasText:/Marketlight/}).filter({hasText:/저장본.*503/}).waitFor();
    await button("경제지표").click();await button("지난 일정").click();
    await stats("NFP",[/321,000명/]);
    const calls=[...priorCalls,...await requests()];
    for(const key of Object.keys(paths))assert(calls.some(x=>x.key===key),"Missing "+key);
    for(const call of calls){
      assert.equal(call.method,"GET");assert.equal(call.body,false);
      if(call.key==="other")continue;
      assert.deepEqual(call.headers??{},{});
      assert.doesNotMatch(decodeURIComponent(call.url),/QXZZ|Synthetic identity|appkey|appsecret|accountNumber|access_token|\/trading\//i);
      if(call.key==="earnDay")assert.match(call.url,/\/api\/calendar\/earnings\?date=\d{4}-\d\d-\d\d$/);
    }
    assert.equal(await panel.locator('a[href^="javascript:"]').count(),0);
    assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
    console.log("PASS refreshed US schedule, indicators, EPS, cached fallback, news tab, GET privacy and 320/360/412 px");
  }catch(e){
    if(process.env.ONEFOLIO_DEBUG)console.error((await panel.innerText({timeout:500}).catch(()=>"")).slice(0,2000),
      (await requests()||[]).filter(c=>c.key!=="other").map(c=>[c.key,c.date,c.phase,c.status]),errors,blocked);
    throw e;
  }finally{await ctx.close()}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
