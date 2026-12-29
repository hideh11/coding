"""Feed equity OHLC and volume from ungrouped current-day candles."""
from pathlib import Path


def patch(source):
    def replace(left, right):
        nonlocal source
        if source.count(left) != 1:
            raise ValueError("Unexpected stock feed near "+left[:45])
        source = source.replace(left, right)

    script = Path(__file__).with_name("stats158.js").read_text(encoding="utf-8")
    replace("function frame156(",script+"\nfunction frame156(")
    replace("progress(frame156(rows,item,interval));","progress(frame156(rows,item,interval,true));")
    replace('return {provider:"toss",bars,sessions,partial};',
            '''const minute=intraday141(interval);
 return {provider:"toss",bars,sessions,partial,native158:minute?"1m":"1d",
  daily158:minute?null:rows.slice(-8),stats158:partial?null:summarize158(rows,item,minute)};''')
    replace('low:J(t.stck_lwpr),volume:J(t.acml_vol),asOf:Kt()',
            'low:J(t.stck_lwpr),volume:qe(t.acml_vol),asOf:Kt()')
    replace('low:J(t.low),volume:J(t.tvol),asOf:Kt()',
            'low:J(t.low),volume:qe(t.tvol),asOf:Kt()')
    replace('watchAsk140:t.ask,change:n','watchAsk140:t.ask,...(a.kind==="stock-us"||a.kind==="stock-kr"?publicOpen158(e,a):{}),change:n')
    replace('volume:J(l?u?i.evol:i.tvol:u?i.cntg_vol:i.acml_vol)',
            'volume:qe(l?u?i.evol:i.tvol:u?i.cntg_vol:i.acml_vol)')
    replace('function Nk(e){','function Nk(e,stock158=false){')
    replace('close:c,volume:i})}),!t.length)',
            'close:c,volume:stock158&&a.volume?.[r]==null?null:i})}),!t.length)')
    replace('const data=Nk(await yL(e,...l));','const data=Nk(await yL(e,...l),equity153(e));')
    for provider in ('kis','public'):
        src='return {provider:"'+provider+'",bars};'
        replace(src,src.replace('bars}', 'bars,native158:interval}'))
    return source
