"""Remove only the My Assets cash exclusion banner. Retain snapshot and CSV notes."""
def patch(s):
    start=s.index("function assetMessage136(")
    end=s.index("function stockLine125(",start)
    notice=',\n       row.stocks129&&row.cashKRW==null?"현금 제외":""'
    assert s[start:end].count(notice)==1
    return s[:start]+s[start:end].replace(notice,"")+s[end:]
