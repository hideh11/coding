import {MIN,calculate} from './model.mjs';
const $=id=>document.getElementById(id);
const nf=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
export const fmt=x=>Number.isFinite(x)?nf.format(x):'—';
export const signed=x=>x>0?'+'+fmt(x):fmt(x);
const tz={timeZone:'Asia/Seoul',hourCycle:'h23',hour:'2-digit',minute:'2-digit'};
const short=new Intl.DateTimeFormat('en-GB',tz);
const long=new Intl.DateTimeFormat('en-GB',{...tz,second:'2-digit'});
const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit'});
export function clock(t,seconds=true){return (seconds?long:short).format(t)}
export function stamp(t){return date.format(t).split('/').reverse().join('.')+' '+clock(t)}
export function series(feed,key,c,settings,minutes){
  const last=feed.q;
  if(!last)return [];
  const from=last.t-minutes*MIN;
  const firstTick=feed.ticks[0]?.t??Infinity;
  const scale=minutes<=15?1000:minutes<=60?5000:minutes<=240?15000:MIN;
  const points=new Map();
  function append(p){
    if(p.t<from||p.t>last.t)return;
    const v=calculate(p.s,p.t,c,settings);
    if(v)points.set(Math.floor(p.t/scale),{s:v.s,es:v.es,t:p.t,proxy:p.proxy});
  }
  for(let p of feed.history){
    if(p.t+MIN>firstTick||p.t<from-MIN)continue;
    if(p.proxy&&(key!=='xyz'||feed.adjustment===undefined))continue;
    append({...p,s:p.s+(p.proxy?feed.adjustment:0),t:Math.min(p.t+MIN-1,last.t)});
  }
  for(let p of feed.ticks)append(p);
  append(last);
  return Array.from(points.values()).sort((a,b)=>a.t-b.t);
}
function spark(el,series,field){
  const values=series.map(x=>x[field]);
  if(values.length<3){el.innerHTML='';return}
  const hi=Math.max(...values),lo=Math.min(...values);
  let path='';
  for(let i=0;i<values.length;i++){
    let x=100*i/(values.length-1),y=hi===lo?20:37-34*(values[i]-lo)/(hi-lo);
    path+=(i?' L':'M')+x.toFixed(1)+' '+y.toFixed(1);
  }
  el.setAttribute('viewBox','0 0 100 40');
  el.setAttribute('preserveAspectRatio','none');
  el.innerHTML=`<defs><linearGradient id="${el.id}Fill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${path} L100 40 L0 40Z" stroke="none" fill="url(#${el.id}Fill)"/><path d="${path}" vector-effect="non-scaling-stroke" stroke-width="1.8"/>`;
}
const root=$('chart'),plot=$('plot'),tip=$('tooltip');
let cursor=null,active=[],dims=null;
function hover(){
  const line=$('cursor');
  if(!line||cursor===null||active.length<2){
    tip.hidden=true;if(line)line.setAttribute('visibility','hidden');return
  }
  const {W,H,field,x,y}=dims;
  const p=active.reduce((best,v)=>Math.abs(x(v.t)-cursor)<Math.abs(x(best.t)-cursor)?v:best);
  const px=x(p.t),py=y(p[field]);
  line.setAttribute('visibility','visible');
  line.innerHTML=`<path d="M${px} 6 V${H-32}" stroke="var(--muted)" stroke-dasharray="3 4"/><circle cx="${px}" cy="${py}" r="4.5" fill="var(--fg)" stroke="var(--paper)" stroke-width="2"/>`;
  tip.innerHTML=`<span>${stamp(p.t)} KST</span><div>ES 추정 <b>${fmt(p.es)}</b></div><div>${p.proxy?'보정 기준가':'기준가'} <b>${fmt(p.s)}</b></div>${p.proxy?'<span>과거 대체 구간</span>':''}`;
  tip.hidden=false;
  tip.style.top=Math.max(3,Math.min(H-tip.offsetHeight-28,py-55))+'px';
  tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,px>W/2?px-tip.offsetWidth-12:px+12))+'px';
}
root.addEventListener('pointermove',e=>{cursor=e.clientX-root.getBoundingClientRect().left;hover()});
root.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'){cursor=null;hover()}});
root.addEventListener('pointerdown',e=>{cursor=e.clientX-root.getBoundingClientRect().left;hover()});
root.addEventListener('blur',()=>{cursor=null;hover()});
root.addEventListener('keydown',e=>{
  if(e.key==='Escape'){cursor=null;hover();return}
  if(!['ArrowLeft','ArrowRight'].includes(e.key)||!active.length||!dims)return;
  e.preventDefault();const {x}=dims;
  let i=cursor===null?active.length-1:active.findIndex(p=>x(p.t)>=cursor-.001);
  if(i<0)i=active.length-1;
  cursor=x(active[Math.min(active.length-1,Math.max(0,i+(e.key==='ArrowLeft'?-1:1)))].t);
  hover();
});
export function renderChart(points,field,key,emptyText){
  const W=root.clientWidth,H=root.clientHeight,compact=W<495;
  const vals=points.map(p=>p[field]),n=vals.length;
  const hi=n?Math.max(...vals):NaN,lo=n?Math.min(...vals):NaN;
  const change=n>1?vals.at(-1)-vals[0]:NaN;
  $('high').textContent=fmt(hi);$('low').textContent=fmt(lo);
  $('change').textContent=signed(change);
  $('change').className=change>0?'up':change<0?'down':'';
  spark($('spotSpark'),points,'s');spark($('esSpark'),points,'es');
  active=points;
  const proxy=points.some(p=>p.proxy);
  $('chartNote').textContent=proxy?'접속 전은 XYZ 무기한 선물 1분봉을 보정한 추정치 · KST':'표시 구간 기준 · 한국 시간 (KST)';
  if(n<2||W<10||H<10){
    plot.innerHTML='';tip.hidden=true;
    $('empty').hidden=false;$('empty').textContent=emptyText;
    $('chartNote').textContent=n?stamp(points[0].t)+' KST':'';
    return;
  }
  $('empty').hidden=true;
  const right=W-(compact?66:80),top=12,bottom=H-33,left=4;
  const delta=Math.max(.5,hi-lo),ceiling=(hi+lo)/2+delta*.63,floor=(hi+lo)/2-delta*.63;
  const last=points.at(-1),tmin=points[0].t,tmax=last.t;
  const x=t=>left+(right-left-7)*(t-tmin)/(tmax-tmin||1);
  const y=v=>top+(ceiling-v)*(bottom-top)/(ceiling-floor);
  dims={W,H,field,x,y};
  const color=field==='es'?'var(--ind)':'var(--teal)';
  const end=y(last[field]);
  let markup=`<defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>`;
  for(let i=0;i<=4;i++){
    const v=ceiling-(ceiling-floor)*i/4,row=y(v);
    markup+=`<path stroke="var(--grid)" stroke-dasharray="3 4" d="M${left} ${row}H${right}"/>`;
    if(Math.abs(end-row)>20)markup+=`<text x="${W-4}" y="${row+4}" text-anchor="end" fill="var(--muted)">${fmt(v)}</text>`;
  }
  const ticks=compact?3:6;
  for(let i=0;i<ticks;i++){
    const t=Math.round(tmin+(tmax-tmin)*i/(ticks-1));
    const label=tmax-tmin<5*MIN?clock(t):clock(t,false);
    markup+=`<text x="${x(t)}" y="${H-7}" text-anchor="${i===0?'start':i===ticks-1?'end':'middle'}" fill="var(--muted)">${label}</text>`;
  }
  let group=[];
  function paint(){
    if(!group.length)return;
    const d=group.map((p,i)=>(i?'L':'M')+x(p.t).toFixed(2)+' '+y(p[field]).toFixed(2)).join('');
    const first=x(group[0].t),final=x(group.at(-1).t);
    markup+=`<path d="${d}L${final} ${bottom}H${first}Z" fill="url(#wash)"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${compact?1.9:2.25}"/>`;
    group=[];
  }
  for(const p of points){
    let before=group.at(-1);
    if(before&&(p.t-before.t>2.5*MIN||!!p.proxy!==!!before.proxy))paint();
    group.push(p);
  }
  paint();
  const split=points.find(p=>!p.proxy);
  if(proxy&&split){
    const sx=x(split.t);
    markup+='<path d="M'+sx+' '+top+' V'+bottom+'" stroke="var(--muted)" stroke-opacity=".6" stroke-dasharray="3 5"/>';
    if(sx>60)markup+='<text x="'+(sx-7)+'" y="'+(top+5)+'" fill="var(--sec)" text-anchor="end">접속 전</text>';
  }
  const ex=x(tmax);
  const tagColor=field==='es'?'#5949e8':'#008373';
  markup+=`<path stroke="${color}" stroke-opacity=".55" stroke-dasharray="4 5" d="M${left} ${end}H${right}"/>
    <circle cx="${ex}" cy="${end}" r="8" fill="${color}" opacity=".16"/><circle cx="${ex}" cy="${end}" r="4.5" fill="${color}" stroke="var(--paper)" stroke-width="1.8"/>
    <rect x="${right+3}" y="${end-12}" rx="5" width="${W-right-2}" height="24" fill="${tagColor}"/>
    <text x="${(right+W+4)/2}" y="${end+4.5}" font-weight="650" text-anchor="middle" fill="white">${fmt(last[field])}</text>
    <g id="cursor"></g>`;
  plot.innerHTML=markup;hover();
}
