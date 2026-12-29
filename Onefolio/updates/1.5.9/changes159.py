"""Onefolio 1.5.9. Seoul time for intraday chart labels."""
from pathlib import Path
import re


def patch(source):
    def replace(old, new):
        nonlocal source
        if source.count(old) != 1:
            raise ValueError('Unexpected 1.5.8 input near '+old[:72])
        source = source.replace(old, new)

    # Drop the stock source and count row. Only retain actionable errors.
    start = source.index('function source156(data,today){')
    stop = source.index('// Buying power belongs to an account', start)
    replace(source[start:stop], Path(__file__).with_name('clock159.js').read_text(encoding='utf-8')+'\n')
    replace('chart156&&source156(chart156,today141)', 'chart156&&status159(chart156)')
    # Do not modify series141, chartDay149, visible141 or the saved cursor.
    replace('scope149,clock156}){let r=', 'scope149,clock156,zone159}){let r=')
    replace('o.jsx(GL,{candles,currency:item.currency,', 'o.jsx(GL,{candles,zone159:zone,currency:item.currency,')
    replace('clock156:(item.toss156||item.clock157)&&intraday141(period)&&',
            'clock156:intraday141(period)&&')
    replace('Gu(i[0].time,!0)', 'label159(i[0].time,zone159,true)')
    replace('Gu(i[i.length-1].time,!0)', 'label159(i[i.length-1].time,zone159,true)')
    replace('Gu(U.time)', 'label159(U.time,zone159)')
    replace('Gu(candle.time)', 'label159(candle.time,zone141(item))')
    replace('(clock156||i[0].time.slice(0,10)===i.at(-1).time.slice(0,10))&&i[P].time.length>10?i[P].time.slice(11,16):i[P].time.slice(5,10).replace("-",".")',
            'tick159(i[P].time,zone159,clock156)')
    replace('Tl=e=>e?new Date(e).toLocaleTimeString("ko-KR",{hour12:!1,',
            'Tl=e=>e?new Date(e).toLocaleTimeString("ko-KR",{hourCycle:"h23",')
    # Dashboard quote timestamps are instants. The chart uses NY bar keys.
    replace('function stamp148(ms){\n  return local141("America/New_York",ms)',
            'function stamp148(ms){\n  return local141("Asia/Seoul",ms)')
    replace('stamp148(data.ms)+" ET"', 'stamp148(data.ms)+" KST"')
    replace('const liveDay=bars?.at(-1)?.time?.slice(0,10);',
            'const liveDay=seoul159(bars?.at(-1)?.time,zone141(item))?.slice(0,10);')
    replace('+" · ET":"1주 · ET"', '+" · KST":"1주 · KST"')
    return source


def styles(css):
    css,n=re.subn(r'\.chartSource156[^{}]*\{[^}]+\}', '', css)
    if n!=4: raise ValueError('Unexpected chart style count')
    return css+'\n.chartNotice159{padding:6px 12px 0;color:var(--muted,#adb5c7);font-size:12px}\n'
