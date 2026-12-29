"""Render the selected stock and each account's own buying power."""
from pathlib import Path


def part(filename):
    return Path(__file__).with_name(filename).read_text(encoding="utf-8")


def patch(source):
    def sub(old, new):
        nonlocal source
        if source.count(old) != 1:
            raise ValueError("orders153: unexpected anchor "+old[:55])
        source = source.replace(old, new)

    # Keep the selected account's existing power query, refresh cadence,
    # broker validation and price-sensitive cache key.
    sub('uo=Sd(c,"stock-kr"),', 'uo=stockAccounts153(c,W?.id),')
    sub('uo.map(B=>At("balance",{},B))', 'uo.map(B=>At("balance",{positionsOnly153:true},B))')
    sub('}),[e,c,f.symbol,ni,W?.id]),', '}),[e,c,f.kind,f.symbol,ni,W?.id]),')
    start = source.index('Zv=(0,o.jsxs)("section",{className:"order-account-summary",')
    end = source.index(',Zd=(0,o.jsxs)("section",{className:"panel order-panel"', start)
    sub(source[start:end], '''Zv=o.jsx(StockSummary153,{
      accounts:c,stock:f,selected:W?.id,balances:zh,latest:C,loading:Pd,
      current:ma,powerKey:so,revision:Ov,orderPrice:wt,read:At,
      refresh:()=>{Kh();Ud(d=>d+1)},settings:jd
    })''')
    sub('function ih(){', part('orders153.js')+'\nfunction ih(){')
    return source


def styles(css):
    return css+'\n'+part('orders153.css')+'\n'
