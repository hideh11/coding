import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(process.argv[2],"utf8");
const css=readFileSync(process.argv[3],"utf8");
assert(css.includes(".markets138 .keywords141"));
const db=new Map(),watch=Object.freeze([Object.freeze({kind:"stock-us",symbol:"ABC"})]);
let blocked=false;
globalThis.localStorage={
 getItem:key=>db.get(key),
 setItem(key,value){if(blocked)throw Error("no space");db.set(key,value)}
};
const start=source.indexOf("function kst138("),end=source.indexOf("function ih()",start);
assert(start>0&&end>start);
let cursor,tree,values=[];
const hooks={
 createElement:(type,props,...children)=>({type,props:props||{},children}),
 useMemo:()=>[],useEffect:()=>{},
 useState(init){
   const k=cursor++;
   if(!(k in values))values[k]=typeof init==="function"?init():init;
   return [values[k],v=>values[k]=typeof v==="function"?v(values[k]):v]
 }
};
const market=new Function("A","Pt","calendarData138",source.slice(start,end)+";return Market138")(hooks,"icon",()=>[]);
function render(){cursor=0;tree=market({watch,read:()=>assert.fail("Unexpected data request")})}
const walk=node=>node?.children?[node,...node.children.flatMap(walk)]:[];
const text=node=>node?.children?node.children.map(text).join(""):typeof node==="string"?node:"";
const buttons=()=>walk(tree).filter(n=>n.type==="button");
const btn=name=>buttons().find(n=>(n.props["aria-label"]||text(n))===name);
const tap=name=>{const n=btn(name);assert(n&&!n.props.disabled,name);n.props.onClick();render()};
const input=()=>walk(tree).find(n=>n.type==="input");
const enter=value=>{input().props.onChange({target:{value}});render()};
const topics=()=>buttons().filter(n=>n.props.className==="remove141");
const reset=()=>{values=[];render();tap("뉴스")};
const add="＋ 키워드 추가",edit="키워드 편집",remove=" 키워드 삭제";
reset();
assert(btn("미국 증시")&&btn("ABC"));
enter("  ");assert(btn(add).props.disabled);
enter("  fomc  ");assert(btn("등록된 키워드").props.disabled);
enter("  AI  반도체 & GPU   ");tap(add);
const phrase="AI 반도체 & GPU";
assert.equal(input().props.value,phrase);
assert(!btn(phrase).props["aria-pressed"]);
tap(phrase);assert(btn(phrase).props["aria-pressed"]);
assert.equal(new URL(walk(tree).find(n=>n.props.className==="external138").props.href).searchParams.get("q"),phrase+" when:7d");
tap(phrase);assert.equal(input().props.value,"");
tap(phrase);tap(edit);tap(phrase+remove);
assert.equal(input().props.value,"");tap("미국 증시"+remove);tap("ABC"+remove);tap("완료");
reset();
assert(!btn(phrase)&&!btn("미국 증시")&&!btn("ABC"));
assert.equal(watch[0].symbol,"ABC");
enter("abc");tap(add);reset();
assert(btn("abc")&&!btn("ABC"));
blocked=true;
enter("오류");tap(add);
assert(!btn("오류")&&walk(tree).some(n=>n.props.role==="alert"));
tap(edit);tap("abc"+remove);assert(btn("abc"+remove));
blocked=false;
for(const item of topics())tap(item.props["aria-label"]);
reset();assert(!btn(edit)&&!btn("ABC")&&!btn("FOMC"));
enter("나스닥");tap(add);reset();tap("나스닥");
assert.equal(input().props.value,"나스닥");
tap(edit);tap("발표 일정");tap("뉴스");
assert(btn("나스닥")&&!btn("나스닥"+remove));
assert(!source.includes('children:"기록 "+Yt.length+"건"'));
assert(!source.includes('호가 중간값')&&!source.includes('children:delay'));
assert(!source.includes('className:"live-note"'));
const quote=source.match(/className:"quote-source"(.{0,155})/)?.[1]||"";
assert(quote.includes("v.asOf")&&!quote.includes("v.source")&&!quote.includes("v.delayed"));
console.log("PASS news keyword filters, add/delete, empty state, persistence, storage errors, compact quote and history labels");
