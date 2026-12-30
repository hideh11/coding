// Deterministic offline tests. Pass the extracted app.js or, for a standalone
// check, the earnings file followed by the previous app.js supplying et145.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(process.argv[2],"utf8");
const support=process.argv[3]?.endsWith(".js")?readFileSync(process.argv[3],"utf8"):src;
const start=support.indexOf("const zone145=");
const end=support.indexOf("function closeTime145(",start);
assert(start>=0&&end>start);
const code=["earnJobs1512","earnEps1512","earnRecord1512","earnCalendar1512","earnNasdaq1512"].map(name=>{
  const i=src.indexOf("function "+name+"(");
  const j=src.indexOf("\n}",i);
  assert(i>=0&&j>i,name);
  return src.slice(i,j+2);
}).join("\n");
const jobs=new Function(support.slice(start,end)+code+"\nreturn earnJobs1512;")();
const day="2027-01-26";
const [feed,one]=jobs(day);
assert.equal(feed.id,"earnCal");
assert.equal(one.id,"earnDay");
assert.equal(feed.url,"https://earnings.beavern.com/ics/all.ics");
assert.equal(one.url,"https://api.nasdaq.com/api/calendar/earnings?date="+day);
for(const d of ["2027-02-29","2027-01-32",day+"&ticker=SPY",day+"\n",""])assert.throws(()=>jobs(d));
const report=(symbol,dt,eps,session="",extra="")=>[
  "BEGIN:VEVENT", "UID:demo-"+symbol,
  "SUMMARY:"+symbol+" Test\\, Co."+(session?" ("+session+")":"")+" earnings",
  "DTSTART;VALUE=DATE:"+dt,
  "DESCRIPTION:📊 Symbol: "+symbol+"\\n📅 Fiscal quarter: Dec/2026\\n💵 EPS fore",
  "\tcast: "+eps+"\\n⏰ Reporting: "+session+"\\n🌐 Link: https://invalid.example/",
  "STATUS:CONFIRMED",extra,"BEGIN:VALARM","DESCRIPTION:Reminder","END:VALARM","END:VEVENT"
].filter(Boolean).join("\r\n");
const cal=(...a)=>["BEGIN:VCALENDAR","VERSION:2.0",...a,"END:VCALENDAR"].join("\r\n");
const rows=feed.parse(cal(report("DEMO","20270126","($0.14)","Pre-market"),
  report("DEMO","20270126","$4.18"),report("DEMO","20270412","$0.00","After-hours"),
  report("CLASS.B","20270126","N/A"),report("BAD","20270231","$100"),report("NEG","20270815","-$7.45"),
  report("QUIT","20270310","$3","","STATUS:CANCELLED"),report("SIM","20270314","$2.00"),
  report("OTHER","20271107","$0.01"),report("AAA","20270204","$1").replace("Symbol: AAA","Symbol: BBB")));
assert.equal(rows.length,6);
const [winter,summer,cls,neg,spring,fall]=rows;
assert.deepEqual(winter.slice(0,3),["earn",day,""]);
assert.equal(winter[3],"DEMO Test, Co. · 실적 예상 · 장 전");
assert.equal(winter[4],"https://earnings.beavern.com/");
assert.equal(winter[5],Date.parse("2027-01-26T05:00Z"));
assert.equal(winter[6],Date.parse("2027-01-27T05:00Z")-1);
assert.equal(winter[7].actual,null);
assert.equal(winter[7].forecast,"−$0.14");
assert.equal(winter[7].period,"Dec/2026");
assert.equal(winter[7].estimated,true);
assert.equal(summer[5],Date.parse("2027-04-12T04:00Z"));
assert.equal(summer[7].forecast,"$0.00");
assert.equal(summer[7].session,"장 후");
assert.equal(cls[7].ticker,"CLASS.B");
assert.equal(cls[7].forecast,null);
assert.equal(neg[7].forecast,"−$7.45");
assert.equal(spring[6]-spring[5]+1,23*3600000);
assert.equal(fall[6]-fall[5]+1,25*3600000);
for(const body of ["<html>Wait</html>",cal(),cal("BEGIN:VEVENT"),cal(report("DEMO","20270121","$2")).slice(0,-23)])
  assert.throws(()=>feed.parse(body));
const daily=(...rows)=>JSON.stringify({status:{rCode:200},data:{rows}});
const entry={symbol:"DEMO",time:"time-after-hours",epsForecast:"($1,245.34)",lastYearEPS:"$0.01",name:"Test Co.",fiscalQuarterEnding:"Dec/2026"};
const exact=one.parse(daily(entry,{...entry,eps:0},entry,{...entry,date:"2027-01-27",symbol:"WRONG"},
  {symbol:"OTHER",epsForecast:"N/A",eps:"($2.00)",time:"time-not-supplied",lastYearEPS:"--"},
  {symbol:"BAD/",eps:12},{symbol:"SIM",epsForecast:"—",lastYearEPS:"($1.01)",time:"time-pre-market"}));
assert.equal(exact.length,3);
assert.equal(exact[0][7].actual,"$0");
assert.equal(exact[0][7].forecast,"−$1245.34");
assert.equal(exact[0][7].previous,"$0.01");
assert.equal(exact[0][7].previousLabel,"전년 동기 EPS");
assert.equal(exact[0][7].estimated,false);
assert.equal(exact[0][7].session,"장 후");
assert.equal(exact[1][7].actual,"−$2.00");
assert.equal(exact[1][7].forecast,null);
assert.equal(exact[1][7].previous,null);
assert.equal(exact[1][7].session,"");
assert.equal(exact[2][7].estimated,true);
assert.equal(exact[2][7].session,"장 전");
assert.equal(exact[2][7].previous,"−$1.01");
assert.deepEqual(one.parse(daily()),[]);
for(const bad of ['{}','<html>',daily(null),daily(entry).replace('200','503')])assert.throws(()=>one.parse(bad));
console.log("PASS earnings calendar, ET dates, folded lines, EPS, deduplication, statuses, missing values and URLs");
