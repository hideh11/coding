"""One common two-sided option price for the WebView, KIS and asset recorder."""
from pathlib import Path
import positions151,orders151,cash151,profit151,navigation151,desk151,masters151,trade151

def patch(source):
    def sub(old,new):
        nonlocal source
        if source.count(old)!=1: raise ValueError(old)
        source=source.replace(old,new)
    def cut(start,stop,new):
        nonlocal source
        if source.count(start)!=1: raise ValueError(start)
        i=source.index(start)
        source=source[:i]+new+source[source.index(stop,i+len(start)):]
    def js(name):
        return Path(__file__).with_name(name).read_text(encoding='utf8')+'\n'
    sub('function qk(e,a){',js('mid151.js')+'function qk(e,a){')
    sub('async function ov(e,a){',js('quotes151.js')+'async function ov(e,a){')
    # Leave ordinary stock, futures and historical OHLC readers unchanged.
    sub('if(r==="quote"&&n.kind==="future-us")return quote119(t,n,a);',
        '''if(r==="quote"&&s)return optionQuote151(n,a,c,chainReq149);
if(r==="quote"&&n.kind==="future-us")return quote119(t,n,a);''')
    cut('}let i=await a(`/uapi/overseas-futureoption/v1/quotations/${s?"opt-price"', 'if(r==="book"){', '}throw Error("지원하지 않는 파생 시세입니다.")}')
    sub('if(r==="book"){if(!u){let p=await a("/uapi/domestic-futureoption/v1/quotations/inquire-asking-price"',
        '''if(r==="book"){if(s&&!u)return book151(n,await a("/uapi/domestic-futureoption/v1/quotations/inquire-asking-price",
"FHMIF10010000",{FID_COND_MRKT_DIV_CODE:"O",FID_INPUT_ISCD:n.symbol}),1);
if(!u){let p=await a("/uapi/domestic-futureoption/v1/quotations/inquire-asking-price"''')
    sub('if(l.option148===true&&s)return optionBook148(n,i,c);',
        'if(l.option148===true&&s)return optionBook148(n,i,c);if(s)return book151(n,i,c);')
    cut('  const price=x=>number(x)>0?Math.round(Number(x)*scale*1e8)/1e8:null;',
        '  const asOf=new Date().toISOString();','''  const {bid,ask,price}=top151(raw,scale);
  const v=number(raw.vol),volume=Number.isSafeInteger(v)?v:null;
  if(!ask&&!bid&&volume===null)throw Error("옵션 호가 없음");
''')
    sub('symbol:item.symbol,bid,ask,last,volume,iv:null','symbol:item.symbol,bid,ask,price,volume,iv:null')
    sub('  if(item.kind==="index")return q;','''  if(item.kind==="index")return q;
  if(item.kind==="option-us"||item.kind==="option-kr"){
    const paired=matches(book)&&pair151(book);
    const pair=paired||pair151(q);
    if(!pair)return null;
    const prev=watchPrice140(q?.previousClose);
    const change=prev===null?null:pair.price-prev;
    return {symbol:item.symbol,currency:item.currency,...pair,basis140:"mid",expiry:q?.expiry,
      lastTrade:q?.lastTrade,asOf:(paired?book:q)?.asOf,change,changePercent:prev===null?null:change*100/prev};
  }''')
    sub('    if(!watchPair140(quote))book=await query("book");\n    if(item.kind!=="option-us")quote=await query("quote");',
        '''    if(item.kind!=="option-us"||quote?.symbol&&quote.symbol!==item.symbol||
       quote?.currency&&item.currency&&quote.currency!==item.currency||!pair151(quote))book=await query("book");
    if(!item.kind.startsWith("option-"))quote=await query("quote");''')
    sub(' const change=x?.changePercent;\n return o.jsxs("div",{className:"line114",children:[',
        ''' const option=d.kind==="option-us"||d.kind==="option-kr";
 if(option){
   const price=mid151(x);
   x=price===undefined?null:{...x,price,basis140:"mid"};
 }
 const change=x?.changePercent;
 return o.jsxs("div",{className:"line114",children:[''')
    sub(' simple||x?.basis140==="mid"?o.jsx("strong"', ' simple||option||x?.basis140==="mid"?o.jsx("strong"')
    source=orders151.patch(positions151.patch(source))
    for change in (cash151,profit151,navigation151,desk151,masters151,trade151):
        source=change.patch(source)
    return source
def styles(css):
    return desk151.styles(profit151.styles(css))
