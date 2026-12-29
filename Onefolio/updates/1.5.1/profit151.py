from pathlib import Path
def patch(source):
    def sub(old,new):
        nonlocal source
        if source.count(old)!=1: raise ValueError(old)
        source=source.replace(old,new)
    sub("function ih(){",Path(__file__).with_name("profit151.js").read_text(encoding="utf8")+"\nfunction ih(){")
    sub("averagePrice:J(L.pchs_avg_pric)","averagePrice:qe(L.pchs_avg_pric)")
    sub("profit:J(L.evlu_pfls_amt)","profit:qe(L.evlu_pfls_amt)")
    sub("row.profit=X(position.evlu_pfls_amt)","row.profit=Da(position.evlu_pfls_amt)")
    sub("profit:X(c.fm_evlu_pfls_amt)","profit:Da(c.fm_evlu_pfls_amt)")
    part=',(0,o.jsx)("div",{className:"portfolio-change",style:{flexWrap:"wrap"},children:[\n        rateLabel118(rate118),'
    a,b,c=source.split(part)
    return a+',pnlLine151(profitSummary151(Mn,Zt,rate118),false,rate118)'+part+b+',pnlLine151(profitSummary151(Mn,Zt,rate118),usd118,rate118)'+part+c
def styles(css):
    return css+"""
.balance-hero .pnl151{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 9px;font-size:14px;line-height:1.45;margin:5px 0}
.balance-hero .pnl151 strong{font-size:17px;font-weight:650;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.balance-hero .pnl151 small{font-size:12px;color:var(--muted,#b0b9c9)}
"""
