"""Add a read-only ES and NQ panel. Apply only to the verified 1.4.7 bundle."""
from pathlib import Path

def src(name):
    return Path(__file__).with_name(name).read_text(encoding="utf-8")

def once(text, old, new):
    if text.count(old) != 1:
        raise ValueError("Unexpected 1.4.7 source near " + old[:60])
    return text.replace(old, new)

def patch(js):
    js=once(js,'function Ok(e){','''function Ok(e){
 if(e.kind==="front148"&&(e.symbol==="ES"||e.symbol==="NQ"))return e.symbol+"=F";''')
    js=once(js,'l==="GC=F"||l==="CL=F"?l:encodeURIComponent(l)',
            '["GC=F","CL=F","ES=F","NQ=F"].includes(l)?l:encodeURIComponent(l)')
    js=once(js,'let c=await cw(n);','let c=r==="book"&&s&&u&&l.option148===true?optionScale148(n):await cw(n);')
    js=once(js,'m=bn(i.output2);return{asks:',
            'm=bn(i.output2);if(l.option148===true&&s)return optionBook148(n,i,c);return{asks:')
    modules='\n'.join(src(name+'.js') for name in ['fair148','option148','feed148','panel148'])
    js=once(js,'function ih(){',modules+'\nfunction ih(){')
    js=once(js,'const [quotes147, setQuotes147] = A.useState({});','''const [indices148,setIndices148]=A.useState({});
 A.useEffect(()=>{
   if(e!=="dashboard")return;
   return subscribe148(c,At,setIndices148);
 },[e,c,refresh114]);
 const [quotes147, setQuotes147] = A.useState({});''')
    js=once(js,'o.jsx("section",{className:"panel commodities147"',
       '''o.jsx("section",{className:"panel futures148","aria-label":"최근월 지수선물",children:
   indexFutures148.map(spec=>futureRow148(spec,indices148[spec.root],()=>setIdx114(spec)))}),
 o.jsx("section",{className:"panel commodities147"''')
    return once(js,'idx114&&o.jsx(index114,',
       '''idx114?.root?o.jsx(chart148,{spec:idx114,data:indices148[idx114.root],close:()=>setIdx114(null)},idx114.root):
 idx114&&o.jsx(index114,''')

def styles(css):
    return css+'\n'+src('panel148.css')
