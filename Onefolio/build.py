"""Build the Onefolio 1.1.3 update from the exact signed 1.1.2 Android release."""
from pathlib import Path
import zipfile,struct,io,sys,json,hashlib,subprocess
import tokens,vault
def manifest(data):
    m=bytearray(data)
    name="1.1.2".encode("utf-16le")
    assert m.count(name)==1
    m=m.replace(name,"1.1.3".encode("utf-16le"))
    i=8
    while i<len(m):
        t,h,n=struct.unpack_from('<HHI',m,i)
        if t==258:
            assert struct.unpack_from('<IIIHBBI',m,i+36)==(36,9,4294967295,8,0,16,4)
            struct.pack_into('<I',m,i+52,5)
            return bytes(m)
        assert n>0
        i+=n
    raise ValueError("Missing manifest tag")
def build(path):
    raw=Path(path).read_bytes()
    assert hashlib.sha256(raw).hexdigest()=='4ab923da32074e5f78a71675ebc95aeef96cf37ff6bc1e5db03249f16d5a7725'
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='AndroidManifest.xml':
                data=manifest(data)
            if name=='assets/www/app.js':
                data=vault.patch(tokens.patch(data.decode())).encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                from datetime import datetime,timezone
                cfg.update(version='1.1.3',builtAt=datetime.now(timezone.utc).isoformat())
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1]))
