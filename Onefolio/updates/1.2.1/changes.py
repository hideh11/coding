"""Place market indexes and the watchlist after the portfolio on the dashboard."""
def patch(s):
    start=s.index('e==="dashboard"&&o.jsxs(o.Fragment,{children:[',s.index('e==="watch"&&$h'))
    overview=s.index('e==="dashboard"&&(0,o.jsxs)(o.Fragment,{children:[ag,',start)
    end=s.index('e==="trading"&&',overview)
    assert 'panel indices114' in s[start:overview] and ',$h]})' in s[start:overview]
    assert 'overview-grid' in s[overview:end] and ',gi]})' in s[overview:end]
    return s[:start]+s[overview:end]+s[start:overview]+s[end:]
