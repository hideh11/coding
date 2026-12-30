"""Onefolio 1.5.13. Apply the new stock grouping only to the holdings panel."""
from pathlib import Path

def patch(source):
    def replace(before,after):
        nonlocal source
        if source.count(before)!=1:
            raise ValueError('Unexpected 1.5.12 input near '+before[:74])
        source=source.replace(before,after)
    def section(left,right,new):
        start=source.index(left)
        replace(source[start:source.index(right,start+len(left))],new)
    insert='function one114Holdings(positions,open,view={}){'
    replace(insert,Path(__file__).with_name("hold1513.js").read_text()+'\n'+insert)
    replace('Xd=Mn.flatMap(d=>d.holdings.map(x=>({...x,accountId:d.accountId})))',
            'Xd=holdings1513(Mn,c,m)')
    section('Xd.length?one114Holdings(Xd.map(row=>','d=>{\n    if(one114Class(d)==="주식")','Xd.length?one114Holdings(Xd,')
    replace('const [amount,gain]=amount118(d,JSON.stringify([d.accountId,d.symbol,d.side,j]),view);const values=[',
        '''const [amount,gain]=amount118(d,d.key1513??JSON.stringify([d.accountId,d.symbol,d.side,j]),view);
        const show=()=>open(d.order1513??d),ticker=ticker1513(d)||"—";
        const values=[''')
    replace('"aria-label":one114Title(d)+" "+d.symbol+" 주문 화면 열기"',
            '"aria-label":ticker+" 주문 화면 열기"')
    replace('onClick:event=>{event.stopPropagation();open(d)},children:one114Title(d)}):',
            'onClick:event=>{event.stopPropagation();show()},children:ticker}):')
    replace('h("small",{children:one114Meta(d,undefined,true)})',
            'h("small",{children:label==="주식"?stockMeta1513(d):one114Meta(d,undefined,true)})')
    replace('return h("tr",{onClick:()=>open(d),children:values.map((v,k)=>h("td",{',
            'return h("tr",{onClick:show,children:values.map((v,k)=>h("td",{')
    replace('},labels[k]))},d.accountId+"-"+d.symbol+"-"+j)',
            '},labels[k]))},d.key1513??d.accountId+"-"+d.symbol+"-"+j)')
    return source

def styles(css):
    return css
