function stamp148(ms){
  return local141("America/New_York",ms).slice(5,16).replace("-","/").replace("T"," ");
}
function number148(v){
  return Number.isFinite(v)?v.toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";
}
function futureRow148(spec,data,open){
  const contract=data?.contract??front148(spec.root,Date.now());
  const pct=data?.changePercent;
  return o.jsx("div",{className:"line114",children:
    o.jsxs("button",{type:"button",className:"ticker114",onClick:open,children:[
      o.jsxs("span",{children:[
        o.jsx("b",{children:spec.name}),
        o.jsx("small",{children:spec.root+" · "+contract.caption})
      ]}),
      o.jsxs("span",{className:"value148",children:[
        o.jsx("strong",{children:number148(data?.price)}),
        Number.isFinite(data?.price)&&o.jsx("small",{children:stamp148(data.ms)+" ET"})
      ]}),
      o.jsx("span",{className:!Number.isFinite(pct)?"":pct>0?"up":pct<0?"down":"",
        children:Number.isFinite(pct)?Es(pct)+"%":"—"})
    ]})},spec.root);
}
function plot148({rows}){
  const [chosen,setChosen]=A.useState(null);
  const {ref,width}=VL();
  const h=218,left=7,right=width-76,top=15,bottom=h-30;
  const prices=rows.map(row=>row.price);
  const lo=Math.min(...prices),hi=Math.max(...prices);
  const padding=Math.max(0.5,(hi-lo)*.08),low=lo-padding,high=hi+padding;
  const x=i=>left+(right-left)*(rows.length===1 ? 0.5 : i/(rows.length-1));
  const y=p=>top+(bottom-top)*(high-p)/(high-low);
  const point=i=>x(i).toFixed(2)+" "+y(rows[i].price).toFixed(2);
  const pos=chosen===null?rows.length-1:Math.min(chosen,rows.length-1),selected=rows[pos];
  const line=[],gaps=[];
  for(let i=0;i<rows.length;i++){
    const gap=i>0&&rows[i].ms-rows[i-1].ms>15*minute148;
    line.push((i===0||gap?"M":"L")+point(i));
    if(gap)gaps.push("M"+point(i-1)+"L"+point(i));
  }
  const seek=event=>{
    const rect=event.currentTarget.getBoundingClientRect();
    const px=(event.clientX-rect.left)*width/rect.width;
    setChosen(Math.max(0,Math.min(rows.length-1,Math.round((px-left)/(right-left)*(rows.length-1)))));
  };
  const key=event=>{
    if(event.key==="ArrowLeft"||event.key==="ArrowRight"){
      event.preventDefault();
      setChosen(Math.max(0,Math.min(rows.length-1,pos+(event.key==="ArrowLeft"?-1:1))));
    }else if(event.key==="Escape")setChosen(null);
  };
  const axis=[0,1,2,3,4].map(i=>{
    const v=high-(high-low)*i/4;
    return o.jsxs("g",{children:[
      o.jsx("line",{x1:left,x2:right,y1:y(v),y2:y(v),stroke:"var(--line)"}),
      o.jsx("text",{x:width-1,y:y(v)+4,textAnchor:"end",children:number148(v)})
    ]},i);
  });
  const ticks=rows.length===1?[0]:[...new Set([0,Math.floor((rows.length-1)/2),rows.length-1])];
  return o.jsxs("div",{ref,className:"plot148",children:[
    o.jsxs("div",{className:"read148",children:[
      o.jsx("strong",{children:number148(selected.price)}),
      o.jsx("time",{dateTime:new Date(selected.ms).toISOString(),children:stamp148(selected.ms)+" ET"})
    ]}),
    o.jsxs("svg",{width:"100%",viewBox:"0 0 "+width+" "+h,tabIndex:0,role:"img",
      "aria-label":"최근 1주 "+stamp148(rows[0].ms)+" ~ "+stamp148(rows.at(-1).ms)+" ET · "+number148(rows.at(-1).price),
      onPointerDown:seek,onPointerMove:seek,onPointerLeave:()=>setChosen(null),onBlur:()=>setChosen(null),onKeyDown:key,
      children:[...axis,
        o.jsx("path",{d:gaps.join(" "),fill:"none",stroke:"#8392b8",strokeDasharray:"2 5",strokeOpacity:.65}),
        o.jsx("path",{d:line.join(" "),fill:"none",stroke:"#71aaff",strokeWidth:1.9,strokeLinejoin:"round",strokeLinecap:"round"}),
        ...ticks.map(i=>o.jsx("text",{x:x(i),y:h-7,textAnchor:i===0?"start":i===rows.length-1?"end":"middle",children:stamp148(rows[i].ms).slice(0,5)},i)),
        o.jsx("line",{x1:x(pos),x2:x(pos),y1:top,y2:bottom,stroke:"#91b8fc",strokeDasharray:"3 4",opacity:.55}),
        o.jsx("circle",{cx:x(pos),cy:y(selected.price),r:4,fill:"#92beff",stroke:"#1b2f59",strokeWidth:1.3})
      ]})
  ]});
}
function chart148({spec,data,close}){
  return o.jsxs("section",{className:"panel chart148",children:[
    o.jsxs("div",{className:"panel-title",children:[
      o.jsx("h3",{children:spec.name}),
      o.jsx("span",{children:"1주"}),
      o.jsx("button",{className:"button",onClick:close,children:"닫기"})
    ]}),
    data?.rows?.length?o.jsx(plot148,{rows:data.rows},data.contract.symbol):
      o.jsx(KL,{height:210,label:data?"시세 없음":"조회 중…"})
  ]});
}
