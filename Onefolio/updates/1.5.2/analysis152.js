// Option metrics are descriptive. Market-wide OI contains both sides of
// every open contract and carries no information about dealer inventory.
const countOI152=v=>Number.isSafeInteger(v)&&v>=0;
const validSpot152=v=>Number.isFinite(v)&&v>0;
function sessionDate152(day){
 return historyDate152(day)&&closeMinutes142(Date.parse(day+"T00:00:00Z"))>720;
}
function previousDay152(day){
 if(!historyDate152(day))return null;
 const start=Date.parse(day+"T00:00:00Z");
 for(let n=1;n<=14;n++){
   const date=new Date(start-n*86400000).toISOString().slice(0,10);
   if(sessionDate152(date))return date;
 }
 return null;
}
function pain152(rows){
 // Use thousandths of a dollar to compare payouts without rounding at
 // strikes such as 12.125. Each standard contract has the same multiplier.
 if(!rows.length||rows.some(p=>!countOI152(p.call?.oi)||!countOI152(p.put?.oi)||!validSpot152(p.strike)))return null;
 const list=[...rows].sort((a,b)=>a.strike-b.strike);
 let left=0,right=list.reduce((s,p)=>s+p.put.oi,0);
 if(!right&&!list.some(p=>p.call.oi))return null;
 let low=list[0].strike,high=low,loss=0,min=0;
 for(let i=1;i<list.length;i++){
   const before=list[i-1],next=list[i];
   left+=before.call.oi;right-=before.put.oi;
   const step=Math.round(next.strike*1000)-Math.round(before.strike*1000);
   if(step<=0)return null;
   loss+=step*(left-right);
   if(!Number.isSafeInteger(loss))return null;
   if(loss<min){min=loss;low=high=next.strike}
   else if(loss===min)high=next.strike;
 }
 return {low,high};
}
function signals152(rows,price,range=5){
 const pain=pain152(rows);
 const result={support:null,resistance:null,squeezeUp:null,squeezeDown:null,
   pain:pain?.low??null,painHigh:pain?.high??null,details:{}};
 if(!validSpot152(price))return result;
 const gap=k=>Math.abs(k-price)/price;
 for(const [side,wall,sq,sign] of [["call","resistance","squeezeUp",1],["put","support","squeezeDown",-1]]){
   const near=rows.filter(p=>(p.strike-price)*sign>0&&gap(p.strike)<=range/100+1e-12&&countOI152(p[side]?.oi));
   // High OI outside the current price band should not displace local levels.
   const largest=metric=>near.reduce((best,p)=>metric(p)>0&&(!best||metric(p)>metric(best)||
     metric(p)===metric(best)&&gap(p.strike)<gap(best.strike))?p:best,null);
   const position=largest(p=>p[side].oi);
   if(position){
     result[wall]=position.strike;
     result.details[wall]={oi:position[side].oi};
   }
   // Gross OTM exposure measures size. Sign of an actual hedge is unknown.
   const gamma=p=>Number.isFinite(p.gex)&&p[side].exposure>0?p[side].exposure:0;
   const best=largest(gamma),total=near.reduce((v,p)=>v+gamma(p),0);
   const n=near.filter(p=>Number.isFinite(p.gex)&&p[side].oi>0).length;
   if(best&&n>=3&&total>0&&gamma(best)/total>=Math.max(.1,1.5/n)){
     result[sq]=best.strike;
     result.details[sq]={weight:gamma(best)/total*100,exposure:gamma(best),oi:best[side].oi};
   }
 }
 return result;
}
const cases152=[
 {title:"가격 상승 · OI 증가",text:"상승과 함께 미결제 계약이 늘었습니다. 상승 베팅과 보호용 풋이 함께 늘 수 있습니다. 콜·풋 증감과 저항 돌파 후 안착을 확인하세요."},
 {title:"가격 상승 · OI 감소",text:"반등하는 동안 계약이 줄었습니다. 숏 커버링은 가능한 설명 중 하나입니다. 만기 이동과 돌파 후 거래량 유지를 확인하세요."},
 {title:"가격 하락 · OI 증가",text:"하락과 함께 계약이 늘었습니다. 하락 베팅이나 보유 주식의 헤지일 수 있습니다. 풋 집중과 지지 이탈 후 회복 여부를 보세요."},
 {title:"가격 하락 · OI 감소",text:"하락 중 계약이 줄었습니다. 롱 청산이나 만기 이동 모두 가능합니다. 하락 소진을 가정하기 전에 저점 유지와 지지 회복을 확인하세요."}
];
function phase152(row){
 if(!Number.isFinite(row?.priceChange)||!Number.isFinite(row?.change))
   return {title:"비교 자료 대기",text:"공통 계약의 OI와 두 기준일 종가가 필요합니다."};
 if(row.change===0||row.priceChange===0)return {title:row.change===0?"OI 보합":"종가 보합",text:"한쪽 이상이 보합이어서 방향 조합을 분류하지 않았습니다."};
 return cases152[(row.priceChange<0?2:0)+(row.change<0?1:0)];
}
function flow152(history,strike,side,volumes){
 const isCall=side==="call",i=isCall?1:2,latest=history.at(-1),prior=history.at(-2);
 const date=previousDay152(latest?.day),consecutive=!!prior&&date===prior.day;
 const curr=latest?.rows.find(p=>p[0]===strike)?.[i],before=prior?.rows.find(p=>p[0]===strike)?.[i];
 const change=consecutive&&countOI152(curr)&&countOI152(before)?curr-before:null;
 const pct=before>0&&change!==null?100*change/before:null;
 const volume=date?volumes.find(p=>p.day===date)?.volume??null:null;
 const values=volumes.filter(p=>p.day<date&&countOI152(p.volume)).slice(-20);
 const mean=values.length>=5?values.reduce((s,p)=>s+p.volume,0)/values.length:null;
 const multiple=mean>0&&countOI152(volume)?volume/mean:null;
 const otm=validSpot152(latest?.close)?(isCall?strike>latest.close:strike<latest.close):null;
 const spike=multiple>=3&&volume>=100;
 const surge=change>=100&&(before===0||pct>=20);
 const flag=spike&&surge&&otm===true&&change<=volume;
 return {side,strike,volume,change,pct,multiple,mean,days:values.length,otm,spike,surge,flag,date,consecutive,
   mismatch:change!=null&&countOI152(volume)&&change>volume};
}
function increases152(history){
 const latest=history.at(-1),prior=history.at(-2);
 if(!prior||!validSpot152(latest?.close)||previousDay152(latest.day)!==prior.day)return [];
 const table=new Map(prior.rows.map(x=>[x[0],x])),hits=[];
 for(const row of latest.rows){
   const strike=row[0],side=strike>latest.close?"call":"put",index=side==="call"?1:2;
   const past=table.get(strike)?.[index],value=row[index];
   if(strike===latest.close||!countOI152(past)||!countOI152(value)||value<=past)continue;
   hits.push({strike,side,change:value-past,oi:value,pct:past?100*(value-past)/past:null});
 }
 return hits.sort((a,b)=>b.change-a.change||a.strike-b.strike);
}
