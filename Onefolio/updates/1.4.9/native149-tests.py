"""Compare decoded Android classes against the signed base and test the exact URL rules."""
import re, subprocess, sys, tempfile, zipfile, pathlib, struct, json
from native149 import PATH, OCC, BC, policy
Path=pathlib.Path

old,new,tool=[Path(arg).resolve() for arg in sys.argv[1:]]
with zipfile.ZipFile(old) as a,zipfile.ZipFile(new) as b:
    assert a.namelist()==b.namelist() and b.testzip() is None
    changes=sorted(name for name in a.namelist() if a.read(name)!=b.read(name))
    assert changes==["AndroidManifest.xml","assets/www/app.css","assets/www/app.js","assets/www/build-info.json","classes.dex"]
    assert json.loads(b.read("assets/www/build-info.json"))["version"]=="1.4.9"
    version=b.read("AndroidManifest.xml")
    assert "1.4.9".encode('utf-16le') in version and struct.unpack_from('<I',version,2288)[0]==40
    assert all((i.header_offset+30+len(i.filename.encode())+len(i.extra))%4==0 for i in b.infolist() if not i.compress_type)
with tempfile.TemporaryDirectory(prefix='verify-149-') as tmp:
    tmp=Path(tmp)
    def decode(src,name):
        folder=tmp/name
        subprocess.run(["java","-jar",str(tool),"d","-r","--no-assets",str(src),"-o",str(folder)],check=True,cwd=tmp)
        return {p.relative_to(folder):p.read_text() for p in folder.rglob('*.smali')}
    base=decode(old,"old")
    current=decode(new,"new")
    assert base.keys()==current.keys()
    changed=[k for k,v in current.items() if base[k]!=v]
    assert changed==[PATH],changed
    def normalize(src):
        return [line.strip() for line in src.splitlines() if line.strip()]
    assert normalize(current[PATH])==normalize(policy(base[PATH]))
    valid=['https://marketdata.theocc.com/series-search?symbol=NVDA&symbolType=O&exchange=ALL&submit=Go',
           'https://ondemand.websol.barchart.com/getFuturesOptions.json?apikey=demo_149&root=ES&expirationMonth=02&expirationDay=15&fields=openInterest']
    for url,pattern in zip(valid,[OCC,BC]):
        assert re.fullmatch(pattern,url)
        for s in [url+'&extra=1',url+'#more',url.replace('https://','http://'),url.replace('.com/','.com.invalid/'),url.replace('NVDA','NVDA/../x').replace('root=ES','root=CL')]:
            assert not re.fullmatch(pattern,s)
    print("PASS Android package, version, alignment, exact option data rules and unchanged non-policy classes")
