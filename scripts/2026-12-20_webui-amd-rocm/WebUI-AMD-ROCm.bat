@echo off
rem = r"""
setlocal EnableExtensions DisableDelayedExpansion
title SD 1.5 - AMD ROCm
set "PY311=%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
if not exist "%PY311%" goto :launcher
"%PY311%" -I -X utf8 -x "%~f0"
set "RC=%ERRORLEVEL%"
goto :finished
:launcher
py -3.11 -I -X utf8 -x "%~f0"
set "RC=%ERRORLEVEL%"
:finished
if not "%RC%"=="0" pause
exit /b %RC%
rem """
# This one-file Windows launcher uses the system Python only for setup and the UI.
# Image generation runs solely in ComfyUI's bundled AMD Python environment.
import contextlib, hashlib, http.client, json, math, os, re, secrets, socket, subprocess
import sys, tempfile, time, urllib.error, urllib.parse, urllib.request, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOME = Path(os.environ.get("USERPROFILE", str(Path.home())))
ROOT = HOME / "SD-ROCm"
CACHE = ROOT / "packages"
OUT = ROOT / "output"
VER = "v0.49.0"
APP = ROOT / ("ComfyUI-AMD-" + VER)
PY = APP / "python_embeded/python.exe"
BASE_NAME = "v1-5-pruned-emaonly.safetensors"
BASE_HASH = "6ce0161689b3853acaa03779ec93eafe75a02f4ced659bee03f50797806fa2fa"
BASE_URL = "https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/main/" + BASE_NAME
LORA_HASH = "8f90d840e075ff588a58e22c6586e2ae9a6f7922996ee6649a7f01072333afe4"
LORA_URL = "https://huggingface.co/latent-consistency/lcm-lora-sdv1-5/resolve/main/pytorch_lora_weights.safetensors"
PACK_URL = "https://github.com/Comfy-Org/ComfyUI/releases/download/" + VER + "/ComfyUI_windows_portable_amd.7z"
PACK_HASH = "3bc31e33469ad9872cda1b7bd1be7ee05f462135dc1014ca5217dcad5f8e4cef"
ZIP_URL = "https://github.com/ip7z/7zip/releases/download/26.06/7zr.exe"
ZIP_HASH = "e80db2dad715a6c5adabe292d31ed54e11f4e9b99ca349827b50573b175891bc"
DRIVER_URL = "https://www.amd.com/en/support/downloads/drivers.html/graphics/radeon-rx/radeon-rx-9000-series/amd-radeon-rx-9060-xt.html"
HOST = "127.0.0.1"
LOCAL = urllib.request.build_opener(urllib.request.ProxyHandler({}))
APPLE = "a photo of a single red apple on a wooden table, green leaf, daylight, sharp focus, detailed texture"

def file_hash(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def download(url, path, sha, size, label):
    path.parent.mkdir(parents=True,exist_ok=True)
    if path.exists():
        if path.is_file() and file_hash(path)==sha:
            return path
        raise RuntimeError(f"기존 파일의 SHA-256이 달라 덮어쓰지 않았습니다. 파일을 옮긴 후 재시도하세요.\n{path}")
    part = path.with_name(path.name + ".part")
    if part.is_symlink() or path.is_symlink():
        raise RuntimeError("저장 경로가 링크입니다. " + str(path))
    limit = size if size else (4_400_000_000 if sha==BASE_HASH else 155_000_000)
    print(f"  {label} 다운로드",flush=True)
    for attempt in range(4):
        offset = part.stat().st_size if part.exists() else 0
        if offset and ((size and offset >= size) or (not size and offset>limit)):
            if offset <= limit and file_hash(part)==sha:
                part.rename(path)
                return path
            part.unlink()
            offset = 0
        headers = {"User-Agent":"SD-ROCm-Windows/1.0","Accept-Encoding":"identity"}
        if offset:
            headers["Range"] = f"bytes={offset}-"
        try:
            req=urllib.request.Request(url,headers=headers)
            with urllib.request.urlopen(req,timeout=100) as resp:
                if urllib.parse.urlsplit(resp.geturl()).scheme!="https":
                    raise RuntimeError("HTTPS 다운로드가 필요합니다.")
                if resp.status==206:
                    if not resp.headers.get("Content-Range","").startswith(f"bytes {offset}-"):
                        raise RuntimeError("이어받기 위치가 맞지 않습니다.")
                elif resp.status==200:
                    offset=0
                else:
                    raise OSError("HTTP "+str(resp.status))
                length=int(resp.headers.get("Content-Length",0))
                total=size or (offset+length if length else 0)
                n=offset
                last=0
                with part.open('ab' if offset else 'wb') as out:
                    while True:
                        chunk=resp.read(1024*1024)
                        if not chunk:
                            break
                        n += len(chunk)
                        if n>limit:
                            raise RuntimeError('파일 크기가 예상 범위를 초과했습니다.')
                        out.write(chunk)
                        if time.monotonic()-last>.6:
                            progress=("%.1f%%"%(100*n/total)) if total else ""
                            print(f"\r  {n/1e6:7.1f} MB  {progress}    ",end="",flush=True)
                            last=time.monotonic()
            print()
            if total and n<total:
                raise OSError("전송 중 연결이 끊어졌습니다.")
            if file_hash(part)!=sha:
                part.unlink(missing_ok=True)
                raise RuntimeError("SHA-256 검증에 실패했습니다. 받은 파일은 설치하지 않았습니다.")
            part.rename(path)
            return path
        except (OSError,http.client.HTTPException) as e:
            if getattr(e,'code',0)==416 and part.exists():
                if file_hash(part)==sha:
                    part.rename(path)
                    return path
                part.unlink()
            if attempt==3 or getattr(e,'errno',0)==28:
                raise RuntimeError(f"{label} 다운로드 실패. {e}\n{url}\n파일을 직접 받을 경우 저장 위치: {path}") from e
            print(f"\n  전송을 다시 시도합니다. {attempt+1}/3")
            time.sleep(2+attempt)

def layout(p):
    return (p/'python_embeded/python.exe').is_file() and (p/'ComfyUI/main.py').is_file()

def install():
    if layout(APP):
        print("  설치된 AMD 패키지를 사용합니다.")
        return
    if APP.exists():
        raise RuntimeError(f"설치 폴더에 일부 파일이 없습니다. 기존 폴더를 다른 이름으로 옮긴 후 재시도하세요.\n{APP}")
    CACHE.mkdir(exist_ok=True)
    arch = CACHE / ("comfy-amd-"+VER+".7z")
    zr = download(ZIP_URL,CACHE/"7zr-26.06.exe",ZIP_HASH,600064,"7-Zip 압축 해제 도구")
    download(PACK_URL,arch,PACK_HASH,1678968836,"ComfyUI AMD "+VER+" (약 1.68 GB)")
    print("  압축 해제 중입니다. 첫 설치는 시간이 걸릴 수 있습니다.",flush=True)
    with tempfile.TemporaryDirectory(dir=ROOT,prefix="new-",ignore_cleanup_errors=True) as d:
        stage=Path(d)
        r=subprocess.run([str(zr),"x",str(arch),"-o"+str(stage),"-y","-bsp1","-bso0"],cwd=CACHE)
        if r.returncode:
            raise RuntimeError(f"7-Zip 압축 해제 실패 (코드 {r.returncode}). 디스크 여유 공간을 확인하세요.")
        found=[q for q in stage.iterdir() if q.is_dir() and layout(q)]
        if len(found)!=1:
            raise RuntimeError("압축 파일에서 AMD 패키지의 실행 경로를 찾지 못했습니다.")
        found[0].rename(APP)
    with contextlib.suppress(OSError):
        arch.unlink()
    print("  AMD 패키지 설치 완료")

def get_model(lora):
    sub = "Lora" if lora else "Stable-diffusion"
    sha = LORA_HASH if lora else BASE_HASH
    target = ROOT/"models"/("loras" if lora else "checkpoints")
    old = [HOME/x/"models"/sub for x in ("stable-diffusion-webui-amdgpu","stable-diffusion-webui")]
    names = (["lcm-sd15.safetensors","lcm.safetensors","pytorch_lora_weights.safetensors",
             "lcm-lora-sdv1-5.safetensors","lcm-sd15-8f90d840.safetensors"] if lora else [BASE_NAME])
    lo,hi=(132000000,138000000) if lora else (4250000000,4290000000)
    seen=set()
    for folder in [target]+old:
        if not folder.is_dir():
            continue
        for p in list(folder/name for name in names)+list(folder.rglob("*.safetensors")):
            if p in seen or not p.is_file():
                continue
            seen.add(p)
            if lo <= p.stat().st_size <= hi and file_hash(p)==sha:
                print("  SHA-256 확인 완료 · "+p.name)
                return p.resolve()
    name=names[0]
    q=target/name
    if q.exists():
        q=target/(q.stem+"-"+sha[:10]+".safetensors")
    return download(LORA_URL if lora else BASE_URL,q,sha,None,
        "LCM-LoRA (135 MB)" if lora else "기본 SD 1.5 모델 (4.27 GB)")

def model_paths(base,lora):
    data={"sd15":{"is_default":True,"checkpoints":base.parent.as_posix()}}
    if lora:
        data["sd15"]["loras"]=lora.parent.as_posix()
    path=ROOT/"models-rocm.yaml"
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    return path

PROBE = r'''
import json,torch
if not torch.version.hip or not torch.cuda.is_available():
    raise RuntimeError("No AMD device available through ROCm")
cards=[]
for i in range(torch.cuda.device_count()):
    prop=torch.cuda.get_device_properties(i)
    name=torch.cuda.get_device_name(i)
    arch=str(getattr(prop,"gcnArchName","")).split(":")[0]
    print("GPU",i,name,arch,flush=True)
    if "9060" in name or arch=="gfx1200" or ("radeon" in name.lower() and prop.total_memory>=7*1024**3):
        cards.append((("9060" in name,arch=="gfx1200",prop.total_memory),i,name,arch))
if not cards:
    raise RuntimeError("No compatible Radeon GPU detected")
_,i,name,arch=max(cards)
dev=torch.device("cuda",i)
a=torch.ones((64,64),device=dev,dtype=torch.float32)
out=a@a
torch.cuda.synchronize(i)
if not out.is_cuda or not torch.all(out==64).item():
    raise RuntimeError("GPU matrix test failed")
print("ROCM_INFO="+json.dumps(dict(index=i,name=name,arch=arch,hip=str(torch.version.hip),torch=str(torch.__version__))))
'''

def clean_env():
    env=os.environ.copy()
    for key in ('VIRTUAL_ENV','PYTHONPATH','PYTHONHOME','COMMANDLINE_ARGS','TORCH_COMMAND',
                'CUDA_VISIBLE_DEVICES','HIP_VISIBLE_DEVICES','ROCR_VISIBLE_DEVICES','HSA_OVERRIDE_GFX_VERSION'):
        env.pop(key,None)
    env.update(PYTHONUTF8="1",PYTHONNOUSERSITE="1")
    return env

def check_gpu(env):
    try:
        r=subprocess.run([str(PY),'-s','-c',PROBE],cwd=APP,env=env,
                         stdout=subprocess.PIPE,stderr=subprocess.STDOUT,encoding='utf-8',errors='replace',timeout=300)
    except subprocess.TimeoutExpired as e:
        raise RuntimeError("ROCm GPU 검사 시간 초과. 재부팅 후 다시 실행하고 AMD 드라이버를 확인하세요.\n"+DRIVER_URL) from e
    lines=r.stdout.splitlines()
    for line in lines:
        if not line.startswith("ROCM_INFO="):
            print(line)
    info=next((x.partition('=')[2] for x in lines if x.startswith("ROCM_INFO=")),None)
    if r.returncode or not info:
        raise RuntimeError("ROCm GPU 연산 확인 실패. CPU로 전환하지 않고 종료합니다.\n"
             "RX 9060 XT용 최신 AMD Adrenalin 드라이버를 설치하고 재부팅한 뒤 다시 실행하세요.\n"
             +DRIVER_URL+"\nDLL 로드 오류라면 Microsoft Visual C++ x64 런타임도 확인하세요.\n"
             "https://aka.ms/vs/17/release/vc_redist.x64.exe")
    card=json.loads(info)
    print(f"  [ROCm OK] {card['name']}   HIP {card['hip']}   PyTorch {card['torch']}",flush=True)
    return card

def free_port(first):
    for i in [first,0]:
        with socket.socket() as s:
            try:
                s.bind((HOST,i))
                return s.getsockname()[1]
            except OSError:
                pass
    raise RuntimeError('사용할 수 있는 로컬 포트가 없습니다.')

def api(url,payload=None,timeout=15):
    data=json.dumps(payload).encode() if payload is not None else None
    req=urllib.request.Request(url,data=data,headers={"Content-Type":"application/json"})
    try:
        with LOCAL.open(req,timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"ComfyUI {e.code} · "+e.read(1024).decode('utf-8','replace')) from e

def start_engine(port,env,card,config):
    args=[str(PY),"-s","-u",r"ComfyUI\main.py","--windows-standalone-build",
          "--disable-auto-launch","--disable-assets","--offline","--disable-all-custom-nodes",
          "--fp32-vae","--listen",HOST,"--port",str(port),"--output-directory",str(OUT),
          "--extra-model-paths-config",str(config)]
    args.extend(["--cuda-device",str(card["index"])])
    return subprocess.Popen(args,env=env,cwd=APP)

def ready(child,endpoint,base,lora):
    deadline=time.monotonic()+360
    while time.monotonic()<deadline:
        if child.poll() is not None:
            raise RuntimeError("ComfyUI 시작 실패. 바로 위 오류 내용을 확인하세요.")
        try:
            stats=api(endpoint+"/system_stats",timeout=4)
        except (OSError,ValueError,RuntimeError):
            time.sleep(1)
            continue
        if not stats.get("devices") or stats["devices"][0].get("type") not in ("cuda","hip"):
            raise RuntimeError("ComfyUI가 AMD GPU를 사용하지 않습니다. 실행을 중단합니다.")
        print("  ComfyUI GPU · "+stats["devices"][0]["name"])
        def match(node,field,file):
            spec=api(endpoint+"/object_info/"+node)[node]["input"]["required"][field]
            opts=spec[0] if isinstance(spec[0],list) else spec[1].get("options",[])
            if file.name not in opts:
                raise RuntimeError("ComfyUI 모델 목록에서 파일을 찾지 못했습니다. "+file.name)
        match("CheckpointLoaderSimple","ckpt_name",base)
        if lora:
            match("LoraLoader","lora_name",lora)
        return
    raise RuntimeError("ComfyUI 시작 대기 시간이 초과되었습니다.")


def graph(params,base,lora):
    if not isinstance(params,dict):
        raise ValueError("생성 설정을 확인하세요.")
    if params.get("mode","normal") not in ("normal","lcm"):
        raise ValueError("생성 모드를 확인하세요.")
    fast=params.get("mode","normal")=="lcm"
    if fast and not lora:
        raise ValueError("LCM-LoRA 파일이 없습니다. 일반 모드를 사용하세요.")
    prompt=params.get("prompt","")
    neg=params.get("negative","")
    if not isinstance(prompt,str) or not isinstance(neg,str) or not prompt.strip() or max(len(prompt),len(neg))>4000:
        raise ValueError("프롬프트는 1~4000자까지 입력할 수 있습니다.")
    def number(k,default,a,b,step=1):
        x=params.get(k,default)
        if type(x) is not int or not a<=x<=b or x%step:
            raise ValueError(f"{k} 입력 범위는 {a}~{b}입니다. 단위는 {step}입니다.")
        return x
    w=number("width",512,384,1024,64)
    h=number("height",512,384,1024,64)
    steps=number("steps",4 if fast else 20,1,80)
    cfg=params.get("cfg",1.5 if fast else 7)
    if type(cfg) not in (float,int) or not 0<=cfg<=30 or not math.isfinite(cfg):
        raise ValueError("CFG는 0~30 범위에서 설정하세요.")
    seed=number("seed",123456,-1,9007199254740991)
    if seed==-1:
        seed=secrets.randbelow(2**32)
    def node(kind,**kwargs):
        return {"class_type":kind,"inputs":kwargs}
    clip=["8" if fast else "1",1]
    g={
      "1":node("CheckpointLoaderSimple",ckpt_name=base.name),
      "2":node("EmptyLatentImage",width=w,height=h,batch_size=1),
      "3":node("CLIPTextEncode",clip=clip,text=prompt.strip()),
      "4":node("CLIPTextEncode",clip=clip,text=neg.strip()),
      "5":node("KSampler",model=["9" if fast else "1",0],seed=seed,steps=steps,cfg=float(cfg),
               sampler_name="lcm" if fast else "euler_ancestral",scheduler="sgm_uniform" if fast else "normal",
               positive=["3",0],negative=["4",0],latent_image=["2",0],denoise=1.0),
      "6":node("VAEDecode",samples=["5",0],vae=["1",2]),
      "7":node("SaveImage",images=["6",0],filename_prefix="ROCm_LCM" if fast else "ROCm_SD15"),
    }
    if fast:
        g["8"]=node("LoraLoader",model=["1",0],clip=["1",1],lora_name=lora.name,strength_model=1.0,strength_clip=1.0)
        g["9"]=node("ModelSamplingDiscrete",model=["8",0],sampling="lcm",zsnr=False)
    return g,seed

PAGE=r'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SD 1.5 · ROCm 스튜디오</title>
<style>
:root{font:15px/1.55 "Segoe UI","Malgun Gothic",sans-serif;color:#202436;background:#f2f4f9;--line:#dde1ed;--accent:#5344cd;--muted:#626983}
*{box-sizing:border-box}body{margin:0}main{width:min(1180px,94%);margin:0 auto;padding:28px 0}
header,.row,.spread,.tag,.actions{display:flex;align-items:center;gap:10px}header,.spread{justify-content:space-between;flex-wrap:wrap}
header{margin-bottom:22px}h1,h2,p{margin:0}h1{font-size:23px;letter-spacing:-.8px}h2{font-size:18px}
.logo{display:grid;place-items:center;background:#27274a;color:white;width:40px;height:40px;border-radius:12px}
a{color:var(--accent);font-weight:600;text-decoration:none}a:hover{text-decoration:underline}
.tag{font-size:13px;color:#15614b;background:#e0f4ea;border-radius:20px;padding:6px 12px;font-weight:600;overflow-wrap:anywhere}
.tag:before{content:"";width:7px;height:7px;border-radius:50%;background:#12a57b}
.grid{display:grid;grid-template-columns:minmax(350px,.89fr) minmax(0,1.11fr);gap:20px}
section{background:#fff;padding:24px;border:1px solid var(--line);border-radius:20px;min-width:0;box-shadow:0 4px 18px #282f5410}
form,section{display:flex;flex-direction:column;gap:17px}form{flex:1}
button,textarea,input{font:inherit;color:inherit;min-width:0}input,textarea{padding:10px 12px;border:1px solid #cfd4e3;border-radius:10px;background:#fcfdff;width:100%;display:block}
input{height:43px;font-variant-numeric:tabular-nums}textarea{resize:vertical;line-height:1.5}
label,.label{font-weight:600;font-size:14px;display:block;margin-bottom:6px}small,.muted{color:var(--muted);font-size:13px;font-weight:400}
button{cursor:pointer;font-weight:600;border:1px solid var(--line);background:white;border-radius:10px;padding:9px 13px;white-space:nowrap}
button:hover{background:#f4f2ff}button:disabled{cursor:default;opacity:.52}button:focus-visible,input:focus,textarea:focus,a:focus-visible{outline:3px solid #b9b1ff;outline-offset:2px}
.link{color:var(--accent);padding:3px 2px;border:none;font-size:13px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}.pair>div,.row>input{min-width:0}
.choices button{padding:12px 8px;text-align:center}.choices small{display:block;margin-top:2px;font-weight:400}
.choices [aria-pressed=true]{border-color:var(--accent);color:var(--accent);background:#f1f0ff;box-shadow:inset 0 0 0 1px var(--accent)}
#generate{margin-top:auto;background:var(--accent);color:#fff;border:0;padding:14px;font-size:16px}#generate:hover{background:#4335b4}
#frame{flex:1;position:relative;display:grid;place-items:center;background-color:#f6f7fb;background-image:radial-gradient(#dbe0ee 1px,transparent 1px);background-size:17px 17px;border:1px solid var(--line);border-radius:14px;overflow:hidden;min-height:350px}
#image{position:absolute;width:100%;height:100%;object-fit:contain}
#empty{text-align:center;color:var(--muted);background:#f6f7fbea;padding:18px;border-radius:16px;max-width:92%}
#empty svg{display:block;margin:0 auto 14px;color:#7874a8}#empty b{color:#454968;display:block;margin-bottom:5px}
#status{font-size:14px;color:#434964;overflow-wrap:anywhere}#status.err{color:#a61f3d}#status.busy:before{display:inline-block;content:"";width:10px;height:10px;margin-right:9px;border-radius:50%;border:2px solid #cdc6fb;border-top-color:var(--accent);animation:spin .9s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}.actions{flex-wrap:wrap}footer{text-align:center;padding-top:18px;font-size:13px;color:var(--muted)}[hidden]{display:none!important}
@media(max-width:820px){main{width:min(94%,600px);padding:16px 0}.grid{grid-template-columns:minmax(0,1fr)}section{padding:17px}header{margin:0 0 15px}h1{font-size:20px}#frame{min-height:0;aspect-ratio:1}.choices small{font-size:12px}.tag{font-size:12px}.pair{gap:9px}button{padding:9px 10px}}
</style>
</head>
<body>
<main>
<header><div class="row"><div class="logo"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 8 12 3 21 8 12 13Z M3 12l9 5 9-5 M3 16l9 5 9-5"/></svg></div><h1>ROCm 스튜디오</h1></div>
<div class="tag" id="gpu"></div><a id="advanced" target="_blank" rel="noopener noreferrer">ComfyUI 열기 ↗</a></header>
<div class="grid">
<section><div class="spread"><h2>이미지 생성</h2><span class="muted">Stable Diffusion 1.5</span></div>
<form id="settings">
<div class="pair choices"><button type="button" id="normal" aria-pressed="true">일반 <small>Euler a · 20스텝</small></button><button type="button" id="lcm" aria-pressed="false">빠르게 <small>LCM · 4스텝</small></button></div>
<div><div class="spread"><label for="prompt">프롬프트</label><button type="button" class="link" id="sample">사과 예제로 초기화</button></div>
<textarea id="prompt" rows="3" required maxlength="4000" spellcheck="false"></textarea></div>
<div><label for="negative">네거티브 프롬프트 <small>선택</small></label><textarea id="negative" rows="2" maxlength="4000" placeholder="제외할 내용을 입력하세요" spellcheck="false"></textarea></div>
<div class="pair"><div><label for="width">너비 <small>px</small></label><input type="number" id="width" min="384" max="1024" step="64" required value="512"></div>
<div><label for="height">높이 <small>px</small></label><input type="number" id="height" min="384" max="1024" step="64" required value="512"></div></div>
<div class="pair"><div><label for="steps">스텝</label><input type="number" id="steps" min="1" max="80" required value="20"></div>
<div><label for="cfg">CFG Scale</label><input type="number" id="cfg" min="0" max="30" step="0.1" required value="7"></div></div>
<div><label for="seed">시드 <small>−1이면 매번 무작위</small></label><div class="row"><input type="number" min="-1" max="9007199254740991" required id="seed" value="123456"><button type="button" id="random">무작위</button></div></div>
<button type="submit" id="generate">이미지 생성</button>
</form></section>
<section id="result"><div class="spread"><h2>생성 결과</h2><div class="actions"><a id="download" hidden>PNG 저장</a><button type="button" class="link" id="folder">결과 폴더 열기</button></div></div>
<div id="frame"><div id="empty">
<svg width="50" height="50" viewBox="0 0 48 48" stroke="currentColor" stroke-width="2.2" fill="none"><rect x="5" y="6" width="38" height="36" rx="7"/><circle cx="17" cy="17" r="4"/><path d="M6 34l9-8 6 5 10-12 12 14"/></svg>
<b id="emptyTitle">첫 이미지를 만들어 보세요</b><small id="hint">‘이미지 생성’을 누르면 사과 예제를 확인할 수 있습니다.</small></div>
<img id="image" hidden alt="생성된 이미지"></div>
<div class="spread"><div id="status" role="status">생성 준비 완료</div><button type="button" class="link" id="reuse" hidden>시드 사용</button></div>
</section></div>
<footer>이미지는 이 PC의 SD-ROCm\output 폴더에 자동 저장됩니다.</footer>
</main>
<script>
'use strict';
const config=__CONFIG__;
const $=id=>document.getElementById(id);
let mode='normal',lastSeed=null;
$('gpu').textContent=config.gpu+' · HIP '+config.hip;
$('advanced').href=config.engine;
$('lcm').disabled=!config.lcm;
if(!config.lcm) $('lcm').querySelector('small').textContent='LCM 파일 없음';
function choose(m){
 mode=m;
 for(const item of ['normal','lcm']) $(item).setAttribute('aria-pressed',String(m===item));
 $('steps').value=m==='normal'?20:4;
 $('cfg').value=m==='normal'?7:1.5;
}
function sample(){
 choose('normal');$('prompt').value=config.apple;$('negative').value='';
 $('seed').value=123456;$('width').value=512;$('height').value=512;
}
sample();
$('normal').onclick=()=>choose('normal');$('lcm').onclick=()=>choose('lcm');
$('sample').onclick=sample;
$('random').onclick=()=>{$('seed').value=-1;};
$('reuse').onclick=()=>{$('seed').value=lastSeed;};
function statusText(text,style=''){$('status').className=style;$('status').textContent=text;}
async function api(path,payload){
 const init=payload===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Local-Key':config.key},body:JSON.stringify(payload)};
 const res=await fetch(path,init);
 const info=await res.json();
 if(!res.ok||info.error) throw new Error(info.error||'요청 실패');
 return info;
}
$('folder').onclick=async()=>{try{await api('/folder',{});}catch(e){statusText(e.message,'err');}};
$('settings').onsubmit=async event=>{
 event.preventDefault();
 if($('generate').disabled)return;
 const fields={mode,prompt:$('prompt').value,negative:$('negative').value};
 for(const k of ['width','height','seed','steps','cfg'])fields[k]=Number($(k).value);
 $('generate').disabled=true;$('generate').textContent='생성 중…';
 $('reuse').hidden=$('download').hidden=$('image').hidden=true;$('empty').hidden=false;
 $('emptyTitle').textContent='이미지를 만들고 있습니다';
 $('hint').textContent='첫 생성은 모델을 불러오는 데 시간이 걸릴 수 있습니다.';
 if(window.matchMedia('(max-width:820px)').matches)$('result').scrollIntoView({behavior:'smooth'});
 const start=Date.now(),elapsed=()=>((Date.now()-start)/1000).toFixed(1)+'초';
 const tick=()=>statusText('요청 처리 중 · '+elapsed(),'busy');
 tick();const timer=setInterval(tick,500);
 try{
  const task=await api('/generate',fields);
  for(;;){
   await new Promise(resolve=>setTimeout(resolve,800));
   const info=await api('/status/'+task.id);
   if(!info.image)continue;
   $('image').src=info.image;await $('image').decode();
   $('empty').hidden=true;$('image').hidden=false;
   $('download').href=info.image;$('download').download=info.filename;$('download').hidden=false;
   lastSeed=task.seed;$('reuse').hidden=false;
   statusText((fields.mode==='lcm'?'LCM':'Euler a')+' · '+fields.steps+'스텝 · 시드 '+task.seed+' · '+elapsed());break;
  }
 }catch(e){
  $('emptyTitle').textContent='생성을 완료하지 못했습니다';
  $('hint').textContent='아래 메시지와 실행 창의 오류를 확인하세요.';
  statusText(e.message==='Failed to fetch'?'실행 창이 열려 있는지 확인하세요.':e.message,'err');
 }finally{
  clearInterval(timer);$('generate').disabled=false;$('generate').textContent='이미지 생성';
 }
};
</script></body></html>'''


def result_path(entry):
    files=entry.get("outputs",{}).get("7",{}).get("images",[])
    if not files:
        for event,data in reversed(entry.get("status",{}).get("messages",[])):
            if event=="execution_error":
                raise RuntimeError(str(data.get("exception_message","GPU 처리 오류"))[:600])
            if event=="execution_interrupted":
                raise RuntimeError("생성이 중단되었습니다.")
        raise RuntimeError("출력 이미지가 없습니다. ComfyUI 실행 창을 확인하세요.")
    f=files[0]
    name=f.get("filename","")
    if f.get("subfolder") or f.get("type")!="output" or not re.fullmatch(r"ROCm_(?:SD15|LCM)_[0-9_]+\.png",name):
        raise RuntimeError("이미지 저장 위치가 올바르지 않습니다.")
    p=(OUT/name).resolve()
    if p.parent!=OUT.resolve() or not p.is_file():
        raise RuntimeError("저장한 이미지를 찾지 못했습니다.")
    return p

class Handler(BaseHTTPRequestHandler):
    timeout=30
    def log_message(self,*args):
        pass
    def reply(self,body,status=200,mime="application/json; charset=utf-8"):
        if not isinstance(body,bytes):
            body=json.dumps(body,ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(body)))
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("X-Frame-Options","DENY")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Cross-Origin-Resource-Policy","same-origin")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(body)

    def dispatch(self,post):
        s=self.server
        if self.headers.get("Host")!=s.authority or self.headers.get("Origin","http://"+s.authority)!="http://"+s.authority:
            return self.reply({"error":"로컬 주소로 접속하세요."},403)
        if post:
            if self.headers.get("X-Local-Key")!=s.key or self.headers.get_content_type()!="application/json":
                return self.reply({"error":"페이지를 새로고침하세요."},403)
            length=int(self.headers.get("Content-Length","0"))
            if not 1<=length<=65536:
                return self.reply({"error":"요청 크기를 확인하세요."},400)
            payload=json.loads(self.rfile.read(length))
            if self.path=="/folder":
                os.startfile(str(OUT))
                return self.reply({"ok":True})
            if self.path=="/generate":
                g,seed=graph(payload,s.base,s.lora)
                job=api(s.endpoint+"/prompt",{"prompt":g},timeout=60)["prompt_id"]
                if not re.fullmatch("[0-9a-f-]{36}",job):
                    raise RuntimeError("생성 번호를 확인할 수 없습니다.")
                s.jobs[job]=(time.monotonic(),None)
                return self.reply({"id":job,"seed":seed})
        else:
            if self.path=="/":
                return self.reply(s.page,200,"text/html; charset=utf-8")
            if self.path=="/favicon.ico":
                return self.reply(b"",204)
            m=re.fullmatch(r"/(status|image)/([0-9a-f-]{36})",self.path)
            if m and m[2] in s.jobs:
                action,job=m.groups()
                start,p=s.jobs[job]
                if action=="status":
                    if p is None:
                        entry=api(s.endpoint+"/history/"+job).get(job)
                        if not entry:
                            if time.monotonic()-start>1800:
                                raise RuntimeError("대기 시간이 길어지고 있습니다. ComfyUI와 결과 폴더를 확인하세요.")
                            return self.reply({"waiting":True})
                        p=result_path(entry)
                        s.jobs[job]=(start,p)
                    return self.reply({"image":"/image/"+job,"filename":p.name})
                if p and p.resolve().parent==OUT.resolve() and not p.is_symlink():
                    return self.reply(p.read_bytes(),200,"image/png")
        return self.reply({"error":"요청을 찾을 수 없습니다."},404)

    def handle_request_method(self):
        try:
            self.dispatch(self.command=="POST")
        except (BrokenPipeError,ConnectionResetError):
            pass
        except Exception as e:
            print("  [UI] "+str(e),flush=True)
            self.reply({"error":str(e)[:800]},400 if isinstance(e,ValueError) else 500)
    do_GET=do_POST=handle_request_method

def make_ui(port,endpoint,card,base,lora):
    s=ThreadingHTTPServer((HOST,port),Handler)
    s.authority=HOST+":"+str(s.server_port)
    s.key=secrets.token_hex(24)
    s.endpoint=endpoint
    s.base,s.lora=base,lora
    s.jobs={}
    s.timeout=.75
    cfg={"key":s.key,"engine":endpoint,"gpu":card["name"],"hip":card["hip"],"lcm":bool(lora),"apple":APPLE}
    s.page=PAGE.replace("__CONFIG__",json.dumps(cfg).replace("<",r"\u003c")).encode("utf-8")
    return s

def run():
    OUT.mkdir(exist_ok=True,parents=True)
    print("\n[1/4] Windows용 ComfyUI AMD 패키지를 확인합니다.",flush=True)
    install()
    print("\n[2/4] ROCm GPU에서 행렬 연산을 테스트합니다.",flush=True)
    env=clean_env()
    card=check_gpu(env)
    print("\n[3/4] 기존 SD 1.5 모델과 LCM-LoRA를 확인합니다.",flush=True)
    base=get_model(False)
    try:
        lora=get_model(True)
    except (OSError,RuntimeError) as e:
        print("  [LCM] "+str(e)+"\n  일반 모드로 시작합니다. 다음 실행 때 LCM을 다시 확인합니다.")
        lora=None
    config=model_paths(base,lora)
    port=free_port(8188)
    endpoint=f"http://{HOST}:{port}"
    print("\n[4/4] ComfyUI와 간편 화면을 시작합니다.",flush=True)
    child=start_engine(port,env,card,config)
    try:
        ready(child,endpoint,base,lora)
        with make_ui(free_port(7860),endpoint,card,base,lora) as ui:
            url="http://"+ui.authority+"/"
            print(f"\n  간편 화면     {url}\n  ComfyUI       {endpoint}/\n  결과 폴더     {OUT}",flush=True)
            print("\n  실행 중에는 이 창을 열어 두세요. 종료하려면 이 창에서 Ctrl+C를 누르세요.",flush=True)
            with contextlib.suppress(Exception):
                webbrowser.open(url,new=2)
            while child.poll() is None:
                ui.handle_request()
            if child.returncode:
                raise RuntimeError(f"ComfyUI 종료 코드 {child.returncode}. 위의 오류 메시지를 확인하세요.")
    finally:
        if child.poll() is None:
            child.terminate()
            try:
                child.wait(timeout=12)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()

def main():
    if os.name!="nt":
        raise RuntimeError("이 파일은 Windows용입니다.")
    import msvcrt
    ROOT.mkdir(exist_ok=True,parents=True)
    with (ROOT/".launcher.lock").open("a+b") as lock:
        if lock.tell()==0:
            lock.write(b"0")
            lock.flush()
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError as e:
            raise RuntimeError("ROCm 설치 또는 실행 창이 이미 열려 있습니다. 기존 창의 간편 화면 주소를 확인하세요.") from e
        run()

if __name__=="__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n종료합니다.")
    except Exception as exc:
        print("\n[오류] "+str(exc)+"\n오류가 계속되면 이 창의 마지막 내용을 확인하세요.",flush=True)
        sys.exit(1)

