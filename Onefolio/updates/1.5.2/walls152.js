// One expiry at a time. Signed bars represent paired net gamma exposure.
// OI counts are unsigned on both sides, including zero. Never infer a leg.
function wallData151(rows,price,focus,net=false,count=15){
 const valid=x=>Number.isSafeInteger(x)&&x>=0;
 const list=[];
 let left=null,right=null,hasGex=false;
 for(const row of rows){
   const strike=row.strike;
   if(!Number.isFinite(strike)||strike<=0)continue;
   const call=valid(row.call?.oi)?row.call.oi:null;
   const put=valid(row.put?.oi)?row.put.oi:null;
   if(call===null&&put===null)continue;
   const gex=call!==null&&put!==null&&Number.isFinite(row.gex)?row.gex:null;
   if(gex!==null)hasGex=true;
   if(net&&gex===null)continue;
   const l=net?Math.max(0,-gex):put,r=net?Math.max(0,gex):call;
   const p={strike,call,put,gex,l,r};
   list.push(p);
   // For ties, prefer the strike closest to the current underlying.
   const closer=q=>Number.isFinite(price)&&Math.abs(strike-price)<Math.abs(q.strike-price);
   if(l>0&&(!left||l>left.l||l===left.l&&closer(left)))left=p;
   if(r>0&&(!right||r>right.r||r===right.r&&closer(right)))right=p;
 }
 if(!list.length)return null;
 list.sort((a,b)=>b.strike-a.strike);
 const spot=Number.isFinite(price)&&price>0?price:null;
 const nearest=target=>target==null?Math.floor(list.length/2):list.reduce((i,p,j)=>
   Math.abs(p.strike-target)<Math.abs(list[i].strike-target)?j:i,0);
 const start=Math.max(0,Math.min(list.length-count,nearest(focus??spot)-Math.floor(count/2)));
 const page=list.slice(start,start+count);
 const scale=page.reduce((max,p)=>Math.max(max,p.l??0,p.r??0),0);
 const above=spot!==null&&spot>page[0].strike,below=spot!==null&&spot<page.at(-1).strike;
 // Interpolate across actual adjacent strikes even when tick steps change.
 let line=null;
 if(spot!==null&&!above&&!below){
   const idx=page.findIndex(p=>p.strike<=spot);
   if(idx>=0){
     const high=page[idx-1]?.strike,low=page[idx].strike;
     line=(idx+.5-(idx?(spot-low)/(high-low):0))*100/page.length;
   }
 }
 return {list,page,spot,line,above,below,left,right,scale,start,hasGex,
   active:list[nearest(focus??spot)],
   next:start+count<list.length?list[Math.min(list.length-1,start+count+Math.floor(count/2))].strike:null,
   previous:start>0?list[Math.max(0,start-count+Math.floor(count/2))].strike:null,
   closestSpot:spot===null?null:list[nearest(spot)].strike};
}
function Walls151({rows,price,selected:choice,onPick,levels={},jumpRevision=0}){
 const h=A.createElement,[gamma,setGamma]=A.useState(false),[pin,locate]=A.useState(null);
 const [own,setOwn]=A.useState(null);
 // Keep the scrolling element stable across rerenders and let the OS
 // handle touch momentum, mouse wheels, and scrolling into the surrounding page.
 const [motion]=A.useState({});
 const selected=choice??own;
 const change=k=>{if(choice==null)setOwn(k);onPick?.(k)};
 const anchored=pin&&pin.selected===selected&&pin.jumpRevision===jumpRevision;
 const focus=anchored?pin.focus:selected;
 const data=wallData151(rows,price,focus,gamma)||gamma&&wallData151(rows,price,focus);
 if(!data)return null;
 const net=gamma&&data.hasGex;
 const {page,list,line,spot,left,right,start,scale}=data;
 const current=list.find(p=>p.strike===selected)||data.active;
 const step=35,maximum=list.length-page.length,inner=Math.floor(page.length/2);
 const first=Math.max(start-14,0),end=Math.min(list.length,start+page.length+14);
 const centerAt=el=>list[Math.min(maximum,Math.max(0,Math.round(el.scrollTop/step)))+inner].strike;
 const position=el=>{
   if(!el)return;
   if(el!==motion.plot||motion.pending||motion.revision!==jumpRevision||motion.size!==list.length||
      !anchored&&motion.start!==start){
     el.scrollTop=start*step;
   }
   motion.plot=el;motion.start=start;motion.pending=false;
   motion.revision=jumpRevision;motion.size=list.length;
 };
 const scroll=e=>{
   const el=e.currentTarget,target=centerAt(el);
   if(target!==page[inner].strike)locate({jumpRevision,selected,focus:target});
 };
 const down=e=>{
   if(!e.isPrimary||e.button!==0)return;
   motion.block=false;
   if(e.pointerType!=="mouse"||!maximum)return;
   const el=e.currentTarget;
   motion.drag={id:e.pointerId,y:e.clientY,top:el.scrollTop};
   e.target.closest("button")?.setPointerCapture(e.pointerId);
 };
 const move=e=>{
   const d=motion.drag;
   if(!d||d.id!==e.pointerId)return;
   if(!e.buttons){motion.drag=null;return}
   if(!motion.block&&Math.abs(d.y-e.clientY)<5)return;
   const el=e.currentTarget;
   if(!motion.block){el.setPointerCapture(e.pointerId);el.dataset.drag="true";motion.block=true}
   el.scrollTop=d.top+d.y-e.clientY;
 };
 const finish=e=>{
   if(motion.drag?.id===e.pointerId){
     motion.drag=null;delete e.currentTarget.dataset.drag;
   }
 };
 const click=e=>{
   if(motion.block&&e.detail){motion.block=false;e.stopPropagation();e.preventDefault()}
 };
 const range=levels?.painHigh>levels?.pain;
 const tags=[
   ["support","지지","지지 후보"],["resistance","저항","저항 후보"],
   ["squeezeUp","SQ↑","상방 스퀴즈 관찰"],["squeezeDown","SQ↓","하방 스퀴즈 관찰"],
   ["pain",range?"MP↑":"MP",range?"맥스페인 하단":"맥스페인"],...(range?[["painHigh","MP↓","맥스페인 상단"]]:[])
 ];
 const label=k=>fmt149(k,4);
 const size=n=>Number.isFinite(n)?compact149(n).replace(/^\+/,""):"—";
 const jump=k=>{if(k!=null){motion.pending=true;locate({jumpRevision,selected:k,focus:k});change(k)}};
 const tap=k=>{locate({jumpRevision,selected:k,focus:motion.plot?centerAt(motion.plot):page[inner].strike});change(k)};
 const mode=(flag,text)=>h("button",{type:"button","aria-pressed":net===flag,
   disabled:flag&&!data.hasGex,onClick:()=>{motion.pending=true;setGamma(flag);locate({jumpRevision,selected,focus:page[inner].strike})}},text);
 const peak=(p,side,name)=>h("button",{type:"button",className:side?"wCall151":"wPut151",
   disabled:!p,onClick:()=>jump(p?.strike)},
   h("span",null,name),h("strong",null,label(p?.strike)),
   h("small",null,p?net?compact149(p.gex)+" USD":fmt149(side?p.call:p.put,0)+"계약":"—"));
 const bar=(value,side,major)=>h("span",{className:side?"wCall151":"wPut151"},
   value===null?h("em",null,"—"):value>0&&scale>0?h("i",{className:major?"wPeak151":"",
     style:{width:Math.min(100,value/scale*100)+"%"}}):null);
 const exposure=n=>Number.isFinite(n)?(n>0?"+":"")+fmt149(n,2):"—";
 return h("section",{className:"panel walls151","aria-label":"행사가별 미결제약정과 감마 노출"},
   h("div",{className:"wTop151"},h("h3",null,net?"순 감마 노출":"미결제약정"),
     h("div",{className:"wModes151"},mode(false,"콜·풋 OI"),mode(true,"GEX"))),
   h("div",{className:"wPeaks151"},
     peak(left,false,net?"음의 GEX 최대":"풋월"),
     h("button",{type:"button",className:"wSpot151",disabled:spot===null,onClick:()=>jump(data.closestSpot)},
       h("span",null,"기초자산"),h("strong",null,(data.above?"↑ ":data.below?"↓ ":"")+fmt149(spot,2)),
       h("small",null,"현재가")),
     peak(right,true,net?"양의 GEX 최대":"콜월")),
   h("div",{className:"wLegend151"},h("span",null,"행사가"),
     h("span",{className:"wPut151"},net?"− GEX":"풋"),
     h("span",{className:"wCall151"},net?"+ GEX":"콜")),
   h("div",{className:"wPlot151",ref:position,tabIndex:maximum?0:undefined,role:"region",
     "aria-label":"행사가별 차트"+(maximum?" · 위아래로 스크롤":""),
     style:{"--step152":step+"px",height:step*page.length+"px"},
     onScroll:scroll,onPointerDown:down,onPointerMove:move,onPointerUp:finish,onPointerCancel:finish,
     onClickCapture:click,"data-scroll":maximum?"yes":"no"},
     h("div",{className:"wBody152",style:{height:list.length*step+"px",paddingTop:first*step+"px"}},
       list.slice(first,end).map(p=>{
         const flags=tags.filter(([key])=>levels?.[key]===p.strike);
         const names=flags.map(t=>t[2]).join(" · ");
         return h("button",{key:p.strike,type:"button","data-strike":p.strike,
           "aria-label":"행사가 "+label(p.strike)+(net?" 순 감마 노출 "+exposure(p.gex)+" USD":" 풋 "+fmt149(p.put,0)+" 콜 "+fmt149(p.call,0))+(names?" · "+names:""),
           "aria-pressed":p.strike===current.strike,onClick:()=>tap(p.strike)},
           h("span",{className:"wLabel152"},h("b",null,label(p.strike)),
             flags.length>0&&h("span",{className:"wTags152",title:names,"aria-hidden":true},
               flags.map(([key,short])=>h("span",{key,"data-level":key},short)))),
           bar(p.l,false,p===left),bar(p.r,true,p===right));
       }),
       line!==null&&h("div",{className:"wLine151",style:{top:(start+line*page.length/100)*step+"px"},"aria-hidden":true}))),
   h("div",{className:"wScale151"},h("span",null,net?"USD / 1%":"계약"),
     h("span",null,(net&&scale?"−":"")+size(scale)),h("span",null,"0"),h("span",null,(net&&scale?"+":"")+size(scale))),
   h("div",{className:"wRead151","aria-live":"polite"},
     h("b",null,"행사가 "+label(current.strike)),h("span",null,"순 GEX "+exposure(current.gex)+" USD"),
     h("span",{className:"wPut151"},"풋 "+fmt149(current.put,0)),h("span",{className:"wCall151"},"콜 "+fmt149(current.call,0))),
   list.length>page.length&&h("div",{className:"wTop151 wPage151"},
     h("button",{type:"button",disabled:data.previous==null,onClick:()=>jump(data.previous)},"↑ 높은 행사가"),
     h("small",null,(start+1)+"~"+(start+page.length)+" / "+list.length),
     h("button",{type:"button",disabled:data.next==null,onClick:()=>jump(data.next)},"↓ 낮은 행사가")));
}
