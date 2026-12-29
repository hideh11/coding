"""Build the Onefolio 1.4.5 update from the exact signed 1.4.4 APK."""
from pathlib import Path
import zipfile,struct,io,sys,json,hashlib,subprocess
import changes145,native145

def manifest(src):
    old='1.4.4'.encode('utf-16le')
    if src.count(old)!=1: raise ValueError('Unexpected versionName')
    data=bytearray(src.replace(old,'1.4.5'.encode('utf-16le')))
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
                if name<len(ids) and ids[name]==0x0101021b and value==35:
                    struct.pack_into('<I',data,offset+16,36)
                    return bytes(data)
            break
        i+=l
    raise ValueError('Unexpected versionCode')

def build(path,tool):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest()!='7c7ddb9edf855308ba342d9dfe9874c2e1caa343c9c6dd63a4377537fa76a7ad':
        raise ValueError('Use the unmodified 1.4.4 release APK')
    if hashlib.sha256(Path(tool).read_bytes()).hexdigest()!='56d59c524fc764263ba8d345754d8daf55b1887818b15cd3b594f555d249e2db':
        raise ValueError('Use APKTool 2.11.1')
    urls=list(json.loads(changes145.src('sources145.json')).values())
    dex=native145.native(path,tool,urls)
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='classes.dex': data=dex
            if name=='assets/www/app.css': data+=('\n'+changes145.src('market145.css')).encode()
            if name=='AndroidManifest.xml':
                data=manifest(data)
            if name=='assets/www/app.js':
                s=data.decode()
                for module in [changes145]:
                    s=module.patch(s)
                data=s.encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                cfg.update(version='1.4.5',builtAt='2026-12-29T00:37:32+00:00')
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1],sys.argv[2]))
