"""Keep manual balance display available and record only within a single CME session."""
from pathlib import Path

def patch(s):
    def once(old,new):
        nonlocal s
        assert s.count(old)==1,old[:70]
        s=s.replace(old,new)
    once('function ih(){',Path('calendar142.js').read_text()+'\nfunction ih(){')
    i=s.index('const background141=t.preferences?.backgroundAssets===true;')
    j=s.index('let onefolioRefreshAssets=',i)
    s=s[:i]+Path('schedule142.js').read_text()+s[j:]
    once('let onefolioRefreshAssets=async(d=!1,source141=null)=>{','let onefolioRefreshAssets=async(d=!1,source141=null)=>{\nconst started142=market142().until;')
    once('  l(current=>source141&&(recorder141.current?.ticket141!==source141',
        '  if(started142&&market142(captured).until===started142)l(current=>source141&&(recorder141.current?.ticket141!==source141')
    return s
