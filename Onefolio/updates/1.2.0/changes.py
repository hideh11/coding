def patch(s):
    start=s.index('   const actual=quote?.symbol',s.index('function label117('))
    end=s.index('\n }',start)
    assert '만기 불일치' in s[start:end]
    return s[:start]+'   return dayLabel119(date).slice(2)'+s[end:]
