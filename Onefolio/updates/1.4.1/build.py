"""Build the Onefolio 1.4.1 update from the exact signed 1.4.0 Android release."""
from pathlib import Path
import zipfile,struct,io,sys,json,hashlib,subprocess
import native,background141,history141,news141,charts141
def build(path, tools):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest()!='32b266781f19099e35571c43a1a135a16f24083e4212335008a61391778a9609':
        raise ValueError('Use the unmodified 1.4.0 release APK')
    manifest,dex=native.native(path,tools)
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='AndroidManifest.xml':
                data=manifest
            if name=='classes.dex':data=dex
            if name=="assets/www/app.css":data+=b"\n"+b"\n".join(Path(mod+".css").read_bytes() for mod in ["background141","history141","news141","charts141"])
            if name=='assets/www/app.js':
                s=data.decode()
                for module in [background141,history141,news141,charts141]:
                    s=module.patch(s)
                data=s.encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                from datetime import datetime,timezone
                cfg.update(version='1.4.1',builtAt=datetime.now(timezone.utc).isoformat())
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1],sys.argv[2]))
