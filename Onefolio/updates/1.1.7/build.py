"""Build the Onefolio 1.1.7 update from the exact signed 1.1.6 Android release."""
from pathlib import Path
import zipfile,struct,io,sys,json,hashlib,subprocess
import changes,strike
def manifest(data):
    m=bytearray(data)
    name="1.1.6".encode("utf-16le")
    assert m.count(name)==1
    m=m.replace(name,"1.1.7".encode("utf-16le"))
    i=8
    while i<len(m):
        t,h,n=struct.unpack_from('<HHI',m,i)
        if t==258:
            assert struct.unpack_from('<IIIHBBI',m,i+36)==(36,9,4294967295,8,0,16,8)
            struct.pack_into('<I',m,i+52,9)
            return bytes(m)
        assert n>0
        i+=n
    raise ValueError("Missing manifest tag")
def build(path):
    raw=Path(path).read_bytes()
    assert hashlib.sha256(raw).hexdigest()=='42c608fd1f1c29946603783d1e4968867617c8d67b97d3866d2b9a508f45c0bb'
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='AndroidManifest.xml':
                data=manifest(data)
            if name=='assets/www/app.js':
                s=data.decode()
                for module in [changes,strike]:
                    s=module.patch(s)
                data=s.encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/app.css':
                for css in ['strike.css','layout.css']:
                    data+=b'\n'+Path(__file__).with_name(css).read_bytes()
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                from datetime import datetime,timezone
                cfg.update(version='1.1.7',builtAt=datetime.now(timezone.utc).isoformat())
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1]))
