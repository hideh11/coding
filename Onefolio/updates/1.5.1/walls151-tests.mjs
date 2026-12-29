// node walls151-tests.mjs /path/to/assets/www/app.js
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const source=readFileSync(process.argv[2]||new URL('walls151.js',import.meta.url),'utf8');
function extract(name){
  const start=source.indexOf('function '+name+'(');
  const end=source.indexOf('\n}',start);
  assert.ok(start>=0&&end>start, 'Cannot find '+name);
  return source.slice(start,end+2);
}
const model=Function('return '+extract('wallData151'))();
const row=(strike,call,put,gex)=>({strike,call:{oi:call},put:{oi:put},gex});
const rows=[row(95,12,7,5000),row(110,1,13,-930),row(100,8,13,-300)];
const result=model(rows,104);
assert.deepEqual(result.page.map(x=>x.strike),[110,100,95]);
assert.equal(result.scale,13);
assert.equal(result.left.strike,100);
assert.equal(result.right.strike,95);
assert.equal(result.active.strike,100);
assert.equal(result.closestSpot,100);
assert.ok(Math.abs(result.line-100*1.1/3)<1e-9);
assert.equal(model(rows,100).line,50);
assert.equal(model(rows,112).above,true);
assert.equal(model(rows,112).line,null);
assert.equal(model(rows,50).below,true);
assert.equal(model(rows,50).line,null);
assert.equal(model(rows,NaN).line,null);
assert.equal(model(rows,0).closestSpot,null);
assert.deepEqual(rows.map(x=>x.strike),[95,110,100]);
const net=model(rows,104,null,true);
assert.equal(net.left.strike,110);
assert.equal(net.right.strike,95);
assert.equal(net.scale,5000);
assert.deepEqual(net.page.map(x=>[x.l,x.r]),[[930,0],[300,0],[0,5000]]);
const gaps=[row(80,null,undefined,500),row(81,1.56,-1,10),row(82,NaN,Infinity),row(0,5,8,12)];
assert.equal(model(gaps,81),null);
const half=[...gaps,row(85,5,null,1000)];
assert.equal(model(half,85).hasGex,false);
assert.equal(model(half,85).page[0].l,null);
assert.equal(model(half,85,null,true),null);
const zero=model([row(98,0,0,0)],98);
assert.equal(zero.hasGex,true);
assert.equal(zero.scale,0);
assert.equal(zero.left,null);
assert.equal(zero.right,null);
assert.equal(zero.line,50);
const many=Array.from({length:35},(_,i)=>row(6200+5*i,10+i,36-i,i-17));
const start=model(many,6283.90);
assert.equal(start.page.length,15);
assert.equal(start.start,10);
assert.equal(start.active.strike,6285);
assert.equal(model(many,6283.90,start.previous).start,0);
assert.equal(model(many,6283.90,start.next).start,20);

// Render and re-render the actual component, retaining hook state between taps.
// No browser, live provider, or brokerage account is required for this test.
function mount(props){
  const hooks=[];
  let cursor=0;
  const A={
    createElement:(type,attrs,...children)=>({type,attrs:attrs||{},children:children.flat()}),
    useState(initial){
      const idx=cursor++;
      if(idx===hooks.length)hooks.push(initial);
      return [hooks[idx],value=>hooks[idx]=value];
    }
  };
  const format=n=>Number.isFinite(n)?String(n):'—';
  const Walls=Function('A','wallData151','fmt149','compact149','return '+extract('Walls151'))(A,model,format,format);
  return ()=>{cursor=0;return Walls(props)};
}
const find=(view,predicate)=>!view?.children?null:predicate(view)?view:
  view.children.reduce((v,c)=>v||find(c,predicate),null);
const by=(view,cls)=>find(view,n=>n.attrs.className===cls);
const read=view=>by(view,'wRead151').children.map(n=>n.children[0]);
const strike=(view,k)=>find(view,n=>n.attrs['data-strike']===k);
assert.equal(mount({rows:gaps,price:81})(),null);
const one=mount({rows:half,price:85})();
assert.equal(by(one,'wModes151').children[1].attrs.disabled,true);
assert.deepEqual(read(one),['행사가 85','순 GEX — USD','풋 —','콜 5']);
const render=mount({rows:many,price:6283.90});
let view=render();
assert.equal(strike(view,6285).attrs['aria-pressed'],true);
strike(view,6250).attrs.onClick();
view=render();
assert.equal(strike(view,6250).attrs['aria-pressed'],true);
assert.ok(strike(view,6320),'Tapping a bar must not recenter the page');
assert.deepEqual(read(view),['행사가 6250','순 GEX -7 USD','풋 26','콜 20']);
by(view,'wModes151').children[1].attrs.onClick();
view=render();
assert.equal(by(view,'wModes151').children[1].attrs['aria-pressed'],true);
assert.equal(strike(view,6250).attrs['aria-pressed'],true);
by(view,'wSpot151').attrs.onClick();
view=render();
assert.equal(strike(view,6285).attrs['aria-pressed'],true);
by(view,'wTop151 wPage151').children[2].attrs.onClick();
view=render();
assert.equal(by(view,'wLine151'),null);
assert.ok(strike(view,6200));
const controlled={rows,price:104,selected:100,onPick:k=>controlled.selected=k};
const draw=mount(controlled);
strike(draw(),110).attrs.onClick();
assert.equal(controlled.selected,110);
assert.deepEqual(read(draw()),['행사가 110','순 GEX -930 USD','풋 13','콜 1']);
console.log('PASS Onefolio OI/GEX distributions, missing data, underlying marker, pagination and tap details');
