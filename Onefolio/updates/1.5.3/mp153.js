// One point per expiry in the current chain. Price history is not an input.
function mpSeries153(root,groups,books){
 const points=[];
 for(const [day,items] of groups){
   if(!historyDate152(day))continue;
   const legs=items.filter(o=>o.root===root&&o.expiry===day);
   const strikes=groupBooks152(legs,books);
   const complete=legs.length===items.length&&legs.every(o=>countOI152(books.get(o.symbol)?.oi));
   const minimum=complete?pain152(strikes):null;
   points.push({day,low:minimum?.low??null,high:minimum?.high??null});
 }
 return points.sort((a,b)=>a.day.localeCompare(b.day));
}
function mpPlot153(points,selected,zoom,spot){
 const length=Math.min(points.length,zoom?5:points.length);
 const start=Math.max(0,Math.min(points.length-length,selected-2));
 const visible=points.slice(start,start+length);
 const data=visible.filter(t=>t.low!==null);
 if(!data.length)return {start,visible,ticks:[],lowPath:"",highPath:""};
 let min=Math.min(...data.map(t=>t.low)),max=Math.max(...data.map(t=>t.high));
 if(validSpot152(spot)){min=Math.min(min,spot);max=Math.max(max,spot)}
 const pad=min===max?Math.max(.002,min*.01):(max-min)*.1;
 const bottom=Math.max(0,min-pad),top=max+pad;
 const y=n=>100*(top-n)/(top-bottom);
 // Keep adjacent expiries reachable even when weekly and annual dates coexist.
 const x=i=>length===1?50:3+i*94/(length-1);
 const ticks=[0,.25,.5,.75,1].map(t=>top-t*(top-bottom));
 const plot=visible.map((p,i)=>({...p,x:x(i),lower:p.low===null?null:y(p.low),upper:p.high===null?null:y(p.high)}));
 const path=key=>plot.map((p,i)=>p.low===null?"":(plot[i-1]?.low!=null?"L":"M")+p.x+" "+p[key]).join("");
 return {start,visible:plot,ticks,spotY:validSpot152(spot)?y(spot):null,lowPath:path("lower"),highPath:path("upper")};
}
function Mp153({root,groups,books,expiry,price,onSelect}){
 const h=A.createElement,[zoom,changeZoom]=A.useState(false),[preview,setPreview]=A.useState(null);
 const points=A.useMemo(()=>mpSeries153(root,groups,books),[root,groups,books]);
 const selected=points.findIndex(p=>p.day===expiry);
 const graph=mpPlot153(points,selected,zoom,price);
 const {start,visible,ticks,spotY,lowPath,highPath}=graph;
 const shown=preview!==null&&visible[preview]?preview:selected-start;
 const point=visible[shown],hasPrice=validSpot152(price),total=points.length;
 if(!point)return null;
 const date=s=>s.replaceAll("-","."),short=s=>date(s).slice(2),amount=n=>fmt149(n,3);
 const range=(p,format)=>p.low===null?"—":format(p.low)+(p.low!==p.high?"~"+format(p.high):"");
 const pct=n=>{const diff=100*(n/price-1);return (diff>0?"+":"")+fmt149(diff,2)+"%"};
 const choose=i=>{setPreview(null);if(points[i]&&i!==selected)onSelect(points[i].day)};
 const hit=e=>{
   const r=e.currentTarget.getBoundingClientRect();
   return Math.min(visible.length-1,Math.max(0,Math.round(((e.clientX-r.left)/Math.max(1,r.width)-.03)*(visible.length-1)/.94)));
 };
 const mode=(flag,label)=>h("button",{type:"button","aria-pressed":zoom===flag,onClick:()=>{changeZoom(flag);setPreview(null)}},label);
 const nav=(n,label,icon)=>h("button",{type:"button","aria-label":label,disabled:!points[selected+n],onClick:()=>choose(selected+n)},icon);
 const panel=h("div",{className:"mpTrack153",role:"slider",tabIndex:0,"aria-label":"맥스페인 만기 선택",
    "aria-valuemin":1,"aria-valuemax":total,"aria-valuenow":start+shown+1,
    "aria-valuetext":date(point.day)+" 만기 · "+range(point,amount),
    onKeyDown:e=>{
      const next={ArrowLeft:selected-1,ArrowDown:selected-1,ArrowRight:selected+1,ArrowUp:selected+1,Home:0,End:total-1}[e.key];
      if(Number.isInteger(next)){e.preventDefault();choose(next)}
    },
    onPointerDown:e=>{if(e.isPrimary&&e.button===0){e.currentTarget.setPointerCapture?.(e.pointerId);setPreview(hit(e))}},
    onPointerMove:e=>{if(e.isPrimary&&e.buttons===1&&e.currentTarget.hasPointerCapture?.(e.pointerId))setPreview(hit(e))},
    onPointerCancel:()=>setPreview(null),
    onPointerUp:e=>{if(e.isPrimary&&e.button===0)choose(start+hit(e))}},
    ticks.map((_,i)=>h("i",{key:i,className:"mpGrid153",style:{top:i*25+"%"}})),
    h("i",{className:"mpCursor153",style:{left:point.x+"%"}}),
    h("svg",{viewBox:"0 0 100 100",preserveAspectRatio:"none","aria-hidden":true},
      (lowPath===highPath?[lowPath]:[lowPath,highPath]).map((d,i)=>
        h("path",{key:i,d,stroke:"#ac91ff",fill:"none",strokeWidth:1.85,vectorEffect:"non-scaling-stroke",strokeLinejoin:"round"}))),
    spotY!=null&&h("i",{className:"mpSpot153",style:{top:spotY+"%"}}),
    visible.map((p,i)=>h("i",{className:"mpPoint153",key:p.day,"data-expiry":p.day,"data-active":i===shown,
      style:{left:p.x+"%",top:(p.upper??50)+"%",height:(p.lower-p.upper)+"%"}},
      p.low===null?h("span",null,"—"):h(A.Fragment,null,h("b",null),p.low!==p.high&&h("b",{style:{top:"100%"}})))));
 const dates=visible.length<3?visible:[visible[0],visible[Math.floor((visible.length-1)/2)],visible.at(-1)];
 return h("section",{className:"panel mp153","aria-label":"만기별 맥스페인"},
   h("div",{className:"head152"},h("h3",null,"만기별 맥스페인"),
    total>5&&h("div",{className:"modes149"},mode(false,"전체"),mode(true,"확대"))),
   h("div",{className:"mpHead153"},h("small",null,root+" · "+(start+shown+1)+" / "+total+" 만기"),
     hasPrice&&h("small",{className:"mpGold153"},"현재가 $"+amount(price))),
   ticks.length?h("div",{className:"mpAxis153"},
    h("div",{className:"mpTicks153"},ticks.map((n,i)=>h("span",{key:i},fmt149(n,ticks[0]-ticks[4]<1?4:2)))),
    panel,h("div",{className:"mpDates153"},dates.map((p,i)=>
      h("span",{key:p.day,style:{left:p.x+"%",transform:"translateX(-"+(dates.length===1?50:i*100/(dates.length-1))+"%)"}},short(p.day))))):
    h("p",null,"콜·풋 OI가 모두 확인되는 만기가 필요합니다."),
   h("div",{className:"mpRead153"},
    nav(-1,"이전 만기","‹"),h("div",null,h("span",null,date(point.day)+" 만기"),
      h("strong",null,point.low===null?"OI 부족":"$"+range(point,amount)),
      hasPrice&&point.low!==null&&h("small",null,"현재가 대비 "+range(point,pct))),nav(1,"다음 만기","›")));
}
