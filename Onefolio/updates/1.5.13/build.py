"""Build Onefolio 1.5.13 from the unmodified signed Onefolio 1.5.12 APK."""
from pathlib import Path
import zipfile, struct, io, sys, json, hashlib, subprocess
import changes1513


def manifest(src):
    # Rewrite the UTF-16 string pool. Changing the version name can affect
    # string offsets and may change both the chunk and document sizes.
    idx=8
    kind,head,length,count,styles,flags,first,stylePos=struct.unpack_from('<HH6I',src,idx)
    if (kind,head,styles,flags,stylePos)!=(1,28,0,0,0): raise ValueError("Unexpected pool")
    offsets=struct.unpack_from('<%dI'%count,src,idx+head)
    data=bytearray(src[:idx+first])
    found=0
    for j,off in enumerate(offsets):
        ptr=idx+first+off
        n=struct.unpack_from('<H',src,ptr)[0]
        if n>=32768: raise ValueError('Unexpected long string')
        raw=src[ptr+2:ptr+2+2*n]
        if raw=='1.5.12'.encode('utf-16le'):
            raw='1.5.13'.encode('utf-16le')
            found+=1
        struct.pack_into('<I',data,idx+head+4*j,len(data)-idx-first)
        data.extend(struct.pack('<H',len(raw)//2)+raw+bytes(2))
    if found!=1: raise ValueError("Unexpected versionName")
    data.extend(bytes(-len(data)%4))
    struct.pack_into('<I',data,idx+4,len(data)-idx)
    data.extend(src[idx+length:])
    struct.pack_into('<I',data,4,len(data))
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
                if name<len(ids) and ids[name]==0x0101021b and value==53:
                    struct.pack_into('<I',data,offset+16,54)
                    return bytes(data)
            break
        i+=l
    raise ValueError('Unexpected versionCode')


def build(path):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != "6b729dd76efc19d03081a56f0174b9b60d93b0b9982b19d435e2bb4bb9ab7410":
        raise ValueError("Use the unmodified 1.5.12 release APK")
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='AndroidManifest.xml':
                data=manifest(data)
            if name=='assets/www/app.js':
                data=changes1513.patch(data.decode()).encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/app.css':data=changes1513.styles(data.decode()).encode()
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                cfg.update(version='1.5.13',builtAt='2026-12-30T10:08:00+00:00')
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1]))
