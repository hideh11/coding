import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
const src=readFileSync(process.argv[2],"utf8"),css=readFileSync(process.argv[3],"utf8");
const segment=(a,b)=>{let start=src.indexOf(a),end=src.indexOf(b,start);assert(start>=0&&end>start,a);return src.slice(start,end)};
const body=segment("jv=f.optionUnderlyingType",",Zv=")+","+segment("Zd=(0,o.jsxs)",",hi=")+","+segment("book123=(0,o.jsxs)",",$h=");
const jsx=(type,props)=>({type,props});
function panel(kn,blocked=false){
 const {GreekPanel128,greeks128}=Function("o",segment("function nd(e){if(e===1/0","var $p=e=>")+segment("function greeks128(","function ih()")+"return {greeks128,GreekPanel128}")({jsx,jsxs:jsx});
 const sample={GreekPanel128,greeks128,auto123:{label:(k,name)=>name+" · 자동",reset:()=>{}},o:{jsx,jsxs:jsx,Fragment:"fragment"},Sa:"span",Cr:"div",Mu:"span",_a:"span",vl:"span",e:"stock-options",ma:{data:{cashBasis119:true,cashWon123:1735012,brokerLimit119:800,amount:1234.56,currency:"USD",quantity:2}},kn,g:null,Vs:"",co:2.433,Dv:"STK",f:{kind:"option-us",optionUnderlyingType:"stock",currency:"USD",optionType:"call",strike:400,multiplier:100},Ws:"332.40",ai:"79.25",Js:"21.35",$s:"4.15",ei:"0",wt:"2",Ju:"1",pi:null,v:null,optionDates117:()=>({expiry:"2027-03-19"}),money118:String,Vt:()=>"호가",Be:()=>false,re:x=>x==null?"—":String(x),_r:false,W:{},vn:()=>true,_t:blocked?"입력 확인":"",vh:"",qv:()=>{}};
 const scope=new Proxy(sample,{has:(obj,key)=>typeof key==="string"&&!(key in globalThis),get:(obj,key)=>key in obj?obj[key]:typeof key==="symbol"?undefined:()=>""});
 const result=new Function("scope","with(scope){let "+body+";return {Yd,Zd,jv}}")(scope);
 const {Yd,Zd,jv}=result;
 assert.equal(Yd.props.children[0].props.className,"panel book-panel");
 assert.equal(Yd.props.children[1],jv);
 assert.equal(jv.props.className,"option-theory");
 const [heading,price,metrics,edit]=jv.props.children;
 assert.equal(metrics.type,GreekPanel128);
 const rendered=GreekPanel128(metrics.props);
 assert.equal(rendered.props.children[1].props.children.length,5);
 assert(Number.isFinite(metrics.props.values.delta));
 assert.equal(edit.type,"details");assert(!edit.props.open);
 assert.equal(edit.props.children[0].props.children,"직접 수정");
 assert.equal(edit.props.children[1].props.children.length,5);
 assert.equal(edit.props.children.at(-1).props.onClick,sample.auto123.reset);
 assert(!JSON.stringify(Zd).includes("증권사 한도"));
 assert(!JSON.stringify(Zd).includes("최대 "));
 assert(!JSON.stringify(jv).includes("행사가 "));
 const order=Zd.props.children.at(-1).props.children;
 const index=order.findIndex(node=>node?.props?.className==="order-total");
 assert(index>=0&&!order.includes(jv));assert.equal(order[index+1].props.className,"order-submit "+kn);
 assert.equal(order[index+1].props.disabled,blocked);
 assert.equal(order[index+1].props.onClick,sample.qv);
 return result;
}
const {Yd,Zd}=panel("buy");panel("sell");panel("buy",true);
assert(css.includes(".trading-book>.option-theory")&&css.includes(".option-theory .theory-inputs{grid-template-columns:minmax(0,1fr)"));
console.log("PASS optional pricing below quotes, adjacent buy/sell confirmation and disabled guard");
if(process.argv[4]){
 const esc=x=>String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
 function render(x){
   if(x==null||typeof x==="boolean")return "";
   if(Array.isArray(x))return x.map(render).join("");
   if(typeof x!=="object")return esc(x);
   if(typeof x.type==="function")return render(x.type(x.props));
   if(x.type==="fragment")return render(x.props.children);
   const attrs=Object.entries(x.props).filter(([k,v])=>k!=="children"&&typeof v==="string").map(([k,v])=>' '+(k==="className"?"class":k)+'="'+esc(v)+'"').join("");
   return "<"+x.type+attrs+">"+(x.type==="input"?"":render(x.props.children)+"</"+x.type+">")
 }
 const inner='<meta charset="utf-8"><style>'+css+'</style><div class="trading-layout pricing123" style="margin:16px"><div class="trading-main"></div><div class="trading-book">'+render(Yd)+'</div><div class="trading-order">'+render(Zd)+'</div></div>';
 const frames=[320,345,360,390,412,480,540,600,700,720,900,1120,1280,1680].map(w=>'<iframe width="'+w+'" height="1500" srcdoc="'+esc(inner)+'"></iframe>').join("");
 writeFileSync(process.argv[4],'<meta charset="utf-8"><div id="log"></div>'+frames+`
<script>
window.onload=()=>{
 const issues=[];
 for(const frame of document.querySelectorAll("iframe")){
   const doc=frame.contentDocument;
   const box=q=>doc.querySelector(q).getBoundingClientRect();
   const area=box(".option-theory"),submit=box(".order-submit"),total=box(".order-total");
   if(area.top<box(".book-panel").bottom||area.right>submit.left||submit.top<total.bottom||submit.top-total.bottom>16)issues.push([frame.width,"order"]);
   doc.querySelector("details").open=true;
   const inputs=[...doc.querySelectorAll(".option-theory input")];
   if(inputs.length!==5)issues.push([frame.width,"fields"]);
   for(const x of doc.querySelectorAll(".option-theory,.option-theory *")){
    const r=x.getBoundingClientRect();
    if(!r.width)continue;
    if(r.left<area.left-1||r.right>area.right+1||x.scrollWidth>x.clientWidth+1&&getComputedStyle(x).display!=="inline")issues.push([frame.width,x.tagName,x.className,x.scrollWidth,x.clientWidth])
   }
   if(+frame.width<=700&&inputs[0].getBoundingClientRect().bottom>inputs[1].getBoundingClientRect().top)issues.push([frame.width,"columns"]);
 }
 document.getElementById("log").textContent=issues.length?JSON.stringify(issues):"PASS 14 viewport widths";
};
</script>`);
}
