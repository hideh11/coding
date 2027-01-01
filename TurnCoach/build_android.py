#!/usr/bin/env python3
"""Build a release APK using official Android SDK tools and a local signing key.

Requires Python 3.9+, JDK 17+ and Linux. No Gradle/Maven dependencies are used.
The SDK ZIP checksums below are from Google's repository2-1.xml.
"""
from pathlib import Path
import base64, tarfile, argparse, hashlib, os, platform, secrets, shutil, subprocess, sys, urllib.request, zipfile

ROOT = Path(__file__).resolve().parent

def run(args, **kw):
    print("Running", Path(str(args[0])).name, flush=True)
    subprocess.run([str(x) for x in args], check=True, **kw)

def download(url, destination, sha1):
    if not destination.exists():
        print("Downloading", url.rsplit("/",1)[-1], flush=True)
        urllib.request.urlretrieve(url, destination)
    if hashlib.sha1(destination.read_bytes()).hexdigest() != sha1:
        raise RuntimeError("SDK archive checksum mismatch: " + str(destination))

def stage_ocr(tools, source, assets):
    """Pin the two redistributable Tesseract inputs. No downloads on device."""
    def verified(url, digest):
        path = tools / url.rsplit("/", 1)[-1]
        if not path.exists():
            urllib.request.urlretrieve(url, path)
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise RuntimeError("OCR dependency checksum mismatch: " + str(path))
        return path
    core = verified("https://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-6.1.1.tgz",
                    "52839d8632e336952ce1131145d169518e978cd144c642e41e4f03e2b4d2f77e")
    korean = verified("https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/kor.traineddata",
                      "6b85e11d9bbf07863b97b3523b1b112844c43e713df8b66418a081fd1060b3b2")
    # Historical team catalogs remain reproducible in the source tree only.
    legacy = ('forecast-records.js', 'squad-guides.js', 'pick-results.js', 'selfplay-data.js')
    shutil.copytree(source, assets, ignore=shutil.ignore_patterns(*legacy))
    assert all(name not in (assets/'index.html').read_text() for name in legacy)
    with tarfile.open(core) as archive:
        path = "package/tesseract-core-lstm.wasm.js"
        (assets/"tc-ocr-core.js").write_bytes(archive.extractfile(path).read())
    (assets/"tc-ocr-ko.js").write_bytes(b"self.KOR='" + base64.b64encode(korean.read_bytes()) + b"';")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--tools", type=Path, default=ROOT.parent / "android-build-tools")
    parser.add_argument("--assets", type=Path, default=ROOT / "web")
    parser.add_argument("--output", type=Path, default=ROOT / "dist" / "TurnCoach-1.14.10.apk")
    args = parser.parse_args()
    if platform.system() != "Linux":
        raise SystemExit("This script builds on Linux. On Windows use WSL2 Ubuntu with JDK 17+ and Python 3.")
    if not (args.assets / "index.html").is_file():
        raise SystemExit("web/index.html is missing. Build/download the web assets first.")
    tools = args.tools.resolve(); tools.mkdir(parents=True, exist_ok=True)
    archives = [
        ("platform.zip", "platform", "platform-35_r02.zip", "0bb560a90a7a2cbd0dd8348224d518b638fe7949"),
        ("build-tools.zip", "build-tools", "build-tools_r35_linux.zip", "2cfaa0bbb2336e9ec18ed3ecea84fa2e2af607bc"),
    ]
    for filename, dirname, remote, checksum in archives:
        archive=tools/filename
        if not (tools/dirname).exists():
            download("https://dl.google.com/android/repository/"+remote,archive,checksum)
            with zipfile.ZipFile(archive) as z: z.extractall(tools/dirname)
    android_jar = tools / "platform/android-35/android.jar"
    binaries = tools / "build-tools/android-15"
    for name in ["aapt2","d8","zipalign","apksigner"]:
        (binaries/name).chmod(0o755)
    build = ROOT / "android/build"
    if build.exists(): shutil.rmtree(build)
    for name in ["generated","classes","dex"]: (build/name).mkdir(parents=True)
    src = ROOT / "android/src/main"
    stage_ocr(tools, args.assets.resolve(), build/"assets")
    run([binaries/"aapt2","compile","--dir",src/"res","-o",build/"resources.zip"])
    run([binaries/"aapt2","link","-I",android_jar,"--manifest",src/"AndroidManifest.xml",
         "--rename-manifest-package","app.turncoach.lab","--java",build/"generated","-A",build/"assets","-o",build/"unsigned.apk",build/"resources.zip"])
    java_files=sorted((src/"java").rglob("*.java"))+sorted((build/"generated").rglob("*.java"))
    run(["java","com.sun.tools.javac.Main","-source","8","-target","8","-Xlint:-options","-encoding","UTF-8",
         "-classpath",android_jar,"-d",build/"classes"]+java_files)
    with zipfile.ZipFile(build/"classes.jar","w",zipfile.ZIP_DEFLATED) as z:
        for f in sorted((build/"classes").rglob("*.class")): z.write(f,f.relative_to(build/"classes"))
    run([binaries/"d8","--release","--min-api","26","--lib",android_jar,"--output",build/"dex",build/"classes.jar"])
    with zipfile.ZipFile(build/"unsigned.apk","a",zipfile.ZIP_DEFLATED) as z:
        for f in sorted((build/"dex").glob("*.dex")): z.write(f,f.name)
    run([binaries/"zipalign","-p","-f","4",build/"unsigned.apk",build/"aligned.apk"])
    signing=ROOT/"private-signing"; signing.mkdir(exist_ok=True); signing.chmod(0o700)
    password=signing/"password.txt"; keystore=signing/"release.jks"
    if not keystore.exists():
        password.write_text(secrets.token_urlsafe(36)+"\n"); password.chmod(0o600)
        run(["keytool","-genkeypair","-keystore",keystore,"-storetype","JKS","-storepass:file",password,
             "-keypass:file",password,"-alias","turncoach","-keyalg","RSA","-keysize","4096",
             "-validity","10000","-dname","CN=TurnCoach, O=Independent App, C=KR"])
        keystore.chmod(0o600)
    if not password.exists(): raise SystemExit("Existing signing key needs private-signing/password.txt. Do not replace the key to update an installed app.")
    (signing/"README_PRIVATE.txt").write_text(
        "PRIVATE SIGNING MATERIAL — DO NOT DISTRIBUTE\n"
        "이 폴더는 APK 업데이트를 위한 개인 서명키입니다. APK나 공개 소스와 함께 배포하지 마세요.\n"
        "release.jks / alias: turncoach / password.txt: keystore 및 key 비밀번호\n"
        "후속 업데이트는 이 키를 재사용하고 AndroidManifest.xml versionCode를 증가시켜 빌드하세요.\n"
        "새 컴퓨터에서는 프로젝트 루트의 private-signing 폴더로 복원하세요.\n",encoding="utf-8")
    output=args.output.resolve(); output.parent.mkdir(parents=True,exist_ok=True)
    run([binaries/"apksigner","sign","--ks",keystore,"--ks-key-alias","turncoach","--ks-pass","file:"+str(password),
         "--out",output,build/"aligned.apk"])
    run([binaries/"apksigner","verify","--verbose","--print-certs",output])
    run([binaries/"zipalign","-c","4",output])
    digest=hashlib.sha256(output.read_bytes()).hexdigest()
    output.with_suffix(".apk.sha256").write_text(digest+"  "+output.name+"\n")
    print("Built:",output,"\nSHA-256:",digest)

if __name__ == "__main__": main()
