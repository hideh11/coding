"""Replace the ES/NQ price source in Onefolio 1.5.6."""
from pathlib import Path


def asset(name):
    return Path(__file__).with_name(name).read_text(encoding="utf-8")


def patch(source):
    result = source
    def replace(old, new):
        nonlocal result
        if result.count(old) != 1:
            raise ValueError("Unexpected 1.5.6 bundle near "+old[:54])
        result = result.replace(old, new)

    def section(start, stop, replacement):
        i = result.index(start)
        j = result.index(stop, i+len(start))
        replace(result[i:j], replacement)

    section('function callAnchor148(', '// CME ES/NQ calls.', '')
    replace('const searches148 = new WeakMap();','')
    section('async function option148(', '// End of CME options 148.', asset('calls157.js')+'\n')
    section('function theory150(', 'function subscribe148(',
            asset('inputs157.js')+'\n'+asset('curve157.js')+'\n')
    section('function subscribe148(accounts,read,update){', '  let closed=false;',
            'function subscribe148(accounts,read,update){\n')
    replace('loadIndex148(spec,user,read,active,emit)', 'loadIndex148(spec,accounts,read,active,emit)')
    replace('// Price bars use only the underlying cash sessions.', '// Group by the US futures trading date.')
    # Within an abbreviated session do not mix the ETF and cash portions of the hourly candle.
    replace('const anchor=t>=570&&t<960?570:0;',
            'const end=row.proxy&&(closeMinutes142(Date.parse(day))===735||day.endsWith("-07-03"))?780:960;\n      const anchor=t>=570&&t<end?570:0;')
    section('  const [revision,bump]=A.useState(0);\n  const reload=()=>{',
            '  const liveDay=bars?.at(-1)?.time?.slice(0,10);',
            '''  const reload=()=>{
    for(const symbol of [spec.spot,spec.root]){
      for(const step of ["1m","5m","1d"])recentFeeds148.delete([symbol,step,"5d"].join("|"));
      recentFeeds148.delete([symbol,"1m","1d"].join("|"));
    }
    refresh();
  };
  const [period,setPeriod]=A.useState("5m"),[today,setToday]=A.useState(false);
  const item={symbol:data?.contract?.symbol||spec.root,kind:"index",currency:"USD",derived149:true,clock157:today};
  const bars=A.useMemo(()=>data?indexCandles149(spec,data,null,period,today):null,[spec,data,period,today]);
''')
    replace('  item.cashDay150=liveDay;', '')
    replace('o.jsx(Chart141,{bars,item,period,today,height:300,precision:2})\n  ]});',
            'o.jsx(Chart141,{bars,item,period,today:false,height:300,precision:2})\n  ]});')
    replace('clock156:item.toss156&&intraday141(period)', 'clock156:(item.toss156||item.clock157)&&intraday141(period)')
    replace('if(!data||!Number.isFinite(data.price)||data.price<=0||!Number.isFinite(data.ms)||',
            '''if(!data||!Number.isFinite(data.price)||data.price<=0||!Number.isFinite(data.ms)||
     (data.optionExpires157!=null&&(data.optionExpires157<=now||now-data.ms>900000))||''')
    replace('const [indices148,setIndices148]=A.useState({});',
            'const [indices148,setIndices148]=A.useState({}); A.useEffect(()=>{setIndices148({})},[c]);')
    return result


def styles(css):
    return css
