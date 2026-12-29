"""Use one coherent two-sided snapshot for all option ticket prices."""
def patch(source):
    def one(old,new,count=1):
        nonlocal source
        if source.count(old)!=count:
            raise ValueError(f'order-mid151 anchor found {source.count(old)} times instead of {count}: {old}')
        source=source.replace(old,new)
    one('function ih(){','''// Never infer an option price or change from last trades. Both sides
// must originate from one response, with the full depth book preferred.
function optionTicket151(item,quote,depth){
  const matches=row=>row&&(!row.symbol||row.symbol===item.symbol)&&(!row.currency||row.currency===item.currency);
  const q=matches(quote)&&quote.symbol===item.symbol?quote:null;
  const book=matches(depth)&&Array.isArray(depth.asks)&&Array.isArray(depth.bids)?depth:null;
  const best=mid151(book),price=best??mid151(q);
  if(!q&&price==null)return {view:null,book,verified:false};
  const view={
    symbol:item.symbol,price,asOf:(best!=null?book:q)?.asOf,delayed:q?.delayed,
    open:q?.open,high:q?.high,low:q?.low,volume:q?.volume,days123:q?.days123,
    expiry:q?.expiry,lastTrade:q?.lastTrade
  };
  if(price!=null&&Number.isFinite(q?.previousClose)&&q.previousClose>0){
    view.change=price-q.previousClose;
    view.changePercent=100*view.change/q.previousClose;
  }
  return {view,book,verified:!!q};
}
function ih(){''')

    # Preserve contract-specific edits on manual refresh, periodic polling
    # and interval changes. Never prefill with a last trade or a model price.
    one('const auto123=useTheory123(A,f,v,','''const option151=f.kind==="option-us"||f.kind==="option-kr";
 const edited151=A.useRef(null);
 const limitKey151=JSON.stringify([W?.id,f.kind,f.symbol,ni]);
 const editLimit151=value=>{if(option151)edited151.current=limitKey151;St(value)};
 const auto123=useTheory123(A,f,v,''')
    one('h(d),Rv(B=>B+1),F("1D"),Ma(!1)', 'edited151.current=null,h(d),Rv(B=>B+1),F("1D"),Ma(!1)')
    one('Vh=d=>{ee.current', 'Vh=d=>{edited151.current=null;ee.current')
    one('Hh=d=>St(String(step131(','Hh=d=>editLimit151(String(step131(')
    one('value:wt,onChange:d=>St(d.target.value)','value:wt,onChange:d=>editLimit151(d.target.value)')
    one('onClick:()=>St(String(d.price))','onClick:()=>editLimit151(String(d.price))',2)
    one('throw xt}):Eu(f),he={"1D":"1d"','throw xt}):option151?Promise.resolve(null):Eu(f),he={"1D":"1d"')
    one('L(Za),An.current=Za&&b?`${I.id}:${f.symbol}`:"",Za&&!d&&St(String(Za.price)),S(ce[1].status==="fulfilled"?ce[1].value:null);','''
 const depth151=ce[1].status==="fulfilled"?ce[1].value:null;
 if(option151){
    const result=optionTicket151(f,Za,depth151);
    L(result.view);S(result.book);
    An.current=result.verified&&b?`${I.id}:${f.symbol}`:"";
    if(edited151.current!==limitKey151){
      const value=result.view?.price;
      if(!Number.isFinite(value))St("");
      else St(old=>d&&old?old:String(value));
    }
 }else{
    L(Za);An.current=Za&&b?`${I.id}:${f.symbol}`:"";
    if(Za&&!d)St(String(Za.price));
    S(depth151);
 }
 ''')
    one('L(null),y([]),S(null),St(""),An.current="",di()',
        'L(null),y([]),S(null);if(!option151||edited151.current!==limitKey151)St("");An.current="";di()')
    # The Android adapter polls. Prevent a trade-only stream from injecting
    # prices, including a stale callback after a contract or account switch.
    one('if(xh("off"),!W||!vn(W,f)||!Ea.current.get(W.id))return;let d=ee.current;return lL(W,f,Ea.current.get(W.id),x=>{if(d===ee.current){',
        'if(xh("off"),option151||!W||!vn(W,f)||!Ea.current.get(W.id))return;let d=ee.current,live151=true;const stop151=lL(W,f,Ea.current.get(W.id),x=>{if(live151&&d===ee.current){')
    one('return I})}})},[W?.id,f.symbol,ni,c,vv])','return I})}});return ()=>{live151=false;stop151?.()}},[W?.id,f.symbol,ni,c,vv,option151])')
    one('if(!v)return;let d=t.alerts.filter','if(!Number.isFinite(v?.price))return;let d=t.alerts.filter')
    one('Yh=(v?.change??0)>=0?"up":"down"','Yh=option151&&!Number.isFinite(v?.change)?"":(v?.change??0)>=0?"up":"down"')
    one('re(Number(wt)*Number(Ju),f.currency)','re(option151&&!String(wt).trim()?undefined:Number(wt)*Number(Ju),f.currency)')
    one('v?`${vr(v.asOf)} ${Tl(v.asOf)}`','Number.isFinite(v?.price)?`${vr(v.asOf)} ${Tl(v.asOf)}`')
    one(r'className:"book-mid",children:[(0,o.jsx)("span",{children:"\uD604\uC7AC\uAC00"})',
        r'className:"book-mid",children:[(0,o.jsx)("span",{children:option151?"중간가":"\uD604\uC7AC\uAC00"})')

    # Use the same number for the selected analytics quote as for its IV.
    # Preserve the separate historical-volatility and reference-model inputs.
    one('const mid=record?.bid>0&&record.ask>=record.bid&&Number.isFinite(record.ask)?(record.bid+record.ask)/2:null;',
        'const mid=mid151(record)??null;')
    one('account&&pairMetric("매수호가",r=>number148(r.bid)),\n       account&&pairMetric("매도호가",r=>number148(r.ask)),',
        '''account&&pairMetric("중간가",r=>re(r.mid,"USD")),
       account&&pairMetric("매수호가",r=>re(r.bid,"USD")),
       account&&pairMetric("매도호가",r=>re(r.ask,"USD")),''')
    return source
