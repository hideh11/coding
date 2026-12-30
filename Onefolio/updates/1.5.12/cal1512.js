// Preserve the reporting venue's calendar day for matching. A release of
// core CPI, annual CPI or the unemployment rate has its own series key.
function category1512(r){
 if(r[7]?.code)return r[7].code;
 if(r[0]==="fed")return r[3].includes("의사록")?"MINUTES":"FOMC";
 if(r[0]==="energy")return r[7].type==="oil"?"OIL":"GAS";
 return r[3].match(/\b(CPI|PPI|PCE|GDP|NFP|JOLTS)\b/)?.[1];
}
function eventId1512(r){
 const d=r[7]||{};
 if(d.ticker)return r[0]+r[1]+d.ticker;
 if(d.code)return r[0]+r[1]+d.code;
 return r[0]+r[1]+r[3].split(" · ")[0];
}
function events1512(data,now){
 const main=[],dates=new Map(),yearly=new Set(),earn=new Map();
 const codeKey=(code,r)=>code+"|"+r[1];
 const yearKey=(code,r)=>code+"|"+r[1].slice(0,4);
 const legacy=r=>r[0]+r[1]+r[3].split(" · ")[0];
 for(const id of ["bls","bea","fed","eiaOil","eiaGas"]){
   for(const r of data[id]||[]){
     const code=r[7].code;
     if(code!=="MINUTES")yearly.add(yearKey(code,r));
     dates.set(codeKey(code,r),[...r.slice(0,7),{...r[7],official:id}]);
   }
 }
 for(const r of marketEvents145(data.upcoming,data.recent)){
   if(r[0]==="treasury"){main.push(r);continue}
   if(r[0]==="earn"){
     const ticker=r[3].split(" ")[0];
     earn.set(r[1]+"|"+ticker,[...r.slice(0,7),{ticker,ir:true,legacy:legacy(r),embedded:true}]);
     continue;
   }
   const code=category1512(r),key=codeKey(code,r),live=dates.get(key);
   if(live){
     if(live[7].official==="bls"&&!live[3].includes(" · ")&&r[3].includes(" · "))live[3]=r[3];
     live[7].legacy=legacy(r);
   }else if(!yearly.has(yearKey(code,r))){
     dates.set(key,[...r.slice(0,7),{...r[7],code,embedded:true,legacy:legacy(r)}]);
   }
 }
 // Attach each number to its source. Never turn missing fields into zero.
 for(const id of ["forex","marketlight"]){
   for(const incoming of data[id]||[]){
     const m=incoming[7],key=codeKey(m.code,incoming);
     let row=dates.get(key);
     if(!row){
       if(yearly.has(yearKey(m.code,incoming)))continue;
       row=[...incoming.slice(0,7),{code:m.code,source:m.source}];
       dates.set(key,row);
     }
     const d=row[7];
     if(d.unit&&m.unit&&d.unit!==m.unit)continue;
     if(m.code==="GDP"&&m.stage&&/(속보치|잠정치|확정치)/.test(row[3])&&!row[3].includes(m.stage))continue;
     if(!d.official&&id==="marketlight"&&!d.embedded)row.splice(0,7,...incoming.slice(0,7));
     d.unit=m.unit;d.period=m.period||d.period;
     if(!d.official&&!d.embedded)d.source=m.source;
     for(const field of ["forecast","actual","previous"]){
       if(m[field]==null||field==="actual"&&row[5]>now)continue;
       d[field]=m[field];d[field+"Via"]=m.source;
     }
   }
 }
 for(const r of dates.values()){
   const d=r[7];
   if(r[0]==="energy"){
     const oil=d.code==="OIL",stats=data[oil?"oil":"gas"];
     if(stats?.release===r[1]&&now>=r[5]){
       const fmt=n=>(oil?n/10:n).toLocaleString("ko-KR",{maximumFractionDigits:1})+(oil?"만 배럴":" Bcf");
       d.actual=fmt(stats.change);d.actualVia="EIA";d.unit="전주 증감";
       if(Number.isFinite(stats.prior)){d.previous=fmt(stats.prior);d.previousVia="EIA"}
     }
   }
   main.push(r);
 }
 for(const r of [...(data.earnCal||[]),...(data.earnDay||[])]){
   const m=r[7],key=r[1]+"|"+m.ticker,base=earn.get(key),d=base?.[7]||{};
   const meta={...d,...m};
   for(const field of ["forecast","previous","actual"]){
     if(m[field]!=null)meta[field+"Via"]=m.source;
     else if(d[field]!=null)meta[field]=d[field];
   }
   meta.estimated=meta.actual==null;
   if(d.ir){meta.ir=true;meta.embedded=false}
   const result=[...(d.ir?base:r).slice(0,7),meta];
   if(!d.ir&&!m.session&&d.session){meta.session=d.session;result[3]+=" · "+d.session}
   earn.set(key,result);
 }
 for(const r of earn.values())main.push(r);
 return main.sort((a,b)=>a[5]-b[5]||a[3].localeCompare(b[3]));
}
function releaseStats1512(row){
 const h=A.createElement,d=row[7]||{};
 if([d.forecast,d.actual,d.previous].every(v=>v==null))return null;
 return h("div",{className:"stats1512"},
   [["actual","실제치"],["forecast","예상치"],["previous",d.previousLabel||"이전치"]].map(([field,label])=>
     h("div",{key:field},h("small",null,label),h("b",{"data-field":field},d[field]??"—"))));
}
function more1512(r,link,snapshots){
 const h=A.createElement,d=r[7]||{};
 const by={"Marketlight":["marketlight","https://marketlight.ai/economic-calendar"],
  "Forex Factory":["forex","https://www.forexfactory.com/calendar"],"OhEarningsCal":["earnCal","https://earnings.beavern.com/"],
  "Nasdaq":["earnDay","https://www.nasdaq.com/market-activity/earnings"],"EIA":[d.code==="OIL"?"oil":"gas",energyLinks145[d.code==="OIL"?"oil":"gas"]]};
 const via=new Map();
 for(const [field,label] of [["actual","실제"],["forecast","예상"],["previous",d.previousLabel||"이전"]]){
   const k=d[field+"Via"];if(!by[k])continue;
   via.set(k,[...(via.get(k)||[]),label]);
 }
 return h(A.Fragment,null,
   d.embedded&&h("small",null,"앱에 저장된 기본 일정"),
   d.ir&&!d.embedded&&h("small",null,"발표 시각은 기업 IR 기준"),
   [...via].map(([key,labels])=>{
     const [id,url]=by[key],info=snapshots[id];
     return h("small",{key},labels.join("·")+" ",link(url,key),info?.at?" · "+kst138(info.at).slice(5).replace("T"," ")+" 조회"+(info.error?" · 저장본":""):"")
   }));
}
function sourcesView1512(records,refresh,link){
 const h=A.createElement,all=Object.entries(records),pending=all.filter(([,r])=>r.pending).length;
 const errors=all.filter(([,r])=>r.error).length;
 const stamp=at=>kst138(at).slice(5).replace("T"," ");
 const latest=Math.max(...all.map(x=>x[1].at||0));
 return h("div",{className:"updates1512"},
   h("details",{className:"sources1512"},
    h("summary",null,pending?"일정 조회 중 · "+(all.length-pending)+"/"+all.length:
       errors?"일부 미갱신 · "+errors+"곳":latest?"최근 조회 "+stamp(latest):"일정 출처"),
    h("div",{className:"report1512"},
     h("strong",null,"출처별 조회 시각 · 한국 시간"),
     all.map(([id,r])=>h("div",{key:id},h("span",null,sources1512[id]),h("span",{className:r.error?"warn1512":""},
       [r.pending?"조회 중":r.error?(r.data?"저장본":"실패")+" "+r.error:"",r.at&&stamp(r.at)].filter(Boolean).join(" · ")))),
     h("p",null,"새 자료를 받지 못하면 유효한 저장본을 사용합니다. 시각이 없는 실적은 미국 동부 날짜 기준입니다."),
     h("p",null,"실제치·예상치·이전치는 출처별로 제공 범위가 다릅니다. — 는 미제공이며 이전치는 수정될 수 있습니다."),
     h("p",null,link("https://marketlight.ai/economic-calendar","Marketlight")," · ",link("https://creativecommons.org/licenses/by/4.0/","CC BY 4.0")," · 한글 명칭 및 단위 변환"),
     h("p",null,link("https://www.forexfactory.com/calendar","Forex Factory")," · 이번 주 예상치 · 5분 간격"),
     h("p",null,link("https://earnings.beavern.com/","OhEarningsCal")," · Nasdaq 기반 실적 예상 일정"))),
   h("button",{type:"button",className:"reload1512",disabled:pending>0,onClick:refresh},"일정 갱신 ↻"));
}
