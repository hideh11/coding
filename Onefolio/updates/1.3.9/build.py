"""Build the Onefolio 1.3.9 update from the exact signed 1.3.8 Android release."""
from pathlib import Path
import zipfile,struct,io,sys,json,hashlib,subprocess
import changes
def manifest(data):
    m=bytearray(data)
    name="1.3.8".encode("utf-16le")
    assert m.count(name)==1
    m=m.replace(name,"1.3.9".encode("utf-16le"))
    i=8
    while i<len(m):
        t,h,n=struct.unpack_from('<HHI',m,i)
        if t==258:
            assert struct.unpack_from('<IIIHBBI',m,i+36)==(36,9,4294967295,8,0,16,29)
            struct.pack_into('<I',m,i+52,30)
            return bytes(m)
        assert n>0
        i+=n
    raise ValueError("Missing manifest tag")
def build(path):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest()!='caf551ad0a4a3f13b6a03a0d63f42f17b3653ae9b244fb7011302539e0544f69':
        raise ValueError('Use the unmodified 1.3.8 release APK')
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='AndroidManifest.xml':
                data=manifest(data)
            if name=="assets/www/app.css":data+=b"\n"+Path("details139.css").read_bytes()
            if name=='assets/www/app.js':
                s=data.decode()
                for module in [changes]:
                    s=module.patch(s)
                data=s.encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                from datetime import datetime,timezone
                cfg.update(version='1.3.9',builtAt=datetime.now(timezone.utc).isoformat())
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1]))
