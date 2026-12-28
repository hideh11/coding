// Offline tests against the shipped WebView bundle. No credentials or live calls.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src=readFileSync(process.argv[2],"utf8");
const stub={useState:v=>[v,()=>{}],useMemo:f=>f(),useEffect:()=>{}};
globalThis.window=globalThis;
globalThis.document={addEventListener(){},removeEventListener(){}};
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.location=new URL("https://onefolio.local/");
const prefix=src.split("yv();var Sv=")[0];
assert(prefix.length<src.length);
const api=Function("stub",prefix.replace(
 "function Chart141({bars,item,period,today,height,precision}){",
 "function Chart141({bars,item,period,today,height,precision}){ const A=stub;"
)+`yv();globalThis.charts141={periods141,zone141,local141,series141,Controls141,Chart141,loadBars141,ew,krBars141,foreignBars141,Jp,Gu,GL,KL,mock(fn){yL=fn}};})();return charts141`)(stub);
const {periods141,zone141,local141,series141,Controls141,Chart141,loadBars141,ew,krBars141,foreignBars141,Jp,Gu,GL,KL}=api;
const ko={kind:"stock-kr",exchange:"KRX",symbol:"005930",currency:"KRW"};
const us={kind:"stock-us",exchange:"NASD",symbol:"TEST",currency:"USD"};
const sp={kind:"index",symbol:"SPX",exchange:"US",currency:"USD"};
const dk={kind:"option-kr",symbol:"MOCK",exchange:"KRX"};
const opt={kind:"option-us",symbol:"MOCK C5000",exchange:"CME"};
const fut={kind:"future-us",symbol:"MOCK",exchange:"CME"};
const row=(time,v=1)=>({time,open:10+v,high:20+v,low:5+v,close:11+v,volume:v});
const buttons=x=>Array.isArray(x)?x.flatMap(buttons):x?.type==="button"?[x]:x?.props?buttons(x.props.children):[];
assert.equal((src.match(/o\.jsx\(Controls141,/g)||[]).length,2);
assert.equal((src.match(/o\.jsx\(Chart141,/g)||[]).length,2);
for(const [period] of periods141){
 let choice=null,flag=null;
 const view=Controls141({period,today:false,change:p=>choice=p,toggle:b=>flag=b});
 const list=buttons(view);
 assert.deepEqual(list.slice(0,7).map(b=>b.props.children),["1분","5분","30분","1시간","일","주","월"]);
 assert.equal(list.length,period.endsWith("m")?9:7);
 for(const [i,[key]] of periods141.entries()){
  assert(!list[i].props.disabled);
  assert.equal(list[i].props["aria-pressed"],period===key);
  list[i].props.onClick();
  assert.equal(choice,key);
 }
 if(list.length===9){
  assert.deepEqual(list.slice(7).map(b=>b.props.children),["오늘만","전체"]);
  list[7].props.onClick();assert.equal(flag,true);
  list[8].props.onClick();assert.equal(flag,false);
 }
}
assert.equal(local141(zone141(us),"2026-12-24T02:00:00+09:00"),"2026-12-23T12:00");
assert.equal(local141(zone141(sp),"2026-07-02T02:00:00+09:00"),"2026-07-01T13:00");
assert.equal(local141(zone141(ko),"2026-12-23T16:15:00Z"),"2026-12-24T01:15");
assert.equal(local141(zone141(fut),"2026-12-24T05:59:00Z"),"2026-12-23T23:59");
assert.equal(local141(zone141(us),"20261224"),"2026-12-24");
const savedNow=Date.now;
Date.now=()=>Date.parse("2026-12-24T01:00:00+09:00");
const bars=[row("2026-12-23T16:00:00Z"),row("2026-12-22T16:00:00Z")];
const chart=(period,today,item=us,data=bars)=>Chart141({item,period,bars:data,today,height:300,precision:2});
for(const period of ["1m","5m","30m","60m"]){
 assert.equal(chart(period,true).type,GL);
 assert.equal(chart(period,true).props.candles[0].time,"2026-12-23T11:00");
 assert.equal(chart(period,true,ko).props.candles[0].time,"2026-12-24T01:00");
 assert.equal(chart(period,true).props.candles.length,1);
 assert.equal(chart(period,false).props.candles.length,2);
 assert.equal(chart(period,true,us,bars.slice(1)).type,KL);
 assert.match(chart(period,true,us,bars.slice(1)).props.label,/오늘/);
}
for(const period of ["1D","1W","1M"])assert.equal(chart(period,true).props.candles.length,2);
Date.now=savedNow;
assert.equal(Gu("2026-12-24T11:29"),"12.24 11:29");
const minuteRows=[row("2026-12-23T09:34",2),row("2026-12-23T09:30",1),row("2026-12-23T09:30",1),row("2026-12-23T09:35",3),row("2026-12-23T10:00",4),row("2026-12-24T09:30",5),row("bad"),row("2026-12-25")];
const five=series141(minuteRows,us,"5m",true);
assert.equal(five.length,4);
assert.deepEqual(five[0],{time:"2026-12-23T09:30",open:11,high:22,low:6,close:13,volume:3});
assert.equal(series141(minuteRows,us,"30m",true).length,3);
assert.equal(series141(minuteRows,us,"60m",true).length,2);
assert.equal(series141(minuteRows,ko,"60m",true).length,3);
const daily=[row("20261231",1),row("20270101",2),row("20270104",4)];
assert.deepEqual(series141(daily,ko,"1w",true).map(r=>r.volume),[3,4]);
assert.deepEqual(series141(daily,ko,"1mo",true).map(r=>r.volume),[1,6]);
for(const interval of ["1m","5m","30m","60m","1d","1w","1mo"]){
 const data=await loadBars141(us,interval,{broker:"toss"},async(action,params)=>{
  assert.equal(action,"candles");assert.equal(params.count,200);
  assert.equal(params.interval,interval.endsWith("m")?"1m":"1d");
  return params.interval==="1m"?minuteRows:daily;
 });
 assert(data.length);
}
const krFeed=hour=>({stck_bsop_date:"20251223",stck_cntg_hour:hour,stck_oprc:"11",stck_hgpr:"12",stck_lwpr:"10",stck_prpr:"11.5",cntg_vol:"10"});
const ks=await ew(ko,{interval:"30m"},async(path,code,params)=>{
 assert(path.endsWith("/inquire-time-dailychartprice"));assert.equal(code,"FHKST03010230");assert.equal(params.FID_COND_MRKT_DIV_CODE,"J");
 return {output2:[krFeed("092900"),krFeed("090100"),krFeed("093000")]};
});
assert.deepEqual(ks.map(x=>x.volume),[20,10]);
const paged=[];
const kpages=await krBars141(ko,"60m",async(p,c,q)=>{
 paged.push(q);
 return {output2:paged.length===1?Array.from({length:120},(_,i)=>krFeed((9+Math.floor(i/60)).toString().padStart(2,"0")+String(i%60).padStart(2,"0")+"00")):[krFeed("090000"),krFeed("085900")]};
});
assert.equal(paged[1].FID_INPUT_DATE_1,"20251223");
assert.equal(paged[1].FID_INPUT_HOUR_1,"085900");
assert.deepEqual(kpages.map(x=>x.volume),[10,600,600]);
const kd=await krBars141(dk,"60m",async(path,code,params)=>{
 assert.equal(code,"FHKIF03020200");assert.equal(params.FID_COND_MRKT_DIV_CODE,"O");assert.equal(params.FID_HOUR_CLS_CODE,"60");
 return {output2:["090100","093400"].map(h=>({...krFeed(h),futs_oprc:10,futs_hgpr:12,futs_lwpr:8,futs_prpr:11}))};
});
assert.equal(kd.length,1);assert.equal(kd[0].volume,20);
for(const interval of ["1m","5m","30m","60m"]){
 const data=await ew(us,{interval},async(path,code,params)=>{
  assert.equal(code,"HHDFS76950200");assert.equal(params.NMIN,interval.slice(0,-1));
  return {output2:[{kymd:"20261224",khms:"010000",open:"12",high:"12.3",low:"11",last:"12.25",evol:20}]};
 });
 assert.equal(data[0].time,"2026-12-23T11:00");
}
for(const item of [opt,fut]){
 for(const interval of ["1m","5m","30m","60m","1w","1mo"]){
  const requests=[],minute=interval.endsWith("m");
  const data=await foreignBars141(item,interval,item===opt?.01:1,async(path,code,p)=>{
   requests.push([path,code,p]);
   assert.equal(p.QRY_GAP,minute?interval.slice(0,-1):"");
   assert.equal(p.QRY_TP,requests.length===1?"Q":"P");
   assert(code.startsWith(item===opt?"HHDFO":"HHDFC"));
   assert(path.endsWith(minute?(item===opt?"/inquire-time-optchartprice":"/inquire-time-futurechartprice"):interval==="1w"?"weekly-ccnl":"monthly-ccnl"));
   return {output1:{index_key:"same"},output2:[{data_date:requests.length===1?"20261224":"20261223",data_time:"104500",open_price:"1200",high_price:"1400",low_price:"1100",last_price:"1250",vol:"77"}]};
  });
  assert.equal(requests.length,2);assert.equal(data.length,2);
  assert.equal(data[0].close,item===opt?12.5:1250);
 }
}
for(const [period,source] of [["1m","1m"],["5m","5m"],["30m","15m"],["60m","60m"],["1D","1d"],["1W","1wk"],["1M","1mo"]]){
 api.mock(async(item,interval)=>{
  assert.equal(interval,source);assert.equal(item.symbol,"SPX");
  return {timestamp:[Date.parse("2026-12-24T14:30Z")/1000,Date.parse("2026-12-24T14:45Z")/1000],indicators:{quote:[{open:[12,12],high:[14,14],low:[10,10],close:[13,12]}]}};
 });
 const data=await Jp(sp,period);
 assert.equal(data.length,period==="30m"?1:2);
}
console.log("PASS seven periods, local trading dates and DST, Today/All, OHLCV grouping, index feeds, KIS stock/future/option paging, Toss conversion");
