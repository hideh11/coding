"""Extend Onefolio's existing restricted, headerless GET reader for option data."""
from pathlib import Path
import subprocess, tempfile, zipfile
OCC='https://marketdata[.]theocc[.]com/series-search[?]symbol=[A-Z]{1,6}&symbolType=O&exchange=ALL&submit=Go'
BC=('https://ondemand[.]websol[.]barchart[.]com/getFuturesOptions[.]json[?]apikey=[A-Za-z0-9._~-]{8,128}'
    '&root=(ES|NQ)&expirationMonth=(0[1-9]|1[012])&expirationDay=(0[1-9]|[12][0-9]|3[01])&fields=openInterest')
PATH=Path('smali/kr/jhch110398/onefolio/NetworkPolicy.smali')

def policy(src):
    if not all(t in src for t in ('validateRequest145(', '->allowedHeader(', '->publicRead145(', 'Invalid public data request')):
        raise ValueError("Unexpected base network policy")
    anchor='    const-string v0, "https://news[.]google[.]com/rss/'
    if src.count(anchor)!=1:raise ValueError('Expected scoped news request')
    additions=''.join(f'''    const-string v0, "{pattern}"
    invoke-virtual {{p0, v0}}, Ljava/lang/String;->matches(Ljava/lang/String;)Z
    move-result v0
    if-nez v0, :cond_0

''' for pattern in [OCC,BC])
    return src.replace(anchor,additions+anchor)

def native(apk,tool):
    apk=Path(apk).resolve()
    tool=Path(tool).resolve()
    with tempfile.TemporaryDirectory(prefix='onefolio149-') as d:
        app=Path(d)/'work'
        out=Path(d)/'built.apk'
        def run(*args):
            subprocess.run(['java','-jar',str(tool),*map(str,args)],cwd=d,check=True)
        run('d','-r','--no-assets',apk,'-o',app)
        f=app/PATH
        f.write_text(policy(f.read_text()))
        run('b',app,'-o',out)
        with zipfile.ZipFile(out) as z:
            dex=z.read('classes.dex')
        if not dex.startswith(b'dex\n') or not all(p.encode() in dex for p in (OCC,BC,'validateRequest145','publicRead145')):
            raise ValueError('Unexpected Android build')
        return dex
