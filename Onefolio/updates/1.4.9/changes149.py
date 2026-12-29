"""Integrate the charts, data sources, option dashboard and trading restrictions."""
import chart149, chain149, trade149, native149, json
from pathlib import Path

def source(name):
    return Path(__file__).with_name(name).read_text(encoding='utf-8')

def patch(js):
    def one(old,new):
        nonlocal js
        if js.count(old)!=1:raise ValueError('Unexpected dashboard near '+old[:70])
        js=js.replace(old,new)
    # Friday weeklies can move to Thursday when the exchange is closed.
    one('const day=series.slice(1)===root?5:" ABCD".indexOf(series[2]);',
        'const day=series.slice(1)===root?5:" ABCD".indexOf(series[2]);const nominal=day===5&&date.getUTCDay()===4&&closeMinutes142(civil+day142)<=720?new Date(civil+day142):date;')
    one('date.getUTCDay()!==day || Math.ceil(date.getUTCDate()/7)!==+series[0]',
        'nominal.getUTCMonth()!==date.getUTCMonth() || nominal.getUTCDay()!==day || Math.ceil(nominal.getUTCDate()/7)!==+series[0]')
    js=trade149.patch(chain149.patch(chart149.patch(js)))
    one('function ih(){',source('risk149.js')+'\n'+source('info149.js')+'\nfunction ih(){')
    one('{id:"markets138",label:"시장 소식",icon:Calendar138},',
        '{id:"markets138",label:"시장 소식",icon:Calendar138},{id:"info149",label:"옵션 기반 정보",icon:nav149},')
    one('e==="markets138"&&o.jsx(Market138,','e==="info149"&&o.jsx(Analytics149,{loaded:loaded149,store:store149,indices:indices148,accounts:c,read:At,refresh:refresh114}), e==="markets138"&&o.jsx(Market138,')
    one('const [indices148,setIndices148]=A.useState({});', 'const [indices148,setIndices148]=A.useState({}),[loaded149,store149]=A.useState(()=>new Map());')
    one('if(e!=="dashboard")return;\n   return subscribe148(c,At,setIndices148);',
        'if(!["dashboard","info149","derivatives"].includes(e))return;\n   return subscribe148(c,At,setIndices148);')
    one('e==="markets138"?o.jsx("span",{className:"time138"',
        'e==="info149"?o.jsx("button",{className:"button","aria-label":"옵션 정보 새로고침",onClick:()=>tick114(x=>x+1),children:o.jsx(ut,{size:16})}):e==="markets138"?o.jsx("span",{className:"time138"')
    one('function publicRead145(url){', 'const occRoute149=new RegExp('+json.dumps('^'+native149.OCC+'$')+'), optionRoute149=new RegExp('+json.dumps('^'+native149.BC+'$')+');\nfunction publicRead145(url){\n if(occRoute149.test(url))return true;')
    one('const bulletin145=publicRead145(u.href);','const bulletin145=publicRead145(u.href)||optionRoute149.test(u.href);')
    return js

def styles(css):
    return trade149.styles(chart149.styles(css))+'\n'+source('info149.css')
