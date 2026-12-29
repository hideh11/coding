"""Use directly reported cash balances independently of valuation totals."""
from pathlib import Path

def patch(source):
    def cut(start,end,new=""):
        nonlocal source
        if source.count(start)!=1:raise ValueError(start)
        i=source.index(start)
        j=source.index(end,i+len(start))
        source=source[:i]+new+source[j:]
    def sub(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError(old)
        source=source.replace(old,new)
    def js(name):
        return Path(__file__).with_name(name+'.js').read_text(encoding='utf8')+'\n'

    cut('function one115Parts(row){','function localValue125(',js('cashAccounts151'))
    cut('function deposits139(','function stockUnit139(',js('deposits151'))
    cut('// KIS 2710. D+1','function ledgerValue140(',js('cashSources151'))
    sub('stockCash143(n,won,c,fx,stockValue,total,usd,domestic)','stockCash143(n,won,c,fx)')
    sub('cashKRW:Da(i.frcr_dncl_amt)?null:decimal139(i.dnca_cash),allocationType:Da(i.dnca_sbst)||Da(i.frcr_dncl_amt)?null:"derivative"',
        'cashKRW:decimal139(i.dnca_cash),depositPartial143:!!Da(i.frcr_dncl_amt),allocationType:Da(i.dnca_sbst)?null:"derivative"')

    cut('// Screen-only amounts.', 'function assetMessage136(','''function preview143(rows){
  if(!rows?.length)return null;
  const values=rows.map(verifiedCash140).filter(Number.isFinite);
  if(!values.length||values.length===rows.length&&!rows.some(r=>r?.depositPartial143))return null;
  const value=values.reduce((sum,v)=>sum+v,0);
  return Number.isFinite(value)?{label:"현금 일부",value}:null;
}
''')
    sub('preview143:preview143(rows),direct139:true,','cash151:true,partialCash151:rows.some(r=>r.depositPartial143||verifiedCash140(r)===null),direct139:true,')
    sub('  const note=note133(balances);','''  const note=note133(balances);
  const partialCash151=balances.some(r=>r.depositPartial143||verifiedCash140(r)===null);''')
    sub('if(previous?.direct139===true && previous.source','if(previous?.cash151===true && previous.partialCash151===partialCash151 && previous.direct139===true && previous.source')
    sub('const record={id,direct139:true,','const record={id,cash151:true,partialCash151,direct139:true,')
    sub('direct139:_.boolean().optional(),partial:','direct139:_.boolean().optional(),cash151:_.boolean().optional(),partialCash151:_.boolean().optional(),partial:')
    cut('function parts115(record){','function allocationCsv115(',js('cashChart151'))
    sub('결제 반영 현금(KRW)','조회 현금(KRW)')
    sub('결제 반영 현금(%)','조회 현금(%)')
    sub('!p?"총액만":p[2]===null?"현금 미확인":','!p?"총액만":row.cash151!==true?"이전 기록":p[2]===null?"현금 미확인":missingCash151(row)?"현금 일부":')
    sub('const percent=p&&row.totalKRW>0?p.map(v=>v===null?"":(v*100/row.totalKRW).toFixed(4)):blank;',
        'const base=basisCash151(row,p),percent=base?p.map(v=>v===null?"":(v*100/base).toFixed(4)):blank;')
    sub('const bands=amounts&&(!percent||r.totalKRW>0)?amounts.map(amount=>{','const basis=basisCash151(r,amounts);\n    const bands=amounts&&(!percent||basis)?amounts.map(amount=>{')
    sub('100*amount/r.totalKRW:amount','100*amount/basis:amount')
    cut(' const now=rows[idx],hasPct=', ' const ticks=[hi,', ''' const now=rows[idx],basis=basisCash151(r,amounts),hasPct=basis!==null,notice=allocationNotice139(r,amounts);
''')
    sub('i===2&&preview?preview.label:assetLabels115[i]','i===2&&v!==null&&missingCash151(r)?"현금 일부":assetLabels115[i]')
    sub('i===2&&preview?money(preview.value):v===null?', 'v===null?')
    sub('v*100/r.totalKRW','v*100/basis')
    sub('percent&&amounts&&!hasPct&&','percent&&amounts&&r.cash151===true&&!hasPct&&')
    sub('총액이 0원 이하인 기록은 비중 미표시','확인 자산 합계가 0원 이하인 기록은 비중 미표시')

    sub('liveCash143?.label??"결제 반영 현금"', 'liveCash143?.label??"조회 현금"')
    cut('   o.jsx("summary",{children:liveCash143?', '   Zt.map((a,index)=>{',
        '''   o.jsx("summary",{children:(liveCash143?.label??"조회 현금")+" "+(Number.isFinite(Xh)?re(Xh)+"원":"미확인")}),
''')
    cut('     const label=a.broker==="toss"?"예수금 미제공"', '     return o.jsxs("div",{children:[',
        '''     const label=a.broker==="toss"?"예수금 미제공":stale?"재조회 필요":(row?.depositPartial143&&cash!==null?"일부 ":"")+display(cash);
''')
    sub('       detail&&o.jsx("small",{children:[', '       detail?.aggregate&&o.jsx("small",{children:"통합 예수금"}),\n       detail&&!detail.aggregate&&o.jsx("small",{children:[')
    cut('       book?.type==="future"&&o.jsx("small",{children:amounts(', '     ]},a.id)',
        '''       book?.usingWon&&o.jsx("small",{children:"주식 구성은 총액과 같은 시점의 원화 평가액 기준"}),
       !stale&&row&&cash===null&&a.broker!=="toss"&&o.jsx("small",{children:"예수금 미확인"})
''')
    return source
