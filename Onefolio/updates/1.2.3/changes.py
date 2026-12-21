from pathlib import Path
def patch(s):
    def sub(old,new):
        nonlocal s
        assert s.count(old)==1,(old,s.count(old))
        s=s.replace(old,new)
    sub('SPX:"^GSPC",NDX:"^NDX",2001:', 'SPX:"^GSPC",NDX:"^NDX",IRX:"^IRX",2001:')
    sub('expiry:optionDates117(n,{expiry:m.expr_date})','days123:Ps(m.remn_cnt),expiry:optionDates117(n,{expiry:m.expr_date})')
    sub('function ih(){',Path(__file__).with_name("auto.js").read_text()+'function ih(){')
    a=s.index('(0,A.useEffect)(()=>{if(Ed(""),qh("")')
    b=s.index('let ii=(d,x)',a)
    s=s[:a]+'const auto123=useTheory123(A,f,v,{spot:Ed,term:qh,vol:_v,rate:Av,yield:Tv});'+s[b:]
    a=s.index('className:"theory-inputs"')
    for key,title,var in [('spot','기초자산 현재가','Ws'),('term','잔존 만기 (일)','ai'),('vol','연 변동성 (%)','Js'),('rate','무위험금리 (%)','$s'),('yield','배당수익률 (%)','ei')]:
        b=s.index('children:["',a)+len('children:[')
        end=s.index('",(0,o.jsx)("input"',b)+1
        s=s[:b]+f'auto123.label("{key}","{title}")'+s[end:]
        pos=s.index('value:'+var+',onChange:',b)+len('value:'+var+',onChange:')
        end=s.index(',placeholder:' if key!='yield' else '})]})',pos)
        s=s[:pos]+f'd=>auto123.change("{key}",d.target.value)'+s[end:]
        a=pos
    sub(']}):null,Zv=(0,o.jsxs)("section",{className:"order-account-summary"',',o.jsx("button",{type:"button",className:"reset123",onClick:auto123.reset,children:"자동 입력"})]}):null,Zv=(0,o.jsxs)("section",{className:"order-account-summary"')
    return s
