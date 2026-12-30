// Marketlight (marketlight.ai/economic-calendar), CC BY 4.0. Display adaptations
// translate indicator labels and convert units, retaining null and signed zero.
// Forex Factory weekly export supplies estimates only for indicators it quotes.
function macroJobs1512(day){
 const market="https://marketlight.ai/economic-calendar", forex="https://www.forexfactory.com/calendar";
 const reference=Date.parse(day+"T00:00:00Z"),bounds=86400000;
 const definitions=new Map(),byExport=new Map(),byMarket=new Map();
 function define(code,title,basis,measure,ml,ff=[],kind="economic"){
   definitions.set(code,{code,title,basis,measure,kind});
   if(ml)byMarket.set(ml,code);
   for(const name of ff)byExport.set(name.toLowerCase(),code);
 }
 for(const [code,title] of [["CPI","소비자물가지수"],["PPI","생산자물가지수"],["PCE","개인소비지출 물가지수"]]){
   const name=code==="PCE"?"PCE Price Index":code;
   for(const core of [false,true])for(const annual of [false,true]){
     const key=(core?"CORE_":"")+code+(annual?"_YOY":"");
     const label=(core?"근원 ":"")+title+" ("+code+")";
     const field=code.toLowerCase()+"."+(core?"core":"headline")+(annual?"_yoy":"_mom");
     define(key,label,annual?"전년비":"전월비","%",field,[(core?"Core ":"")+name+(annual?" y/y":" m/m")]);
   }
 }
 define("NFP","비농업 고용 (NFP)","전월 증감","jobs","nfp.payrolls_change",["Non-Farm Employment Change","Nonfarm Payrolls"]);
 define("UNEMPLOYMENT","실업률","실업률","%","nfp.unemployment",["Unemployment Rate"]);
 define("JOLTS","구인 건수 (JOLTS)","구인 건수","count","jolts.openings",["JOLTS Job Openings"]);
 define("GDP","실질 GDP","전분기 대비 연율","%","gdp.real_qoq_saar",["Advance GDP q/q","Prelim GDP q/q","Final GDP q/q"]);
 define("FOMC","FOMC 기준금리 결정","목표금리 상단","range","fomc.target_range",["Federal Funds Rate"],"fed");
 define("MINUTES","FOMC 의사록 공개","","none",null,["FOMC Meeting Minutes"],"fed");
 define("RETAIL","소매판매","전월비","%","retail.headline_mom",["Retail Sales m/m"]);
 define("RETAIL_EX_AUTO","자동차 제외 소매판매","전월비","%","retail.ex_auto_mom",["Core Retail Sales m/m"]);
 define("DURABLE","내구재 주문","전월비","%","durable_goods.orders_mom",["Durable Goods Orders m/m"]);
 define("CORE_DURABLE","운송장비 제외 내구재 주문","전월비","%","durable_goods.ex_transport_mom",["Core Durable Goods Orders m/m"]);
 define("IMPORT_PRICES","수입물가지수","전월비","%","import_prices.import_mom",["Import Prices m/m"]);
 define("HOUSING_STARTS","주택 착공","연율","count","housing_starts.starts",["Housing Starts"]);
 define("BUILDING_PERMITS","건축 허가","연율","count","housing_starts.permits",["Building Permits"]);
 define("NEW_HOME_SALES","신규 주택 판매","연율","count","new_home_sales.sales",["New Home Sales"]);
 define("TRADE","상품·서비스 무역수지","무역수지","usd_bn","trade.balance",["Trade Balance"]);
 define("CLAIMS","신규 실업수당 청구","주간","count",null,["Unemployment Claims"]);
 define("ISM","ISM 제조업 PMI","지수","index",null,["ISM Manufacturing PMI"]);
 define("ISM_SERVICES","ISM 서비스업 PMI","지수","index",null,["ISM Services PMI"]);
 define("CHICAGO_PMI","시카고 PMI","지수","index",null,["Chicago PMI"]);
 define("OIL","미국 원유재고","전주 증감","oil",null,["Crude Oil Inventories"],"energy");
 define("GAS","미국 천연가스 재고","전주 증감","gas",null,["Natural Gas Storage"],"energy");
 function validDay(d,n){
   if(!/^20\d\d-\d\d-\d\d$/.test(d))return false;
   const epoch=Date.parse(d+"T00:00:00Z");
   return Math.abs(epoch-reference)<=n*bounds&&new Date(epoch).toISOString().slice(0,10)===d;
 }
 function amount(def,raw,unit){
   if(raw===null||raw===undefined||raw==="")return null;
   const measure=def.measure;
   let num=raw,src=unit;
   if(unit===undefined){
     if(typeof raw!=="string")return null;
     const m=/^([+-]?(?:\d{1,8}(?:\.\d{1,6})?|\.\d{1,6}))([KMB%]?)$/.exec(raw.trim());
     if(!m)return null;
     num=Number(m[1]);src=m[2];
   }
   if(!Number.isFinite(num)||Math.abs(num)>1e9)return null;
   const fmt=v=>v.toLocaleString("ko-KR",{maximumFractionDigits:4});
   if(measure==="%"&&src==="%"||measure==="range"&&(src==="range"||src==="%"))return fmt(num)+"%";
   if(measure==="index"&&!src)return fmt(num);
   if(measure==="usd_bn"&&(src==="usd_bn"||src==="B"))return fmt(num*10)+"억 달러";
   if(measure==="oil"&&(src==="M"||src==="K"))return fmt(num*(src==="M"?100:0.1))+"만 배럴";
   if(measure==="gas"&&src==="B")return fmt(num)+" Bcf";
   if((measure==="jobs"||measure==="count")&&["k","K","M"].includes(src)){
     const n=Math.round(num*(src==="M"?1000000:1000));
     return fmt(n)+(measure==="jobs"?"명":"건");
   }
   return null;
 }
 function row(def,date,time,source,actual,forecast,previous,period,stage){
   const ts=et145(date,time),primary=source==="Marketlight";
   const label=def.title+(stage?" "+stage:"")+(def.basis?" · "+def.basis:"");
   return [def.kind,date,time,label,primary?market:forex,ts,ts,
     {code:def.code,source,unit:def.basis,actual,forecast,previous,period,stage}];
 }
 function parseMarket(text){
   const data=JSON.parse(text);
   if(data?.source!=="Marketlight"||data.license!=="CC BY 4.0"||!Array.isArray(data.recent)||!Array.isArray(data.upcoming))
     throw Error("Marketlight 응답 형식 오류");
   const out=[];
   for(const e of [...data.recent,...data.upcoming]){
     if(e?.country!=="US"||!validDay(e.etDate,16)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.etTime)
        ||!Array.isArray(e.values)||e.t!==et145(e.etDate,e.etTime))continue;
     const period=/^20\d\d-(?:0[1-9]|1[0-2]|Q[1-4])$/.test(e.period)?e.period:"";
     const stage=e.type==="gdp"?({advance:"속보치",second:"잠정치",third:"확정치"})[e.stage]:"";
     for(const value of e.values){
       const def=definitions.get(byMarket.get(e.type+"."+value?.key));
       if(!def)continue;
       const actual=e.t<=Date.now()?amount(def,value.actual,value.unit):null;
       const previous=amount(def,value.previous,value.unit);
       if(actual===null&&previous===null)continue;
       out.push(row(def,e.etDate,e.etTime,"Marketlight",actual,null,previous,period,typeof stage==="string"?stage:""));
     }
   }
   if(!out.length)throw Error("Marketlight 지표 없음");
   return out;
 }
 function parseForex(text){
   const data=JSON.parse(text);
   if(!Array.isArray(data))throw Error("Forex Factory 응답 형식 오류");
   const out=[];
   for(const e of data){
     if(e?.country!=="USD"||typeof e.title!=="string"||typeof e.date!=="string")continue;
     const name=e.title.toLowerCase().trim(),def=definitions.get(byExport.get(name));
     if(!def||!/^20\d\d-\d\d-\d\dT[0-2]\d:[0-5]\d:00(?:\.000)?-0[45]:00$/.test(e.date))continue;
     const date=e.date.slice(0,10),time=e.date.slice(11,16);
     if(!validDay(date,7)||+time.slice(0,2)>23||Date.parse(e.date)!==et145(date,time))continue;
     const forecast=amount(def,e.forecast),previous=amount(def,e.previous);
     if(def.code!=="MINUTES"&&forecast===null&&previous===null)continue;
     const stage=def.code==="GDP"?({advance:"속보치",prelim:"잠정치",final:"확정치"})[name.split(" ")[0]]:"";
     out.push(row(def,date,time,"Forex Factory",null,forecast,previous,"",stage));
   }
   if(!out.length)throw Error("Forex Factory 미국 지표 없음");
   return out;
 }
 return [{id:"marketlight",url:"https://marketlight.ai/api/public/economic-calendar",parse:parseMarket},
         {id:"forex",url:"https://nfs.faireconomy.media/ff_calendar_thisweek.json",parse:parseForex}];
}
