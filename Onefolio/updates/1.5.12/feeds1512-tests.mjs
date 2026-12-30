// Offline integration check for the calendar transport and cross-feed joins.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const source=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.location=new URL("https://onefolio.invalid/");
globalThis.fetch=async()=>assert.fail("unexpected request");
Date.now=()=>Date.parse("2026-12-30T16:01:00Z");
new Function(source.split("yv();var Sv=")[0]+
 'yv();globalThis.tests={fetchCalendar1512,events1512,et145,jobs1512,publicRead145,calendarParse1512};})();')();
const {fetchCalendar1512:load,events1512:merge,et145:et,jobs1512,publicRead145:allow,calendarParse1512:decode}=tests;
const day="2026-12-30",all=jobs1512(day,day);
assert.equal(all.length,13);
for(const {url} of all){
 assert(allow(url));
 for(const illegal of [url+"?data=1",url+"&extra=1",url+"#extra",url.replace("https://","http://"),url.replace("://","://x@")]){
   assert(!allow(illegal),illegal);
 }
}
const cal=all.find(a=>a.id==="earnCal");
const feed=["BEGIN:VCALENDAR","VERSION:2.0","BEGIN:VEVENT","DTSTART;VALUE=DATE:20261230","SUMMARY:CASE Sample earnings","DESCRIPTION:EPS forecast: $0.00","END:VEVENT","END:VCALENDAR"].join("\r\n");
assert.equal(decode(cal,{url:cal.url,text:feed,at:Date.now()-cal.life}),null);
assert.equal(decode(cal,{url:cal.url,text:feed,at:Date.now()+1}),null);
const statuses=[503,200,403];
let count=0;
window.OnefolioAndroid={request(id,s){
 const req=JSON.parse(s);
 assert.equal(req.url,cal.url);assert.equal(req.method,"GET");assert.deepEqual(req.headers,{});
 assert(!("body" in req));count++;
 const status=statuses.shift();
 queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data:{status,headers:{},bodyBase64:Buffer.from(status===200?feed:"").toString("base64")}}));
}};
const [a,b]=await Promise.all([load(cal),load(cal)]);
assert.equal(a.data[0][7].forecast,"$0.00");assert.equal(a,b);assert.equal(count,2);
await assert.rejects(load(cal),/403/);assert.equal(count,3);
const stamp=et(day,"08:30");
const row=(code,title,extra)=>["economic",day,"08:30",title,"https://www.bls.gov/schedule/",stamp,stamp,{code,...extra}];
const data={bls:[row("CPI","CPI",{})],
 forex:[row("CPI","CPI",{source:"Forex Factory",unit:"전월비",forecast:"0.1%",previous:"0.3%"})],
 marketlight:[row("CPI","CPI",{source:"Marketlight",unit:"전월비",actual:"0%",previous:"0.2%"}),
 row("CPI_YOY","CPI",{source:"Marketlight",unit:"전년비",actual:"3.1%"})],
 earnCal:a.data,earnDay:[["earn",day,"","CASE Sample","https://www.nasdaq.com/",stamp,stamp,
 {ticker:"CASE",unit:"EPS",actual:"−$0.05",source:"Nasdaq",forecast:null,previous:"$0.07"}]]};
const merged=merge(data,Date.now()).filter(r=>r[1]===day);
const macro=merged.filter(r=>r[7].code==="CPI");
assert.equal(macro.length,1);
const d=macro[0][7];
assert.deepEqual([d.actual,d.previous,d.forecast,d.forecastVia,d.previousVia],["0%","0.2%","0.1%","Forex Factory","Marketlight"]);
assert.equal(merged.find(r=>r[7]?.code==="CPI_YOY")[7].actual,"3.1%");
const profits=merged.filter(r=>r[7]?.ticker==="CASE");
assert.equal(profits.length,1);
const e=profits[0][7];
assert.deepEqual([e.actual,e.forecast,e.previous,e.forecastVia],["−$0.05","$0.00","$0.07","OhEarningsCal"]);
assert.equal(data.bls[0][7].actual,undefined);
console.log("PASS calendar URL allowlist, cache expiry, deduplication, retry, mixed units, provenance, earnings and missing fields");
