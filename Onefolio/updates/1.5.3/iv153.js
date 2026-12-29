// Per-contract IV observations. Store only the public instrument identity,
// the quote time and model values. Never substitute an option trade price.
function modelIv153(contract,market,quote,now=Date.now()){
 const stamp=quote?.observedMs;
 if(!contract||contract.kind!=="stock"||contract.exchange!=="OPRA"||contract.multiplier!==100||
    !contract.symbol||quote?.symbol!==contract.symbol||!["call","put"].includes(contract.side)||
    !(contract.expiryMs>now)||!validSpot152(contract.strike)||contract.root!==market?.root||
    !validSpot152(market?.price)||!Number.isFinite(market?.rate)||!Number.isFinite(market.ms)||
    !Number.isFinite(stamp)||Math.abs(stamp-market.ms)>900000||market.ms>now+2000||
    now-market.ms>900000||stamp>now+2000||now-stamp>900000)return null;
 const time=local141("America/New_York",stamp),day=time.slice(0,10);
 const close=closeMinutes142(Date.parse(day+"T00:00:00Z"));
 if(!sessionDate152(day)||time.slice(11)<"09:30"||time.slice(11)>(close===735?"13:00":"16:00")||
    local141("America/New_York",market.ms).slice(0,10)!==day)return null;
 const pair=pair151(quote);
 if(!pair)return null;
 const iv=iv126({spot:market.price,strike:contract.strike,timeToExpiryYears:(contract.expiryMs-stamp)/(365*day142),
   riskFreeRate:market.rate,dividendYield:0,optionType:contract.side},pair.price);
 if(!(iv>0&&iv<=5))return null;
 return {day,stamp,iv:iv*100,spread:(pair.ask-pair.bid)/pair.price*100};
}
const ivBucket153="onefolio.iv.observations.153";
function saveIv153(root,expiry,strike,values,storage){
 const key=[root,expiry,strike].join("|");
 let rows=[];
 try{
   const stored=JSON.parse(storage.getItem(ivBucket153)||"[]");
   if(Array.isArray(stored))rows=stored.filter(r=>typeof r?.key==="string"&&["call","put"].includes(r.side)&&
     historyDate152(r.day)&&Number.isFinite(r.stamp)&&r.iv>0&&r.iv<=500&&Number.isFinite(r.iv)&&Number.isFinite(r.spread));
 }catch{}
 let updated=false;
 for(const side of ["call","put"]){
   const v=values?.[side];
   if(!v)continue;
   const idx=rows.findIndex(r=>r.key===key&&r.side===side&&r.day===v.day);
   if(idx>=0&&rows[idx].stamp>=v.stamp)continue;
   if(idx>=0)rows.splice(idx,1);
   rows.push({key,side,day:v.day,stamp:v.stamp,iv:v.iv,spread:v.spread});
   updated=true;
 }
 if(updated){
   rows=rows.sort((a,b)=>a.stamp-b.stamp).slice(-1024);
   try{storage.setItem(ivBucket153,JSON.stringify(rows))}catch{}
 }
 return rows.filter(r=>r.key===key);
}
function compareIv153(rows,side,day){
 if(!day)return {current:null,previous:null,delta:null};
 const prior=previousDay152(day);
 const get=d=>rows.find(r=>r.day===d&&r.side===side)??null;
 const current=get(day),previous=get(prior);
 return {current,previous,delta:current&&previous?current.iv-previous.iv:null};
}
async function ivPair153({root,expiry,strike,account,read,market,active}){
 if(!volumeAccess152(account)||!active()||!validSpot152(strike)||market?.root!==root||
    !Number.isFinite(market?.ms)||Date.now()-market.ms>900000||!Number.isFinite(market.rate))return {};
 const et=local141("America/New_York",Date.now());
 if(!sessionDate152(et.slice(0,10))||et.slice(11)<"09:30"||et.slice(11)>"16:15")return {};
 const contracts=await chain149(root,active),values={};
 for(const side of ["call","put"]){
   if(!active())return {};
   const matches=contracts.filter(x=>x.kind==="stock"&&x.exchange==="OPRA"&&x.root===root&&x.expiry===expiry&&
     x.strike===strike&&x.side===side&&x.multiplier===100);
   if(matches.length!==1)continue;
   const item=matches[0],q=await quote149(item,account,read,active);
   if(!active())return {};
   values[side]=modelIv153(item,market,q);
 }
 return values;
}
function Iv153({root,expiry,strike,account,read,market,refDay,lines}){
 const h=A.createElement,[state,set]=A.useState(null),reader=A.useRef(read);
 reader.current=read;
 const key=[root,expiry,strike].join("|");
 const storage=()=>{try{return window.localStorage}catch{return null}};
 const rows=state?.key===key?state.rows:[];
 const date=day=>day?.slice(5).replace("-",".")||"—";
 const day=local141("America/New_York",Date.now()).slice(0,10);
 const tick=Math.floor(Date.now()/30000);
 A.useEffect(()=>{
   let live=true;
   const active=()=>live;
   const base=saveIv153(root,expiry,strike,null,storage());
   set({key,rows:base});
   if(!volumeAccess152(account))return;
   const timer=setTimeout(()=>{
     ivPair153({root,expiry,strike,account,read:reader.current,market,active}).then(pair=>{
       if(live)set({key,rows:saveIv153(root,expiry,strike,pair,storage())});
     }).catch(()=>{});
   },600);
   return ()=>{live=false;clearTimeout(timer)};
 },[key,market,account,tick]);
 const cells=lines.map(line=>({line,today:compareIv153(rows,line.side,day),base:compareIv153(rows,line.side,refDay)}));
 const metric=(label,fn)=>h("div",{key:label,className:"vGrid152"},h("span",null,label),...cells.map(x=>h("b",{key:x.line.side},fn(x))));
 const pct=n=>Number.isFinite(n)?fmt149(n,2)+"%":"—";
 const diff=n=>Number.isFinite(n)?(n>0?"+":"")+fmt149(n,2)+"%p":"—";
 const fresh=cells.some(x=>x.today.current);
 const previous=cells.some(x=>x.base.current);
 const title=side=>side==="call"?"콜":"풋";
 return h("div",{className:"iv153"},
    h("div",{className:"head152"},h("h3",null,"IV · "+fmt149(strike,3)),h("small",null,"콜·풋 내재변동성")),
    !fresh&&!previous?h("p",null,!volumeAccess152(account)?"IV를 보려면 한투 해외파생 계좌를 연결하세요.":"정규장 양방향 호가와 시점이 맞는 기초자산 가격을 기다립니다."):
    h(A.Fragment,null,
      h("div",{className:"vGrid152"},h("span",null,"조회일 ET"),h("b",{className:"call152"},"콜"),h("b",{className:"put152"},"풋")),
      fresh&&metric(date(day)+" IV",x=>pct(x.today.current?.iv)),
      fresh&&metric("관측 시각",x=>x.today.current?local141("America/New_York",x.today.current.stamp).slice(11):"—"),
      fresh&&metric("전일 대비",x=>diff(x.today.delta)),
      fresh&&metric("호가 간격",x=>pct(x.today.current?.spread)),
      refDay&&metric(date(refDay)+" IV",x=>pct(x.base.current?.iv)),
      refDay&&metric("기준일 변화",x=>diff(x.base.delta)),
      h("small",null,"거래일마다 마지막으로 확인한 IV를 비교합니다. 관측 시각은 다를 수 있습니다.")),
    cells.map(({line,base})=>{
      if(!line.flag)return null;
      const same=base.delta!=null;
      const wide=base.current?.spread>10||base.previous?.spread>10;
      const interpretation=!same?"기준일 IV 비교 대기":wide?"호가 간격이 10%를 넘어 IV 판단 보류":
        base.delta>0?"거래량·OI 증가와 IV 상승 동반":"거래량·OI 증가, IV 상승 미동반";
      return h("p",{className:!wide&&base.delta>0?"alert152":"",key:line.side},title(line.side)+" · "+interpretation);
    }));
}
