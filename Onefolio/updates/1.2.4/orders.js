function left124(d){
 const n=d.remaining124??(d.quantity-d.filledQuantity);
 return Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(d.quantity)&&Number.isSafeInteger(d.filledQuantity)&&d.filledQuantity>=0&&n<=d.quantity-d.filledQuantity&&!/취소|거부|거절|완료|실패|만료|reject|cancel|expired|replaced/i.test(d.status)?n:0
}
function id124(d){return JSON.stringify([d.cancelInfo?.ordDate||d.createdAt,d.id,d.symbol,d.side])}
function can124(d,revise){return !!(left124(d)&&d.id&&d.symbol&&["buy","sell"].includes(d.side)&&(revise?d.canRevise124===true:d.canCancel124===true))}
function guard124(i,rows){
 const matches=rows.filter(d=>d.id===i.orderId&&d.symbol===i.instrument.symbol&&
  (i.expectedOrdDate?d.cancelInfo?.ordDate===i.expectedOrdDate:d.createdAt===i.expectedCreatedAt)&&
  (!d.cancelInfo?.kind||d.cancelInfo.kind===i.instrument.kind||i.instrument.kind.includes("future")||i.instrument.kind.includes("option")));
 const d=matches.length===1?matches[0]:null;
 const a=i.revision124;
 if(!d||!can124(d,!!a)||left124(d)!==i.expectedLeft124||d.side!==i.expectedSide124||d.price!==i.expectedPrice124||
    d.filledQuantity!==i.expectedFilled124||d.quantity!==i.expectedQty124||
    (d.instrument124&&(d.instrument124.kind!==i.instrument.kind||d.instrument124.currency!==i.instrument.currency||d.instrument124.symbol!==i.instrument.symbol)))
   throw new Fe("주문 상태나 잔량이 바뀌었습니다. 다시 조회해 주세요.");
 if(a&&(a.quantity>left124(d)||(d.priceOnly124&&a.quantity!==left124(d))||(a.price===d.price&&a.quantity===left124(d))))
   throw new Fe("정정할 지정가와 잔량을 확인해 주세요.");
 return d
}
async function inst124(d,account){
 const kind=d.cancelInfo?.kind||d.instrument124?.kind;
 if(account.broker==="toss"){
   if(!d.instrument124||d.instrument124.symbol!==d.symbol)throw Error("토스 종목 확인 실패");
   return d.instrument124
 }
 if(account.productCode==="01"){
   if(!["stock-kr","stock-us"].includes(kind))throw Error("거래 시장 미확인");
   return {symbol:d.symbol,name:d.name||d.symbol,kind,exchange:kind==="stock-kr"?"KRX":d.cancelInfo.exchange,currency:kind==="stock-kr"?"KRW":"USD"}
 }
 const suffix=account.productCode==="03"?"-kr":"-us";
 const kinds=["option"+suffix,"future"+suffix].sort(a=>a===kind?-1:1);
 for(const k of kinds){
   const i=await td(d.symbol,k,false);
   if(i?.verified&&i.kind===k&&i.symbol===d.symbol)return i
 }
 throw Error("공식 파생상품 목록에서 주문 종목을 확인하지 못했습니다.")
}
async function history124(account,read){
 const requests=account.broker==="toss"?[["진행",{status:"OPEN"}],["완료",{status:"CLOSED"}]]:
   account.productCode==="01"?[["국내",{}],["해외",{market:"US"}]]:[["파생",{}]];
 const errors=[],map=new Map;
 for(const [market,params] of requests){
   try{
    const rows=await read("orders",params,account);
    if(!Array.isArray(rows))throw Error("주문 목록 확인 실패");
    for(const d of rows)map.set(id124(d),d)
   }catch(e){errors.push(market+" · "+e.message)}
 }
 return {rows:[...map.values()].sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)),errors}
}
function clock124(value){
 if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const time=new Date(value);
 return value&&Number.isFinite(+time)?time.toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):"미제공"
}
function Orders124({account,read,mutate,refresh,receipts,selector,epoch}){
 const h=o.jsx,hs=o.jsxs;
 const [list,setList]=A.useState([]),[entry,set]=A.useState(null),[notice,msg]=A.useState(""),[error,warn]=A.useState(""),[busy,spin]=A.useState(false);
 const alive=A.useRef(false),lock=A.useRef(false),pending=A.useRef(false),seen=A.useRef(new Map);
 async function load(){
   if(!account||lock.current||pending.current||!alive.current)return;
   const version=epoch.current;
   pending.current=true;spin(true);
   try{
     const {rows,errors}=await history124(account,read);
     if(!alive.current||version!==epoch.current)return;
     let changed=false;
     for(const d of rows){
       const key=id124(d),previous=seen.current.get(key);
       if(previous&&previous.filledQuantity<d.filledQuantity)changed=true;
       d.observed124=previous?.observed124||(previous&&left124(previous)&&d.filledQuantity===d.quantity?clock124(Date.now()):null);
       const receiptKey=JSON.stringify([account.id,d.id,d.symbol,d.side]);
       const submitted=receipts?.get(receiptKey);
       if(submitted&&d.filledQuantity===d.quantity&&d.quantity>0&&Math.abs(Date.parse(d.createdAt)-submitted)<180000){
         const existing=receipts.get(key+receiptKey);
         d.observed124=existing||d.observed124||clock124(Date.now());
         if(!existing){receipts.set(key+receiptKey,d.observed124);receipts.set("done:"+receiptKey,true);changed=true}
       }
       seen.current.set(key,d)
     }
     if(changed)refresh();
     setList(rows);warn(errors.join(" · "));
     set(old=>{
       if(!old)return null;
       const row=rows.find(d=>id124(d)===id124(old.d));
       if(!row)return null;
       return row.status!==old.d.status||row.filledQuantity!==old.d.filledQuantity||left124(row)!==left124(old.d)||old.d.price!==row.price?
         {d:row,n:String(left124(row)),p:String(row.price),changed:true}:{...old,d:row}
     })
   }finally{pending.current=false;if(alive.current)spin(false)}
 }
 A.useEffect(()=>{
   alive.current=true;load();
   const resume=()=>{if(!document.hidden)load()};document.addEventListener("visibilitychange",resume);const id=window.setInterval(resume,20000);
   return ()=>{alive.current=false;document.removeEventListener("visibilitychange",resume);window.clearInterval(id)}
 },[]);
 async function send(){
   if(lock.current||pending.current||!entry?.confirm)return;
   lock.current=true;spin(true);msg("");
   try{
    const result=await mutate(entry.d,entry.confirm==="revise"?{price:Number(entry.p),quantity:Number(entry.n)}:undefined);
    if(alive.current)msg(result?.warning||"요청 접수 · 증권사 처리 결과를 확인하세요.")
   }catch(e){if(alive.current)msg(e.message)}
   finally{lock.current=false;if(alive.current){set(null);spin(false);load()}}
 }
 function detail(d){
   const update=x=>set({...entry,...x,changed:false});
   const n=Number(entry.n),p=Number(entry.p),left=left124(d);
   const valid=Number.isFinite(p)&&p>0&&p<=1e9&&Number.isSafeInteger(n)&&n>0&&n<=left&&(n!==left||p!==d.price);
   const button=(text,fn,disabled=false,style="")=>h("button",{type:"button",className:"button "+style,onClick:fn,disabled:busy||disabled,children:text});
   const edit=can124(d,true),cancel=can124(d,false),filled=d.quantity>0&&d.filledQuantity===d.quantity;
   return hs("div",{className:"detail124",children:[
     h("div",{children:"주문 시각 · "+clock124(d.createdAt)}),
     (filled||d.completed124||/취소|종료|CANCELED|REPLACED/.test(d.status))&&h("strong",{children:(filled?"체결 완료":"처리 완료")+" · "+(d.completed124||"시각 미제공")}),
     !d.completed124&&d.notice124&&h("div",{children:"증권사 통보 · "+d.notice124}),
     !d.completed124&&d.observed124&&h("div",{children:"앱 체결 확인 · "+d.observed124}),
     entry.changed&&h("div",{children:"주문 상태 변경 · 수량을 다시 확인하세요."}),
     left>0&&h("div",{children:"미체결 잔량 "+left}),
     left>0&&!edit&&!cancel&&h("div",{children:"증권사에서 정정·취소 가능 여부를 확인하세요."}),
     entry.confirm?hs("div",{children:[
       h("strong",{children:account.name+" · "+(account.maskedAccount||account.productCode||"")+" · "+(account.environment==="real"?"실전":"모의")}),
       h("p",{children:d.symbol+" · "+d.id+" · "+(d.side==="buy"?"매수":"매도")+" · "+(entry.confirm==="revise"?re(d.price)+" → "+re(p)+" / 수량 "+n:"잔량 "+left+" 전부 취소")}),
       button("돌아가기",()=>update({confirm:null})),button(entry.confirm==="revise"?"정정 요청 전송":"취소 요청 전송",send,false,"primary")
     ]}):hs("div",{children:[
       edit&&hs("div",{className:"fields124",children:[
        hs("label",{children:["정정 지정가",h("input",{type:"number",inputMode:"decimal",step:"any",min:0,value:entry.p,onChange:e=>update({p:e.target.value})})]}),
        hs("label",{children:["정정 수량",h("input",{type:"number",inputMode:"numeric",min:1,max:left,disabled:!!d.priceOnly124,value:entry.n,onChange:e=>update({n:e.target.value})})]})
       ]}),
       edit&&button("주문 정정",()=>update({confirm:"revise"}),!valid,"primary"),
       cancel&&button("잔량 취소",()=>update({confirm:"cancel"}))
     ]})
   ]})
 }
 return hs(o.Fragment,{children:[
   hs("div",{className:"orders-toolbar",children:[selector,h("button",{type:"button",className:"button",disabled:busy||!account,onClick:load,children:busy?"조회 중":"조회"})]}),
   notice&&h("p",{className:"notice",role:"status",children:notice}),
   error&&h("p",{className:"inline-error",children:error}),
   hs("section",{className:"panel history124",children:[
     !list.length&&h("p",{children:!account?"계좌 연결 필요":busy?"조회 중":error?"조회 결과 없음":"최근 주문 없음"}),
     list.map(d=>{
       const active=entry&&id124(entry.d)===id124(d);
       const status=({FILLED:"체결",CANCELED:"취소",PARTIAL_FILLED:"부분체결",PENDING:"접수",REJECTED:"거절",REPLACED:"정정"})[d.status]||d.status;
       return hs("article",{children:[
        hs("button",{type:"button",className:"orderRow124","aria-expanded":!!active,disabled:lock.current,onClick:()=>{msg("");set(active?null:{d,n:String(left124(d)),p:String(d.price)})},children:[
          h("strong",{children:d.name||d.symbol}),h("span",{className:d.side==="buy"?"up":"down",children:(d.side==="buy"?"매수 ":"매도 ")+status+(active?" ▴":" ▾")}),
          h("small",{children:d.symbol+" · "+d.id}),h("span",{children:re(d.price)+" "+(d.instrument124?.currency||(d.cancelInfo?.kind?.endsWith("-us")?"USD":"원"))}),
          h("small",{children:clock124(d.createdAt)}),h("small",{children:"체결 "+d.filledQuantity+" / "+d.quantity})
        ]}),active&&detail(d)
       ]},id124(d))
     })
   ]})
 ]})
}
