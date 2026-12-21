def patch(s):
    start=s.index("function oh(")
    end=s.index("function XL(",start)
    part=s[start:end]
    def change(before,after):
        nonlocal part
        assert part.count(before)==1, before
        part=part.replace(before,after)
    change('h("time",{dateTime:r.timestamp,children:dateFmt(now.at)}),','''hs("div",{className:"stamp125",children:[
   hs("div",{"aria-live":"polite",children:[
     h("strong",{children:idx===count-1?(r.live125?"현재":"최근 기록"):"과거 기록"}),
     h("time",{dateTime:r.timestamp,children:dateFmt(now.at)})]}),
   idx<count-1&&h("button",{type:"button",onClick:()=>choose(count-1),children:rows[count-1].r.live125?"현재로":"최신으로"})
 ]}),''')
    change('if(e.buttons||e.pointerType==="mouse")select(e)','if(e.buttons===1)select(e)')
    change('h("strong",{children:money(v)})','h("strong",{className:i===1?"stock125":undefined,children:money(v)})')
    return s[:start]+part+s[end:]
