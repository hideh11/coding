"""Apply cash settlement and watchlist changes to the verified 1.3.9 bundle."""
from pathlib import Path
import watch140

def patch(s):
    def change(before, after):
        nonlocal s
        if s.count(before)!=1:raise ValueError("Unexpected 1.3.9 fragment: "+before)
        s=s.replace(before,after)
    def block(start,end,after):
        nonlocal s
        i=s.index(start)
        j=s.index(end,i)
        s=s[:i]+after+s[j:]
    block('function one115Parts(', 'function localValue125(',Path('allocation140.js').read_text())
    change('async function tw(e,a){',Path('settlement140.js').read_text()+'\nasync function tw(e,a){')
    change('const stockValue=unknown||l.failed||', 'let stockValue=unknown||l.failed||')
    change('const deposit=deposits139(n,won,c,fx),cash=deposit.cashKRW;',
           '''const deposit=stockCash140(n,won,c,fx,stockValue,total),cash=deposit.cashKRW;
 const onLedger=ledgerValue140(won,usd,domestic,stockValue,total,cash);
 if(onLedger!==stockValue){stockValue=onLedger;deposit.ledger140.usingWon=true}''')
    for key in ['fm_opt_evlu_amt','fm_tot_asst_evlu_amt','fm_opt_icld_asst_evlu_amt']:
        original='Da(r.'+key+')'
        if original not in s:raise ValueError('Missing deposit field '+key)
        s=s.replace(original,'decimal139(r.'+key+')')
    change('cashKRW:r.crcy_cd&&!["TKR","KRW"].includes(String(r.crcy_cd).trim())?null:decimal139(r.fm_dnca_rmnd),',
           '...futuresCash140(r,s),')
    block('Xh=Zt.length?',',Xd=Mn.flatMap','Xh=sumCash140(Zt,Mn)')
    block(' o.jsxs("details",{className:"deposit139",',' o.jsx("span",{children:"기록 "+Yt.length',Path('details140.js').read_text())
    change(r'"\uC608\uC218\uAE08 \uD569\uACC4"', '"결제 반영 현금"')
    # Also validate older 1.3.9 snapshots, without modifying any saved records.
    change('    accountTotal+=a.totalKRW;', '''    accountTotal+=a.totalKRW;
    const p=a.parts;
    if(p.cash!==null&&(p.derivatives===null||Math.abs(a.totalKRW-(p.derivatives+p.stocks+p.cash))>1))sums[2]=null;''')
    change('return Math.abs(accountTotal-record.totalKRW)<=.01?sums:null',
           '''if(Math.abs(accountTotal-record.totalKRW)>.01)return null;
  if(sums.every(Number.isFinite)&&Math.abs(sums[0]+sums[1]+sums[2]-record.totalKRW)>1)sums[2]=null;
  return sums''')
    block('  if(p[2]===null)return "예수금 미확인','  return ""\n}\nfunction allocationCsv115',
          '''  if(p[2]===null)return row.live125?"결제 반영 현금 미확인 · 자산 상세에서 계좌별 내역을 확인하세요.":"결제 반영 현금 미확인";
''')

    change('현금(KRW),파생상품(%),주식(%),현금(%)','결제 반영 현금(KRW),파생상품(%),주식(%),결제 반영 현금(%)')
    change('if(!bands){if(!percent)dots.push(h("circle",{cx,cy:y(r.totalKRW),r:2.6,fill:"#a9b3c7"},i));return}',
           'if(!bands)return;')
    change('const areas=["","",""],dots=[];', '''const areas=["","",""],dots=[];
 if(!percent&&rows.length>1)dots.push(h("polyline",{points:rows.map(({r},i)=>x(i).toFixed(2)+","+y(r.totalKRW).toFixed(2)).join(" "),fill:"none",stroke:"#c4cfe4",strokeWidth:1.6,strokeLinejoin:"round",opacity:.92},"totals"));''')
    return watch140.patch(s)
