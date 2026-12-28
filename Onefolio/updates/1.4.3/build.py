"""Build the Onefolio 1.4.3 update from the exact signed 1.4.2 APK."""
from pathlib import Path
import zipfile,struct,io,sys,json,hashlib,subprocess
import equity143,deriv143,changes143

def manifest(src):
    old='1.4.2'.encode('utf-16le')
    if src.count(old)!=1: raise ValueError('Unexpected versionName')
    data=bytearray(src.replace(old,'1.4.3'.encode('utf-16le')))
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
                if name<len(ids) and ids[name]==0x0101021b and value==33:
                    struct.pack_into('<I',data,offset+16,34)
                    return bytes(data)
            break
        i+=l
    raise ValueError('Unexpected versionCode')

def build(path):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest()!='6781de69e389431e0c25afaaabea1d1d56699186942a135cf491ea0194a42d53':
        raise ValueError('Use the unmodified 1.4.2 release APK')
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='AndroidManifest.xml':
                data=manifest(data)
            if name=='assets/www/app.js':
                s=data.decode()
                for module in [equity143,deriv143,changes143]:
                    s=module.patch(s)
                data=s.encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                cfg.update(version='1.4.3',builtAt='2026-12-28T14:28:32+00:00')
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1]))
