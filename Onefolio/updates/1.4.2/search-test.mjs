// Run on the patched APK's assets/www/app.js. No broker traffic.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync(process.argv[2]||'app.js','utf8');
const start=source.indexOf('function QL({onSelect:'),end=source.indexOf('var o=pa(_l()',start);
assert(start>=0&&end>start);
let state=[],cursor=0,pending=[],nodes=[],calls=[],selected;
const Me={
 useState(x){const idx=cursor++;if(!(idx in state))state[idx]=x;return [state[idx],v=>state[idx]=typeof v==='function'?v(state[idx]):v]},
 useMemo:f=>f(),
 useEffect(f,deps){const idx=cursor++;if(JSON.stringify(deps)!==state[idx]){state[idx]=JSON.stringify(deps);pending.push(f)}}
};
function element(tag,props){return {tag,...props}}
const N={jsx:element,jsxs:element,Fragment:'f'};
async function ZL(req){
 if(req.action==='products')return {products:Array.from({length:12},(_,i)=>({kind:'option-us',symbol:'SYM'+i,exchange:'EX',name:'Company'+i,expiries:['2030-12']}))};
 calls.push(req.offset);
 const total=req.query?1:103;
 return {...req,total,strikes:[100],items:Array.from({length:Math.min(req.limit,total-req.offset)},(_,i)=>({kind:req.kind,symbol:'C'+(req.offset+i),strike:100}))};
}
const QL=new Function('Me','N','ZL','Cn','yl','ut','Pt','xl','YL','one114Title','one114Meta','setTimeout',source.slice(source.indexOf('const names116='),source.indexOf('function one114Title('))+';return '+source.slice(start,end))(Me,N,ZL,x=>x.symbol,'i','i','i','i',String,x=>x.symbol,x=>String(x.strike),f=>{f();return 0});
function walk(x){if(Array.isArray(x))x.forEach(walk);else if(x&&typeof x==='object'){nodes.push(x);walk(x.children)}}
async function render(){
 for(let i=0;i<4;i++){
 cursor=0;nodes=[];
 walk(QL({kind:'option-us',onSelect:x=>selected=x}));
 pending.splice(0).forEach(f=>f());
 await new Promise(ok=>setImmediate(ok));
 }
}
const css=cls=>nodes.filter(n=>n.className?.split(' ').includes(cls));
async function click(el){assert(el&&!el.disabled);el.onClick();await render()}
await render();
assert.equal(css('overseas-product').length,5);
await click(css('of-pages')[0].children[2]);await click(css('of-pages')[0].children[2]);
assert.equal(css('overseas-product').length,2);
assert(css('of-pages')[0].children[2].disabled);
css('overseas-search')[0].children[1].onChange({target:{value:'SYM1'}});await render();
assert.equal(css('overseas-product').length,3);
await click(css('overseas-product')[0]);assert.equal(css('overseas-product').length,0);
assert.equal(css('overseas-contract').length,5);
for(let page=1;page<=20;page++)await click(css('of-pages')[0].children[2]);
assert.deepEqual(calls,[0,100]);assert.equal(css('overseas-contract').length,3);
await click(css('overseas-contract')[2].children.at(-1));assert.equal(selected.symbol,'C102');
await click(css('of-fold')[0]);assert.equal(css('overseas-contract').length,0);
await click(css('of-fold')[0]);assert.equal(css('overseas-contract').length,3);
await click(css('of-pages')[0].children[0]);assert.equal(css('overseas-contract').length,5);
css('overseas-contract-search')[0].children[1].onChange({target:{value:'C0'}});await render();
assert.equal(css('overseas-contract').length,1);
console.log('PASS product and contract pagination, batch switch, selection, folding and filter reset');
