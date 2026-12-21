"""Paginated, collapsible derivative picker for Onefolio 1.1.3."""
def patch(s):
    start = s.index("function QL({onSelect:")
    end = s.index("var o=pa(_l(),1),WL=", start)
    code = s[start:end]
    def replace(before, after):
        nonlocal code
        if code.count(before) != 1:
            raise ValueError("Unexpected picker anchor: " + before)
        code = code.replace(before, after)
    def span(left, right, body=""):
        nonlocal code
        a = code.index(left)
        b = code.index(right, a+len(left))
        code = code[:a] + body + code[b:]
    # Product pages are local. Contract pages reuse the current 100-row
    # batch to avoid parsing the complete master file every five rows.
    replace('[Rl,kr]=(0,Me.useState)(40);', '''[Rl,kr]=(0,Me.useState)(0),
    [fold,setFold]=(0,Me.useState)(false),[hideProducts,setHideProducts]=(0,Me.useState)(false),
    batch=Math.floor(Oe/100)*100;
    function pager(label,index,total,change,disabled=false){
      if(total<=5)return null;
      const count=Math.ceil(total/5);
      return (0,N.jsxs)("nav",{className:"of-pages","aria-label":label,children:[
        (0,N.jsx)("button",{type:"button",disabled:disabled||index===0,onClick:()=>change(index-1),children:"이전"}),
        (0,N.jsxs)("span",{"aria-live":"polite",children:[index+1," / ",count]}),
        (0,N.jsx)("button",{type:"button",disabled:disabled||index+1>=count,onClick:()=>change(index+1),children:"다음"})
      ]})
    }
    ''')
    replace('yt=F?.key===Gt?F.result:null,Ir=F?.key===Gt?F.items:[]',
        'productPage=Math.min(Rl,Math.max(0,Math.ceil(Nl.length/5)-1)),yt=F?.key===Gt&&F.result.offset===batch?F.result:null,Ir=yt?yt.items.slice(Oe-batch,Oe-batch+5):[]')
    replace('offset:Oe,limit:100','offset:batch,limit:100')
    span('O||K(Xt=>{let Wu=', '}).catch(Ra=>',
        'if(!O){if(Ra.offset>0&&!Ra.items.length){U(0);return}K({key:Gt,facetKey:Qu,result:Ra})}')
    replace('[Gt,Oe,Ol,h]', '[Gt,batch,Ol,h]')
    replace('kr(40),a(O)','kr(0),setHideProducts(false),a(O)')
    replace('T(O.target.value),kr(40)','T(O.target.value),kr(0),setHideProducts(false),g(""),U(0),K(null)')
    replace('function Oa(O){g(Cn(O))','function Oa(O){setHideProducts(true),g(Cn(O))')
    replace('(0,N.jsx)("button",{className:"icon-button","aria-label":',
            '''(0,N.jsx)("button",{type:"button",className:"of-fold","aria-expanded":!fold,onClick:()=>setFold(v=>!v),children:fold?"펼치기":"접기"}),
            (0,N.jsx)("button",{className:"icon-button","aria-label":''')
    replace('(0,N.jsxs)("div",{className:"overseas-picker-body"',
            '!fold&&(0,N.jsxs)("div",{className:"overseas-picker-body"')
    span('s&&(0,N.jsxs)("p",{className:"micro-note",children:[s.source,', '!i&&!p&&!Nl.length',
         '''!!Nl.length&&(0,N.jsx)("button",{type:"button",className:"of-fold of-products-fold","aria-expanded":!hideProducts,onClick:()=>setHideProducts(v=>!v),children:hideProducts?"상품 목록 펼치기":"상품 목록 접기"}),''')
    replace('(0,N.jsx)("div",{className:"overseas-products"', '!hideProducts&&(0,N.jsx)("div",{className:"overseas-products"')
    replace('Nl.slice(0,Rl).map', 'Nl.slice(productPage*5,productPage*5+5).map')
    span('Nl.length>Rl&&','oa&&(0,N.jsxs)("div",{className:"overseas-selected-product"',
        '!hideProducts&&pager("상품 페이지",productPage,Nl.length,kr),')
    span(',(0,N.jsx)("p",{className:"micro-note",children:', ',fa&&(0,N.jsx)("p"')
    span('yt&&(0,N.jsxs)("p",{className:"micro-note"', '!fa&&!Re&&!Ir.length')
    span('yt?.hasMore&&', ']})]})}', 'yt&&pager("계약 페이지",Oe/5,yt.total,idx=>U(idx*5),fa)]})')
    # Use shared option formatting, always preserving the raw instrument for selection.
    replace('(0,N.jsx)("strong",{children:O.name}),(0,N.jsx)("code",{children:O.symbol}),(0,N.jsxs)("small",{children:[O.expiry',
        '''(0,N.jsx)("strong",{children:O.kind==="option-us"?one114Title(O):O.name}),
        O.kind!=="option-us"&&(0,N.jsx)("code",{children:O.symbol}),
        O.kind==="option-us"?(0,N.jsx)("small",{children:one114Meta(O)}):(0,N.jsxs)("small",{children:[O.expiry''')
    return s[:start]+code+s[end:]
