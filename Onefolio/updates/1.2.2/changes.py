"""Drop only snapshots that have no allocation data in any account."""
def patch(s):
    def sub(old,new):
        nonlocal s
        assert s.count(old)==1,(old,s.count(old))
        s=s.replace(old,new)
    # The existing state validator verifies all three finite numbers when parts exists.
    # Keep partial history: the chart's complete-allocation test would be too broad.
    for var in ('p','m'):
        old=f'.snapshots.filter({var}=>{var}.source==="live")'
        sub(old,'.snapshots.filter(record=>record.source==="live"&&record.accounts.some(a=>a.parts!=null))')
    sub('if(!Number.isFinite(totalKRW))return state;', 'if(!Number.isFinite(totalKRW)||!accounts.some(a=>a.parts!=null))return state;')
    sub('총액만 기록됨 · 구성 미확인','일부 자산 구성 미확인')
    return s
