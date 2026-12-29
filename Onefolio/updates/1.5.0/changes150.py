"""Update only the index-derived front series, its controls and its consumers."""
from pathlib import Path

def patch(source):
    def splice(first, after, new=''):
        nonlocal source
        if source.count(first)!=1: raise ValueError(first)
        i=source.index(first)
        j=source.index(after,i+len(first))
        source=source[:i]+new+source[j:]
    def sub(old,new):
        nonlocal source
        if source.count(old)!=1: raise ValueError(old)
        source=source.replace(old,new)
    sub(' if(e.kind==="front148"&&(e.symbol==="ES"||e.symbol==="NQ"))return e.symbol+"=F";\n','')
    splice('function monthMatches148(','function priceRows148(')
    splice('function median148(','function last148(')
    splice('function fair148(','function vol148(')
    sub('base.ms>observedMs||observedMs-base.ms>4*day142','base.ms>now||now-base.ms>4*day142')
    sub('  const r=rate==null?0:rate;', '  const r=rate;')
    splice('  // An overnight option is a point','// CME ES/NQ calls.', '''  if(Math.abs(observedMs-base.ms)<=6*minute148&&Math.abs(implied-base.price)>=0.025*base.price)return null;
  return {ms:observedMs,price:implied,bias:implied-base.price};
}

''')
    sub('const recentFeeds148=new Map();','const recentFeeds148=new Map(),fetched150=new WeakMap();')
    sub('  const task=yL(item,interval,range).catch(()=>{', '''  const task=yL(item,interval,range).then(feed=>{
    if(feed&&typeof feed==="object")fetched150.set(feed,Date.now());
    return feed;
  }).catch(()=>{''')
    sub('["GC=F","CL=F","ES=F","NQ=F"].includes(l)','["GC=F","CL=F"].includes(l)')
    splice('function cashRows148(','function billRows148(')
    splice('function indexCandles149(','function chart148(')
    splice('function matchedRows148(','function subscribe148(',Path(__file__).with_name('basis150.js').read_text(encoding='utf8')+'\n')
    splice('// Index-derived futures. OHLC','function tradingDay149(', '// Price bars use only the underlying cash sessions.\n')
    sub('return item.derived149?tradingDay149(local):local.slice(0,10);','return item.derived149&&item.cashDay150?item.cashDay150:local.slice(0,10);')
    sub('  return o.jsxs("section",{className:"panel chart148",children:[','''  const liveDay=bars?.at(-1)?.time?.slice(0,10);
  item.cashDay150=liveDay;
  return o.jsxs("section",{className:"panel chart148",children:[''')
    sub('children:"1주 · ET"','children:today&&intraday141(period)&&liveDay?liveDay.slice(5).replace("-","/")+" · ET":"1주 · ET"')
    sub(' },[filter,day,zone]);',' },[filter,day,zone,item.cashDay150]);')
    return source
