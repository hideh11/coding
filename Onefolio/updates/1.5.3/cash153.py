"""Use non-credit KIS buying power as the equity cash component."""
from pathlib import Path

def patch(source):
    def sub(old, new):
        nonlocal source
        if source.count(old) != 1:
            raise ValueError(old)
        source=source.replace(old,new)
    i=source.index('if(l.kind==="stock-kr"){let s=ft((await t("/uapi/domestic-stock/v1/trading/inquire-psbl-order"')
    j=source.index('function one115StockValue(',i)
    source=source[:i]+'''return stockPower153(e,ju(e),t,l.symbol,a.price,l.kind==="stock-us"?Dl(l,"order"):null)}
'''+source[j:]
    sub('async function tw(e,a){let t=ju(e),l;',
      Path(__file__).with_name("cash153.js").read_text(encoding="utf8")+
      '\nasync function tw(e,a,positionsOnly153=false){let t=ju(e),l;')
    # Validate the entire domestic report before mapping positions or totals.
    left=source.index(' const symbol=value=>String(value??"").trim().toUpperCase();',source.index('async function tw('))
    right=source.index(' const usd=[],seen=',left)
    symbol=source[left:right]
    sub(symbol,"")
    left=source.index(' const same143=row=>',source.index('async function tw('))
    right=source.index(' if(e.environment==="real"){',left)
    same=source[left:right]
    sub(same,"")
    sub('let r=l.rows.filter(L=>J(L.hldg_qty)!==0).map',symbol+
      ' const same143=row=>belongs153(row,t);\n'+
      ' if(!l.rows.every(same143)||!qs(l.result?.output2).every(same143))l={result:{},rows:[],partial:true,failed:true};\n'+
      ' let r=l.rows.filter(L=>J(L.hldg_qty)!==0).map')
    sub('" · 예수금 별도 표시"','" · 조회 현금 별도 표시"')
    sub('labels.push("예수금 별도 표시")','labels.push("조회 현금 별도 표시")')
    sub('case"balance":return tw(a,l);','case"balance":return tw(a,l,t?.positionsOnly153===true);')
    sub('''// Dashboard cash must be a broker deposit. Never fill a gap with a settlement,
// margin, withdrawable balance, order limit or the value left after marking.''',
      '''// Broker-reported components only. KIS equities use no-margin buying
// power. Derivatives use deposits. Unconfirmed components remain absent.''')
    sub(''' const deposit=stockCash143(n,won,c,fx),cash=deposit.cashKRW;
 if(c?.__more||won?.__more||l.partial||l.failed)deposit.depositPartial143=true;''',
      ''' // Settlement deposits may validate a stock valuation against the
 // native total. Never publish those deposits as available buying power.
 const cash=stockCash143(n,won,c,fx).cashKRW;
 const deposit=await orderCash153(e,t,a,fx,positionsOnly153);
 const stockRead153={
   KRW:!l.failed&&!l.partial&&!l.result?.__more&&
     (Array.isArray(l.result?.output1)||!!l.result?.output1?.pdno)&&
     l.rows.every(row=>same143(row)&&!!symbol(row?.pdno)&&decimal139(row?.hldg_qty)!==null),
   USD:hasRows&&!c?.__more&&!morePartial&&qs(c?.output1).every(same143)&&
     !positions.some(row=>row.buy_crcy_cd==="USD"&&(!row.pdno||row.cblc_qty13===null)||
         !row.buy_crcy_cd&&row.cblc_qty13!==0)
 };''')
    sub('brokerTotal129:total,...deposit,allocationType:"equity"', 'brokerTotal129:total,...deposit,stockRead153,allocationType:"equity"')
    sub('detail?.aggregate&&o.jsx("small",{children:"통합 예수금"}),',
    '''detail?.orderable153&&o.jsx("small",{children:"주문가능금액 · 삼성전자 / QQQ 기준"}),
       detail?.aggregate&&o.jsx("small",{children:"통합 예수금"}),''')
    sub('...detail.values.filter(d=>d.code==="USD"||d.amount!==0).map(d=>re(d.amount,d.code)+" "+d.code)',
      '''...detail.values.filter(d=>d.code==="USD"||d.amount!==0).map(d=>re(d.amount,d.code)+" "+d.code+
           (detail.orderable153&&d.amount&&!d.rate?" (환율 미확인)":"")),
         ...detail.orderable153&&!detail.values.length?["달러 미확인"]:[]''')
    sub('!stale&&row&&cash===null&&a.broker!=="toss"&&o.jsx("small",{children:"예수금 미확인"})',
        '!stale&&row&&cash===null&&a.broker!=="toss"&&o.jsx("small",{children:detail?.orderable153?"주문가능금액 미확인":"예수금 미확인"})')
    return source
