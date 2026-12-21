from pathlib import Path
import json
def patch(s):
    def rep(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    base=Path(__file__).parent
    products=json.loads((base/'products.json').read_text())
    assert all(isinstance(v,list) and v and all(isinstance(word,str) and word for word in v) for v in products.values())
    helpers=(base/'names.js').read_text().replace('__PRODUCTS__',json.dumps(products,ensure_ascii=False))
    i=s.index('function one114Title(')
    j=s.index('function one114Groups(',i)
    s=s[:i]+helpers+s[j:]
    rep('return O.every(Xt=>Ra.includes(Xt))','return match116($e,L)||O.every(Xt=>Ra.includes(Xt))')
    rep('r&&!\x60${k.symbol} ${k.name} ${k.underlying}\x60.toUpperCase().includes(r)','r&&!match116(k,r)')
    rep('className:"overseas-product-name",children:[O.name,','className:"overseas-product-name",children:[product116(O),')
    rep('("strong",{children:oa.name})','("strong",{children:product116(oa)})')
    rep('O.kind==="option-us"?one114Title(O):O.name','O.kind==="option-us"?one114Title(O):product116({symbol:O.underlying,name:O.name})')
    rep('one114Class(f)==="옵션"?(0,o.jsx)("p",','(one114Class(f)==="옵션"||f.kind==="future-us")?(0,o.jsx)("p",')
    rep('async function sv(e,a,t){','''async function sv(e,a,t){
    const contracts=e.filter(row=>row.kind==="future-us");
    if(contracts.length){
      try{
        const found=await Yp(contracts.map(row=>row.symbol),"future-us");
        for(const row of contracts)if(found.has(row.symbol))row.instrument=found.get(row.symbol);
      }catch{}
    }
    ''')
    return s
