// node drag152-tests.mjs /path/to/assets/www/app.js
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const source=readFileSync(process.argv[2]||new URL('walls152.js',import.meta.url),'utf8');
function extract(name){
 const a=source.indexOf('function '+name+'('),b=source.indexOf('\n}',a);
 assert.ok(a>=0&&b>a,name);
 return source.slice(a,b+2);
}
const format=n=>Number.isFinite(n)?String(n):'—';
const states=[];
let idx;
const A={
 createElement:(tag,attrs,...nodes)=>({tag,attrs:attrs||{},nodes:nodes.flat()}),
 useState(value){
   const i=idx++;
   if(i===states.length)states.push(value);
   return [states[i],v=>states[i]=v];
 }
};
const render=Function('A','fmt149','compact149',extract('wallData151')+'\n'+extract('Walls151')+'\nreturn Walls151')(A,format,format);
const find=(node,f)=>!node?.nodes?null:f(node.attrs)?node.attrs:node.nodes.reduce((r,n)=>r||find(n,f),null);
const fake={scrollTop:0,dataset:{},setPointerCapture:id=>{fake.id=id}};
const choices=[];
const props={
 rows:Array.from({length:150},(_,i)=>({strike:100+i,call:{oi:i},put:{oi:150-i},gex:i-75})),
 price:175.2,selected:175,levels:{support:172,resistance:178,squeezeDown:172,squeezeUp:178,pain:176},
 onPick:k=>{choices.push(k);props.selected=k}
};
let view,plot;
function draw(){
 idx=0;view=render(props);
 plot=find(view,x=>x.className==='wPlot151');
 plot.ref(fake);
}
draw();
for(const name of Object.keys(props.levels))assert(find(view,x=>x['data-level']===name));
assert.equal(find(view,x=>x['data-strike']===172)['aria-label'].includes('지지 후보 · 하방 스퀴즈 관찰'),true);
props.levels.painHigh=177;
draw();
assert(find(view,x=>x['data-level']==='painHigh'));
assert(find(view,x=>x['data-strike']===177)['aria-label'].includes('맥스페인 상단'));
const original=fake.scrollTop;
const down={currentTarget:fake,target:{closest:()=>fake},pointerId:9,pointerType:'mouse',isPrimary:true,button:0,clientY:200};
plot.onPointerDown(down);
plot.onPointerMove({...down,buttons:1,clientY:198});
assert.equal(fake.scrollTop,original);
plot.onPointerMove({...down,buttons:1,clientY:95});
assert.equal(fake.scrollTop,original+105);
plot.onScroll(down);
draw();
plot.onPointerUp(down);
let blocked=false;
plot.onClickCapture({detail:1,stopPropagation(){blocked=true},preventDefault(){}});
assert.equal(blocked,true);
assert.deepEqual(choices,[]);
props.jumpRevision=1;
draw();
assert.equal(fake.scrollTop,original);
fake.scrollTop=original+105;plot.onScroll(down);draw();
find(view,x=>x['data-strike']===170).onClick();
draw();
assert.deepEqual(choices,[170]);
assert.equal(fake.scrollTop,original+105);
find(view,x=>x['aria-pressed']===false&&!x['data-strike']).onClick();
draw();
assert.equal(fake.scrollTop,original+105);
assert.equal(find(view,x=>x['data-strike']===170)['aria-pressed'],true);
plot.onPointerDown(down);
plot.onPointerMove({...down,clientY:340,buttons:1});
plot.onPointerCancel(down);
plot.onScroll(down);
draw();
assert.equal(fake.scrollTop,original-35);
assert.equal(fake.dataset.drag,undefined);
find(view,x=>x.className==='wSpot151').onClick();
draw();
assert.equal(fake.scrollTop,original);
assert.equal(props.selected,175);
props.selected=105;
draw();
assert.equal(fake.scrollTop,135*35);
props.selected=248;
draw();
assert.equal(fake.scrollTop,0);
assert.equal(find(view,x=>x.className==='wLine151'),null);
console.log('PASS OI/GEX scroll limits, drag vs tap, mode anchor, jump to spot, external strike selection and overlapping levels');
