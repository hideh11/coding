// Option observations are indexed by their actual US lookup dates.
function Trend152({history,strike}){
 const h=A.createElement,[one,setOne]=A.useState(false),[period,limit]=A.useState(20),
   [focus,select]=A.useState(null);
 const valid=Number.isFinite;
 const single=one&&valid(strike);
 const all=A.useMemo(()=>historySeries152(history||[],single?strike:null),[history,single,strike]);
 const data=all.slice(-period);
 const date=day=>day?day.replaceAll("-","."):"",short=day=>date(day).slice(5);
 const signed=(n,d=0)=>valid(n)?(n>0?"+":"")+fmt149(n,d):"";
 const change=(n,p,d=0)=>valid(n)?signed(n,d)+(valid(p)?" ("+signed(p,2)+"%)":""):"";
 const button=(label,pressed,fn,disabled=false)=>h("button",{key:label,"aria-pressed":pressed,type:"button",disabled,onClick:fn},label);
 const heading=h("div",{className:"tr152top"},h("h3",null,"미결제약정 추이"),
   h("div",{className:"tr152buttons"},[5,20,60].map(n=>button(n+"회",period===n,()=>{limit(n);select(null)}))));
 const panel=(...children)=>h("section",{className:"panel trend152","aria-label":"미결제약정 추이"},heading,...children);
 if(!data.length)return panel(h("p",{role:"status"},"첫 미결제약정 기록을 기다리고 있습니다."));
 const tabs=h("div",{className:"tr152buttons tr152scope"},
   button("만기 전체",!single,()=>{setOne(false);select(null)}),
   button(valid(strike)?"행사가 "+fmt149(strike,3):"행사가 선택",single,()=>{setOne(true);select(null)},!valid(strike)));
 const last=data.length-1,found=data.findIndex(x=>x.day===focus);
 const index=found<0?last:found,row=data[index],prev=index>0?data[index-1]:all[all.length-data.length-1];
 const jump=i=>{if(i>=0&&i<=last)select(i===last?null:data[i].day)};
 const dates=h("div",{className:"tr152dates"},
   h("button",{type:"button","aria-label":"이전 조회일",disabled:!index,onClick:()=>jump(index-1)},"‹"),
   h("select",{"aria-label":"OI 조회일",value:row.day,onChange:e=>select(e.target.value===data[last].day?null:e.target.value)},
     data.map(x=>h("option",{key:x.day,value:x.day},date(x.day)+" ET"))),
   h("button",{type:"button","aria-label":"다음 조회일",disabled:index===last,onClick:()=>jump(index+1)},"›"));
 function chart(){
   const top=Math.max(1,...data.flatMap(x=>[x.call||0,x.put||0]));
   const x=i=>7+286*i/last,y=n=>114-104*n/top;
   const trace=key=>{
     let path="",move=true;
     const dots=[];
     data.forEach((row,i)=>{
       const value=row[key];
       if(!valid(value)){move=true;return}
       path+=(move?"M":"L")+x(i)+","+y(value);
       move=false;
       dots.push(h("circle",{key:i,cx:x(i),cy:y(value),r:i===index?4:1.8,fill:"currentColor",
         stroke:i===index?"#121622":"none",strokeWidth:1.2}));
     });
     return h("g",{key,className:"tr152"+key},h("path",{d:path,fill:"none",stroke:"currentColor",
       strokeWidth:2,vectorEffect:"non-scaling-stroke",strokeLinejoin:"round"}),dots);
   };
   const point=e=>{
     const r=e.currentTarget.getBoundingClientRect();
     if(r.width>0)jump(Math.max(0,Math.min(last,Math.round((((e.clientX-r.left)/r.width)*300-7)*last/286))));
   };
   return h("div",{className:"tr152graph"},
     h("div",{className:"tr152top"},h("small",null,"0 ~ "+fmt149(top,0)+"계약"),h("small",null,"조회일 기준 · "+data.length+"회")),
     h("svg",{viewBox:"0 0 300 124",preserveAspectRatio:"none",role:"img","aria-label":"콜·풋 미결제약정 추이",
       onPointerDown:e=>{e.currentTarget.setPointerCapture?.(e.pointerId);point(e)},
       onPointerMove:e=>{if(e.buttons===1)point(e)}},
       [10,62,114].map(y=>h("line",{key:y,x1:7,x2:293,y1:y,y2:y,stroke:"#39415a",strokeDasharray:y===114?"":"3 4"})),
       h("line",{x1:x(index),x2:x(index),y1:2,y2:120,stroke:"#9aabce",strokeDasharray:"2 3"}),
       trace("call"),trace("put")),
     h("div",{className:"tr152top"},h("small",null,short(data[0].day)),h("small",null,short(data[last].day))));
 }
 const metric=(label,value,detail,style)=>h("div",null,h("span",{className:style},label),
   h("strong",null,value),detail&&h("small",null,detail));
 const phase=valid(row.priceChange)&&valid(row.change)?phase152(row):null;
 const priceDay=valid(row.close)?previousDay152(row.day):null;
 return panel(tabs,last>0&&chart(),dates,
   h("div",{className:"tr152metrics","aria-live":"polite"},
     metric("콜 OI",fmt149(row.call,0),signed(row.callChange),"tr152call"),
     metric("풋 OI",fmt149(row.put,0),signed(row.putChange),"tr152put"),
     metric(row.complete?"총 OI":"확인된 OI",fmt149(row.total,0),change(row.change,row.changePct)),
     metric("풋/콜 비율",fmt149(row.pcr,3),"")),
   valid(row.close)&&h("div",{className:"tr152close"},
     h("span",null,short(priceDay)+" 종가"),h("strong",null,"$"+fmt149(row.close,2)),
     valid(row.priceChange)&&h("span",null,change(row.priceChange,row.pricePct,2))),
   row.prevDay&&row.matched>0&&h("small",{className:"tr152note"},
     "OI 증감은 "+short(row.prevDay)+" ~ "+short(row.day)+" 조회분 기준",
     valid(row.priceChange)&&prev&&h("span",null,"종가는 "+short(previousDay152(prev.day))+" ~ "+short(priceDay)+" 기준")),
   row.prevDay&&row.matched>0&&!row.comparable&&h("small",{className:"tr152note"},
     "두 시점에 모두 확인된 "+fmt149(row.matched,0)+"개 계약 종목만 증감에 반영했습니다."),
   phase&&h("div",{className:"tr152phase"},h("strong",null,phase.title),h("p",null,phase.text)),
   last===0?h("p",null,"다른 거래일에 같은 만기를 다시 조회하면 변화가 표시됩니다."):
     !row.prevDay?h("p",null,"첫 관측입니다."):
     !row.matched?h("p",null,"직전 조회일과 비교할 수 있는 공통 계약이 없습니다."):
     !valid(row.priceChange)&&h("p",null,"두 시점의 종가가 확인되면 가격 변화도 함께 표시됩니다."),
   history?.temporary&&h("small",{className:"tr152note"},"기기 저장이 어려워 이번 실행 중에만 기록합니다."));
}
// End option observation panel 152.
