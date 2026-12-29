"""Install the stocks-only option analytics screen. Unrelated trading screens keep their providers."""
from pathlib import Path
def part(filename):
    return Path(__file__).with_name(filename).read_text(encoding="utf-8")+'\n'
def patch(source):
    def sub(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError(old)
        source=source.replace(old,new)
    sub('const [indices148,setIndices148]=A.useState({}),[loaded149,store149]=A.useState(()=>new Map());','const [indices148,setIndices148]=A.useState({});')
    sub('if(!["dashboard","info149","derivatives"].includes(e))return;', 'if(!["dashboard","derivatives"].includes(e))return;')
    sub('Analytics149,{loaded:loaded149,store:store149,indices:indices148,refresh:refresh114}', 'Analytics149,{accounts:c,read:At,refresh:refresh114}')
    sub('let chainReq149=r==="quote"', 'if(r==="candles"&&l.volume152===true)return volumeRequest152(n,t,a);let chainReq149=r==="quote"')
    sub('return {root,price:valid?price:null,ms:valid?ms:null,vol:vol>0?vol/100:null,rate:',
        '''const closes152=new Map(inputs.map(p=>[local141("America/New_York",p.time).slice(0,10),p.close]));
 return {root,closes152,price:valid?price:null,ms:valid?ms:null,vol:vol>0?vol/100:null,rate:''')
    i=source.index('// One expiry at a time. Signed bars')
    j=source.index('// The OCC feed is already',i)
    k=source.index('function DataLink151(',j)
    end=source.index('// Never infer an option price',k)
    occ=source[j:k].replace('},...roots149];','}];')
    if 'roots149' in occ:raise ValueError('Unexpected shortcuts')
    js=''.join(part(x+'152.js') for x in ('history','analysis','volume','flow','levels','trend','walls','desk'))
    return source[:i]+occ+js+source[end:]
def styles(css):
    i=css.index('.info149 .walls151{--strike:')
    previous=css.index('.info149 .panel.picker149')
    if i<previous or len(css)-i>8000:raise ValueError("Unexpected CSS")
    return css[:i]+part('walls152.css')+part('trend152.css')+part('style152.css')
