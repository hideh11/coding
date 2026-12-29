// Public, read-only data. The same fixed list is installed in NetworkPolicy.
const publicURLs145=__SOURCES145__;
const rssURL145=/^https:\/\/news\.google\.com\/rss\/search\?q=(?=[a-zA-Z0-9._~%\-]{1,1200}&)(?:[a-zA-Z0-9._~\-]|%[0-9A-Fa-f]{2})+&(?:hl=ko&gl=KR&ceid=KR:ko|hl=en-US&gl=US&ceid=US:en)$/;
const usSchedule145="https://home.treasury.gov/system/files/221/Tentative-Auction-Schedule.pdf";
const usResults145="https://www.treasurydirect.gov/auctions/auction-results/";
const usFuture145="https://www.treasurydirect.gov/auctions/upcoming/";
const energyLinks145={oil:"https://www.eia.gov/petroleum/supply/weekly/",gas:"https://ir.eia.gov/ngs/ngs.html"};
const defaultTopics145=["국채 경매","원유재고","천연가스 재고","미국 고용","미국 CPI","기업 실적","OPEC+","지정학 리스크"];
const publicCache145=new Map();
const prepared145=new Map();
function publicRead145(url){
 return Object.values(publicURLs145).includes(url)||rssURL145.test(url)
}
async function publicText145(url,force=false){
 if(!publicRead145(url))throw Error("지원하지 않는 자료");
 const now=Date.now(),old=publicCache145.get(url);
 if(!force&&old&&now-old.at>=0&&now-old.at<300000)return old.data;
 if(prepared145.has(url))return prepared145.get(url);
 const read=(async()=>{
   const r=await fetch(url,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(11500)});
   if(!r.ok)throw Error("공개 자료 조회 실패");
   const text=await r.text();
   if(!text||text.length>1500000)throw Error("응답 길이 오류");
   if(publicCache145.size>=12)publicCache145.delete(publicCache145.keys().next().value);
   publicCache145.set(url,{at:Date.now(),data:text});
   return text;
 })();
 prepared145.set(url,read);
 try{return await read}finally{prepared145.delete(url)}
}
function day145(date){
 return typeof date==="string"&&/^20\d\d-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date
}
// Auctions and EIA publish in Eastern time. Read the New York offset on
// each release day, including the spring and autumn DST transitions.
const zone145=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hourCycle:"h23",hour:"2-digit",minute:"2-digit"});
function et145(date,time){
 const x=Date.parse(date+"T"+time+":00Z");
 const parts=zone145.formatToParts(new Date(x+5*3600000));
 const hm=+parts.find(p=>p.type==="hour").value*60+(+parts.find(p=>p.type==="minute").value);
 const wanted=+time.slice(0,2)*60+(+time.slice(3));
 return x+5*3600000-((hm-wanted+1440)%1440)*60000;
}
function closeTime145(value){
 const match=/^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(String(value??"").trim());
 if(!match)return "";
 return String(Number(match[1])%12+(/pm/i.test(match[3])?12:0)).padStart(2,"0")+":"+match[2]
}
function num145(n){
 if(!["string","number"].includes(typeof n)||!/^[-+]?\d+(\.\d+)?$/.test(String(n).trim())||!Number.isFinite(+n))return null;
 return +n
}
function parseTreasury145(raw,recent=false){
 if(!Array.isArray(raw))return [];
 const rows=[];
 for(const a of raw.slice(0,400)){
   const date=String(a?.competitiveAuctionCloseDate||"").slice(0,10);
   if(!day145(date))continue;
   const type=a.inflationProtected==="Yes"?"TIPS":a.floatingRate==="Yes"?"FRN":a.securityType;
   if(!["Bill","Note","Bond","TIPS","FRN"].includes(type))continue;
   const termText=String(type==="Bill"?a.securityTerm:(a.originalSecurityTerm||a.securityTerm)).trim();
   const match=(type==="Bill"?/^(\d{1,2})-Week$/i:/^(\d{1,2})-Year$/i).exec(termText);
   if(!match||+match[1]===0)continue;
   const term=+match[1],time=closeTime145(a.competitiveAuctionCloseTime);
   const pdf=String((recent?a.treasuryAuctionResultsPressReleaseFileName:a.treasuryOfferingAnnouncementPressReleaseFileName)||"");
   const suffix=new RegExp("^"+(recent?"R":"A")+"_(20[0-9]{2})[0-9]{4}_[0-9]+[.]pdf$").exec(pdf);
   const href=suffix?"https://www.treasurydirect.gov/instit/annceresult/press/preanre/"+suffix[1]+"/"+pdf:(recent?usResults145:usFuture145);
   const rate=recent?num145(type==="Bill"?a.highRate:type==="FRN"?a.highDiscountMargin:a.highYield):null;
   const cover=recent?num145(a.bidToCoverRatio):null;
   const amount=num145(a.offeringAmount);
   rows.push({date,type,term,time,href,recent,amount:amount>0?amount:null,reopen:a.reopening==="Yes",rate,cover:cover>0?cover:null})
 }
 return rows
}
function termName145(d){
 return d.term+(d.type==="Bill"?"주물":d.type==="FRN"?"년물 변동금리":d.type==="TIPS"?"년물 물가연동":"년물")
}
function rateLabel145(d){
 return d.type==="Bill"?"낙찰 할인율":d.type==="FRN"?"할인마진":d.type==="TIPS"?"실질 낙찰수익률":"낙찰수익률"
}
function auctionText145(d){
 return [d.rate!=null&&rateLabel145(d)+" "+d.rate.toFixed(3)+"%",d.cover!=null&&"응찰률 "+d.cover.toFixed(2)+"배"].filter(Boolean).join(" · ")
}
const treasurySeed145=__TREASURY145__;
const initial145=[
 {date:"2026-12-29",type:"Bill",term:6,reopen:true,time:"11:30",amount:90000000000,href:"https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/A_20261223_1.pdf"},
 {date:"2026-12-29",type:"Note",term:7,reopen:false,time:"13:00",amount:44000000000,href:"https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/A_20261223_6.pdf"}
];
const shifts145={
 oil:{"2027-01-20":"2027-01-21","2027-02-17":"2027-02-18","2027-06-02":"2027-06-03","2027-07-07":"2027-07-08","2027-09-08":"2027-09-09","2027-10-13":"2027-10-14"},
 gas:{"2026-12-24":"2026-12-23","2027-11-11":"2027-11-10","2027-11-25":"2027-11-24"}
};
function marketEvents145(upcoming=[],recent=[]){
 const rows=calendarData138().slice(),debt=new Map();
 for(const d of [...treasurySeed145.map(([date,type,term,reopen])=>({date,type,term,reopen,time:"",href:usSchedule145})),...initial145,...upcoming,...recent]){
   const id=d.date+"_"+d.type+"_"+d.term,old=debt.get(id);
   const time=d.time||old?.time||"";
   debt.set(id,{...d,time,amount:d.amount??old?.amount,href:!d.time&&old?.time&&!d.recent?old.href:d.href})
 }
 for(const d of debt.values()){
   const start=et145(d.date,d.time||"00:00");
   const end=d.time?start:et145(d.date,"23:59")+59999;
   const title=["미국 "+termName145(d)+" 국채 경매",d.reopen&&"재발행",
     d.amount&&(d.amount/1e8).toLocaleString("ko-KR",{maximumFractionDigits:2})+"억 달러",
     d.recent?auctionText145(d)||"경매 결과":d.time?"경쟁입찰 마감":"잠정"].filter(Boolean).join(" · ");
   rows.push(["treasury",d.date,d.time,title,d.href,start,end,d]);
 }
 for(let stamp=Date.parse("2026-12-23");stamp<=Date.parse("2027-12-31");stamp+=86400000){
   const dt=new Date(stamp),weekday=dt.getUTCDay();
   if(weekday!==3&&weekday!==4)continue;
   const type=weekday===3?"oil":"gas",base=dt.toISOString().slice(0,10),shift=shifts145[type][base];
   const date=shift||base,time=shift?"12:00":"10:30",start=et145(date,time);
   const title="미국 "+(type==="oil"?"원유재고":"천연가스 재고")+" · EIA 주간 발표"+(shift?" · 휴일 변경":"");
   rows.push(["energy",date,time,title,energyLinks145[type],start,start,{type}])
 }
 return rows.sort((a,b)=>a[5]-b[5])
}
function topic145(text){
 const x=text.replace(/\s+/g,"").toLowerCase();
 if(/^(미국|미)?(국채(경매|입찰)|treasuryauction)$/.test(x))return ["국채 입찰 OR 국채 경매","US Treasury auction",/(?:국채|국고채).{0,16}(?:입찰|경매)|treasur.{0,28}auction|bid.to.cover/i];
 if(/^(미국|미|eia)?(원유재고|원유재고량)$/.test(x))return ["미국 원유 재고","EIA crude oil inventories",/원유\s*재고|석유\s*재고|(?:oil|crude).{0,30}(?:stockpile|inventor|stocks)|EIA.*crude/i];
 if(/^(미국|미|eia)?천연가스재고$/.test(x))return ["천연가스 재고","EIA natural gas storage",/천연가스\s*재고|natural gas.{0,25}(?:storage|inventor|stocks)/i];
 const topics={
  "미국증시":["미국 증시","US stocks",/뉴욕증시|미국\s*증시|wall street|us stocks/i],
  "트럼프":["트럼프 증시","Trump markets",/트럼프|Trump/i],
  "나스닥":["나스닥","Nasdaq stocks",/나스닥|nasdaq/i],
  "기업실적":["기업 실적","earnings results",/실적|earnings/i],
  "미국고용":["미국 고용","US jobs payrolls",/고용|비농업|payrolls|jobless/i],
  "미국cpi":["미국 CPI","US CPI inflation",/소비자물가|\bCPI\b/i],
  "유가":["국제 유가","crude oil prices",/유가|WTI|crude|brent/i],
  "급등":["미국 주식 급등","stocks surge",/급등|surge|soar/i],
  "급락":["미국 주식 급락","stocks plunge",/급락|plunge|sell.off/i],
  "지정학리스크":["지정학 증시","geopolitical risks markets",/지정학|geopolitic/i],
  "opec+":["OPEC 증산 OR 감산","OPEC+ oil production",/OPEC|석유수출국/i],
  "fomc":["FOMC","Federal Reserve FOMC",/FOMC|연준|federal reserve/i]
 };
 return Object.hasOwn(topics,x)?topics[x]:null;
}
function localMatch145(value,query){
 if(!query.trim())return true;
 const special=topic145(query);
 return !!special?.[2].test(value)||query.toLowerCase().trim().split(/\s+/).every(word=>value.toLowerCase().includes(word))||
  value.replace(/\s+/g,"").toLowerCase().includes(query.toLowerCase().replace(/\s+/g,""))
}
function rssSearch145(query,language,days){
 const raw=query.trim().normalize("NFC").replace(/[\uD800-\uDFFF]/gu,"");
 const ticker=/^[a-zA-Z]{1,6}([.-][A-Za-z])?$/.test(raw);
 const q=raw?topic145(raw)?.[language==="ko"?0:1]||(ticker?raw.toUpperCase()+(language==="en"?" stock":""):raw):language==="ko"?"미국 증시":"US stocks";
 const term=encodeURIComponent(q+" when:"+([1,7,30].includes(days)?days:7)+"d").replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
 return "https://news.google.com/rss/search?q="+term+(language==="ko"?"&hl=ko&gl=KR&ceid=KR:ko":"&hl=en-US&gl=US&ceid=US:en")
}
function parseRss145(text,lang,now,days){
 if(typeof text!=="string"||text.length>1500000||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("뉴스 형식 오류");
 const dom=new DOMParser().parseFromString(text,"application/xml");
 if(dom.documentElement.nodeName!=="rss"||dom.querySelector("parsererror")||!dom.querySelector("rss > channel"))throw Error("뉴스 형식 오류");
 const out=[];
 for(const item of [...dom.querySelectorAll("channel > item")].slice(0,150)){
  const field=tag=>(item.querySelector(tag)?.textContent||"").replace(/\s+/g," ").trim();
  const source=field("source").slice(0,82)||"Google 뉴스",link=field("link"),at=Date.parse(field("pubDate"));
  let title=field("title");
  if(title.endsWith(" - "+source))title=title.slice(0,-source.length-3).trim();
  if(!title||!Number.isFinite(at)||at>now+300000||at<now-days*86400000)continue;
  if(!/^https:\/\/news\.google\.com\/(?:rss\/)?(?:articles|read)\/[A-Za-z0-9_-]+(?:\?[a-zA-Z0-9._~=&%+\-]*)?$/.test(link)||link.length>4096)continue;
  out.push({title:title.slice(0,320),source,link,lang,at,stamp:kst138(at).slice(5,16).replace("T"," ").replace("-",".")})
 }
 return out
}
function mergeNews145(rows){
 const seen=new Set(),out=[];
 for(const n of rows.slice().sort((a,b)=>(b.at||0)-(a.at||0))){
  const title=n.title.normalize("NFKC").toLowerCase().replace(/[^a-z0-9가-힣]+/g,"")||n.title;
  const url=n.link?.split("?")[0];
  if(seen.has(title)||url&&seen.has(url))continue;
  seen.add(title);if(url)seen.add(url);out.push(n)
 }
 return out
}
