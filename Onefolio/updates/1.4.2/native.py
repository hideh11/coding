"""Compile the optional session recorder and hook it into the original Activity."""
from pathlib import Path
import tempfile, zipfile, subprocess, os

def native(apk,tools):
    tools=Path(tools).resolve()
    apk=Path(apk).resolve()
    apktool=['java','-jar',str(tools/'apktool.jar')]
    def call(*args):
        subprocess.run([str(a) for a in args],check=True)
    def update(path, pairs):
        text=path.read_text()
        for old,new in pairs:
            if text.count(old)!=1:raise ValueError(f'Missing or duplicate anchor {old} in {path.name}')
            text=text.replace(old,new)
        path.write_text(text)
    with tempfile.TemporaryDirectory() as temp:
        tmp=Path(temp)
        app=tmp/'base'
        classes=tmp/'classes'
        classes.mkdir()
        call(*apktool,'d','--no-assets',apk,'-o',app)
        update(app/'apktool.yml',[('versionCode: 32','versionCode: 33'),('versionName: 1.4.1','versionName: 1.4.2')])
        folder=app/'smali/kr/jhch110398/onefolio'
        old=list(folder.glob('AssetService*.smali'))
        assert len(old)==3 and 'AssetService;->attach(' in (folder/'MainActivity.smali').read_text()
        for path in old:path.unlink()
        built=tmp/'built.apk'
        call(*apktool,'b',app,'-o',built)
        with zipfile.ZipFile(built) as archive:
            manifest=archive.read('AndroidManifest.xml')
            original=tmp/'original.dex'
            original.write_bytes(archive.read('classes.dex'))
        call('java','-jar',tools/'ecj-3.39.0.jar','-proc:none','-1.8','-encoding','UTF-8','-classpath',tools/'android.jar','-d',classes,Path(__file__).with_name('AssetService.java'))
        call('java','-cp',tools/'r8.jar','com.android.tools.r8.D8','--min-api','26','--lib',tools/'android.jar','--output',tmp,original,*sorted(classes.rglob('*.class')))
        assert len(list(tmp.glob('classes*.dex')))==1
        return manifest,(tmp/'classes.dex').read_bytes()
