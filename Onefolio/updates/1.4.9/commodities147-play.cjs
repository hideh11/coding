// No brokerage account. Replay mock WebView responses or local public chart captures.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const {join}=require("node:path");
const {readFileSync}=require("node:fs");
const [dir,captured]=process.argv.slice(2);
const origin="https://onefolio.local";
const data={};
for (const root of ["GC","CL"]) {
  for (const suffix of ["","-day"]) {
    const symbol=root+"=F";
    const key=root+suffix;
    const price=root==="GC"?3200.5:72.8;
    data[key]=captured?JSON.parse(readFileSync(join(captured,key+".json"),"utf8")):
      {chart:{result:[{meta:{symbol,currency:"USD",instrumentType:"FUTURE",
        regularMarketPrice:price,regularMarketTime:1788573900,previousClose:root==="GC"?3175:73},
        timestamp:[1788487500,1788573900],
        indicators:{quote:[{open:[price-1,price],high:[price,price+1],low:[price-2,price-1],close:[price,price],volume:[100,200]}]}}]}};
    assert.equal(data[key].chart.result[0].meta.symbol,symbol);
  }
}
function install(feeds){
  window.traffic=[];
  window.mode="normal";
  window.OnefolioAndroid={request(id,body){
    const msg=JSON.parse(body);
    let result={};
    if(msg.action==="http"){
      const url=new URL(msg.url);
      const match=url.pathname.match(/^\/v8\/finance\/chart\/(GC|CL)=F$/);
      let json;
      window.traffic.push(msg);
      if(match){
        const name=match[1];
        if(window.mode!=="fail"||name!=="GC"){
          json=feeds[name+(url.searchParams.get("range")==="1d"?"":"-day")];
        }
      }
      result={status:json?200:503,headers:{},bodyBase64:btoa(unescape(encodeURIComponent(JSON.stringify(json??{}))))};
    }
    queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data:result}));
  }};
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({isMobile:true,hasTouch:true,locale:"ko-KR",serviceWorkers:"block",viewport:{width:360,height:800}});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      const file=url.pathname.slice(1)||"index.html";
      if(url.origin!==origin||!["index.html","app.js","app.css","favicon.svg"].includes(file))return route.abort();
      return route.fulfill({path:join(dir,file)});
    });
    await page.addInitScript(install,data);
    await page.goto(origin+"/");
    const section=page.locator(".indices114 + .futures148 + .commodities147");
    await section.waitFor();
    const rows=section.locator(".ticker114");
    const price=idx=>rows.nth(idx).locator("strong");
    assert.equal(await rows.count(),2);
    for(const [i,sym] of ["GC","CL"].entries()){
      const meta=data[sym].chart.result[0].meta;
      const expected=meta.regularMarketPrice.toLocaleString("en-US",{style:"currency",currency:"USD"});
      const pct=(meta.regularMarketPrice/meta.previousClose-1)*100;
      await price(i).filter({hasText:expected}).waitFor();
      assert.equal(await price(i).innerText(),expected);
      assert.equal(await rows.nth(i).locator("span").last().innerText(),(pct>0?"+":"")+pct.toFixed(2)+"%");
    }
    assert.equal(await page.locator(".holdings-panel").count(),0);
    for(const width of [320,360,393,768]){
      await page.setViewportSize({width,height:800});
      assert(await rows.evaluateAll(items=>items.every(row=>row.scrollWidth<=row.clientWidth+1&&
        [...row.children].every(node=>node.scrollWidth<=node.clientWidth+1))));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    }
    await page.setViewportSize({width:360,height:800});
    if(process.env.PREVIEW)await section.screenshot({path:process.env.PREVIEW});
    for(const [i,label] of ["금 선물","WTI 원유 선물"].entries()){
      await rows.nth(i).click();
      const chart=page.locator(".index114");
      await chart.locator(".candle-chart svg").waitFor();
      assert.equal(await chart.locator("h3").innerText(),label);
      assert.equal(await chart.getByRole("button",{name:label+" 차트 새로고침"}).count(),1);
      await chart.getByRole("button",{name:"1분",exact:true}).click();
      await chart.locator(".candle-chart svg").waitFor();
    }
    const refresh=page.getByRole("button",{name:"잔고 및 시세 새로고침"});
    await page.evaluate(()=>window.mode="fail");
    await refresh.click();
    await price(0).filter({hasText:"—"}).waitFor();
    assert.match(await price(1).innerText(),/^\$/);
    await page.evaluate(()=>window.mode="normal");
    await refresh.click();
    await price(0).filter({hasText:/^\$/}).waitFor();
    const traffic=await page.evaluate(()=>window.traffic);
    for(const sym of ["GC","CL"]){
      const calls=traffic.filter(m=>new URL(m.url).pathname==="/v8/finance/chart/"+sym+"=F");
      assert(calls.some(m=>m.url.endsWith("interval=1m&range=1d")));
      assert(calls.some(m=>m.url.endsWith("interval=1d&range=6mo")));
      assert(calls.some(m=>m.url.endsWith("interval=1m&range=5d")));
      for(const m of calls){
        const url=new URL(m.url);
        assert(["query1.finance.yahoo.com","query2.finance.yahoo.com"].includes(url.hostname));
        assert.equal(m.method,"GET");
        assert(!m.body&&Object.keys(m.headers).every(k=>/^(user-agent|accept)$/i.test(k)));
      }
    }
    assert(traffic.some(m=>m.url.includes("query2.finance.yahoo.com/v8/finance/chart/GC=F")));
    assert(!traffic.some(m=>m.url.includes("/trading/")));
    assert.deepEqual(errors,[]);
    console.log("PASS commodity rows, price and change, daily and minute charts, raw Android paths, independent failure and recovery",captured?"(replay)":"(mock)");
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
