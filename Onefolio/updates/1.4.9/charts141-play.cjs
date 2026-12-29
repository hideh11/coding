// Mobile, offline test of the unmodified Android WebView bundle.
// CHROMIUM_PATH=/path/to/chromium node charts141-play.cjs assets/www
const {chromium}=require("playwright");
const fs=require("node:fs"),assert=require("node:assert/strict"),{join}=require("node:path");
const directory=process.argv[2],origin="https://onefolio.local";
const bundle=fs.readFileSync(join(directory,"app.js"),"utf8");
const seed=bundle.slice(bundle.indexOf("function zp("),bundle.indexOf("async function Hp(",bundle.indexOf("function zp(")));
function fixture(){
 let storage=sessionStorage.getItem("fixture");
 const calls=window.mockCalls=[];
 window.OnefolioAndroid={request(id,payload){
  const x=JSON.parse(payload);
  let data={};
  if(x.action==="storageGet")data.value=storage;
  if(x.action==="storageSet")storage=x.value;
  if(x.action==="http"){
   const url=new URL(x.url),path=url.pathname,q=url.searchParams;
   calls.push([path,q.get("NMIN"),q.get("GUBN"),q.get("interval"),q.get("range")]);
   const price={open:"123",low:"122",high:"130",last:"124.25",clos:"124.25",evol:"150",tvol:"150"};
   let reply=null;
   if(path.endsWith("/tokenP"))reply={access_token:"offline-test",expires_in:86400};
   if(path.endsWith("/price-detail"))reply={output:{curr:"USD",t_rate:"1250.00",last:"123.456",base:"120.00"}};
   if(path.endsWith("/inquire-asking-price"))reply={output2:{pbid1:"123.45",vbid1:"6",pask1:"123.48",vask1:"4"}};
   if(path.endsWith("/inquire-present-balance"))reply={output1:[],output2:[{crcy_cd:"USD",frst_bltn_exrt:"1250.00",frcr_dncl_amt_2:"10"}],output3:{tot_asst_amt:"12500",tot_dncl_amt:"12500"}};
   if(path.endsWith("/inquire-balance"))reply={output1:[],output2:[{evlu_amt_smtl_amt:"0",dnca_tot_amt:"0"}]};
   if(path.endsWith("/dailyprice")||path.endsWith("/inquire-time-itemchartprice")){
    reply={output2:(window.prepend149?["20261222","20261223","20261224"]:["20261223","20261224"]).map(xymd=>({...price,xymd,xhms:"103000"}))};
   }
   if(path.startsWith("/v8/finance/chart/")){
    const symbol=decodeURIComponent(path.split("/").at(-1));
    reply={chart:{result:[{meta:{symbol,currency:symbol.includes("KS")||symbol.includes("KQ")?"KRW":"USD",regularMarketPrice:124.25,regularMarketTime:1798126200,previousClose:123.5},
     timestamp:[Date.parse("2026-12-23T15:30:00Z")/1000,Date.parse("2026-12-24T15:30:00Z")/1000],
     indicators:{quote:[{open:[123,125],high:[126,128],low:[121,124],close:[125,127],volume:[10,12]}]}}]}};
   }
   data={status:reply?200:503,headers:{},bodyBase64:btoa(JSON.stringify(reply?{rt_cd:"0",...reply}:{}))};
  }
  queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
 }};
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,locale:"ko-KR",serviceWorkers:"block"});
 const errors=[];
 page.on("pageerror",err=>errors.push(err.message));
 page.setDefaultTimeout(5000);
 try{
  await page.route("**/*",route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==="/seed")return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Fixture</title>"});
   const path=url.pathname==="/"?"index.html":url.pathname.slice(1);
   const mime={"app.js":"application/javascript","app.css":"text/css","favicon.svg":"image/svg+xml","index.html":"text/html"}[path];
   return mime?route.fulfill({contentType:mime+";charset=UTF-8",body:fs.readFileSync(join(directory,path))}):route.abort();
  });
  await page.goto(origin+"/seed");
  await page.evaluate(async source=>{
   const seal=Function(source+";return onefolioSeal")();
   const profile={id:crypto.randomUUID(),name:"Test",broker:"kis",environment:"real",productCode:"01",accountNumber:"00000000",appKey:"synthetic-test-key",appSecret:"synthetic-test-secret"};
   const vault=await seal([profile]);
   const accounts=[{id:profile.id,name:"Test",broker:"kis",environment:"real",maskedAccount:"000***00"}];
   const watchlist=[{symbol:"TEST",name:"MOCK FUND",kind:"stock-us",exchange:"NASD",currency:"USD",broker:"kis",verified:true},
    {symbol:"SPX",name:"S&P 500",kind:"index",exchange:"US",currency:"USD"}];
   sessionStorage.setItem("fixture",JSON.stringify({accounts,vault,alerts:[],snapshots:[],watchlist}));
  },seed);
  await page.clock.setFixedTime(new Date("2026-12-24T17:30:00Z"));
  await page.addInitScript(fixture);
  await page.goto(origin+"/");
  const ticker=page.locator(".watch114 .ticker114").filter({hasText:"MOCK FUND"}).first();
  await ticker.click();
  const svg=page.locator(".candle-chart svg").first();
  await svg.waitFor();
  if(process.env.ONEFOLIO_DEBUG)console.log(await page.locator("body").innerText());
  const periods=["1분","5분","30분","1시간","일","주","월"];
  for(const [i,label] of periods.entries()){
   await page.setViewportSize({width:[320,360,390,430,360,390,430][i],height:800});
   const button=page.getByRole("button",{name:label,exact:true}).first();
   await button.click();
   await svg.waitFor();
   assert.equal(await button.getAttribute("aria-pressed"),"true");
   const calls=await page.evaluate(()=>window.mockCalls);
   const last=calls.filter(c=>/\/(dailyprice|inquire-time-itemchartprice)$/.test(c[0])).at(-1);
   assert.equal(last?.[i<4?1:2],["1","5","30","60","0","1","2"][i]);
   if(i<4){
    const today=page.getByRole("button",{name:"오늘만",exact:true});
    const all=page.getByRole("button",{name:"전체",exact:true}).first();
    assert.match(await svg.getAttribute("aria-label"),/2026\.12\.23 10:30.*2026\.12\.24 10:30/);
    await today.click();
    assert.equal(await today.getAttribute("aria-pressed"),"true");
    assert.doesNotMatch(await svg.getAttribute("aria-label"),/2026\.12\.23/);
    assert.match(await svg.getAttribute("aria-label"),/2026\.12\.24 10:30/);
    await all.click();
    assert.equal(await all.getAttribute("aria-pressed"),"true");
    assert.match(await svg.getAttribute("aria-label"),/2026\.12\.23/);
   }else assert.equal(await page.locator(".span141").count(),0);
   const clipped=await page.evaluate(()=>Array.from(document.querySelectorAll(".periods141 button")).filter(b=>b.scrollWidth>b.clientWidth+1||b.getBoundingClientRect().right>innerWidth+1).map(b=>b.textContent));
   assert.deepEqual(clipped,[]);
  }
  // Prepending older candles changes the array position of the selected time.
  await svg.tap({position:{x:48,y:76}});
  const first=await svg.getAttribute("data-selected-time");
  assert.equal(first,"2026-12-23");
  await page.evaluate(()=>window.prepend149=true);
  await page.getByRole("button",{name:"차트 새로고침",exact:true}).click();
  await page.waitForFunction(()=>document.querySelector(".candle-chart svg")?.getAttribute("aria-label").includes("2026.12.22"));
  assert.equal(await svg.getAttribute("data-selected-time"),first);
  await svg.press("ArrowLeft");
  assert.equal(await svg.getAttribute("data-selected-time"),"2026-12-22");
  await page.evaluate(()=>history.back());
  await page.locator(".indices114 .ticker114").filter({hasText:"S&P 500"}).first().click();
  await page.locator(".index114 .candle-chart svg").waitFor();
  for(const [i,label] of periods.entries()){
   const root=page.locator(".index114");
   await root.getByRole("button",{name:label,exact:true}).click();
   const graph=root.locator(".candle-chart svg");
   await graph.waitFor();
   const calls=await page.evaluate(()=>window.mockCalls);
   assert(calls.some(c=>c[0].includes("GSPC")&&c[3]===["1m","5m","15m","60m","1d","1wk","1mo"][i]&&c[4]!=="1d"));
   if(i<4){
    await root.getByRole("button",{name:"오늘만",exact:true}).click();
    assert.doesNotMatch(await graph.getAttribute("aria-label"),/2026\.12\.23/);
    await root.getByRole("button",{name:"전체",exact:true}).click();
    assert.match(await graph.getAttribute("aria-label"),/2026\.12\.23/);
   }else assert.equal(await root.locator(".span141").count(),0);
  }
  const indexChart=page.locator(".index114 .candle-chart svg");
  await indexChart.tap({position:{x:40,y:86}});
  const selected=await indexChart.getAttribute("data-selected-time");
  assert.equal(selected,"2026-12-23");
  await page.getByRole("button",{name:"지수 차트 새로고침",exact:true}).click();
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  await indexChart.waitFor();
  assert.equal(await indexChart.getAttribute("data-selected-time"),selected);
  assert.deepEqual(errors,[]);
  console.log("PASS stock and index cursor on refresh and prepended history, 7 intervals, mocked requests, SVG dates, Today/All, 320/360/390/430px");
 }catch(error){
  if(process.env.ONEFOLIO_DEBUG)console.log((await page.locator("body").innerText()).slice(0,1300),await page.evaluate(()=>window.mockCalls),errors);
  throw error;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
