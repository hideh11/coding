"""Onefolio 1.1.4 holdings and contract labels. Keep broker IDs untouched."""
HELPERS = r"""
function one114Class(d){
  const kind=d.kind??d.instrument?.kind??"";
  return kind.includes("option")?"옵션":kind.includes("future")?"선물":d.unresolvedDerivative?"미분류 파생상품":"주식";
}
function one114Title(d){
  const i=d.instrument??d;
  return one114Class(d)==="옵션"
    ? String(i.symbol||d.symbol||"—").replace(/\s+/g,"").toUpperCase()
    : d.name||i.name||d.symbol||i.symbol||"—";
}
function one114Meta(d,quote){
  const i=d.instrument??d;
  if(one114Class(d)!=="옵션")return [d.symbol||i.symbol,d.currency||i.currency].filter(Boolean).join(" · ");
  const u=i.underlying||d.underlying||"—";
  const q=quote?.symbol===i.symbol||!quote?.symbol?quote:null;
  const expiry=[q?.expiry,i.expiry,d.expiry].filter(Boolean).map(String)
    .map(x=>x.replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3"))
    .find(x=>/^20\d{2}-\d{2}-\d{2}$/.test(x));
  const month=String(i.expiry||d.expiry||"").replace(/^(\d{4})(\d{2})$/,"$1-$2");
  const date=expiry??(/^20\d{2}-\d{2}$/.test(month)?month+" (월)":"—");
  const strike=i.strike??d.strike;
  return [u,date,Number.isFinite(strike)?String(strike):"—"].join(" · ");
}
function one114Groups(positions){
  return ["옵션","선물","주식","미분류 파생상품"].map(label=>[label,positions.filter(d=>one114Class(d)===label)]).filter(([,rows])=>rows.length>0);
}
function one114Holdings(positions,open){
  const h=o.jsx,hs=o.jsxs,labels=["종목","보유 수량","매입 평균가","표시 시세","평가금액","평가손익"];
  return one114Groups(positions).map(([label,rows])=>hs("section",{className:"of-positions",children:[
    hs("h4",{children:[label,h("span",{children:rows.length})]}),
    h("div",{className:"table-scroll",children:hs("table",{"aria-label":label+" 보유 종목",children:[
      h("thead",{children:h("tr",{children:labels.map(x=>h("th",{scope:"col",children:x},x))})}),
      h("tbody",{children:rows.map((d,j)=>{
        const values=[
          hs("div",{className:"of-position-name",children:[
            h("strong",{children:one114Title(d)}),
            h("small",{children:one114Meta(d)})
          ]}),
          re(d.quantity),re(d.averagePrice,d.currency),re(d.price,d.currency),re(d.marketValue,d.currency),
          (d.profit!=null&&d.profit>=0?"+":"")+re(d.profit,d.currency)
        ];
        return h("tr",{onClick:()=>open(d),children:values.map((v,k)=>h("td",{
          "data-label":labels[k],className:k!==5||d.profit==null?"":d.profit>=0?"up":"down",
          children:k===4&&d.currency?hs("span",{children:[v,h("em",{children:d.currency})]}):v
        },labels[k]))},d.accountId+"-"+d.symbol+"-"+j)
      })})
    ]})})
  ]},label))
}
"""
def patch(s):
    def single(old,new):
        nonlocal s
        if s.count(old)!=1: raise ValueError("holdings anchor "+old[:70])
        s=s.replace(old,new)
    single('function bd({item:e})',HELPERS+'function bd({item:e})')
    start=s.index('Xd.length?(0,o.jsxs)(o.Fragment,')
    end=s.index(':(0,o.jsx)(Cr,{title:', start)
    s=s[:start]+'''Xd.length?one114Holdings(Xd.map(row=>!row.kind&&!row.instrument?.kind&&c.some(a=>a.id===row.accountId&&["03","08"].includes(a.productCode))?{...row,unresolvedDerivative:true}:row),d=>{let b=d.instrument??Nu.find(I=>I.symbol===d.symbol);b&&Dr(b,d.accountId)})'''+s[end:]
    start=s.index('(0,o.jsxs)("span",{className:"secondary",children:[',s.index('className:"panel holdings-panel"'))
    end=s.index('(0,o.jsx)("button",{className:"icon-button"',start)
    assert 'Fh' in s[start:end]
    s=s[:start]+s[end:]
    single('(0,o.jsx)("h2",{children:f.name}),(0,o.jsx)(Sa,{children:f.exchange})',
           '(0,o.jsx)("h2",{className:one114Class(f)==="옵션"?"of-contract-title":"",children:one114Title(f)}),one114Class(f)!=="옵션"&&(0,o.jsx)(Sa,{children:f.exchange})')
    old=r'(0,o.jsxs)("p",{children:[f.symbol," ",(0,o.jsxs)("span",{children:["\xB7 ",$L(f)]})]})'
    single(old,'one114Class(f)==="옵션"?(0,o.jsx)("p",{className:"of-contract-meta",children:one114Meta(f,v)}):'+old)
    single('(0,o.jsx)("strong",{children:d.name}),(0,o.jsx)("code",{children:d.symbol})',
           '(0,o.jsx)("strong",{children:one114Title(d)}),(0,o.jsx)("code",{children:one114Class(d)==="옵션"?one114Meta(d):d.symbol})')
    return s
