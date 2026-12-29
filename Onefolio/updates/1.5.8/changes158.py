"""Onefolio 1.5.8 stock ticket and portfolio update on top of 1.5.7."""
from pathlib import Path
import assets158
import stats158


def asset(name):
    return Path(__file__).with_name(name).read_text(encoding="utf-8")


def patch(source):
    s = stats158.patch(assets158.patch(source))

    def replace(before, after):
        nonlocal s
        if s.count(before) != 1:
            raise ValueError("Unexpected 1.5.7 entry near "+before[:64])
        s = s.replace(before, after)

    def section(start, stop, replacement):
        i = s.index(start)
        j = s.index(stop, i+len(start))
        replace(s[i:j], replacement(s[i:j]) if callable(replacement) else replacement)

    replace('function ih(){',asset('ticket158.js')+'\nfunction ih(){')
    # Chart geometry uses 0 for missing volume. Preserve the distinction
    # in the readout, including when a single constituent was unavailable.
    replace('const bar=result.get(key);\n  if(bar){', 'const bar=result.get(key);\n  const missing=equity153(item)&&(row.noVolume158||!(Number.isFinite(row.volume)&&row.volume>=0));\n  if(bar){\n   if(missing)bar.noVolume158=true;')
    replace('result.set(key,{...row,time:minute?key:time,volume});','result.set(key,{...row,time:minute?key:time,volume,...(missing?{noVolume158:true}:{})});')
    # Keep the current market feed and the destination of an equity ticket
    # separate. Price, graph, book, portfolio snapshots and polling stay live.
    replace('W=e==="orders"?(c.find(row=>row.id===m)??c[0]):xd(c,m,Uh,e==="stock-options"?Dn:void 0),uo=stockAccounts153(c,W?.id)',
            '''[picked158,pick158]=A.useState(null),feed158=e==="orders"?(c.find(row=>row.id===m)??c[0]):xd(c,m,Uh,e==="stock-options"?Dn:void 0),
    ticket158=e==="trading"&&equity153(f),
    W=ticket158&&picked158&&picked158.epoch===ee.current&&picked158.from===feed158?.id?
      Mv.find(a=>a.id===picked158.id)??feed158:feed158,uo=stockAccounts153(c,W?.id)''')
    replace('El("");Vh(id);','''no.current++;El("");pick158({id,epoch:ee.current,from:feed158?.id});''')
    replace('Vh=d=>{edited151.current=null;', 'Vh=d=>{pick158(null);edited151.current=null;')
    replace('let Tt=d=>{setIdx114(null);','''let Tt=d=>{
      if(ticket158&&d==="orders"&&W&&W.id!==m)p(W.id);
      setIdx114(null);''')
    replace('Dr=(d,x=m,ticket151=false)=>{','Dr=(d,x=ticket158?(W?.id??m):m,ticket151=false)=>{')
    replace('select117(!Be(d));setFromHolding151(ticket151);','pick158(null);select117(!Be(d));setFromHolding151(ticket151);')
    replace('const limitKey151=JSON.stringify([W?.id,f.kind,f.symbol,ni]);',
            'const limitKey151=JSON.stringify([feed158?.id,f.kind,f.symbol,ni]);')
    replace('const route156=equity153(f)&&candidates153(c,W).length>0;',
            'const route156=equity153(f)&&candidates153(c,feed158).length>0;')
    replace('const chart156=useEquity156(A,e==="trading"&&route156,f,q,c,W,At,refresh114,ni,ee);',
            '''const chart156=useEquity156(A,e==="trading"&&route156,f,q,c,feed158,At,refresh114,ni,ee);
 const daily158=useStats158(A,ticket158,f,c,At,v,chart156||{bars:T,period:q,loading:K},refresh114);
 const powers158=usePowers158(A,ticket158,c,uo,f,wt,Ov,ni,At,ee);
 if(ticket158)ma=powers158?(powers158[W?.id]||{loading:true}):undefined;''')
    replace('let d=++zd.current,x=so,price119=', 'if(ticket158)return;let d=++zd.current,x=so,price119=')
    replace('[e,c,f.kind,f.symbol,ni,W?.id]', '[e,c,f.kind,f.symbol,ni,feed158?.id]')
    section('listedStock151(f,W,At).then(', 'if(!Number.isFinite(v?.price))return;let d=t.alerts',
         lambda entry:entry.replace('W?.id','feed158?.id').replace('W.id','feed158.id')
            .replace('vn(W,f)','vn(feed158,f)').replace('I=W&&','I=feed158&&').replace('?W:void 0','?feed158:void 0')
            .replace('option151||!W||','option151||!feed158||').replace('lL(W,f,','lL(feed158,f,')
            .replace('listedStock151(f,W,At)','listedStock151(f,feed158,At)'))
    # Require the original instrument check and an account-specific check
    # before preview. Never relabel a previous account's quote as verified.
    replace('if(!f.verified||An.current!==`${W.id}:${f.symbol}`||!v){',
            'if(!f.verified||An.current!==`${feed158?.id}:${f.symbol}`||!v){')
    replace('if(equity153(f)&&v.external153){', 'if(equity153(f)&&(v.external153||W.id!==feed158?.id)){')
    # Reuse one map for selected and unselected accounts.
    section('function StockSummary153({accounts,stock,selected,balances,latest,loading,current,powerKey,revision,',
            ' const sections=["real","paper"].map(env=>list.filter(a=>a.environment===env))',
            '''function StockSummary153({accounts,stock,selected,balances,latest,loading,powers158,
                           orderPrice,refresh,fromHolding,busy,selectAccount}){
 const h=A.createElement;
 const list=A.useMemo(()=>stockAccounts153(accounts,selected),[accounts,selected]);
 const price=Number(orderPrice);
 const ready=!!selected&&Number.isFinite(price)&&price>0&&price<=1e9;
''')
    replace('const entry=chosen?current?.data:powers?.[a.id];','const entry=powers158?.[a.id]?.data;')
    replace('const waiting=ready&&(chosen?(!current||current.loading):!Object.hasOwn(powers||{},a.id));',
            'const waiting=ready&&!Object.hasOwn(powers158||{},a.id);')
    replace('current:ma,powerKey:so,revision:Ov,orderPrice:wt,read:At,','powers158,orderPrice:wt,')
    # Keep the clock next to the chart range instead of the price.
    replace('function Controls141({period,change,today,toggle}){','function Controls141({period,change,today,toggle,stamp}){')
    replace('button("all","전체",!today,()=>toggle(false))\n  ]})',
            'button("all","전체",!today,()=>toggle(false))\n  ]}),stamp')
    section('(0,o.jsx)("span",{className:"quote-source",children:K?', 'o.jsx(Controls141,{period:q,today:today141,',
            '''!ticket158&&(0,o.jsx)("span",{className:"quote-source",children:K?"조회 중…":Number.isFinite(v?.price)?vr(v.asOf)+" "+Tl(v.asOf):"시세 없음"})]}),
    (0,o.jsxs)("div",{className:"chart-toolbar"+(ticket158?" tools158":""),children:[''')
    replace('o.jsx(Controls141,{period:q,today:today141,','o.jsx(Controls141,{period:q,today:today141,stamp:ticket158?stamp158(v,K):null,')
    replace('item:chart156?.provider==="toss"&&f.kind==="stock-us"?{...f,toss156:true}:f,period:q,',
            'item:ticket158?{...f,toss156:chart156?.provider==="toss"&&f.kind==="stock-us",readout158:daily158||{}}:f,period:q,')
    replace('(0,o.jsxs)("div",{className:"quote-stats",children:', '!ticket158&&(0,o.jsxs)("div",{className:"quote-stats",children:')
    replace('return candles.length?o.jsx(GL,{candles,currency:item.currency,','const plot158=candles.length?o.jsx(GL,{candles,currency:item.currency,')
    replace('filter?"오늘 거래 데이터가 없습니다.":"조회된 차트 데이터가 없습니다."});\n}',
            '''filter?"오늘 거래 데이터가 없습니다.":"조회된 차트 데이터가 없습니다."});
 if(!item.readout158)return plot158;
 const selected158=mark149?.scope===[item.kind,item.symbol,period,day].join("|")?
    candles.find(row=>row.time===mark149.time):null;
 return o.jsxs(o.Fragment,{children:[plot158,o.jsx(StatsPanel158,{quote:item.readout158,candle:selected158,item,
    clear:()=>choose149(null)})]});
}''')
    return s


def styles(css):
    return assets158.styles(css)+'\n'+asset('ticket158.css')
