"""Simplify only the dashboard header, keeping the allocation and account detail."""
def patch(s):
    start=s.index('className:"portfolio-change",children:[rateLabel118(rate118),')
    end=s.index('(0,o.jsx)("div",{className:"hero-chart"',start)
    assert '주식 합산 · 미확인 현금 제외' in s[start:end] and s[start:end].endswith('summary125,')
    return s[:start]+'''className:"portfolio-change",style:{flexWrap:"wrap"},children:[
        rateLabel118(rate118),
        !estimate127&&Gd&&o.jsx("span",{className:"secondary",children:"일부 자산 제외"})
    ]}),'''+s[end:]
