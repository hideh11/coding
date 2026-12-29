from pathlib import Path
def asset(name):
    return Path(__file__).with_name(name).read_text(encoding='utf8')+'\n'
def patch(source):
    i=source.index("function sideClass149(")
    j=source.index("// Never infer an option price",i)
    old='같은 행사가에 여러 계약이 있습니다. 표로 입력하세요.'
    source=source[:i]+asset("walls151.js")+asset("desk151.js")+source[j:]
    return source.replace(old,'같은 행사가에 여러 계약이 있어 구분할 수 없습니다.').replace('store:store149,indices:indices148,accounts:c,read:At,refresh:','store:store149,indices:indices148,refresh:')
def styles(css):
    return css+"""
.info149 .panel.picker149,.info149 .panel.filter151{grid-column:1/-1;padding:12px 14px}
.info149 .filter151 select{flex:0 1 auto;width:auto;max-width:100%;font-size:13px}
.info149 .filter151 h3{flex:1 1 100px;font-size:14px}
.info149 .filter151 small{font-size:11px}
.info149 .filter151 .link151{margin-top:8px}
.info149 .filter151 .line149{margin-top:8px}
.info149 .filter151 button{font-size:12px;min-height:34px}
.info149 .filter151 p{flex:1}
"""+asset("walls151.css")
