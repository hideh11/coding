"""ES/NQ OHLC aggregation and time-stable cursors on shared candle charts."""
from pathlib import Path

def source(path):
    return Path(__file__).with_name(path).read_text(encoding="utf-8")

def once(s, old, new):
    if s.count(old) != 1:
        raise ValueError("Unexpected chart source near "+old[:60])
    return s.replace(old,new)

def patch(js):
    start=js.index("function plot148({rows})")
    end=js.index("function ih(){", start)
    # Preserve any modules inserted by another patch after the original chart.
    chart_end=js.index('\n}',js.index('function chart148({spec,data,close})',start))+2
    assert chart_end<=end
    js=js[:start]+source("candles149.js")+js[chart_end:]
    js=once(js,"if(data.rows.length)emit({...data,contract});",
      """if(data.rows.length)emit({...data,contract,rate:rate148(rates,now),vol:vol148(cash,now),
      chart149:{history,live,rates,pairs,anchors,now}});""")
    js=once(js,'o.jsx(chart148,{spec:idx114,data:indices148[idx114.root],close:',
      'o.jsx(chart148,{spec:idx114,data:indices148[idx114.root],refresh:()=>tick114(v=>v+1),close:')
    # Keep cursor state in Chart141 across temporary loading/no-data children.
    js=once(js,'function Chart141({bars,item,period,today,height,precision}){',
      '''function Chart141({bars,item,period,today,height,precision}){
 const [mark149,choose149]=A.useState(null);''')
    js=once(js,'function visible141(rows,day){return day?rows.filter(row=>row.time.slice(0,10)===day):rows}',
      'function visible141(rows,day,derived){return day?rows.filter(row=>(derived?tradingDay149(row.time):row.time.slice(0,10))===day):rows}')
    js=once(js,'day=filter?local141(zone,Date.now()).slice(0,10):""','day=filter?chartDay149(item,zone):""')
    js=once(js,'if(local141(zone,Date.now()).slice(0,10)!==day)','if(chartDay149(item,zone)!==day)')
    js=once(js,'visible141(series141(bars,item,period),day)','visible141(series141(bars,item,period),day,item.derived149)')
    js=once(js,'o.jsx(GL,{candles,currency:item.currency,height,precision},item.symbol+"|"+period+"|"+day)',
      '''o.jsx(GL,{candles,currency:item.currency,height,precision,derived149:item.derived149,
    cursor149:mark149,choose149,scope149:[item.kind,item.symbol,period,day].join("|")},item.symbol+"|"+period+"|"+day)''')
    js=once(js,'function GL({candles:e,currency:a,height:t=310,precision:l=6})',
      'function GL({candles:e,currency:a,height:t=310,precision:l=6,derived149,cursor149,choose149,scope149})')
    js=once(js,'[n,u]=(0,dt.useState)(null),{ref:s,width:c}=VL()', '{ref:s,width:c}=VL()')
    js=once(js,'let m=12,p=80,f=40,h=43,v=t-34,L=v-h-21',
      '''const match149=cursor149?.scope===scope149?i.findIndex(b=>b.time===cursor149.time):-1;
 const n=match149<0?null:match149,u=j=>choose149(j===null?null:{scope:scope149,time:i[j].time});
 let m=12,p=80,f=40,h=derived149?0:43,v=t-34,L=v-h-21''')
    js=once(js,'tabIndex:0,onPointerMove:fa,onPointerLeave:()=>u(null),onBlur:()=>u(null),onKeyDown:P=>{',
      '''tabIndex:0,"data-selected-time":n===null?undefined:U.time,
 onPointerDown:fa,onPointerMove:P=>{if(P.buttons||P.pointerType==="mouse"&&(P.movementX||P.movementY))fa(P)},
 onKeyDown:P=>{if(P.key==="Escape"){u(null);return}''')
    # Never display stock-index volume as futures volume.
    js=once(js,'(0,V.jsx)("rect",{x:F(Re)-q/2,y:v-Ol/G*h', '!derived149&&(0,V.jsx)("rect",{x:F(Re)-q/2,y:v-Ol/G*h')
    js=once(js,'(0,V.jsx)("text",{x:c-p+13,y:v-13,fill:Al,fontSize:12,',
               '!derived149&&(0,V.jsx)("text",{x:c-p+13,y:v-13,fill:Al,fontSize:12,')
    return js

def styles(css):
    start=css.index(".plot148{")
    end=css.index(".plot148 time{",start)
    end=css.index("}",end)+1
    return css[:start]+source("chart149.css")+css[end:]
