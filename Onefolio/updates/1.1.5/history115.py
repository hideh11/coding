"""Preserve pre-1.1.5 history without inferring an allocation."""
def patch(s):
    def replace(a,b):
        nonlocal s
        assert s.count(a)==1,a
        s=s.replace(a,b)
    replace('totalKRW:_.number().finite()})).max(20)', '''totalKRW:_.number().finite(),parts:_.object({derivatives:_.number().finite(),stocks:_.number().finite(),cash:_.number().finite()}).strict().optional()})).max(20)''')
    replace('accounts.push({id,name,totalKRW:row.totalKRW});','''const parts=one115Parts(row);
    accounts.push({id,name,totalKRW:row.totalKRW,...parts?{parts}:{}});''')
    replace('previous.accounts.every(a=>byId.has(a.id)&&byId.get(a.id).totalKRW===a.totalKRW)', '''previous.accounts.every(a=>accounts.some(b=>a.id===b.id&&a.totalKRW===b.totalKRW&&
        ["derivatives","stocks","cash"].every(k=>a.parts?.[k]===b.parts?.[k])))''')
    i=s.index('function oh({snapshots:')
    j=s.index('function XL(',i)
    from pathlib import Path
    s=s[:i]+Path(__file__).with_name("allocation.js").read_text()+'\n'+s[j:]
    i=s.index('b=`',s.index('Kv=async()=>'))
    j=s.index(';try{await window.onefolioSaveFile',i)
    s=s[:i]+'''b=allocationCsv115(d)'''+s[j:]
    i=s.index('children:Yt.some(d=>d.partial)?',s.index('className:"panel portfolio-chart"'))
    j=s.index(']}),Xv]',i)
    s=s[:i]+'children:"자산 구성 추이"})'+s[j:]
    replace('(0,o.jsx)(oh,{snapshots:jh,height:290})','(0,o.jsx)(oh,{snapshots:jh,height:225,incomplete:Gd&&Zt.length>0},$e+Bv)')
    replace('(0,o.jsx)(oh,{snapshots:jh,height:112})','(0,o.jsx)(oh,{snapshots:jh,height:120},$e+Bv)')
    # Commit state as soon as it changes so back/exit does not leave a pending timer.
    replace("let d=setTimeout(()=>{Qc(t).then","Qc(t).then")
    replace("})},700);return()=>clearTimeout(d)},[t,r]);","})},[t,r]);")
    replace("C.filter(d=>d.note||d.partial)","C.filter(d=>d.partial)")
    return s
