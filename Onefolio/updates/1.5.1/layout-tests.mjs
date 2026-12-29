// Offline stock option panel fixture. Pass JS and CSS extracted from the APK.
// Set ONEFOLIO_HTML to write a standalone self-testing HTML page for any browser.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync(process.argv[2]||'app.js','utf8');
const css=readFileSync(process.argv[3]||(existsSync('layout.css')?'layout.css':'app.css'),'utf8');
const start=source.indexOf('Yv=(0,o.jsxs)("section",{className:"panel contract-builder"'),end=source.indexOf(',ag=Object.entries(',start);
assert(start>=0&&end>start);
const panel=source.slice(start+3,end);
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const html=nodes=>Array.isArray(nodes)?nodes.map(html).join(''):!nodes?'':String(nodes);
function el(tag,p){
 if(tag==='tag')return el('span',{className:'tag',children:p.children});
 if(tag==='icon')return '<svg width="18" height="18"></svg>';
 const attrs=['className','value','type','min','step'].filter(k=>p[k]!=null).map(k=>' '+(k==='className'?'class':k)+'="'+esc(p[k])+'"').join('');
 return '<'+tag+attrs+'>'+html(p.children)+(tag==='input'?'':'</'+tag+'>');
}
const render=new Function('o','pi','Sa','Pt','yl',`
 const stockDates151=new WeakMap(),page151=0,turn151=()=>{},Dn="kis",ro="IBM",ql="call",Rd="2027-06",lo="400",Oh=false,_t="",Mh="",Vv=()=>{},Iv=[{kind:"option-us"}],
 one114Class=()=>"옵션",one114Title=()=>"IBMM27C400.0",one114Meta=()=>"IBM C, 27-06 (월), 400";
 return ${panel}`);
const markup=render({jsx:el,jsxs:el},'<select><option>테스트용 모의 장문 계좌명 · 08 · 실전</option></select>','tag','icon','icon');
assert.equal((markup.match(/<label/g)||[]).length,4);
assert(markup.includes('type="month"')&&markup.includes('type="number"')&&markup.includes('상장 옵션 조회'));
assert(css.includes('.contract-builder>.contract-fields{grid-template-columns:repeat(2,minmax(0,1fr))'));
assert(css.includes('.contract-builder>.contract-fields>label{min-width:0;max-width:100%'));
assert(css.includes('.contract-builder>.contract-fields{grid-template-columns:minmax(0,1fr)'));
assert(css.includes('.contract-builder>.contract-fields>.button{grid-column:1/-1}'));
assert(css.includes('.contract-builder>.contract-result>div{min-width:0}'));
const widths=[320,360,375,384,412,480,600,700,768,920,1120,1121,1440];
if(process.env.ONEFOLIO_HTML){
 const doc='<meta charset="utf-8"><style>'+css+'</style><div class="main-shell"><main>'+markup+'</main></div>';
 const tests=widths.map(w=>'<iframe width="'+w+'" height="1150" style="border:0" srcdoc="'+esc(doc)+'"></iframe>').join('');
 writeFileSync(process.env.ONEFOLIO_HTML,'<!doctype html><meta charset="utf-8"><title>Layout checks</title><pre id="log"></pre>'+tests+`<script>
 window.onload=function(){
  const failures=[];
  for(const frame of document.querySelectorAll('iframe')){
   const doc=frame.contentDocument;
   const panel=doc.querySelector('.contract-builder').getBoundingClientRect();
   const fields=doc.querySelector('.contract-fields').getBoundingClientRect();
   const btn=doc.querySelector('.contract-fields button').getBoundingClientRect();
   const labels=[...doc.querySelectorAll('.contract-fields label')].map(el=>el.getBoundingClientRect());
   if((labels[0].top===labels[1].top)!=(+frame.width>374))failures.push([frame.width,'grid']);
   if(+frame.width<=1120 && (btn.left>labels[0].left+1 || btn.right<labels[1].right-1))failures.push([frame.width,'btn']);
   for(const el of doc.querySelectorAll('button,input,select,label,.contract-result,.contract-fields')){
    const box=el.getBoundingClientRect();
    if(!box.width||box.left<panel.left-1||box.right>panel.right+1||box.bottom>panel.bottom+1)failures.push([frame.width,el.tagName,box.left,box.right,panel.right]);
   }
   if(btn.bottom>fields.bottom+1)failures.push([frame.width,'height']);
  }
  document.querySelector('#log').textContent=failures.length?JSON.stringify(failures):"PASS widths: "+[...document.querySelectorAll('iframe')].map(f=>f.width).join(',');
 };
 </script>`);
}
console.log('PASS stock option panel structure and responsive CSS rules');
