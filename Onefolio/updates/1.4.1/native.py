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
        update(app/'apktool.yml',[('versionCode: 31','versionCode: 32'),('versionName: 1.4.0','versionName: 1.4.1')])
        perms=['FOREGROUND_SERVICE','FOREGROUND_SERVICE_DATA_SYNC','POST_NOTIFICATIONS']
        update(app/'AndroidManifest.xml',[
            ('    <application ',''.join('    <uses-permission android:name="android.permission.'+x+'"/>\n' for x in perms)+'    <application '),
            ('    </application>','        <service android:name=".AssetService" android:foregroundServiceType="dataSync" android:exported="false" android:stopWithTask="true"/>\n    </application>')])
        if 'name="ic_foreground" id="0x7f020000"' not in (app/'res/values/public.xml').read_text():raise ValueError('Wrong notification icon')
        service='Lkr/jhch110398/onefolio/AssetService;'
        web='Landroid/webkit/WebView;'
        bridge='invoke-virtual {p1, v0, v1}, '+web+'->addJavascriptInterface(Ljava/lang/Object;Ljava/lang/String;)V'
        destroy='invoke-virtual {v1}, '+web+'->destroy()V'
        update(app/'smali/kr/jhch110398/onefolio/MainActivity.smali',[
            (bridge,bridge+'\n\n    invoke-static {p0, p1}, '+service+'->attach(Landroid/app/Activity;'+web+')V'),
            (destroy,'invoke-static {v1}, '+service+'->detach('+web+')V\n\n    '+destroy),
            *[('invoke-virtual {v0}, '+web+'->on'+name+'()V',
               'invoke-static {v0}, '+service+'->'+name.lower()+'('+web+')V') for name in ['Pause','Resume']]])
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
