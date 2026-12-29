"""Open the holding's own stock order panel without creating an order."""
def patch(source):
    def one(before,after):
        nonlocal source
        if source.count(before)!=1:
            raise ValueError('navigation151: unexpected anchor '+before)
        source=source.replace(before,after)

    one('function optionTicket151(',r'''function holdingStock151(row,known){
  if(!row||one114Class(row)!=="주식")return null;
  const ref=row.instrument;
  const symbol=String(row.symbol||ref?.symbol||"").trim().toUpperCase();
  const rawCurrency=String(row.currency||ref?.currency||"").trim().toUpperCase();
  const kind=row.kind||ref?.kind||(rawCurrency==="USD"?"stock-us":rawCurrency==="KRW"?"stock-kr":null);
  if(!["stock-kr","stock-us"].includes(kind))return null;
  const local=kind==="stock-kr",currency=local?"KRW":"USD";
  if(rawCurrency&&rawCurrency!==currency)return null;
  if(local?!/^[A-Z0-9]{6,7}$/.test(symbol):!/^[A-Z0-9][A-Z0-9.\-]{0,31}$/.test(symbol))return null;
  const matches=x=>x?.symbol===symbol&&x.kind===kind&&x.currency===currency;
  const exchange=String(row.exchange||(matches(ref)&&ref.exchange)||"").trim().toUpperCase();
  const listed=[ref,...known].find(v=>matches(v)&&v.verified&&v.exchange&&
    (local||!exchange||marketCode151(v.exchange)===marketCode151(exchange)));
  // Do not copy quantities, costs, marks, or an account identifier into
  // the selected instrument or promote a holding to a verified listing.
  return {symbol,kind,currency,name:String(row.name||listed?.name||symbol).slice(0,100),
    exchange:listed?.exchange||exchange||(local?"KRX":"US"),
    verified:!!listed};
}
function marketCode151(value){
  const key=String(value||"").toUpperCase();
  return ({NASDAQ:"NASD",NAS:"NASD",NYS:"NYSE",AMS:"AMEX",ARCA:"AMEX",NYSEARCA:"AMEX"})[key]||key;
}
async function listedStock151(item,account,read){
  const stock=item.kind==="stock-kr";
  const rows=account?.broker==="toss"?
    await read("symbols",{query:item.symbol,market:stock?"KR":"US"},account):
    await mL({kind:item.kind,market:stock?undefined:item.exchange},false,item.symbol);
  const match=Array.isArray(rows)&&rows.find(x=>x?.verified===true&&x.symbol===item.symbol&&
    x.kind===item.kind&&x.currency===item.currency&&x.exchange);
  if(!match)return null;
  return {...item,exchange:match.exchange,verified:true,broker:match.broker,
      name:item.name===item.symbol?match.name||item.symbol:item.name};
}
function optionTicket151(''')
    one('d=>{let b=d.instrument??Nu.find(I=>I.symbol===d.symbol);b&&Dr(b,d.accountId)}','''d=>{
    if(one114Class(d)==="주식"){
      const stock=holdingStock151(d,[...Nu,...t.watchlist]);
      if(stock)Dr(stock,d.accountId,true);
      else be("보유 주식의 종목코드와 통화를 확인할 수 없습니다.");
      return;
    }
    let b=d.instrument??Nu.find(I=>I.symbol===d.symbol);b&&Dr(b,d.accountId)
  }''')
    one('h("strong",{children:one114Title(d)}),','''h("strong",{children:label==="주식"?
              h("button",{type:"button","aria-label":one114Title(d)+" "+d.symbol+" 주문 화면 열기",
                style:{background:"transparent",padding:0,border:0,font:"inherit",color:"inherit",textAlign:"inherit",overflowWrap:"anywhere"},
                onClick:event=>{event.stopPropagation();open(d)},children:one114Title(d)}):
              one114Title(d)}),''')
    one('e.stopPropagation();if(toggle)view.flip(key)','if(toggle||one114Class(d)!=="주식")e.stopPropagation();if(toggle)view.flip(key)')
    one('const edited151=A.useRef(null);','const edited151=A.useRef(null);const [fromHolding151,setFromHolding151]=A.useState(false);')
    one('Dr=(d,x=m)=>{if(d.kind===','Dr=(d,x=m,ticket151=false)=>{if(d.kind===')
    one('select117(!Be(d));jump114.current=true;','select117(!Be(d));setFromHolding151(ticket151);jump114.current=ticket151?"order":true;')
    one('''  jump114.current=false;
  const timer=setTimeout(()=>document.querySelector?.(".chart-panel")?.scrollIntoView({block:"start"}),120);''','''  const target=jump114.current==="order"?".order-panel":".chart-panel";
  jump114.current=false;
  const timer=setTimeout(()=>document.querySelector?.(target)?.scrollIntoView?.({block:"start"}),120);''')
    one('className:"panel order-panel",children:[','className:"panel order-panel",style:{scrollMarginTop:70},children:[')
    one('className:"order-body",children:[pi,Be(f)&&','''className:"order-body",children:[
    fromHolding151&&Be(f)&&o.jsx("strong",{className:"holding-order151",style:{display:"block",marginBottom:10,overflowWrap:"anywhere"},children:f.name===f.symbol?f.symbol:f.name+" · "+f.symbol}),
    pi,Be(f)&&''')
    one('let di=async(d=!1)=>{','''A.useEffect(()=>{
    if(e!=="trading"||!fromHolding151||f.verified||!Be(f))return;
    let active=true;
    listedStock151(f,W,At).then(next=>{
      if(!active)return;
      if(next)h(old=>old===f?next:old);
      else be("주문 종목을 공식 목록에서 확인할 수 없습니다.");
    }).catch(()=>{if(active)be("주문 종목 목록을 불러오지 못했습니다.")});
    return ()=>{active=false};
  },[e,f,ni,W?.id,fromHolding151]);
  let di=async(d=!1)=>{''')
    one('if(option151)edited151.current=limitKey151','if(option151||fromHolding151)edited151.current=limitKey151')
    one('if(Za&&!d)St(String(Za.price));','if(Za&&!d&&(!fromHolding151||edited151.current!==limitKey151))St(String(Za.price));')
    one('if(!option151||edited151.current!==limitKey151)St("");','if((!option151&&!fromHolding151)||edited151.current!==limitKey151)St("");')
    one('[f.symbol,ni,W?.id,c,q]),','[f.symbol,ni,W?.id,c,q,f.exchange]),')
    one('[f.symbol,ni,W?.id,q,Vs,c]),','[f.symbol,ni,W?.id,q,Vs,c,f.exchange]),')
    return source
