// US agency calendars. Only the five pinned resources below are fetched.
// Keep dates in the reporting venue's zone until the presentation layer.
function officialJobs1512(day){
 const year=Number(day.slice(0,4));
 const urls={
   bls:"https://www.bls.gov/schedule/news_release/bls.ics",
   bea:"https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics",
   fed:"https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
   eiaOil:"https://www.eia.gov/petroleum/supply/weekly/schedule.php",
   eiaGas:"https://ir.eia.gov/ngs/schedule.html"
 };
 const pad=n=>String(n).padStart(2,"0");
 const weekday=86400000;
 // Keep December in January, including the prior month's releases at rollover.
 const from=day.slice(5,7)==="01"?year-1+"-12-01":year+"-01-01";
 const firstYear=+from.slice(0,4);
 const months="jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
 const month=x=>months.indexOf(x.trim().toLowerCase().slice(0,3))+1;
 const makeDate=(y,m,d)=>{
   const date=y+"-"+pad(+m)+"-"+pad(+d);
   const t=Date.parse(date+"T00:00:00Z");
   return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===date?date:"";
 };
 const plain=x=>x.replace(/<[^>]*>/g," ").replace(/&(?:nbsp|#160);/ig," ")
   .replace(/&(?:ndash|mdash|#8211|#8212);/ig,"-").replace(/\s+/g," ").trim();
 function checked(text,parse){
   if(typeof text!=="string"||text.length>1500000||!text.trim())throw Error("공식 일정 응답 오류");
   const items=new Map();
   const add=(kind,code,date,time,title,href,extra={})=>{
     if(!date||date<from||+date.slice(0,4)>year+2||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return;
     const ms=et145(date,time);
     if(!Number.isFinite(ms))return;
     items.set(code+"|"+date,[kind,date,time,title,href,ms,ms,{code,...extra}]);
   };
   parse(text,add);
   if(!items.size)throw Error("공식 일정을 확인하지 못했습니다.");
   return [...items.values()].sort((a,b)=>a[5]-b[5]);
 }
 const blsNames=new Map([
   ["consumer price index",["CPI","소비자물가지수 (CPI)"]],
   ["producer price index",["PPI","생산자물가지수 (PPI)"]],
   ["employment situation",["NFP","비농업 고용 (NFP)·실업률"]],
   ["job openings and labor turnover survey",["JOLTS","구인·이직 보고서 (JOLTS)"]]
 ]);
 function beaTitle(title){
   if(/^Personal Income and Outlays\b/i.test(title)){
     const p=title.match(/,\s*([a-z]+)\s+(20\d\d)\b/i);
     return ["PCE","개인소비지출 물가지수 (PCE)"+(p&&month(p[1])?" · "+p[2].slice(2)+"년 "+month(p[1])+"월":"")];
   }
   if(!/^(?:GDP|Gross Domestic Product)(?:\s*[,(:]|\s+for\b)/i.test(title))return null;
   const stage=/\bAdvance Estimate/i.test(title)?"속보치":/\bSecond Estimate/i.test(title)?"잠정치":
     /\bThird Estimate/i.test(title)?"확정치":/\bUpdated Estimate/i.test(title)?"수정치":"발표";
   const q=title.match(/\b([1-4])(?:st|nd|rd|th)\s+Quarter(?:\s+and\s+Year)?\s+(20\d\d)/i);
   return ["GDP","GDP "+stage+(q?" · "+q[2].slice(2)+"년 "+q[1]+"분기":"")];
 }
 function calendar(text,add,id){
   // RFC 5545 unfolding must precede field parsing (long GDP names are folded).
   const raw=text.replace(/\r\n?/g,"\n").replace(/\n[ \t]/g,"").trim();
   if(!/^BEGIN:VCALENDAR\n/i.test(raw)||!/\nEND:VCALENDAR$/i.test(raw)||/^METHOD:CANCEL\s*$/im.test(raw))return;
   const eastern=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hourCycle:"h23",
      year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
   const seen=new Map();
   for(const part of raw.split(/^BEGIN:VEVENT[ \t]*\n/im).slice(1)){
     if(!/^END:VEVENT[ \t]*$/im.test(part))throw Error("불완전한 일정");
     const body=part.split(/^END:VEVENT/im,1)[0];
     const uid=body.match(/^UID:([^\n]+)/im)?.[1]||body;
     const seq=Number(body.match(/^SEQUENCE:(\d+)/im)?.[1]||0);
     if(!seen.has(uid)||seen.get(uid).seq<=seq)seen.set(uid,{body,seq});
   }
   for(const {body} of seen.values()){
     if(/^STATUS:CANCELLED[ \t]*$/im.test(body))continue;
     const name=body.match(/^SUMMARY(?:;[^:\n]*)?:(.*)$/im)?.[1]?.replace(/\\([,;])/g,"$1").trim()||"";
     const identified=id==="bls"?blsNames.get(name.toLowerCase()):beaTitle(name);
     if(!identified)continue;
     const m=body.match(/^DTSTART((?:;[^:\n]*)?):(20\d\d)(\d\d)(\d\d)T(\d\d)(\d\d)(?:[0-5]\d)?(Z?)[ \t]*$/im);
     if(!m||+m[5]>23||+m[6]>59)continue;
     let date=makeDate(m[2],m[3],m[4]),time=m[5]+":"+m[6];
     if(!date)continue;
     if(m[7]||/TZID="?(?:Etc\/)?UTC"?($|;)/i.test(m[1])){
       const stamp=new Date(date+"T"+time+":00Z"),p={};
       for(const f of eastern.formatToParts(stamp))p[f.type]=f.value;
       date=p.year+"-"+p.month+"-"+p.day;
       time=p.hour+":"+p.minute;
     }else if(/TZID=/i.test(m[1])&&!/TZID="?(?:US[-/]Eastern|America\/New_York|Eastern Standard Time)"?(;|$)/i.test(m[1]))continue;
     const y=+date.slice(0,4);
     const href=id==="bls"?"https://www.bls.gov/schedule/"+y+"/home.htm":
       "https://www.bea.gov/news/schedule"+(y>year?"/next-year":y<year?"/full-"+y:"/full");
     add("economic",identified[0],date,time,identified[1],href);
   }
 }
 function fed(text,add){
   const html=text.replace(/<!--[\s\S]*?-->/g,"");
   const headings=[...html.matchAll(/>\s*(20\d\d)\s+FOMC Meetings\s*</ig)];
   const emit=date=>{
     if(date)add("fed","FOMC",date,"14:00","FOMC 기준금리 결정"+(date>=day?" (잠정)":""),
       urls.fed,{usualTime:true});
   };
   headings.forEach((head,i)=>{
     const y=+head[1];
     if(y<firstYear||y>year+2)return;
     const section=html.slice(head.index,headings[i+1]?.index);
     const meetings=section.split(/<div\b[^>]*\bfomc-meeting__month\b[^>]*>/i).slice(1);
     for(const part of meetings){
       const name=plain(part.split(/<\/div>/i,1)[0]).split(/\s*[/–-]\s*/).pop();
       const dates=plain(part.match(/<div\b[^>]*\bfomc-meeting__date\b[^>]*>([\s\S]*?)<\/div>/i)?.[1]||"");
       const range=dates.match(/^\d{1,2}\s*[-–—]\s*(\d{1,2})\s*\*?\s*$/);
       // The Board also lists notation votes and strategy-only sessions.
       if(!range||/strategy meeting|notation vote|cancelled|canceled/i.test(plain(part).split("Note:")[0]))continue;
       const date=makeDate(y,month(name),range[1]);
       if(!date)continue;
       emit(date);
       const r=plain(part).match(/\(Released\s+([a-z]+)\s+(\d{1,2}),\s*(20\d\d)\)/i);
       if(r){
         const released=makeDate(r[3],month(r[1]),r[2]);
         if(released>date&&released<=day)add("fed","MINUTES",released,"14:00",
           "FOMC "+month(name)+"월 의사록 공개",urls.fed,{usualTime:true});
       }
     }
   });
   const note=plain(html).match(/two-day meeting is scheduled for ([a-z]+)\s+\d{1,2}\s*[-–—]\s*(\d{1,2}),\s*(20\d\d)/i);
   if(note&&!headings.some(h=>h[1]===note[3]))emit(makeDate(note[3],month(note[1]),note[2]));
 }
 function energy(text,add,id){
   const oil=id==="eiaOil",dow=oil?3:4;
   const html=text.replace(/<!--[\s\S]*?-->/g,"");
   const rule=plain(html).match(/standard release time and day of the week will be at (\d{1,2}:\d\d\s*[ap]\.?m\.?) eastern time on (Wednesday|Thursday)s?\b/i);
   if(!rule||rule[2].toLowerCase()!==(oil?"wednesday":"thursday"))return;
   function clock(s){
     const m=s.match(/(\d{1,2}):([0-5]\d)\s*([ap])\.?m\.?/i);
     return m&&+m[1]>=1&&+m[1]<=12?pad(+m[1]%12+(m[3].toLowerCase()==="p"?12:0))+":"+m[2]:"";
   }
   const standard=clock(rule[1]);
   if(!standard)return;
   const shifts=new Map(),years=new Set();
   for(const part of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/ig)){
     const row=plain(part[1]);
     const dates=[...row.matchAll(/([a-z]+)\s+(\d{1,2}),\s*(20\d\d)/ig)];
     const m=dates[oil?1:0];
     if(!m||+m[3]<firstYear-1||+m[3]>year+1)continue;
     const date=makeDate(m[3],month(m[1]),m[2]),time=clock(row);
     if(!date||!time)throw Error("재고 예외 일정 형식 오류");
     const t=Date.parse(date),delta=(new Date(t).getUTCDay()-dow+10)%7-3;
     const base=new Date(t-delta*weekday).toISOString().slice(0,10);
     shifts.set(base,{date,time});
     years.add(+base.slice(0,4));
   }
   if(!years.size)return;
   // Avoid projecting a full year when the agency shows only the next January.
   const maxYear=Math.max(...years);
   const last=[...shifts.keys()].sort().at(-1);
   const through=+(last.slice(5,7))<6?last:maxYear+"-12-31";
   for(let t=Date.parse(from)-3*weekday;t<=Date.parse(through);t+=weekday){
     const d=new Date(t);
     if(d.getUTCDay()!==dow)continue;
     const key=d.toISOString().slice(0,10),a=shifts.get(key);
     add("energy",oil?"OIL":"GAS",a?.date||key,a?.time||standard,
       "미국 "+(oil?"원유재고":"천연가스 재고")+" · EIA 주간 발표"+(a?" · 휴일 변경":""),
       urls[id],{type:oil?"oil":"gas",weekly:true,shifted:!!a});
   }
 }
 return Object.entries(urls).map(([id,url])=>({id,url,parse:text=>checked(text,
   (raw,add)=>id==="fed"?fed(raw,add):id==="bls"||id==="bea"?calendar(raw,add,id):energy(raw,add,id))}));
}
