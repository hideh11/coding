const assetKinds115=["derivatives","stocks","cash"],assetLabels115=["파생상품","주식","현금"],colors115=["#b29aff","#5d9cf7","#41ceb1"];
function parts115(record){
  if(!Number.isFinite(record.totalKRW)||!record.accounts?.length||record.partial)return null;
  const sums=[0,0,0];
  for(const a of record.accounts){
    const p=assetKinds115.map(key=>a.parts?.[key]);
    if(!Number.isFinite(a.totalKRW)||!p.every(Number.isFinite)||Math.abs(p[0]+p[1]+p[2]-a.totalKRW)>.01)return null;
    p.forEach((v,i)=>sums[i]+=v);
  }
  return Math.abs(sums[0]+sums[1]+sums[2]-record.totalKRW)<=.01?sums:null
}
function allocationCsv115(records){
  const escape=x=>'"'+String(x).replaceAll('"','""')+'"';
  return '\uFEFF일시(UTC),총평가금액(KRW),파생상품(KRW),주식(KRW),현금(KRW),파생상품(%),주식(%),현금(%),데이터유형,부분합계,포함계좌,범위안내\r\n'+records.map(row=>{
    const p=parts115(row),blank=["","",""];
    return [row.timestamp,row.totalKRW,...(p||blank),...(p&&row.totalKRW>0?p.map(v=>(v*100/row.totalKRW).toFixed(4)):blank),
      row.source,row.partial?"일부자산제외":"전체",escape(row.accounts.map(a=>a.id).join("|")),escape(row.note??"")].join(",")
  }).join("\r\n")
}
function stack115(records,percent){
  let lo=0,hi=percent?100:0;
  const rows=records.filter(r=>Number.isFinite(r.totalKRW)&&Number.isFinite(Date.parse(r.timestamp))).map(r=>{
    const amounts=parts115(r);
    let pos=0,neg=0;
    const bands=amounts&&(!percent||r.totalKRW>0)?amounts.map(amount=>{
      const value=percent?100*amount/r.totalKRW:amount;
      const base=value<0?neg:pos;
      if(value<0)neg+=value;else pos+=value;
      return [base,base+value]
    }):null;
    lo=Math.min(lo,neg,percent?0:r.totalKRW);
    hi=Math.max(hi,pos,percent?0:r.totalKRW);
    return {r,at:Date.parse(r.timestamp),amounts,bands}
  }).sort((a,b)=>a.at-b.at);
  if(lo===hi)hi=1;
  return {rows,lo,hi}
}
function oh({snapshots,height,incomplete}){
 const h=V.jsx,hs=V.jsxs,mini=height<=130,{ref,width:w}=VL();
 const [selected,pick]=dt.useState(null),[percent,setPercent]=dt.useState(false);
 const {rows,lo,hi}=dt.useMemo(()=>stack115(snapshots,percent),[snapshots,percent]);
 const count=rows.length;
 const status=incomplete?h("div",{className:"unavailable115",children:"일부 계좌 조회 불완전 · 기록 보류"}):null;
 if(!count)return hs("div",{ref,className:"a115 blank115",children:[status??"기록 없음"]});
 const found=selected==null?-1:rows.findIndex(a=>a.r.id===selected);
 const idx=found<0?count-1:found,{r,amounts}=rows[idx];
 const top=12,bottom=height-24,left=8,right=w-59,start=rows[0].at,end=rows[count-1].at;
 const x=i=>start===end?(left+right)/2:left+6+(right-left-12)*(rows[i].at-start)/(end-start);
 const y=v=>top+(hi-v)/(hi-lo)*(bottom-top);
 const choose=i=>pick(i===count-1?null:rows[i].r.id);
 const select=e=>{
   const box=e.currentTarget.getBoundingClientRect(),u=(e.clientX-box.left)*w/box.width;
   let a=0,b=count-1;
   while(a<b){const mid=(a+b)>>1;if(x(mid)<u)a=mid+1;else b=mid}
   choose(a>0&&u-x(a-1)<x(a)-u?a-1:a)
 };
 const axis=v=>percent?Number(v.toFixed(1))+"%":new Intl.NumberFormat("ko-KR",{notation:"compact",maximumFractionDigits:1}).format(v);
 const money=v=>v.toLocaleString("ko-KR",{maximumFractionDigits:2})+"원";
 const dateFmt=a=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(a);
 const stamp=i=>{const t=dateFmt(rows[i].at);return end-start<86400000?t.slice(11,16):t.slice(5,10).replace("-",".")};
 const labels=[...new Set([0,Math.floor((count-1)/2),count-1])].filter(i=>i===0||i===count-1||(x(i)-x(0)>60&&x(count-1)-x(i)>60));
 const areas=["","",""],dots=[];
 // Each observation covers at most half the distance to the adjacent observation.
 rows.forEach(({r,bands},i)=>{
   const cx=x(i);
   if(!bands){if(!percent)dots.push(h("circle",{cx,cy:y(r.totalKRW),r:2.6,fill:"#a9b3c7"},i));return}
   const x0=i?Math.max(cx-16,(cx+x(i-1))/2):cx-(count===1?16:5);
   const x1=i+1<count?Math.min(cx+16,(cx+x(i+1))/2):cx+(count===1?16:5);
   bands.forEach(([a,b],k)=>{if(a!==b)areas[k]+="M"+x0.toFixed(2)+" "+y(a).toFixed(2)+"H"+x1.toFixed(2)+"V"+y(b).toFixed(2)+"H"+x0.toFixed(2)+"Z"});
 });
 const now=rows[idx],hasPct=amounts&&r.totalKRW>0;
 const ticks=[hi,(hi+lo)/2,lo];
 return hs("div",{ref,className:"a115"+(mini?" compact115":""),children:[
 status,
 hs("div",{className:"head115",children:[
 h("time",{dateTime:r.timestamp,children:dateFmt(now.at)}),
 hs("div",{className:"switch115",children:["금액","비중"].map((label,i)=>h("button",{type:"button","aria-pressed":percent===!!i,onClick:()=>setPercent(!!i),children:label},i))})]}),
 hs("svg",{viewBox:"0 0 "+w+" "+height,width:"100%",style:{display:"block",touchAction:"pan-y",height:"auto",aspectRatio:w+"/"+height},role:"img","aria-label":"시점별 자산 구성 · "+(percent?"비중":"원화"),
 onPointerDown:select,onPointerMove:e=>{if(e.buttons||e.pointerType==="mouse")select(e)},children:[
 ticks.map((v,i)=>hs("g",{children:[h("line",{x1:left,x2:right,y1:y(v),y2:y(v),stroke:"#303544"}),h("text",{x:w-3,y:y(v)+4,textAnchor:"end",children:axis(v)})]},i)),
 areas.map((d,k)=>d?h("path",{d,fill:colors115[k],opacity:.9},k):null),dots,
 h("line",{x1:left,x2:right,y1:y(0),y2:y(0),stroke:"#8f9ab2"}),
 labels.map(i=>h("text",{x:x(i),y:height-5,textAnchor:count===1?"middle":i===0?"start":i===count-1?"end":"middle",children:stamp(i)},i)),
 h("line",{x1:x(idx),x2:x(idx),y1:top,y2:bottom,stroke:"#fff",strokeDasharray:"3 3"}),
 (!percent||hasPct)&&h("circle",{cx:x(idx),cy:y(percent?100:r.totalKRW),r:4,stroke:"#fff",strokeWidth:2,fill:"#171d29"})
 ]}),
 hs("div",{className:"nav115",children:[
 h("button",{"aria-label":"이전 기록",disabled:idx===0,onClick:()=>choose(idx-1),children:"‹"}),
 hs("span",{children:[h("small",{children:r.partial?"부분 합계":"총액"}),h("strong",{children:money(r.totalKRW)})]}),
 h("button",{"aria-label":"다음 기록",disabled:idx===count-1,onClick:()=>choose(idx+1),children:"›"})
 ]}),
 amounts?h("div",{className:"legend115",children:amounts.map((v,i)=>hs("div",{children:[
 hs("span",{children:[h("i",{style:{background:colors115[i]}}),assetLabels115[i]]}),
 h("strong",{children:money(v)}),h("small",{children:hasPct?(v*100/r.totalKRW).toFixed(2)+"%":"—"})]},i))}):
 h("div",{className:"unavailable115",children:"총액만 기록됨 · 구성 미확인"}),
 percent&&amounts&&!hasPct&&h("div",{className:"unavailable115",children:"총액이 0원 이하인 기록은 비중 미표시"})
 ]})
}
