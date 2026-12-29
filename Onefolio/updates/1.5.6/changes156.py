"""Patch the stock chart route only. Stop on a changed base bundle."""
from pathlib import Path
import toss156


def asset(name):
    return Path(__file__).with_name(name).read_text(encoding="utf-8")


def patch(source):
    result = toss156.patch(source)

    def replace(old, new):
        nonlocal result
        if result.count(old) != 1:
            raise ValueError("Stock chart entry changed: " + old[:60])
        result = result.replace(old, new)

    replace('function ih(){', '\n'+asset('history156.js')+'\n'+asset('equity156.js')+'\nfunction ih(){')
    replace('b.broker==="toss"&&d==="quote"&&equity153(x.instrument)',
            'b.broker==="toss"&&(d==="quote"||d==="candles"&&x.chart156===true)&&equity153(x.instrument)')
    read = 'return readSpot153(c,direct153,action,params,account,()=>epoch===ee.current);\n };'
    replace(read,read+'''
 const route156=equity153(f)&&candidates153(c,W).length>0;
 const chart156=useEquity156(A,e==="trading"&&route156,f,q,c,W,At,refresh114,ni,ee);
''')
    # A chart interval switch must not clear the independent quote and limit fields.
    replace('[f.symbol,ni,W?.id,c,q,f.exchange]', '[f.symbol,ni,W?.id,c,route156?null:q,f.exchange]')
    replace('[f.symbol,ni,W?.id,q,Vs,c,f.exchange]', '[f.symbol,ni,W?.id,route156?null:q,Vs,c,f.exchange]')
    replace('d||de.push(loadBars141(f,he,I,At))','d||route156||de.push(loadBars141(f,he,I,At))')
    replace('const bars=ce[2].status==="fulfilled"&&Array.isArray(ce[2].value)?ce[2].value:[];',
            'const bars=ce[2]?.status==="fulfilled"&&Array.isArray(ce[2].value)?ce[2].value:[];')
    replace('onClick:()=>di(),children:(0,o.jsx)(ut,{size:15,className:K?"spin":""})',
            'onClick:()=>chart156?chart156.reload():di(),children:(0,o.jsx)(ut,{size:15,className:(chart156?chart156.loading:K)?"spin":""})')
    replace('o.jsx(Chart141,{bars:K&&!T.length?null:T,item:f,period:q,today:today141,',
            '''chart156&&source156(chart156,today141),o.jsx(Chart141,{bars:chart156?chart156.bars:K&&!T.length?null:T,
            item:chart156?.provider==="toss"&&f.kind==="stock-us"?{...f,toss156:true}:f,period:q,today:today141,''')
    replace('return item.derived149&&item.cashDay150?item.cashDay150:local.slice(0,10);',
            'return item.toss156?usDay156(local):item.derived149&&item.cashDay150?item.cashDay150:local.slice(0,10);')
    replace('function visible141(rows,day,derived){return day?rows.filter(row=>(derived?tradingDay149(row.time):row.time.slice(0,10))===day):rows}',
            '''function visible141(rows,day,derived,tossUS=false){
 return day?rows.filter(row=>(tossUS?usDay156(row.time):derived?tradingDay149(row.time):row.time.slice(0,10))===day):rows
}''')
    replace('[filter,day,zone,item.cashDay150]', '[filter,day,zone,item.cashDay150,item.toss156]')
    replace('visible141(series141(bars,item,period),day,item.derived149),[bars,item.symbol,zone,period,day]',
            'visible141(series141(bars,item,period),day,item.derived149,item.toss156),[bars,item.symbol,zone,period,day,item.toss156]')
    # A single US session can straddle two dates. Prefer ET times on that axis.
    replace('derived149,cursor149,choose149,scope149}){let r=P=>',
            'derived149,cursor149,choose149,scope149,clock156}){let r=P=>')
    replace('cursor149:mark149,choose149,scope149:',
            'clock156:item.toss156&&intraday141(period)&&Date.parse(candles.at(-1).time+"Z")-Date.parse(candles[0].time+"Z")<=27*3600000,cursor149:mark149,choose149,scope149:')
    replace('children:i[0].time.slice(0,10)===i.at(-1).time.slice(0,10)&&i[P].time.length>10?',
            'children:(clock156||i[0].time.slice(0,10)===i.at(-1).time.slice(0,10))&&i[P].time.length>10?')
    return result


def styles(css):
    return css+'\n'+asset('equity156.css')
