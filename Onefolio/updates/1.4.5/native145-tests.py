"""Static policy and compiled-DEX round trip. Calls no network endpoints.

python native145-tests.py base.apk apktool.jar [URL ...] [--built release.apk]
"""
import argparse
from pathlib import Path
import re
import tempfile
import zipfile
import native145 as n

DEFAULTS = ['https://www.treasurydirect.gov/TA_WS/securities/upcoming?format=json',
            'https://www.eia.gov/petroleum/supply/weekly/']
GOOGLE = 'https://news.google.com/rss/search?q='
KO = '&hl=ko&gl=KR&ceid=KR:ko'
EN = '&hl=en-US&gl=US&ceid=US:en'

def method(text,name):
    blocks=[m for m in re.findall(r'(?ms)^\.method .*?^\.end method',text) if m.splitlines()[0].endswith(' '+name)]
    assert len(blocks)==1,name
    return blocks[0]

def in_order(text,*items):
    start=0
    for item in items:
        i=text.find(item,start)
        assert i>=0,item
        start=i+len(item)

def checks():
    for bad in ('http://www.eia.gov/','https://foo.example/', 'https://bad.gov.example/path',
                'https://user@bad.gov/','https://www.eia.gov:444/','https://bad.gov/x#y',
                'https://bad.gov/../x','https://bad.gov/xxx%zz','https://bad.gov/\n',
                'https://bad.gov/"','https://bad.gov/%2f','https://bad.gov/\\',
                GOOGLE+'a'+KO):
        try:
            n.fixed_urls([bad])
        except ValueError:
            pass
        else:
            raise AssertionError(bad)
    assert n.fixed_urls(DEFAULTS)==tuple(DEFAULTS)

def inspect(original,changed,urls):
    def files(folder):
        return {f.relative_to(folder/'smali').as_posix():f.read_text(encoding='utf-8') for f in (folder/'smali').rglob('*.smali')}
    old=files(original)
    new=files(changed)
    key=n.PACKAGE+'/'
    network=key+'NetworkPolicy.smali'
    main=key+'MainActivity.smali'
    assert old.keys()==new.keys()
    assert {p for p in new if old[p]!=new[p]}=={main,network}
    original_call='invoke-static {v7, v5}, '+n.POLICY+'->'+n.VALIDATE
    revised_call='invoke-static {v7, v5, v0}, '+n.POLICY+'->'+n.CHECK
    assert old[main].count(original_call)==1
    # The browser intent, orders, session checks and native transport are unchanged.
    assert old[main].replace(original_call,revised_call)==new[main]
    transport=method(new[main],'http(Lorg/json/JSONObject;J)Lorg/json/JSONObject;')
    in_order(transport,'->canContinue(J)Z',revised_call,'->openConnection()','const/4 v12, 0x0',
             'invoke-virtual {v11, v12}, Ljava/net/HttpURLConnection;->setInstanceFollowRedirects(Z)V',
             '->'+n.HEADER,'->setRequestProperty(', '->getResponseCode()', '0x12c', '0x190',
             'throw v0', '->getInputStream()')
    assert method(old[network],n.VALIDATE)==method(new[network],n.VALIDATE)
    match=method(new[network],n.MATCH)
    constants=re.findall(r'const-string v0, "([^"]+)"',match)
    assert constants==[*n.fixed_urls(urls),n.RSS],constants
    assert match.count('Ljava/lang/String;->equals(')==len(constants)-1
    assert match.count('Ljava/lang/String;->matches(')==1
    for prefix in ('http://news.google.com/rss/search?q=',GOOGLE.replace('google.com','google.com.example'),
                   GOOGLE.replace('news.google','user@news.google'),GOOGLE.replace('rss','RSS')):
        assert not re.fullmatch(constants[-1],prefix+'A'+KO)
    for suffix in (KO,EN):
        for q in ('A','a._~-0','%EA%B5%AD%EC%B1%84%20%EA%B2%BD%EB%A7%A4','a'*1200,'%21%27%28%29%2A'):
            assert re.fullmatch(constants[-1],GOOGLE+q+suffix)
        for q in ('','a'*1201,'a?x','b+c','x&more=2','!','x/','키워드','%','%A','%xz','abc\n'):
            assert not re.fullmatch(constants[-1],GOOGLE+q+suffix)
        for extra in ('#foo','&key=x','/','?','\n'):
            assert not re.fullmatch(constants[-1],GOOGLE+'A'+suffix+extra)
    for bad in ('','&hl=ko&gl=US&ceid=KR:ko','&hl=en&gl=US&ceid=US:en'):
        assert not re.fullmatch(constants[-1],GOOGLE+'A'+bad)
    validate=method(new[network],n.CHECK)
    in_order(validate,'->'+n.MATCH,'if-nez v0,','->'+n.VALIDATE,'return-object v0',
             '"GET"','->equals(','if-eqz v1,','"method"','->opt(','->equals(','if-eqz v1,',
             '"body"','->has(','if-nez v1,','"headers"','->has(','if-eqz v1,',
             '->optJSONObject(','if-eqz v0,','->length()I','if-nez v1,',
             'new-instance v0, Ljava/net/URI;', 'return-object v0','throw v0')
    denied=re.findall(r'if-(?:eqz|nez) v[01], (:\w+)',validate)
    assert len(denied)==7 and len(set(denied))==3
    assert denied[1]==denied[2]==denied[3]==denied[5]==denied[6]
    in_order(validate,'return-object v0', '\n    '+denied[0]+'\n','"GET"',
             '\n    '+denied[4]+'\n','new-instance v0, Ljava/net/URI;',
             '\n    '+denied[1]+'\n','throw v0')
    headers=method(new[network],n.HEADER)
    in_order(headers,'->toString()','->'+n.MATCH,'if-eqz v0,','const/4 v0, 0x0','return v0','->getHost()')

def main():
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('base',type=Path)
    args.add_argument('tool',type=Path)
    args.add_argument('urls',nargs='*',default=DEFAULTS)
    args.add_argument('--built',type=Path,help='Inspect a packaged release instead of compiling a test APK')
    a=args.parse_args()
    checks()
    base=a.base.resolve()
    tool=a.tool.resolve()
    with tempfile.TemporaryDirectory(prefix='.test145-',dir=Path.cwd()) as t:
        origin=n.decode(t,tool,base,'original')
        if a.built:
            output=a.built.resolve()
        else:
            dex=n.native(base,tool,a.urls)
            output=Path(t)/'roundtrip.apk'
            with zipfile.ZipFile(base) as src,zipfile.ZipFile(output,'w') as dst:
                for item in src.infolist():
                    dst.writestr(item,dex if item.filename=='classes.dex' else src.read(item))
        inspect(origin,n.decode(t,tool,output,'compiled'),a.urls)
    print('PASS compiled public GET policy, exact government routes, bounded RSS, empty headers, no body, redirects refused, broker routes and browser retained')

if __name__=='__main__':
    main()
