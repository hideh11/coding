from pathlib import Path
def patch(s):
    def sub(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(a,s.count(a))
        s=s.replace(a,b)
    sub('function short116(raw){',Path(__file__).with_name('contract.js').read_text()+'\nfunction short116(raw){')
    sub('const dates=[matching?.expiry,i.expiry,d.expiry].map(short116);\n const date=dates.find(v=>v.length===8)||dates.find(Boolean)||"—";',
        '''const date=label117(i,matching??d.optionDates117);''')
    sub(r'expiry:/^\d{8}$/.test(String(m.expr_date))?Zu(m.expr_date):void 0',
        '''expiry:optionDates117(n,{expiry:m.expr_date}).expiry||undefined,lastTrade:iso117(m.trd_to_date)||undefined''')
    sub(r'/^\d{8}$/.test(String(p.expr_date))&&(s.instrument={...c,expiry:Zu(p.expr_date)})',
        '''s.optionDates117={symbol:c.symbol,expiry:iso117(p.expr_date),lastTrade:iso117(p.trd_to_date)}''')
    sub('v?.expiry??f.expiry??','optionDates117(f,v).expiry||optionDates117(f,v).month||')
    sub('children:["\\uC0C1\\uC7A5 \\uB9CC\\uAE30",','children:["계약월",')
    sub('function ih(){','''function defaultStock117(watch){return watch.find(row=>row.kind==="stock-us"||row.kind==="stock-kr")??Nu.find(row=>row.symbol==="SPY"&&row.kind==="stock-us")}
function ih(){
 const [selected117,select117]=A.useState(false);
 const clear117=()=>{select117(false);ja(null);no.current++;An.current="";St("");El("")};
''')
    sub('[f,h]=(0,A.useState)(Nu[0])','[f,h]=(0,A.useState)(()=>defaultStock117([]))')
    sub('if(d==="trading"&&!Be(f)){Dr(Nu[0]);return}', 'if(d==="trading"){wr(false);Dr(defaultStock117(t.watchlist));return}')
    sub('Dr=(d,x=m)=>{jump114.current=true;', 'Dr=(d,x=m)=>{select117(!Be(d));jump114.current=true;')
    sub('onSelect:Dr,selectedSymbol:f.symbol','onSelect:Dr,onFilterChange:clear117,selectedSymbol:selected117?f.symbol:""')
    sub('f.kind===ri?', 'selected117&&f.kind===ri&&f.optionUnderlyingType!=="stock"?',3)
    sub('Qd=f.kind==="option-us"', 'Qd=selected117&&f.optionType===(ql==="future"?"call":ql)&&Number(lo)===f.strike&&Rd===String(f.expiry??"").slice(0,7)&&f.kind==="option-us"')
    for a in ['Eh(d.target.value.toUpperCase()),jt([])','Th(d.target.value),jt([])','Ah(d.target.value),jt([])','Dh(d.target.value),jt([])']:
        sub(a,'clear117(),'+a)
    sub('let k=ad(m,C);!k||k.kind!==e.kind||','let k=ad(m,C);!k||k.kind!==e.kind||(goldMonth117(k)&&goldMonth117(k)!==k.expiry)||')
    return s
