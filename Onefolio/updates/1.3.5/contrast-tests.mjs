import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const css=readFileSync(process.argv[3],"utf8");
for (const name of ["global-search","overseas-product","order-account-summary","price117","cycle118","order-submit","field116","contract-fields","overseas-contract-filters"]){
 const last=css.slice(css.lastIndexOf("/* Onefolio 1.2.5"));
 assert(last.includes("."+name),name);
}
assert(css.includes("-webkit-text-fill-color:#000!important"));
const luminance=hex=>hex.match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
for(const bg of ["fffFFF","f3efff","db697d","5c8ce0","b1a0f6","c1aeff"])assert((luminance(bg)+.05)/.05>=4.5,bg);
for(const fg of ["c0c8dc","ff93a4","8fb8ff"])assert((luminance(fg)+.05)/(luminance("26293c")+.05)>=4.5,fg);
if(process.argv[4])writeFileSync(process.argv[4],`<!doctype html><meta charset=utf-8><style>${css}</style>
<div class="global-search"><input placeholder="검색" data-light><kbd data-light>K</kbd></div>
<div class="search116"><div class="field116"><input placeholder="검색" data-light></div></div>
<div class="overseas-picker">
<button class="overseas-product selected" disabled><strong data-light>GC</strong><small data-light>금</small></button>
<div class="overseas-search"><input placeholder="검색" disabled data-light></div>
<div class="overseas-selected-heading"><select class="cycle118" data-light><option data-light>Weekly</option></select></div>
<div class="overseas-contract-filters"><input placeholder="가격" data-light><select disabled data-light><option data-light>콜</option></select></div>
</div>
<div class="contract-builder"><div class="contract-fields"><input placeholder="기초자산" data-light></div></div>
<div class="order-account-summary"><div class="order-account-card selected">
<div class="order-account-heading"><strong data-light>주식</strong><small data-light>한국투자증권</small></div>
<div class="order-account-values"><span><strong class="up" data-light>10</strong></span></div></div></div>
<button class="order-submit buy" data-light>매수</button><button class="order-submit sell" disabled data-light>매도</button>
<button class="button primary" disabled data-light>검색</button><button class="price117" aria-pressed=true data-light>시세</button>
<div class="trading-book"><div class="option-theory"><div class="theory-inputs"><input id="dark" placeholder="시세"></div></div></div>
<div class="of-position-name"><small id="caption">USD</small></div><pre id="log"></pre>
<script>
const errors=[],els=document.querySelectorAll("[data-light]");
document.querySelector(".global-search input").focus();
els.forEach(el=>{
  for(const part of el.hasAttribute("placeholder")?["","::placeholder"]:[""]){
    const s=getComputedStyle(el,part);
    if(s.color!=="rgb(0, 0, 0)"||s.webkitTextFillColor!=="rgb(0, 0, 0)"||s.opacity!=="1")
      errors.push([el.outerHTML,part,s.color,s.webkitTextFillColor,s.opacity]);
  }
});
if(getComputedStyle(document.querySelector("#dark")).color!=="rgb(255, 255, 255)")errors.push(["dark"]);
if(parseFloat(getComputedStyle(document.querySelector("#caption")).fontSize)<12)errors.push(["caption"]);
document.querySelector("#log").textContent=errors.length?JSON.stringify(errors):"PASS "+els.length+" light and 2 dark samples";
</script>`);
console.log("PASS contrast palette");
