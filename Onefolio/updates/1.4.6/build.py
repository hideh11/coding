"""Build Onefolio 1.4.6 from the signed 1.4.5 APK. Only the redundant stock box is removed."""
from pathlib import Path
import zipfile, struct, io, sys, json, hashlib, subprocess


def remove_stock_box(js):
    # Leave the chart, stock valuation, FX and account details unchanged.
    start = js.index("function stockLine125(")
    end = js.index("const assetKinds115=", start)
    js = js[:start] + js[end:]
    for target in (
        "summary125=stockLine125(Mn,rate118,partial125),",
        " !series125.at(-1)?.live125&&summary125,\n",
    ):
        if js.count(target) != 1:
            raise ValueError("Unexpected asset summary component")
        js = js.replace(target, "")
    if any(token in js for token in ("stockLine125", "holdings125", "summary125", "현재 보유 주식")):
        raise ValueError("Unexpected stock summary reference")
    return js


def remove_stock_styles(css):
    lines = css.splitlines(keepends=True)
    rules = (".holdings125{", ".holdings125 strong{")
    removed = [line for line in lines if line.startswith(rules)]
    if len(removed) != 2 or any(line.count("}") != 1 for line in removed):
        raise ValueError("Unexpected stock summary styles")
    return "".join(line for line in lines if not line.startswith(rules))


def manifest(src):
    old='1.4.5'.encode('utf-16le')
    if src.count(old)!=1: raise ValueError('Unexpected versionName')
    data=bytearray(src.replace(old,'1.4.6'.encode('utf-16le')))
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
                if name<len(ids) and ids[name]==0x0101021b and value==36:
                    struct.pack_into('<I',data,offset+16,37)
                    return bytes(data)
            break
        i+=l
    raise ValueError('Unexpected versionCode')


def build(path):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != "f5ad00f94ac2eabb6e599baf8f2416e170fa09c3e14e1803a4d5b9cf7bfda6da":
        raise ValueError("Use the unmodified 1.4.5 release APK")
    buf=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(buf,'w') as w:
        for item in z.infolist():
            name=item.filename
            data=z.read(item)
            if name=='assets/www/app.css': data=remove_stock_styles(data.decode()).encode()
            if name=='AndroidManifest.xml':
                data=manifest(data)
            if name=='assets/www/app.js':
                data=remove_stock_box(data.decode()).encode()
                subprocess.run(['node','--check'],input=data,check=True)
            if name=='assets/www/build-info.json':
                cfg=json.loads(data)
                cfg.update(version='1.4.6',builtAt='2026-12-29T00:52:04+00:00')
                data=json.dumps(cfg,indent=2).encode()
            item.extra=b''
            if item.compress_type==0:
                pad=(-buf.tell()-30-len(name.encode()))%4
                if pad:item.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
            w.writestr(item,data)
    return buf.getvalue()
if __name__=='__main__':
    Path('unsigned.apk').write_bytes(build(sys.argv[1]))
