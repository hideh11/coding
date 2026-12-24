"""Direct broker deposits, independently denominated stock prices and versioned history."""
from pathlib import Path
import chart139

def patch(s):
    def change(before, after):
        nonlocal s
        if s.count(before) != 1:
            raise ValueError("Unexpected 1.3.8 fragment: "+before)
        s=s.replace(before, after)
    def replaceblock(start, end, after):
        nonlocal s
        i=s.index(start)
        j=s.index(end,i)
        s=s[:i]+after+s[j:]

    replaceblock('function one115Parts(', 'function localValue125(', Path('positions139.js').read_text())
    change('async function tw(e,a){',Path('stocks139.js').read_text()+'\nasync function tw(e,a){')
    replaceblock(' try{\n   c=await a("/uapi/overseas-stock/v1/trading/inquire-present-balance"', 'async function lw(e,a,t)', Path('load139.js').read_text())
    # A failed quote must never recast KRW as USD. Keep verified deposits separate
    # even when a pending settlement prevents using them in an estimated total.
    change('const cash=row.cashKRW;\n const total=row.brokerTotal129;',
           'const cash=row.cached129?null:row.cashKRW;\n const total=row.brokerTotal129;')
    change('const suffix=matched?"":" · 미확인 현금 제외";',
           'const suffix=matched?"":Number.isFinite(cash)?" · 예수금 별도 표시":" · 미확인 현금 제외";')
    change('cashKRW:matched?cash:null,stockValueKRW:amount,',
           'cashKRW:Number.isFinite(cash)?cash:null,cashSeparate139:!matched&&Number.isFinite(cash),stockValueKRW:amount,')
    change('if(rows.some(r=>r?.stocks129&&r.cashKRW==null))', '''if(rows.some(r=>r?.cashSeparate139))labels.push("예수금 별도 표시");
  if(rows.some(r=>r?.stocks129&&r.cashKRW==null))''')
    change('return Number.isFinite(total)?{...row,holdings,totalKRW:Math.round(total)}:fail()',
           'return Number.isFinite(total)?{...row,holdings,markedOptionKRW139:Math.round(total-base),totalKRW:Math.round(total)}:fail()')
    change('cashKRW:Da(i.dnca_cash)', 'cashKRW:Da(i.frcr_dncl_amt)?null:decimal139(i.dnca_cash)')
    change('cashKRW:Da(r.fm_dnca_rmnd)',
           'cashKRW:r.crcy_cd&&!["TKR","KRW"].includes(String(r.crcy_cd).trim())?null:decimal139(r.fm_dnca_rmnd)')
    # Never silently add stale deposits, or sum a subset of connected accounts.
    change('Xh=Zt.length?Mn.length&&Mn.every(d=>d.cashKRW!=null)?Mn.reduce((d,x)=>d+(x.cashKRW??0),0):null:0',
           '''Xh=Zt.length?Mn.length===Zt.length&&Zt.every(a=>Mn.some(d=>d.accountId===a.id&&Number.isFinite(d.cashKRW)&&!d.cached129&&!d.stale133))?Mn.reduce((d,x)=>d+x.cashKRW,0):null:0''')
    change(r'children:[re(Xh)," \uC6D0"]','children:[Number.isFinite(Xh)?re(Xh)+" 원":"미확인"]')
    change('o.jsx("span",{children:"예수금 "+(Number.isFinite(Xh)?re(Xh)+"원":"—")}),',
           Path('details139.js').read_text())
    # Both current and stored records use the same version marker. Old snapshots
    # keep their original contents and are never presented as broker deposits.
    change('const point={id:"now125",','const point={id:"now125",direct139:true,')
    change('if(previous?.source==="live" &&','if(previous?.direct139===true && previous.source==="live" &&')
    change('const record={id,timestamp:new Date(when)', 'const record={id,direct139:true,timestamp:new Date(when)')
    change('parts115(point)[i]', 'parts115(point)?.[i]')
    change('source:_.enum(["demo","live"]),partial:', 'source:_.enum(["demo","live"]),direct139:_.boolean().optional(),partial:')
    change('derivatives:_.number().finite(),stocks:_.number().finite(),cash:_.number().finite()',
           'derivatives:_.number().finite().nullable(),stocks:_.number().finite(),cash:_.number().finite().nullable()')
    return chart139.patch(s)
