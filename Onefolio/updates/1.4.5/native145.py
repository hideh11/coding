"""Add constrained public calendar and Google News reads to the 1.4.4 bridge."""
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile
from urllib.parse import urlsplit

PACKAGE = 'kr/jhch110398/onefolio'
POLICY = 'L' + PACKAGE + '/NetworkPolicy;'
VALIDATE = 'validate(Ljava/lang/String;Ljava/lang/String;)Ljava/net/URI;'
CHECK = 'validateRequest145(Ljava/lang/String;Ljava/lang/String;Lorg/json/JSONObject;)Ljava/net/URI;'
MATCH = 'publicRead145(Ljava/lang/String;)Z'
HEADER = 'allowedHeader(Ljava/net/URI;Ljava/lang/String;Ljava/lang/String;)Z'
# Java String.matches applies the expression to the entire unmodified URL.
# The length check counts the encoded characters, not decoded code points.
RSS = ('https://news[.]google[.]com/rss/search[?]q='
       '(?=[A-Za-z0-9._~%-]{1,1200}&)(?:[A-Za-z0-9._~-]|%[0-9A-Fa-f]{2})++'
       '&(?:hl=ko&gl=KR&ceid=KR:ko|hl=en-US&gl=US&ceid=US:en)')

def fixed_urls(urls):
    if isinstance(urls, (str,bytes)):
        raise ValueError('An iterable of exact public URLs is required')
    result = []
    for url in urls:
        if (not isinstance(url,str) or len(url)>4096 or not url.isascii() or
            not re.fullmatch(r'https://[a-z0-9.-]+/[A-Za-z0-9_./~%?&=+,;:@$!()*\[\]-]*',url)
            or re.search(r'%(?![A-Fa-f0-9]{2})',url)):
            raise ValueError('Invalid URL literal')
        parsed = urlsplit(url)
        if (not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?[.])+gov',parsed.netloc)
            or re.search(r'(?:^|/)[.]{1,2}(?:/|$)|%2[ef]|%5c',parsed.path,re.I)
            or '[' in parsed.path or ']' in parsed.path):
            raise ValueError('Only canonical HTTPS .gov endpoints can be embedded')
        if url not in result:
            result.append(url)
    if not 1 <= len(result) <= 64:
        raise ValueError('Expected 1 to 64 fixed government resources')
    return tuple(result)

def _methods(urls):
    checks = ''.join(f'''
    const-string v0, "{url}"
    invoke-virtual {{v0, p0}}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z
    move-result v0
    if-nez v0, :match145
''' for url in fixed_urls(urls))
    return f'''
.method private static {MATCH}
    .locals 1
{checks}
    const-string v0, "{RSS}"
    invoke-virtual {{p0, v0}}, Ljava/lang/String;->matches(Ljava/lang/String;)Z
    move-result v0
    return v0

    :match145
    const/4 v0, 0x1
    return v0
.end method

.method public static {CHECK}
    .locals 2

    invoke-static {{p0}}, {POLICY}->{MATCH}
    move-result v0
    if-nez v0, :public145

    invoke-static {{p0, p1}}, {POLICY}->{VALIDATE}
    move-result-object v0
    return-object v0

    :public145
    const-string v0, "GET"
    invoke-virtual {{v0, p1}}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z
    move-result v1
    if-eqz v1, :deny145

    const-string v1, "method"
    invoke-virtual {{p2, v1}}, Lorg/json/JSONObject;->opt(Ljava/lang/String;)Ljava/lang/Object;
    move-result-object v1
    invoke-virtual {{v0, v1}}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z
    move-result v1
    if-eqz v1, :deny145

    const-string v0, "body"
    invoke-virtual {{p2, v0}}, Lorg/json/JSONObject;->has(Ljava/lang/String;)Z
    move-result v1
    if-nez v1, :deny145

    const-string v0, "headers"
    invoke-virtual {{p2, v0}}, Lorg/json/JSONObject;->has(Ljava/lang/String;)Z
    move-result v1
    if-eqz v1, :accept145
    invoke-virtual {{p2, v0}}, Lorg/json/JSONObject;->optJSONObject(Ljava/lang/String;)Lorg/json/JSONObject;
    move-result-object v0
    if-eqz v0, :deny145
    invoke-virtual {{v0}}, Lorg/json/JSONObject;->length()I
    move-result v1
    if-nez v1, :deny145

    :accept145
    new-instance v0, Ljava/net/URI;
    invoke-direct {{v0, p0}}, Ljava/net/URI;-><init>(Ljava/lang/String;)V
    return-object v0

    :deny145
    new-instance v0, Ljava/lang/IllegalArgumentException;
    const-string v1, "Invalid public data request"
    invoke-direct {{v0, v1}}, Ljava/lang/IllegalArgumentException;-><init>(Ljava/lang/String;)V
    throw v0
.end method
'''

def _replace(text,old,new):
    if text.count(old)!=1:
        raise ValueError('Base APK policy has changed')
    return text.replace(old,new,1)

def patch(app,urls):
    folder=Path(app)/'smali'/PACKAGE
    policy=folder/'NetworkPolicy.smali'
    activity=folder/'MainActivity.smali'
    source=activity.read_text(encoding='utf-8')
    before='invoke-static {v7, v5}, '+POLICY+'->'+VALIDATE
    after='invoke-static {v7, v5, v0}, '+POLICY+'->'+CHECK
    # v7 = original URL, v5 = method, v0 = original JSON. The existing HTTP
    # handler still rejects redirects, bounds the response and checks sessions.
    redirect='const/4 v12, 0x0\n\n    .line 247\n    invoke-virtual {v11, v12}, Ljava/net/HttpURLConnection;->setInstanceFollowRedirects(Z)V'
    if source.count(redirect)!=1 or source.index(before)>source.index('->openConnection()'):
        raise ValueError('Unexpected native transport')
    source=_replace(source,before,after)
    original=policy.read_text(encoding='utf-8')
    anchor='.method public static '+HEADER+'\n    .locals 1\n'
    # Also disallow caller headers at the actual per-header write gate.
    guard=f'''
    invoke-virtual {{p0}}, Ljava/net/URI;->toString()Ljava/lang/String;
    move-result-object v0
    invoke-static {{v0}}, {POLICY}->{MATCH}
    move-result v0
    if-eqz v0, :existing145
    const/4 v0, 0x0
    return v0

    :existing145
'''
    revised=_replace(original,anchor,anchor+guard)+_methods(urls)
    policy.write_text(revised,encoding='utf-8')
    activity.write_text(source,encoding='utf-8')

def _call(root,tool,*args):
    subprocess.run(['java','-jar',str(tool),*map(str,args)],cwd=root,check=True)

def decode(root,tool,apk,name):
    folder=Path(root)/name
    _call(root,tool,'d','-r','--no-assets',apk,'-o',folder)
    return folder

def native(apk,tool,urls):
    """Return the modified classes.dex only. Leave APK packaging to build.py."""
    apk=Path(apk).resolve()
    tool=Path(tool).resolve()
    urls=fixed_urls(urls)
    with tempfile.TemporaryDirectory(prefix='.native145-',dir=Path.cwd()) as tmp:
        app=decode(tmp,tool,apk,'base')
        patch(app,urls)
        built=Path(tmp)/'built.apk'
        _call(tmp,tool,'b',app,'-o',built)
        with zipfile.ZipFile(built) as archive:
            if [n for n in archive.namelist() if re.fullmatch(r'classes\d*\.dex',n)]!=['classes.dex']:
                raise ValueError('Expected a single DEX')
            data=archive.read('classes.dex')
        if not data.startswith(b'dex\n') or b'validateRequest145\0' not in data:
            raise ValueError('Native build failed')
        return data
