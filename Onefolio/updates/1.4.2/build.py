"""Build the Onefolio 1.4.2 update from the exact signed 1.4.1 Android release."""
from pathlib import Path
import zipfile,struct,io,sys,json,hashlib,subprocess
import native,changes142
def build(path, tools):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest()!='aa571d5bf9b4e55ea691583c6158ca5bd5ece6a20b6d4ff08956ee435917a015':
        raise ValueError('Use the unmodified 1.4.1 release APK')
    manifest,dex=native.native(path,tools)
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='AndroidManifest.xml':
                data=manifest
            if name=='classes.dex':data=dex
            if name=='assets/www/app.js':
                s=data.decode()
                for module in [changes142]:
                    s=module.patch(s)
                data=s.encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                from datetime import datetime,timezone
                cfg.update(version='1.4.2',builtAt=datetime.now(timezone.utc).isoformat())
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1],sys.argv[2]))
