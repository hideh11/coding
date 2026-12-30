// Nasdaq publishes session labels rather than a release timestamp. Preserve
// exchange dates, including DST, without inventing an ET or KST announcement time.
function earnJobs1512(day){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||
     new Date(day).toISOString().slice(0,10)!==day)throw Error("실적 조회일 오류");
  return [
    {id:"earnCal",url:"https://earnings.beavern.com/ics/all.ics",parse:earnCalendar1512},
    {id:"earnDay",url:"https://api.nasdaq.com/api/calendar/earnings?date="+day,parse:text=>earnNasdaq1512(text,day)}
  ];
}
function earnEps1512(raw){
  if(typeof raw!=="number"&&typeof raw!=="string")return null;
  const text=String(raw).trim().replace(/\u2212/g,"-");
  if(!text||text.length>32)return null;
  const bracket=text.startsWith("(")&&text.endsWith(")");
  const match=(bracket?text.slice(1,-1):text).match(/^([-+]?)\$?([-+]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,8})?$/);
  if(!match||(match[1]&&match[2])||(bracket&&(match[1]||match[2])))return null;
  const amount=match[3].replace(/,/g,"")+(match[4]||"");
  if(!Number.isFinite(+amount)||+amount>100000000)return null;
  const minus=bracket||(match[1]||match[2])==="-";
  return (minus&&+amount!==0?"−":"")+"$"+amount;
}
function earnRecord1512(cache,source,date,symbol,name,when,period,projected,reported,yearAgo){
  const ticker=String(symbol??"").trim().toUpperCase();
  if(!/^[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z0-9]{1,3})?$/.test(ticker)||
     !/^20\d\d-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
     new Date(date).toISOString().slice(0,10)!==date)return;
  const key=date+"|"+ticker;
  const old=cache.get(key);
  const company=String(name??"").replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g," ")
    .replace(/\s+/g," ").trim().slice(0,110);
  const session=/^(?:time-)?pre-market$/i.test(when)?"장 전":
    /^(?:time-)?after-hours$/i.test(when)?"장 후":"";
  const quarter=/^[a-z]{3}\/20\d{2}$/i.test(period)?period:"";
  const actual=earnEps1512(reported),forecast=earnEps1512(projected),previous=earnEps1512(yearAgo);
  // Never replace a published result with a duplicate estimate.
  if(old&&(old[7].actual!==null||(!actual&&old[7].forecast!==null)))return;
  const details={ticker,source,actual,forecast,previous,previousLabel:"전년 동기 EPS",
    period:quarter,session,unit:"EPS",estimated:actual===null};
  const title=[ticker+(company&&company!==ticker?" "+company:""),actual===null?"실적 예상":"실적 발표",session].filter(Boolean).join(" · ");
  const link=source==="Nasdaq"?"https://www.nasdaq.com/market-activity/stocks/"+ticker.toLowerCase()+"/earnings":"https://earnings.beavern.com/";
  cache.set(key,["earn",date,"",title,link,et145(date,"00:00"),et145(date,"23:59")+59999,details]);
}
function earnCalendar1512(text){
  const body=String(text??"").trim().replace(/\r\n?/g,"\n").replace(/\n[ \t]/g,"");
  if(!body.startsWith("BEGIN:VCALENDAR\n")||!body.endsWith("\nEND:VCALENDAR"))throw Error("실적 캘린더 형식 오류");
  const cache=new Map();
  for(const chunk of body.split("\nBEGIN:VEVENT\n").slice(1)){
    const end=chunk.indexOf("\nEND:VEVENT");
    if(end<0)throw Error("실적 캘린더가 일부만 도착했습니다.");
    const head=chunk.slice(0,end).split("\nBEGIN:VALARM")[0];
    if(/^STATUS:CANCELLED\s*$/mi.test(head))continue;
    const date=head.match(/^DTSTART;VALUE=DATE:(20\d{2})(\d{2})(\d{2})$/m);
    const summary=head.match(/^SUMMARY:([A-Za-z0-9.-]+)\s+([^\n]+?)\s+earnings$/mi);
    if(!date||!summary)continue;
    const title=summary[2].replace(/\\([,;\\])/g,"$1");
    const name=title.replace(/\s*\((?:Pre-market|After-hours)\)$/i,"").trim();
    const desc=(head.match(/^DESCRIPTION:(.*)$/m)?.[1]||"").replace(/\\[nN]/g,"\n");
    const field=label=>desc.split("\n").find(line=>line.includes(label))?.split(label)[1]?.trim();
    const symbol=field("Symbol:");
    if(symbol&&symbol!==summary[1])continue;
    const when=field("Reporting:")||title.match(/\((Pre-market|After-hours)\)$/i)?.[1];
    // Calendar STATUS:CONFIRMED concerns the VEVENT, not company confirmation.
    earnRecord1512(cache,"OhEarningsCal",date.slice(1).join("-"),summary[1],name,
      when,field("Fiscal quarter:"),field("EPS forecast:"));
  }
  if(!cache.size)throw Error("실적 일정을 읽을 수 없습니다.");
  return Array.from(cache.values());
}
function earnNasdaq1512(text,day){
  const payload=JSON.parse(text);
  if(payload?.status?.rCode!=null&&Number(payload.status.rCode)!==200)throw Error("Nasdaq 실적 조회 실패");
  const rows=payload?.data?.rows;
  if(!Array.isArray(rows))throw Error("Nasdaq 실적 자료가 없습니다.");
  const cache=new Map();
  for(const item of rows){
    if(!item||typeof item!=="object")continue;
    if(typeof item.date==="string"&&/^20\d\d-\d\d-\d\d$/.test(item.date)&&item.date!==day)continue;
    earnRecord1512(cache,"Nasdaq",day,item.symbol,item.name,item.time,item.fiscalQuarterEnding,
      item.epsForecast,item.eps,item.lastYearEPS);
  }
  if(rows.length&&!cache.size)throw Error("Nasdaq 실적 목록 형식 오류");
  return Array.from(cache.values());
}
