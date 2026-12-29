"""Build the option analytics update from the unmodified signed Onefolio 1.4.8 APK."""
from pathlib import Path
import zipfile, struct, io, sys, json, hashlib, subprocess
import changes149


def manifest(src):
    old='1.4.8'.encode('utf-16le')
    if src.count(old)!=1: raise ValueError('Unexpected versionName')
    data=bytearray(src.replace(old,'1.4.9'.encode('utf-16le')))
    i=8
    while i<len(data):
        k,h,l=struct.unpack_from('<HHI',data,i)
        if l<h or h<8: raise ValueError('Bad XML chunk')
        if k==384:
            ids=struct.unpack_from('<%dI'%((l-h)//4),data,i+h)
        if k==258:
            first,size,count=struct.unpack_from('<3H',data,i+24)
            for j in range(count):
                offset=i+16+first+size*j
                name,raw,kind,value=struct.unpack_from('<4I',data,offset+4)
                if name<len(ids) and ids[name]==0x0101021b and value==39:
                    struct.pack_into('<I',data,offset+16,40)
                    return bytes(data)
            break
        i+=l
    raise ValueError('Unexpected versionCode')


def build(path):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != "ad771ff56d6d27440df76154073f0a0a5b62bf305e8e2038936ad68da7678e94":
        raise ValueError("Use the unmodified 1.4.8 release APK")
    import native149
    dex=native149.native(path,sys.argv[2])
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='classes.dex': data=dex
            if name=='assets/www/app.css': data=changes149.styles(data.decode()).encode()
            if name=='AndroidManifest.xml':
                data=manifest(data)
            if name=='assets/www/app.js':
                data=changes149.patch(data.decode()).encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                cfg.update(version='1.4.9',builtAt='2026-12-29T05:02:59+00:00')
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1]))
