#!/usr/bin/env python3
"""Build OptionPath with official Android SDK tools, Python 3 and JDK 17+.

Linux/WSL2. No Gradle, Maven dependencies, API key or paid services are needed.
Private signing material is deliberately kept OUTSIDE the project directory.
"""
from pathlib import Path
import argparse
import concurrent.futures
import hashlib
import os
import platform
import secrets
import shutil
import subprocess
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SDK = [
    ("platform", "platform-35_r02.zip", "0bb560a90a7a2cbd0dd8348224d518b638fe7949"),
    ("build-tools", "build-tools_r35_linux.zip", "2cfaa0bbb2336e9ec18ed3ecea84fa2e2af607bc"),
]

def run(command):
    print("Running:", Path(str(command[0])).name, flush=True)
    subprocess.run([str(x) for x in command], check=True)

def install_sdk(item, directory):
    name, filename, checksum = item
    destination = directory / name
    if destination.is_dir(): return
    archive = directory / filename
    if not archive.is_file():
        print("Downloading official SDK:", filename, flush=True)
        urllib.request.urlretrieve("https://dl.google.com/android/repository/" + filename, archive)
    if hashlib.sha1(archive.read_bytes()).hexdigest() != checksum:
        raise RuntimeError("Official SDK archive checksum mismatch: " + filename)
    with zipfile.ZipFile(archive) as z: z.extractall(destination)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--tools", type=Path, default=ROOT.parent / "android-toolchain")
    parser.add_argument("--signing", type=Path, default=ROOT.parent / "private-optionpath-signing")
    parser.add_argument("--assets", type=Path, default=ROOT / "web")
    parser.add_argument("--output", type=Path, default=ROOT / "dist" / "OptionPath-1.0.0.apk")
    parser.add_argument("--prepare-tools", action="store_true")
    args = parser.parse_args()
    if platform.system() != "Linux": raise SystemExit("Use Linux or WSL2 with Python 3 and JDK 17+.")
    tools = args.tools.resolve(); tools.mkdir(parents=True, exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(lambda x: install_sdk(x, tools), SDK))
    if args.prepare_tools: return
    if not (args.assets / "index.html").is_file(): raise SystemExit("web/index.html is missing.")
    signing = args.signing.resolve()
    if signing == ROOT or ROOT in signing.parents: raise SystemExit("Signing directory must be outside the project.")
    android_jar = tools / "platform/android-35/android.jar"
    binaries = tools / "build-tools/android-15"
    for name in ["aapt2", "d8", "zipalign", "apksigner"]: (binaries/name).chmod(0o755)
    build = ROOT / "android/build"
    if build.exists(): shutil.rmtree(build)
    for name in ["generated", "classes", "dex"]: (build/name).mkdir(parents=True)
    source = ROOT / "android/src/main"
    run([binaries/"aapt2", "compile", "--dir", source/"res", "-o", build/"resources.zip"])
    run([binaries/"aapt2", "link", "-I", android_jar, "--manifest", source/"AndroidManifest.xml", "--java", build/"generated", "-A", args.assets.resolve(), "-o", build/"unsigned.apk", build/"resources.zip"])
    java_files = sorted((source/"java").rglob("*.java")) + sorted((build/"generated").rglob("*.java"))
    run(["java", "com.sun.tools.javac.Main", "-source", "8", "-target", "8", "-Xlint:-options", "-encoding", "UTF-8", "-classpath", android_jar, "-d", build/"classes"] + java_files)
    with zipfile.ZipFile(build/"classes.jar", "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted((build/"classes").rglob("*.class")): z.write(f, f.relative_to(build/"classes"))
    run([binaries/"d8", "--release", "--min-api", "26", "--lib", android_jar, "--output", build/"dex", build/"classes.jar"])
    with zipfile.ZipFile(build/"unsigned.apk", "a", zipfile.ZIP_DEFLATED) as z:
        for f in sorted((build/"dex").glob("*.dex")): z.write(f, f.name)
    run([binaries/"zipalign", "-p", "-f", "4", build/"unsigned.apk", build/"aligned.apk"])
    signing.mkdir(parents=True, exist_ok=True); signing.chmod(0o700)
    password = signing / "password.txt"; keystore = signing / "release.jks"
    if not keystore.is_file():
        if password.exists(): raise SystemExit("Incomplete signing folder; restore the original key or choose a NEW empty folder explicitly.")
        password.write_text(secrets.token_urlsafe(36) + "\n"); password.chmod(0o600)
        run(["keytool", "-genkeypair", "-keystore", keystore, "-storetype", "JKS", "-storepass:file", password, "-keypass:file", password, "-alias", "optionpath", "-keyalg", "RSA", "-keysize", "4096", "-validity", "10000", "-dname", "CN=OptionPath, O=Independent App, C=KR"])
        keystore.chmod(0o600)
    if not password.is_file(): raise SystemExit("Restore password.txt for the existing signing key. Do not replace the key.")
    (signing/"README_PRIVATE.txt").write_text("PRIVATE — NEVER PUBLISH\nOptionPath Android update signing key. Alias: optionpath. Password: password.txt.\nRestore this folder outside the public project and pass --signing /private/path.\nKeep the same key for updates and increment versionCode in AndroidManifest.xml.\n", encoding="utf-8")
    output = args.output.resolve(); output.parent.mkdir(parents=True, exist_ok=True)
    run([binaries/"apksigner", "sign", "--ks", keystore, "--ks-key-alias", "optionpath", "--ks-pass", "file:"+str(password), "--out", output, build/"aligned.apk"])
    run([binaries/"apksigner", "verify", "--verbose", output])
    run([binaries/"zipalign", "-c", "4", output])
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    output.with_suffix(".apk.sha256").write_text(digest + "  " + output.name + "\n")
    print("Built:", output)
    print("SHA256:", digest)

if __name__ == "__main__": main()
