"""Wire the read-only execution check and account cash view into the existing screens."""
from pathlib import Path
def patch(s):
    def once(old,new):
        nonlocal s
        if s.count(old)!=1:raise ValueError((old[:92],s.count(old)))
        s=s.replace(old,new,1)
    def source(name):return Path(__file__).with_name(name+'.js').read_text()
    once('const qty=decimal139(item?.cblc_qty13);','const qty=qty143(item);')
    once('const useNet=net!==null&&(!agrees(today)||agrees(net));','const useNet=net!==null&&agrees(net);')
    once('function ledgerValue140(',source('cash143')+'function ledgerValue140(')
    once('const deposit=stockCash140(n,won,c,fx,stockValue,total),cash=deposit.cashKRW;',
       'const deposit=stockCash143(n,won,c,fx,stockValue,total,usd,domestic),cash=deposit.cashKRW;\n'+
       ' if(c?.__more||won?.__more||l.partial||l.failed)deposit.depositPartial143=true;')
    once('   totalKRW:amount+(matched?cash:0),','   totalKRW:!row.cached129&&row.ledger140?.type==="stock"&&total>0?total:amount+(matched?cash:0),')
    once(' const point={id:"now125",direct139:true,',' const point={id:"now125",preview143:preview143(rows),direct139:true,')
    once('function assetMessage136(',source('display143')+'function assetMessage136(')
    once('notice=allocationNotice139(r,amounts);','preview=r.live125&&amounts?.[2]===null?r.preview143:null,notice=preview?.note??allocationNotice139(r,amounts);')
    once('}}),assetLabels115[i]]}),','}}),i===2&&preview?preview.label:assetLabels115[i]]}),')
    once('children:v===null?"미확인":money(v)','children:i===2&&preview?money(preview.value):v===null?"미확인":money(v)')
    once('stale?"재조회 필요":display(cash);','stale?"재조회 필요":cash===null&&Number.isFinite(book?.today)&&!row?.depositPartial143?"당일 예수금 "+display(book.today):display(cash);')
    once('book?.usingWon&&o.jsx', '''book?.type==="stock"&&Number.isFinite(book.today)&&cash!==book.today&&cash!==null&&o.jsx("small",{children:"당일 예수금 "+display(book.today)}),
       book?.source==="usd"&&o.jsx("small",{children:"외화 매수 "+book.buyUSD+" USD · 외화 매도 "+book.sellUSD+" USD"}),
       book?.adjustment<0&&o.jsx("small",{children:"미수금 차감 "+display(-book.adjustment)}),
       book?.usingWon&&o.jsx''')
    once('row?.cashSeparate139?o.jsx("small",{children:"총액은 주식 평가액만 반영"})','row?.cashSeparate139?o.jsx("small",{children:row.totalKRW===row.brokerTotal129?"증권사 총액 기준 · 예수금 별도 표시":"총액은 주식 평가액만 반영"})')
    once('async function recover127(',source('fills143')+'async function recover127(')
    once('     const fresh=results[i].value;\n     if(fresh.accountId!==account.id)continue;',
    '''     let fresh=results[i].value;
     if(fresh.accountId!==account.id)continue;
     fresh=await crosscheck143(fresh,account,read,valid,old);
     if(!valid())return [];''')
    once('let u=await mh(t,"/uapi/overseas-stock/v1/trading/inquire-ccnl"',
         'const dates=a.fills143&&e.environment==="real"?fillDates143():null;let u=await mh(t,"/uapi/overseas-stock/v1/trading/inquire-ccnl"')
    once('ORD_STRT_DT:dh(7),ORD_END_DT:Us(),SLL_BUY_DVSN:"00",CCLD_NCCS_DVSN:"00",OVRS_EXCG_CD:',
       'ORD_STRT_DT:dates?.start??dh(7),ORD_END_DT:dates?.end??Us(),SLL_BUY_DVSN:"00",CCLD_NCCS_DVSN:dates?"01":"00",OVRS_EXCG_CD:')
    once('return u.rows.map(s=>lv(s,!0))','if(dates)return u.result?.__more||["M","F"].includes(u.result?.__tr_cont)?[]:filled143(u.rows,l,dates);return u.rows.map(s=>lv(s,!0))')
    once('Xd.length?one114Holdings','pendingPanel143(Mn),Xd.length?one114Holdings')
    once('flip:flip118}):(0,o.jsx)(Cr,','flip:flip118}):Mn.some(d=>!d.stale133&&!d.cached129&&d.pending143?.length)?null:(0,o.jsx)(Cr,')
    once('stocks129:true,missing129:missing,','stocks129:true,brokerBasis143:!!(!row.cached129&&row.ledger140?.type==="stock"&&total>0),missing129:missing,')
    once('if(rows.some(r=>r?.stocks129&&r.cashKRW==null))labels.push("미확인 현금 제외");',
         'if(rows.some(r=>r?.stocks129&&r.brokerBasis143))labels.push("증권사 총액 기준"); if(rows.some(r=>r?.stocks129&&!r.brokerBasis143&&r.cashKRW==null))labels.push("미확인 현금 제외");')
    once('const suffix=matched?"":Number.isFinite(cash)?','const suffix=matched?"":!row.cached129&&row.ledger140?.type==="stock"&&total>0?" · 증권사 총액 기준":Number.isFinite(cash)?')
    once('re(d.quantity),re(d.averagePrice,d.currency),re(d.price,d.currency),amount,gain','re(d.quantity),d.fillBasis143?re(d.averagePrice,d.currency)+" (체결)":re(d.averagePrice,d.currency),re(d.price,d.currency),amount,gain')
    once('Xh=sumCash140(Zt,Mn),Xd=', 'Xh=sumCash140(Zt,Mn),liveCash143=preview143(Zt.map(a=>Mn.find(r=>r.accountId===a.id))),Xd=')
    once('children:"결제 반영 현금"}),(0,o.jsxs)("strong",{children:[Number.isFinite(Xh)?re(Xh)+" 원":"미확인"]',
         'children:liveCash143?.label??"결제 반영 현금"}),(0,o.jsxs)("strong",{children:[liveCash143?re(liveCash143.value)+" 원":Number.isFinite(Xh)?re(Xh)+" 원":"미확인"]')
    once('children:"결제 반영 현금 "+(Number.isFinite(Xh)?re(Xh)+"원":"미확인")',
         'children:liveCash143?(liveCash143.raw?"당일 ":"결제 반영 현금 · ")+liveCash143.label+" "+re(liveCash143.value)+"원":"결제 반영 현금 "+(Number.isFinite(Xh)?re(Xh)+"원":"미확인")')
    once('name:row.prdt_name||row.pdno,quantity,averagePrice:row.avg_unpr3,',
         'name:row.prdt_name||row.pdno,quantity,opening143:row.settled143,buy143:decimal139(row.thdt_buy_ccld_qty1),sell143:decimal139(row.thdt_sll_ccld_qty1),averagePrice:row.avg_unpr3,')
    once('    const previous124=A.useRef(e);',source('retry143')+'    const previous124=A.useRef(e);')
    return s
