"""Compare decoded Android classes against the signed base and test the exact URL rules."""
import re, subprocess, sys, tempfile, zipfile, pathlib, struct, json
from native1512 import PATH, FIXED, RULE, policy
Path=pathlib.Path

old,new,tool=[Path(arg).resolve() for arg in sys.argv[1:]]
with zipfile.ZipFile(old) as a,zipfile.ZipFile(new) as b:
    assert a.namelist()==b.namelist() and b.testzip() is None
    changes=sorted(name for name in a.namelist() if a.read(name)!=b.read(name))
    assert changes==["AndroidManifest.xml","assets/www/app.css","assets/www/app.js","assets/www/build-info.json","classes.dex"]
    assert json.loads(b.read("assets/www/build-info.json"))["version"]=="1.5.12"
    version=b.read("AndroidManifest.xml")
    assert "1.5.12".encode('utf-16le') in version and struct.unpack_from('<I',version,2288)[0]==53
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
    for url in FIXED+["https://api.nasdaq.com/api/calendar/earnings?date=2026-12-30"]:
        assert re.fullmatch(RULE,url)
        for malformed in [url+'&x=2',url+'#next',url.replace('https://','http://'),url.replace('https://','https://me@'),url+'/other',url.replace('.gov/','.gov.invalid/').replace('.com/','.com.invalid/').replace('.ai/','.ai.invalid/').replace('.media/','.media.invalid/')]:
            assert not re.fullmatch(RULE,malformed),malformed
    print("PASS release manifest and ZIP alignment, unchanged non-policy Android classes, strict calendar GET routes")
