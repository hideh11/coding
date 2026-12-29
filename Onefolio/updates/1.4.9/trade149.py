from pathlib import Path

HERE = Path(__file__).resolve().parent

def patch(js):
    def one(old, new):
        nonlocal js
        if js.count(old) != 1:
            raise ValueError(f"trade149 expected one occurrence, got {js.count(old)} for {old!r}")
        js = js.replace(old, new)
    def between(left, right, value, anchor=''):
        nonlocal js
        start = js.index(left, js.index(anchor)) + len(left)
        end = js.index(right, start)
        js = js[:start] + value + js[end:]

    # The order picker only lists options. A future selected through holdings or
    # global search still has a chart and book but never activates the ticket.
    one('let[r,n]=(0,Me.useState)("future-us"),u=l??r,[s,c]=', 'let u="option-us",[s,c]=')
    one('[wh,_h]=(0,A.useState)("future-us")','[wh,_h]=(0,A.useState)("option-us")')
    between('id:"derivatives",label:"','",icon:yl','파생 주문')
    begin=js.index('function wr(O){setCycle(""),', js.index('function QL('))
    js=js[:begin]+js[js.index('function Oa(O){',begin):]
    between('(0,N.jsx)(yl,{size:17}),"','"]})','해외 옵션 검색', 'function QL(')
    between('className:"overseas-picker-body",children:[','(0,N.jsxs)("label",{className:"overseas-search"','', 'function QL(')
    one('QL,{kind:wh,onKindChange:d=>{_h(d),ja(null),no.current++},onSelect:Dr','QL,{kind:"option-us",onSelect:Dr')
    one('Dr=(d,x=m)=>{select117(!Be(d));jump114.current=true;if(d.kind==="future-kr"', 'Dr=(d,x=m)=>{if(d.kind==="future-kr"')
    one('return}let b=Be(d)?"trading":d.optionUnderlyingType===','return}select117(!Be(d));jump114.current=true;let b=Be(d)?"trading":d.optionUnderlyingType===')
    one('_t=e==="stock-options"?','_t=f.kind.startsWith("future-")?"선물은 시세 조회만 가능합니다.":e==="stock-options"?')
    one('||!vn(W,f)||(price119===null', '||!vn(W,f)||f.kind.startsWith("future-")||(price119===null')
    for side in ['ask','bid']:
        one('className:"book-row '+side+'",onClick:()=>St(String(d.price))', 'className:"book-row '+side+'",disabled:f.kind.startsWith("future-"),onClick:()=>St(String(d.price))')
    one('selected117&&f.kind===ri&&f.optionUnderlyingType!=="stock"?Zd:',
        'selected117&&f.kind==="future-us"?o.jsx("section",{className:"panel",children:"선물은 시세 조회만 가능합니다."}):selected117&&f.kind===ri&&f.kind==="option-us"&&f.optionUnderlyingType!=="stock"?Zd:')
    one('selected117&&f.kind===ri&&f.optionUnderlyingType!=="stock"?"trading-layout":',
        'selected117&&f.kind===ri&&f.optionUnderlyingType!=="stock"?(jv?"trading-layout pricing123":"trading-layout"):')
    one(']}):null,Zv=(0,o.jsxs)', ']}):e==="derivatives"&&f.kind==="option-us"&&f.optionUnderlyingType==="future"?o.jsx(futureTheory149,{item:f,data:indices148[f.underlying],rateHint:indices148.ES?.rate??indices148.NQ?.rate,limit:wt,read:At,account:W},f.symbol):null,Zv=(0,o.jsxs)')
    one('function ih(){',(HERE/'trade149.js').read_text()+'\nfunction ih(){')

    # Disallow new futures orders before staging/submitting an intent, before
    # broker dispatch and inside the derivative order handlers. Preserve cancels.
    one('let i=bw.parse(u);if(yd(i.credentials)', 'let i=bw.parse(u);if(i.draft.instrument.kind.startsWith("future-"))throw new Fe("선물 신규 주문은 지원하지 않습니다.");if(yd(i.credentials)')
    one('let i=kw.parse(u);yd(i.credentials)', 'let i=kw.parse(u);if(i.revision124&&i.instrument.kind.startsWith("future-"))throw new Fe("선물 주문은 취소만 가능합니다.");yd(i.credentials)')
    one('async function yh(e){if(!e||', '''async function yh(e){
 if(e?.action==="placeOrder"&&e.params?.instrument?.kind?.startsWith("future-"))throw Error("선물 신규 주문은 지원하지 않습니다.");
 if(e?.action==="cancelOrder"&&e.params?.revision124!==undefined&&[e.params?.instrument?.kind,e.params?.order?.cancelInfo?.kind].some(k=>k?.startsWith("future-")))throw Error("선물 주문은 취소만 가능합니다.");
 if(!e||''')
    one('async function pw(e,a,t){let l=hh(a),r=l.kind.endsWith("us");','async function pw(e,a,t){let l=hh(a),r=l.kind.endsWith("us");if(l.kind.startsWith("future-"))throw Error("선물 신규 주문은 지원하지 않습니다.");')
    anchor='const order=a.order,change=a.revision124,revise=change!==undefined,us=e.productCode==="08";'
    one(anchor, anchor+'\n if(revise&&[a.instrument?.kind,order?.cancelInfo?.kind].some(k=>k?.startsWith("future-")))throw Error("선물 주문은 취소만 가능합니다.");')
    one('canRevise124:allowed&&limit&&price>0,priceOnly124:true,','canRevise124:kind.startsWith("option-")&&allowed&&limit&&price>0,priceOnly124:true,')
    one('function can124(d,revise){return !!(left124', 'function can124(d,revise){if(revise&&[d?.cancelInfo?.kind,d?.instrument124?.kind].some(k=>k?.startsWith("future-")))return false;return !!(left124')
    return js

def styles(css):
    return css+'\n'+(HERE/'trade149.css').read_text()+'\n'
