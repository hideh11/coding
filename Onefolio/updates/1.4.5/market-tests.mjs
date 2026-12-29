import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(process.argv[2],"utf8");
const css=readFileSync(process.argv[3],"utf8");
const disk=new Map, calls=[];
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.localStorage={getItem:k=>disk.get(k),setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)};
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.document={addEventListener(){},removeEventListener(){}};
const headlines=[{title:"미국 GDP 발표",source:"Sample",symb:"ABC",data_dt:"20261223",data_tm:"132801"},{title:"미국 GDP 발표"},{title:"예시 기업 실적",symb:"XYZ"}];
globalThis.OnefolioAndroid={request(id,payload){
 const x=JSON.parse(payload);let data={};
 if(x.action==="http"){
  const u=new URL(x.url);calls.push(x);
  const body=u.pathname.endsWith("tokenP")?{access_token:"simulation",expires_in:86400}:{rt_cd:"0",outblock1:headlines};
  data={status:200,headers:{},bodyBase64:Buffer.from(JSON.stringify(body)).toString("base64")};
 }
 queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
}};
const program=source.split("yv();var Sv=")[0].replace("function Market138({read,account,watch=[]}){","function Market138({read,account,watch=[]}){let A=globalThis.hooks;")+
 "yv();globalThis.api={calendarData138,Calendar138,Market138,parseNews138,kst138,searchLink138,WL,A,Vp};})();";
new Function(program)();
const {calendarData138,Calendar138,Market138,parseNews138,kst138,searchLink138,WL,A,Vp}=api;
assert.equal(WL.find(i=>i.id==="markets138").label,"시장 소식");
assert.equal(Calendar138({}).type,"svg");
assert(css.includes(".markets138 .search138 input"));
const dates=calendarData138();
assert.equal(dates.length,106);
assert.equal(new Set(dates.map(r=>r[0]+r[1]+r[3].split(" · ")[0])).size,dates.length);
for(const [i,r] of dates.entries()){
 assert(r[4].startsWith("https://"));
 if(i)assert(r[5]>=dates[i-1][5]);
 const local=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}).format(new Date(r[5]));
 assert(local.includes(r[1])&&local.includes(r[2]||"00:00"),local);
}
const at=(d,q)=>kst138(dates.find(r=>r[1]===d&&r[3].includes(q))[5]);
assert.equal(at("2026-12-23","GDP"),"2026-12-23T22:30");
assert.equal(at("2027-01-27","FOMC"),"2027-01-28T04:00");
assert.equal(at("2027-06-09","FOMC"),"2027-06-10T03:00");
assert.equal(at("2027-08-11","CPI"),"2027-08-11T21:30");
assert.equal(at("2027-01-21","NFLX"),"2027-01-22T06:01");
assert(!dates.some(r=>r[0]==="fed"&&r[1].startsWith("2027-10")));
const account={id:crypto.randomUUID(),name:"Mock",productCode:"01",broker:"kis",environment:"real",accountNumber:"00000000",appKey:"example-key-simulation",appSecret:"example-secret-simulation"};
const fetchNews=(credentials)=>Vp({action:"news138",params:{},credentials});
for(const productCode of ["01","08"]){
 const feed=(await fetchNews({...account,productCode})).data;
 assert.equal(feed.length,2);assert.equal(feed[0].stamp,"12.23 13:28");
 const req=calls.at(-1),url=new URL(req.url);
 assert.equal(req.method,'GET');assert.equal(url.pathname,"/uapi/overseas-price/v1/quotations/news-title");
 assert.equal(url.searchParams.get("NATION_CD"),"US");
 assert.equal(req.headers.tr_id??req.headers.TR_ID,"HHPSTH60100C1");
 assert(!url.searchParams.has("CANO"));
}
await assert.rejects(fetchNews({...account,environment:"paper"}));
assert(!calls.some(x=>x.url.includes("/trading/")));
assert.throws(()=>parseNews138({outblock1:[{}]}));
assert.equal(new URL(searchLink138("x&y")).searchParams.get("q"),"x&y when:1d");
Date.now=()=>Date.parse("2026-12-23T11:45:00Z");
let idx=0,slots=[],effects=[],tree,requests=0;
globalThis.hooks={
 createElement:A.createElement,
 useState(init){let n=idx++;if(!(n in slots))slots[n]=typeof init==="function"?init():init;return [slots[n],v=>slots[n]=typeof v==="function"?v(slots[n]):v]},
 useMemo:fn=>fn(),
 useEffect(fn,deps){let n=idx++;if(!slots[n]||slots[n].deps.some((d,i)=>d!==deps[i]))effects.push(()=>{slots[n]?.end?.();slots[n]={deps,end:fn()}})}
};
let connected=false;
async function render(){
 for(let pass=0;pass<3;pass++){
  idx=0;
  tree=Market138({watch:[{kind:"stock-us",symbol:"XYZ"}],account:connected?account:null,read:async action=>{requests++;assert.equal(action,"news138");return parseNews138({outblock1:headlines})}});
  for(const fx of effects.splice(0))fx();
  await Promise.resolve()
 }
}
const walk=x=>Array.isArray(x)?x.flatMap(walk):x?.props?[x,...walk(x.props.children)]:[];
const text=x=>Array.isArray(x)?x.map(text).join(""):x?.props?text(x.props.children):typeof x==="string"||typeof x==="number"?String(x):"";
const by=cls=>walk(tree).filter(n=>n.props.className===cls);
const tap=async node=>{assert(node);node.props.onClick();await render()};
const click=async label=>tap(walk(tree).find(n=>n.type==="button"&&text(n)===label));
const clean=()=>{slots.forEach(x=>x?.end?.());slots=[]};
await render();
assert.equal(by("row138").length,12);
assert(text(tree).includes("1시간 45분 후"));
await tap(by("star138")[0]);clean();await render();await click("★ 관심 1");
assert.equal(by("row138").length,1);await tap(by("row138")[0]);await click("관련 뉴스 →");
assert.equal(requests,0);assert.match(by("external138")[0].props.href,/GDP/);
connected=true;await render();assert.equal(requests,1);assert.equal(by("article138").length,1);
await click("XYZ");assert.match(text(by("article138")[0]),/실적/);
await click("발표 일정");await click("★ 관심 1");await click("금리·연준");
assert.equal(by("row138").length,9);
await click("실적");assert.equal(by("row138").length,12);await click("더 보기 (6)");assert.equal(by("row138").length,18);
by("search138")[0].props.children[1].props.onChange({target:{value:"AAPL"}});await render();assert.match(by("external138")[0].props.href,/stocks\/aapl\/earnings$/);by("search138")[0].props.children[1].props.onChange({target:{value:""}});await render();
await click("전체");await click("지난 일정");assert.equal(by("row138").length,5);
clean();
console.log("PASS 106 events, DST, favorites, tabs, local filters, article links, news-only KIS requests for two product codes");
