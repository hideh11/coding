"""Onefolio 1.5.4 index pricing update on top of 1.5.3."""
from pathlib import Path
import tick154

def patch(source):
    s=tick154.patch(source)
    def replace(before,after):
        nonlocal s
        if s.count(before)!=1: raise ValueError("Unexpected 1.5.3 source near "+before[:44])
        s=s.replace(before,after)
    def section(start,end,content):
        begin=s.index(start)
        stop=s.index(end,begin+len(start))
        replace(s[begin:stop],content)
    # Only the two index models request executions. Leave normal option
    # quotes, order entry, valuation and quote age checks unchanged.
    replace('now-state.value.observedMs<=900000 && usable(state.value)',
            'now-state.value.observedMs<=7*day142 && usable(state.value)')
    section('      const quote=await read("book",{instrument:item,option148:true},account);',
            '        if(idx<=next)state.next=first;', '''      const tick=await read("candles",{instrument:item,tick154:true},account);
      if(!open() || current()>=expires)return null;
      if(tick&&tick.symbol!==item.symbol)throw Error("다른 계약 응답");
      const candidate={strike:item.strike,tradePrice:tick?.tradePrice,expiryMs:expires,
        observedMs:tick?.observedMs,symbol:item.symbol,frontSymbol};
      if(Number.isFinite(candidate.observedMs)&&candidate.observedMs<=current()&&
         Number.isFinite(candidate.tradePrice)&&candidate.tradePrice>0&&usable(candidate)){
''')
    # Reuse the existing bounded Black-76 inverse with paired observations.
    section('  const {bid,ask,strike,observedMs,expiryMs}=option;', '  const r=rate;\n  if(!Number.isFinite(r)', '''  const {tradePrice:premium,strike,observedMs,expiryMs}=option;
  const dayUTC=Math.floor(now/day142)*day142;
  const localDay=now<chicago142(dayUTC)?dayUTC-day142:dayUTC;
  if(![premium,strike,observedMs,expiryMs,base.price,base.ms,vol,now].every(Number.isFinite)||
     premium<=0||strike<=0||base.price<=0||observedMs>now||now-observedMs>week148||
     expiryMs<=now||expiryMs>=chicago142(localDay+8*day142)||expiryMs>contract.expiryMs||
     base.ms>observedMs||observedMs-base.ms>4*day142)return null;
  // Infer the futures level implicit in this trade using its option lifetime.
  const years=(expiryMs-observedMs)/(365*day142);
''')
    replace('  if(minute)indexBars149(live,1,now,byTime);',
            '''  const liveAsOf=Math.min(now,fetched150.get(live)??now);
  if(minute)indexBars149(live,1,liveAsOf,byTime);''')
    replace('    indexBars149(live,1,now,recent);','    indexBars149(live,1,liveAsOf,recent);')
    replace('    const asOf=feed===history?fetched:now;','    const asOf=feed===history?fetched:liveAsOf;')
    replace('// ES/NQ. A quote is a calibration input, never a bar. Keep the cash\n// observation time separate from the quote time on the dashboard.',
            '// ES/NQ. The cash series sets the chart timeline.')
    section('function anchor150(', 'function subscribe148(',
            Path(__file__).with_name("basis154.js").read_text(encoding='utf-8')+'\n')
    return s

def styles(css):
    return css
