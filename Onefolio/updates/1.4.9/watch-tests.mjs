import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(process.argv[2],'utf8');
const css=readFileSync(process.argv[3],'utf8');
const start=source.indexOf('function marketLine114('), end=source.indexOf('function index114(',start);
assert(start>=0&&end>start);
const el=(type,props)=>({type,props});
const line=new Function('o','one114Title','one114Meta','re','Es',source.slice(start,end)+';return marketLine114')({jsx:el,jsxs:el},d=>d.name,d=>d.detail,String,String);
const data=[['ABC','ABC · USD'],['Global Semiconductor Exchange Traded Fund','EXAMPLE · USD'],['SAMPLEZ30C5000','테스트 선물지수 C, 30-12-03, 5000 · Weekly']];
let opens=0,removals=0;
const rows=data.map(([name,detail],i)=>line({name,detail,symbol:name},{delayed:true,price:i===1?1234567.89:155.25,changePercent:2.42},()=>opens++,()=>removals++));
for(const row of rows){
 const [ticker,remove]=row.props.children;
 assert.equal(ticker.props.className,'ticker114');
 assert.equal(remove.props.className,'remove114');
 ticker.props.onClick();remove.props.onClick()
}
assert.equal(opens,3);assert.equal(removals,3);
assert(css.includes('.trading-layout.watch-layout119{grid-template-columns:minmax(0,1fr)}'));
assert(css.includes('.trading-book>.watch114 .ticker114>span:first-child{flex:0 0 100%'));
assert(css.includes('.watch114 .remove114{flex:0 0 auto'));
assert(source.includes('selected117&&f.kind===ri&&f.optionUnderlyingType!=="stock"?(jv?"trading-layout pricing123":"trading-layout"):"trading-layout watch-layout119"'));
const escape=x=>x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function html(x){
 if(Array.isArray(x))return x.map(html).join('');
 if(typeof x!=='object')return escape(String(x??''));
 return '<'+x.type+' class="'+(x.props.className||'')+'">'+html(x.props.children)+'</'+x.type+'>';
}
if(process.env.WATCH_FIXTURE){
 const body='<section class="panel watch114"><div class="panel-title"><button>관심종목 <span class="count">3</span></button><button class="icon-button">+</button></div>'+html(rows)+'</section>';
 const layout='<div class="trading-layout watch-layout119"><div class="trading-main"></div><div class="trading-book">'+body+'</div><div class="trading-order"><section class="panel">주문할 계약 선택</section></div></div>';
 const doc='<meta charset="utf-8"><style>'+css+'</style><div class="main-shell"><main>'+layout+body+'</main></div>';
 const frames=[320,360,384,412,540,600,700,768,960,1121,1440].map(w=>'<iframe width="'+w+'" height="1120" srcdoc="'+escape(doc)+'"></iframe>').join('');
 process.stdout.write('<!doctype html><meta charset="utf-8"><pre id="log"></pre>'+frames+`<script>
 window.onload=()=>{
  const errors=[];
  for(const frame of document.querySelectorAll('iframe')){
   const d=frame.contentDocument;
   const rect=x=>x.getBoundingClientRect();
   const book=rect(d.querySelector('.trading-book')),order=rect(d.querySelector('.trading-order'));
   if(+frame.width<=700&&order.top<book.bottom-1)errors.push([frame.width,'order overlap']);
   for(const row of d.querySelectorAll('.line114')){
    const ticker=row.firstElementChild,button=row.lastElementChild;
    if(rect(ticker).right>rect(button).left+1||rect(button).right>rect(row).right+1)errors.push([frame.width,'overlap']);
    if(rect(ticker.firstElementChild).width<65)errors.push([frame.width,'compressed name']);
    for(const child of ticker.children){
     if(rect(child).right>rect(ticker).right+1||child.scrollWidth>child.clientWidth+1)errors.push([frame.width,'overflow',child.textContent]);
    }
   }
  }
  document.querySelector('#log').textContent=errors.length?JSON.stringify(errors):'PASS 11 watch layouts';
 };
 </script>`);
}else console.log('PASS watch layout and separate navigation/removal controls');
