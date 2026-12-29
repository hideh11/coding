"""Dashboard-only holdings removal and two independently loaded commodity rows."""
from pathlib import Path

def once(text, old, new):
    if text.count(old) != 1:
        raise ValueError("Unexpected 1.4.6 source near " + old[:55])
    return text.replace(old, new)


def patch(js):
    # The same holdings component remains in assets and the order screens.
    js = once(js, ',gi]}),e==="dashboard"&&o.jsxs', ']}),e==="dashboard"&&o.jsxs')

    # The native validator checks the raw path. Literal "=" is accepted for a
    # futures ticker. Keep the existing encoding of all other market symbols.
    js = once(js, 'function Ok(e){', '''function Ok(e){
 if(e.kind==="commodity" && (e.symbol==="GC" || e.symbol==="CL"))return e.symbol+"=F";
 ''')
    js = once(js, '/v8/finance/chart/${encodeURIComponent(l)}?',
              '/v8/finance/chart/${l==="GC=F"||l==="CL=F"?l:encodeURIComponent(l)}?')
    # A 30s TTL measured from receipt would skip the very next polling tick.
    # Keep in-flight coalescing and retain the chart and index cache policies.
    js = once(js, '?interval=${a}&range=${t}`);if(u?.chart?.error)',
              '?interval=${a}&range=${t}`,e.kind==="commodity"&&a==="1m"&&t==="1d"?0:undefined);if(u?.chart?.error)')
    js = once(js, 'if(!s||s.meta?.symbol!==l)',
              'if(!s||s.meta?.symbol!==l||(e.kind==="commodity"&&s.meta.instrumentType!=null&&s.meta.instrumentType!=="FUTURE"))')
    # A valid price can be shown without a change when yesterday's close is missing.
    js = once(js, 'n=l-l/(1+u/100);else throw new Error(',
              'n=l-l/(1+u/100);else if(a.kind!=="commodity")throw new Error(')
    feed = Path(__file__).with_name("commodities147.js").read_text(encoding="utf-8")
    js = once(js, 'async function SL(){', '\n' + feed + '\nasync function SL(){')
    js = once(js, '[W?.id,c]);const timers124=', '''[W?.id,c]);
 const [quotes147, setQuotes147] = A.useState({});
 A.useEffect(() => {
   if(e!=="dashboard") {setQuotes147({});return}
   return watchCommodities147(setQuotes147);
 },[e,refresh114]);
 const timers124=''')
    js = once(js, 'function marketLine114(d,x,open,remove){', '''function marketLine114(d,x,open,remove){
 const commodity=d.kind==="commodity", simple=commodity||d.kind==="index";''')
    js = once(js, 'd.kind==="index"?d.name:one114Title(d)}),d.kind!=="index"&&',
              'simple?d.name:one114Title(d)}),!simple&&')
    js = once(js, 'd.kind==="index"||x?.basis140==="mid"?o.jsx("strong",{children:re(x?.price,d.currency??"USD")})',
              '''simple||x?.basis140==="mid"?o.jsx("strong",{children:
   commodity && Number.isFinite(x?.price)
     ? x.price.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2,maximumFractionDigits:2})
     : re(x?.price,d.currency??"USD")})''')
    js = once(js, 'idx114&&o.jsx(index114,', '''o.jsx("section",{className:"panel commodities147","aria-label":"원자재 선물",children:
   commodities147.map(item=>marketLine114(item,quotes147[item.symbol],()=>setIdx114(item)))}),
 idx114&&o.jsx(index114,''')
    js = once(js, '"aria-label":"지수 차트 새로고침"',
              '"aria-label":item.kind==="commodity"?item.name+" 차트 새로고침":"지수 차트 새로고침"')
    js = once(js, 'className:"button",onClick:()=>{tick114(n=>n+1)',
              'className:"button","aria-label":e==="dashboard"?"잔고 및 시세 새로고침":undefined,onClick:()=>{tick114(n=>n+1)')
    return js


def styles(css):
    css = once(css, ".watch114,.indices114,.index114{", ".watch114,.indices114,.commodities147,.index114{")
    return once(css, ".indices114 .ticker114{font-size:13px}", ".indices114 .ticker114,.commodities147 .ticker114{font-size:13px}")
