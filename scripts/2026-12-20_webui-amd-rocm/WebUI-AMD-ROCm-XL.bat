@echo off
rem = r"""
setlocal EnableExtensions DisableDelayedExpansion
title ROCm Studio - SD 1.5 and SDXL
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
import threading, itertools, queue, shutil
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

def download(url, path, sha, size, label, notify=None):
    path.parent.mkdir(parents=True,exist_ok=True)
    if path.exists():
        if path.is_file() and file_hash(path)==sha:
            return path
        raise RuntimeError(f"기존 파일의 SHA-256이 달라 덮어쓰지 않았습니다. 파일을 옮긴 후 재시도하세요.\n{path}")
    part = path.with_name(path.name + ".part")
    if part.is_symlink() or path.is_symlink():
        raise RuntimeError("저장 경로가 링크입니다. " + str(path))
    limit=size
    print(f"  {label} 다운로드",flush=True)
    for attempt in range(4):
        offset = part.stat().st_size if part.exists() else 0
        if offset >= size:
            if offset == limit and file_hash(part)==sha:
                part.rename(path)
                return path
            part.unlink()
            offset = 0
        needed=size-offset
        if shutil.disk_usage(path.parent).free < needed:
            raise RuntimeError(f"디스크 공간이 부족합니다. {path.parent}에 {needed/1e9:.2f} GB 이상 필요합니다.")
        if notify:
            notify(offset,size)
        headers = {"User-Agent":"SD-ROCm-Windows/2.0","Accept-Encoding":"identity"}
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
                total=size
                if shutil.disk_usage(path.parent).free < size-offset:
                    raise RuntimeError(f"디스크 공간이 부족합니다. {path.parent}에 {size/1e9:.2f} GB 이상 필요합니다.")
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
                            if notify:
                                notify(n,total)
            print()
            if total and n<total:
                raise OSError("전송 중 연결이 끊어졌습니다.")
            if notify:
                notify(n,size)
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
            if attempt==3 or getattr(e,'errno',0)==28 or getattr(e,'code',0) in (401,404):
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

# Each checkpoint is the standard version, not Lightning or Turbo.
FILES={
    "sd15":(BASE_NAME, BASE_HASH, 4265146304, BASE_URL),
    "real":("RealVisXL_V5.0_fp16.safetensors",
        "6a35a7855770ae9820a3c931d4964c3817b6d9e3c6f9c4dabb5b3a94e5643b80",6938065488,
        "https://huggingface.co/SG161222/RealVisXL_V5.0/resolve/main/RealVisXL_V5.0_fp16.safetensors"),
    "jug":("Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors",
        "c9e3e68f89b8e38689e1097d4be4573cf308de4e3fd044c64ca697bdb4aa8bca",7105348188,
        "https://huggingface.co/RunDiffusion/Juggernaut-XL-v9/resolve/main/Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors"),
    "lcm":("lcm-sd15.safetensors",LORA_HASH,134621556,LORA_URL),
}
PRESETS={
    "sd15":dict(name="SD 1.5",prefix="SD15",size=[512,768],full=[512,768],steps=25,cfg=5.5,
                sampler="euler_ancestral",scheduler="normal",label="Euler a"),
    "real":dict(name="RealVisXL V5.0",prefix="RealVisXL",size=[832,1216],full=[768,1344],steps=30,cfg=5,
                sampler="dpmpp_sde",scheduler="karras",label="DPM++ SDE · Karras"),
    "jug":dict(name="Juggernaut XL v9",prefix="JuggernautXL",size=[832,1216],full=[768,1344],steps=35,cfg=5,
                sampler="dpmpp_2m",scheduler="karras",label="DPM++ 2M · Karras"),
    "lcm":dict(name="SD 1.5 LCM",prefix="LCM",size=[512,768],full=[512,768],steps=4,cfg=1.5,
               sampler="lcm",scheduler="sgm_uniform",label="LCM · SGM Uniform")
}
EXAMPLE="full body photo of an adult woman wearing a navy jacket, cream trousers and white sneakers, standing on a garden path, natural daylight, candid photography"

def model_paths():
    roots={}
    conf={"is_default":True}
    for kind,old in (("checkpoints","Stable-diffusion"),("loras","Lora")):
        managed=ROOT/"models"/kind
        managed.mkdir(parents=True,exist_ok=True)
        paths=[managed, APP/"ComfyUI"/"models"/kind]
        paths.extend(HOME/f/"models"/old for f in ("stable-diffusion-webui-amdgpu","stable-diffusion-webui"))
        roots[kind]=[p for p in paths if p.is_dir()]
        # ComfyUI prepends each default directory. Keep the managed one first.
        conf[kind]="\n".join(p.as_posix() for p in reversed(roots[kind]))
    path=ROOT/"models-rocm-xl.yaml"
    path.write_text(json.dumps({"rocm_studio":conf},ensure_ascii=False,indent=2),encoding="utf-8")
    return path,roots

def node_options(endpoint,key):
    node,field=("LoraLoader","lora_name") if key=="lcm" else ("CheckpointLoaderSimple","ckpt_name")
    info=api(endpoint+"/object_info/"+node,timeout=30)
    spec=info[node]["input"]["required"][field]
    return spec[0] if isinstance(spec[0],list) else spec[1].get("options",[])

class Models:
    """Only verified files are exposed to the graph. Downloads are serialized."""
    def __init__(self,endpoint,roots):
        self.endpoint=endpoint
        self.roots=roots
        self.lock=threading.RLock()
        self.installed={}
        self.status={k:dict(phase="queued",percent=0,detail="확인 대기") for k in FILES}
        self.todo=queue.Queue()
        self.stop=threading.Event()

    def update(self,k,phase,detail,percent=0):
        with self.lock:
            self.status[k]=dict(phase=phase,detail=detail,percent=max(0,min(100,round(percent,1))))
    def snapshot(self):
        with self.lock:
            return self.status.copy()
    def names(self):
        with self.lock:
            return self.installed.copy()
    def retry(self,k):
        with self.lock:
            if not isinstance(k,str) or k not in FILES or self.status[k]["phase"]!="error":
                raise ValueError("이미 준비 중이거나 사용할 수 있는 모델입니다.")
            self.update(k,"queued","재시도 대기")
            self.todo.put(k)

    def find(self,k):
        name,sha,size,_=FILES[k]
        seen=set()
        for root in self.roots["loras" if k=="lcm" else "checkpoints"]:
            for p in itertools.chain([root/name],root.rglob("*.safetensors")):
                try:
                    rel=str(p.relative_to(root))
                    if rel.casefold() in seen or not p.is_file():
                        continue
                    seen.add(rel.casefold())
                    if p.stat().st_size==size:
                        self.update(k,"verify","기존 파일 검사 중")
                        if file_hash(p)==sha:
                            return rel
                except OSError as e:
                    print("  파일 검사 건너뜀",e,flush=True)
        return None

    def activate(self,k,rel):
        self.update(k,"verify","ComfyUI 등록 중",100)
        for attempt in range(6):
            options=node_options(self.endpoint,k)
            actual=next((x for x in options if os.path.normcase(x)==os.path.normcase(rel)),None)
            if actual:
                with self.lock:
                    self.installed[k]=actual
                    self.update(k,"ready","사용 가능",100)
                print("  [OK] "+PRESETS[k]["name"]+" · "+actual,flush=True)
                return
            time.sleep(.7)
        raise RuntimeError("파일 검증은 완료됐지만 ComfyUI에서 찾지 못했습니다. BAT를 다시 실행하세요. "+rel)

    def fetch(self,k):
        name,sha,size,url=FILES[k]
        root=self.roots["loras" if k=="lcm" else "checkpoints"][0]
        path=root/name
        if path.exists() and (path.stat().st_size!=size or file_hash(path)!=sha):
            path=root/(path.stem+"-"+sha[:12]+".safetensors")
        def progress(n,expected):
            if self.stop.is_set():
                raise RuntimeError("다운로드가 중지되었습니다.")
            if n==expected:
                self.update(k,"verify","SHA-256 검사 중",100)
            else:
                self.update(k,"download",f"{n/1e9:.2f} / {expected/1e9:.2f} GB",100*n/expected)
        self.update(k,"download","연결 중")
        f=download(url,path,sha,size,PRESETS[k]["name"],progress)
        self.activate(k,f.name)

    def failed(self,k,e):
        self.update(k,"error",str(e)[:850])
        print("\n  ["+PRESETS[k]["name"]+"] "+str(e),flush=True)

    def worker(self):
        # All locally installed models become usable before any network transfer.
        missing=[]
        for k in FILES:
            if self.stop.is_set():
                return
            try:
                rel=self.find(k)
                if rel is None:
                    missing.append(k)
                    self.update(k,"queued","다운로드 대기")
                else:
                    self.activate(k,rel)
            except Exception as e:
                self.failed(k,e)
        for k in missing:
            self.todo.put(k)
        while not self.stop.is_set():
            try:
                k=self.todo.get(timeout=1)
            except queue.Empty:
                continue
            try:
                rel=self.find(k)
                if rel is None:
                    self.fetch(k)
                else:
                    self.activate(k,rel)
            except Exception as e:
                self.failed(k,e)
            finally:
                self.todo.task_done()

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
            raw=r.read()
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"ComfyUI {e.code} · "+e.read(1024).decode('utf-8','replace')) from e

def start_engine(port,env,card,config):
    args=[str(PY),"-s","-u",r"ComfyUI\main.py","--windows-standalone-build",
          "--disable-auto-launch","--disable-assets","--offline","--disable-all-custom-nodes",
          "--fp32-vae","--listen",HOST,"--port",str(port),"--output-directory",str(OUT),
          "--extra-model-paths-config",str(config)]
    args.extend(["--cuda-device",str(card["index"])])
    return subprocess.Popen(args,env=env,cwd=APP)

def ready(child,endpoint):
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
        node_options(endpoint,"sd15")
        if "CLIPTextEncodeSDXL" not in api(endpoint+"/object_info/CLIPTextEncodeSDXL",timeout=30):
            raise RuntimeError("ComfyUI 내장 SDXL 노드 로드에 실패했습니다. 위의 시작 로그를 확인하세요.")
        return
    raise RuntimeError("ComfyUI 시작 대기 시간이 초과되었습니다.")


FULL=r"(?:\bfull[ _-]?(?:body|length)\b(?![ _-]+(?:armor|suit|tattoo|paint)\b)|\bhead[ _-]to[ _-](?:toe|feet)\b|전신(?:사진|샷|구도)?)"
TIGHT=(r"(?:\b(?:extreme[ _-]+)?close[ _-]?up\b(?:[ _-]+(?:shot|photo))?|\bhead[ _-]?shot\b"
       r"|\b(?:upper[ _-]body|half[ _-]body|waist[ _-]up|chest[ _-]up|bust[ _-]shot|medium[ _-]close[ _-]up|"
       r"head[ _-]and[ _-]shoulders|tight[ _-](?:crop|shot))\b(?:[ _-]+(?:only|shot))?"
       r"|\bportrait\b(?![ _-]+(?:orientation|mode|format|aspect|ratio|lens))|상반신(?:샷|사진)?|얼굴\s*클로즈업|클로즈업)")
def remove_terms(text,pattern,removed):
    def remove(m):
        removed.append(m.group(0))
        return " "
    # Clean simple weighted tags as a unit. Preserve any subject or scene description.
    text=re.sub(r"\(\s*"+pattern+r"(?:\s*:\s*[+-]?[0-9.]+)?\s*\)|"+pattern,remove,text,flags=re.I)
    text=re.sub(r"\(\s*\)"," ",text)
    return ", ".join(v for part in text.split(",") if (v:=re.sub(r"\s+"," ",part).strip()))

def framing(params):
    if not isinstance(params,dict):
        raise ValueError("설정 형식이 잘못되었습니다.")
    prompt=params.get("prompt","")
    neg=params.get("negative","")
    mode=params.get("framing","auto")
    if not isinstance(prompt,str) or not isinstance(neg,str) or max(len(prompt),len(neg))>4000:
        raise ValueError("프롬프트는 각각 4000자 이내로 입력하세요.")
    if mode not in ("auto","full","off"):
        raise ValueError("구도 설정을 확인하세요.")
    detect=re.sub(r"\b(?:no|not|without|avoid)\s+(?:a\s+)?"+FULL,"",prompt,flags=re.I)
    full=mode=="full" or (mode=="auto" and bool(re.search(FULL,detect,re.I)))
    removed=[]
    if full:
        cleaned=remove_terms(prompt,TIGHT,removed)
        cleaned=remove_terms(cleaned,FULL+r"(?:[ _-]+(?:photograph|photo|shot)\b)?",[])
        cleaned=re.sub(r"^(?:(?:photo|photograph|shot|picture)\s+)?of\s+","",cleaned,flags=re.I)
        neg=remove_terms(neg,FULL,removed)
        prompt="(full body photo:1.2), long shot, head to toe, both feet in frame, ground visible below feet"
        if cleaned:
            prompt+=", "+cleaned
        neg=", ".join(filter(None,[neg,"close-up, headshot, upper body only, cropped head, cropped feet, out of frame"]))
    return {"positive":prompt.strip(),"negative":neg.strip(),"full":full,"removed":removed}

def graph(params,available):
    f=framing(params)
    if not params.get("prompt","").strip():
        raise ValueError("프롬프트를 입력하세요.")
    model=params.get("model")
    mode=params.get("mode","normal")
    if model not in ("sd15","real","jug") or mode not in ("normal","lcm"):
        raise ValueError("모델이나 생성 모드를 확인하세요.")
    fast=mode=="lcm"
    if fast and model!="sd15":
        raise ValueError("LCM은 SD 1.5 전용입니다.")
    if model not in available or (fast and "lcm" not in available):
        raise ValueError("선택한 모델이 아직 준비되지 않았습니다.")
    preset=PRESETS["lcm" if fast else model]
    def number(k,default,a,b,step=1):
        x=params.get(k,default)
        if type(x) is not int or not a<=x<=b or x%step:
            raise ValueError(f"{k} 입력 범위는 {a}~{b}입니다. 단위는 {step}입니다.")
        return x
    xl=model!="sd15"
    w0,h0=preset["full" if f["full"] else "size"]
    w=number("width",w0,384,1536 if xl else 1024,64)
    h=number("height",h0,384,1536 if xl else 1024,64)
    if f["full"] and w>=h:
        w,h=w0,h0
    steps=number("steps",preset["steps"],1,100)
    cfg=params.get("cfg",preset["cfg"])
    if type(cfg) not in (float,int) or not 0<=cfg<=30 or not math.isfinite(cfg):
        raise ValueError("CFG는 0~30 범위에서 설정하세요.")
    seed=number("seed",-1,-1,9007199254740991)
    if seed==-1:
        seed=secrets.randbelow(2**32)
    def node(kind,**kwargs):
        return {"class_type":kind,"inputs":kwargs}
    def encode(text):
        if xl:
            return node("CLIPTextEncodeSDXL",clip=["1",1],width=w,height=h,crop_w=0,crop_h=0,
                        target_width=w,target_height=h,text_g=text,text_l=text)
        return node("CLIPTextEncode",clip=["8" if fast else "1",1],text=text)
    g={
      "1":node("CheckpointLoaderSimple",ckpt_name=available[model]),
      "2":node("EmptyLatentImage",width=w,height=h,batch_size=1),
      "3":encode(f["positive"]),
      "4":encode(f["negative"]),
      "5":node("KSampler",model=["9" if fast else "1",0],seed=seed,steps=steps,cfg=float(cfg),
               sampler_name=preset["sampler"],scheduler=preset["scheduler"],
               positive=["3",0],negative=["4",0],latent_image=["2",0],denoise=1.0),
      "6":node("VAEDecode",samples=["5",0],vae=["1",2]),
      "7":node("SaveImage",images=["6",0],filename_prefix="ROCm_"+preset["prefix"]),
    }
    if fast:
        g["8"]=node("LoraLoader",model=["1",0],clip=["1",1],lora_name=available["lcm"],strength_model=1.0,strength_clip=1.0)
        g["9"]=node("ModelSamplingDiscrete",model=["8",0],sampling="lcm",zsnr=False)
    info=dict(f,seed=seed,width=w,height=h,steps=steps,cfg=cfg,name=preset["name"],sampler=preset["label"])
    return g,info

PAGE=r'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ROCm 스튜디오 · SD 1.5 &amp; SDXL</title>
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
.modelSection{margin:0 0 18px;gap:12px;padding:17px 22px}
.models{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.models button{text-align:left;padding:12px 16px;white-space:normal;line-height:1.45}
.models b{font-size:16px}.models small{min-height:20px}.models progress{display:block;width:100%;margin-top:7px;height:5px;accent-color:var(--accent);border:0;border-radius:6px;overflow:hidden}
progress::-webkit-progress-bar{background:#e4e6f2}progress::-webkit-progress-value{background:#7160dd}
.models [data-phase="ready"] small{color:#19765e}.models [data-phase="error"] small,#detail.err{color:#a61f3d}
.models [data-phase="ready"] progress::-webkit-progress-value{background:#31a887}
#detail{white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%}
.algorithm{font-weight:600;color:#5044af;background:#f1f0ff;border-radius:7px;padding:5px 9px;font-size:13px}
input[type="checkbox"]{display:inline-block;vertical-align:middle;margin:0 3px 2px 0;height:17px;width:17px;accent-color:var(--accent)}
#lcmRow{margin:0}select{border-radius:8px;border:1px solid var(--line);font:inherit;color:inherit;background:#fff;padding:5px 10px;font-size:14px}
details{border-radius:10px;background:#f5f6fa;padding:10px 12px;min-width:0;font-size:13px;overflow-wrap:anywhere}
#previewBox{margin-top:8px}summary{color:var(--accent);cursor:pointer;font-weight:600}
.inside{margin-top:8px;display:grid;gap:6px}.inside p{white-space:pre-wrap}
.numbers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.numbers input{padding:7px}
#result{min-width:0}#frame{min-height:430px}.grid{grid-template-columns:minmax(390px,.94fr) minmax(0,1.06fr)}
@media(max-width:820px){.grid{grid-template-columns:minmax(0,1fr)}#frame{min-height:0;aspect-ratio:3/4}.models{gap:7px}.models b{font-size:13px}.models button{padding:9px 7px}.modelSection{padding:13px}.models small{font-size:12px}.numbers{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:490px){.models{grid-template-columns:1fr}.models button{display:grid;grid-template-columns:auto auto;justify-content:space-between;align-items:center;gap:3px 7px;padding:7px 10px}.models progress{grid-column:1/-1;margin:1px 0 0;height:4px}.models small{margin:0;min-height:0}}
</style>
</head>
<body>
<main>
<header><div class="row"><div class="logo"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 8 12 3 21 8 12 13Z M3 12l9 5 9-5 M3 16l9 5 9-5"/></svg></div><h1>ROCm 스튜디오</h1></div>
<div class="tag" id="gpu"></div><a id="advanced" target="_blank" rel="noopener noreferrer">ComfyUI 열기 ↗</a></header>
<section class="modelSection">
<div class="spread"><h2>모델 선택</h2><small>모델을 바꾸면 권장 설정이 적용됩니다.</small></div>
<div class="choices models" role="group" aria-label="모델 선택">
<button type="button" id="pick-sd15" aria-pressed="false"><b>SD 1.5</b><small id="state-sd15">확인 중</small><progress id="bar-sd15" max="100"></progress></button>
<button type="button" id="pick-real" aria-pressed="true"><b>RealVisXL V5.0</b><small id="state-real">확인 중</small><progress id="bar-real" max="100"></progress></button>
<button type="button" id="pick-jug" aria-pressed="false"><b>Juggernaut XL v9</b><small id="state-jug">확인 중</small><progress id="bar-jug" max="100"></progress></button>
</div>
<div class="spread" id="modelNote"><span id="detail" class="muted">로컬 파일을 확인합니다.</span><button type="button" class="link" id="retry" hidden>다시 받기</button></div>
</section>
<div class="grid">
<section><div class="spread"><h2>이미지 생성</h2><button class="link" type="button" id="reset">권장 설정 복원</button></div>
<form id="settings">
<div class="spread"><span id="sampler" class="algorithm"></span><label id="lcmRow" hidden><input type="checkbox" id="lcm"> LCM 4스텝</label></div>
<div><div class="spread"><label for="prompt">프롬프트</label><div class="actions"><button type="button" class="link" id="sample">전신 예시</button><button type="button" class="link" id="apple">사과 예시</button></div></div>
<textarea id="prompt" rows="3" required maxlength="4000" spellcheck="false" placeholder="장면과 인물을 영어로 묘사해 보세요."></textarea></div>
<div><label for="negative">네거티브 프롬프트 <small>선택</small></label><textarea id="negative" rows="2" maxlength="4000" placeholder="제외할 요소를 입력하세요" spellcheck="false"></textarea></div>
<div><div class="spread"><label for="framing">구도 보정</label><select id="framing"><option value="auto">자동 감지</option><option value="full">전신 강조</option><option value="off">원문 그대로</option></select></div>
<details id="previewBox"><summary id="summary">실제 전송 문구 보기</summary>
<div class="inside"><strong>프롬프트</strong><p id="effective"></p><strong>네거티브</strong><p id="effectiveNeg"></p><p class="muted" id="removed"></p></div>
</details></div>
<div class="numbers">
<div><label for="width">너비 <small>px</small></label><input type="number" id="width" min="384" max="1536" step="64" required value="768"></div>
<div><label for="height">높이 <small>px</small></label><input type="number" id="height" min="384" max="1536" step="64" required value="1344"></div>
<div><label for="steps">스텝</label><input type="number" id="steps" min="1" max="100" required value="30"></div>
<div><label for="cfg">CFG</label><input type="number" id="cfg" min="0" max="30" step="0.1" required value="5"></div>
</div>
<div><label for="seed">시드 <small>−1이면 매번 무작위</small></label><div class="row"><input type="number" min="-1" max="9007199254740991" required id="seed" value="-1"><button type="button" id="random">무작위</button></div></div>
<button type="submit" id="generate" disabled>모델 확인 중</button>
</form></section>
<section id="result"><div class="spread"><h2>생성 결과</h2><div class="actions"><a id="download" hidden>PNG 저장</a><button type="button" class="link" id="folder">결과 폴더 열기</button></div></div>
<div id="frame"><div id="empty">
<svg width="50" height="50" viewBox="0 0 48 48" stroke="currentColor" stroke-width="2.2" fill="none"><rect x="5" y="6" width="38" height="36" rx="7"/><circle cx="17" cy="17" r="4"/><path d="M6 34l9-8 6 5 10-12 12 14"/></svg>
<b id="emptyTitle">전신 구도 예시가 준비되어 있습니다</b><small id="hint">사용 가능한 모델을 선택하고 ‘이미지 생성’을 누르세요.</small></div>
<img id="image" hidden alt="생성된 이미지"></div>
<div id="status" role="status">생성 대기 중</div>
<div class="spread" id="resultActions" hidden><button type="button" class="link" id="reuse">시드 사용</button><button type="button" id="another">다른 시드로 다시 생성</button></div>
<details id="resultInfo" hidden><summary>이 이미지에 사용한 설정</summary><div class="inside"><p id="resultParams"></p><strong>프롬프트</strong><p id="resultPrompt"></p><strong>네거티브</strong><p id="resultNeg"></p></div></details>
</section></div>
<footer>이미지는 이 PC의 SD-ROCm\output 폴더에 자동 저장됩니다. PNG에는 생성 설정이 포함됩니다.</footer>
</main>
<script>
'use strict';
const config=__CONFIG__;
const $=id=>document.getElementById(id);
const keys=['sd15','real','jug'];
let current='real',busy=false,lastSeed=null,lastRequest=null,states={},full=false,previewId=0,debounce,version=0;
$('gpu').textContent=config.gpu+' · HIP '+config.hip;
$('advanced').href=config.engine;
const isFast=()=>current==='sd15' && $('lcm').checked;
const preset=()=>config.presets[isFast()?'lcm':current];
function statusText(text,style=''){$('status').className=style;$('status').textContent=text;}
async function api(path,payload){
 const init=payload===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Local-Key':config.key},body:JSON.stringify(payload)};
 const res=await fetch(path,init);
 const info=await res.json();
 if(!res.ok||info.error)throw new Error(info.error||'요청 실패');
 return info;
}
function showModels(){
 for(const k of keys){
  const info=states[k]||{phase:'queued',percent:0,detail:'확인 중'};
  $('pick-'+k).setAttribute('aria-pressed',String(k===current));
  $('pick-'+k).setAttribute('data-phase',info.phase);
  $('state-'+k).textContent=info.phase==='error'?'준비 실패 · 선택하여 확인':info.phase==='download'?info.percent+'% · '+info.detail:info.detail;
  $('bar-'+k).value=info.percent;
 }
 const state=states[current],lora=states.lcm;
 $('lcmRow').hidden=current!=='sd15';
 $('lcm').disabled=lora?.phase!=='ready';
 const lcmError=current==='sd15'&&state?.phase==='ready'&&lora?.phase==='error';
 const errorKey=lcmError?'lcm':state?.phase==='error'?current:null;
 $('retry').hidden=!errorKey;
 $('modelNote').hidden=!errorKey && state?.phase==='ready' && (current!=='sd15'||lora?.phase==='ready');
 $('detail').className=errorKey?'muted err':'muted';
 $('detail').textContent=errorKey?config.presets[errorKey].name+' · '+states[errorKey].detail:
 state?.phase==='ready'?'LCM을 준비하고 있습니다. 일반 모드로 먼저 생성할 수 있습니다.':'모델은 순서대로 준비됩니다. 먼저 준비된 모델을 선택해 사용할 수 있습니다.';
 $('retry').onclick=async()=>{if(errorKey)try{await api('/retry',{model:errorKey});await refresh();}catch(e){statusText(e.message,'err');}};
 const ready=state?.phase==='ready'&&(!isFast()||lora?.phase==='ready');
 $('generate').disabled=busy||!ready;
 $('generate').textContent=busy?'생성 중…':ready?'이미지 생성':state?.phase==='error'?'모델 확인 필요':'모델 준비 중…';
 $('another').disabled=busy;
}
async function refresh(){
 const n=++version;
 try{
  const data=await api('/models');
  if(n!==version)return;
  states=data;showModels();
 }catch(e){if(!busy)statusText('실행 창이 열려 있는지 확인하세요.','err');}
}
function setSize(){
 const [w,h]=preset()[full?'full':'size'];
 $('width').value=w;$('height').value=h;
}
function promptFields(){
 return {prompt:$('prompt').value,negative:$('negative').value,framing:$('framing').value};
}
async function preview(){
 clearTimeout(debounce);
 const id=++previewId;
 const f=await api('/preview',promptFields());
 if(id!==previewId)return false;
 if(full!==f.full){full=f.full;setSize();}
 if(full&&Number($('width').value)>=Number($('height').value))setSize();
 $('summary').textContent=(full?'전신 강조 적용':'원문 유지')+' · 실제 전송 문구 보기';
 $('effective').textContent=f.positive||'없음';
 $('effectiveNeg').textContent=f.negative||'없음';
 $('removed').textContent=f.removed.length?'구도와 충돌해 제외한 표현 · '+f.removed.join(', '):'';
 return true;
}
function checkPreview(){return preview().catch(e=>{statusText(e.message,'err');return false;});}
function delayed(){
 ++previewId;clearTimeout(debounce);
 debounce=setTimeout(checkPreview,180);
}
function apply(){
 const p=preset();
 $('sampler').textContent=p.label;
 for(const id of ['width','height'])$(id).max=current==='sd15'?'1024':'1536';
 $('steps').value=p.steps;$('cfg').value=p.cfg;
 setSize();showModels();return checkPreview();
}
function choose(k){
 current=k;$('lcm').checked=false;
 return apply();
}
for(const k of keys)$('pick-'+k).onclick=()=>choose(k);
$('lcm').onchange=apply;$('reset').onclick=apply;
$('prompt').oninput=delayed;$('negative').oninput=delayed;
$('framing').onchange=checkPreview;
$('sample').onclick=()=>{
 $('prompt').value=config.sample;$('negative').value='';$('framing').value='auto';$('seed').value=-1;
 return apply();
};
$('apple').onclick=async()=>{
 $('prompt').value=config.apple;$('negative').value='';$('framing').value='auto';$('seed').value=123456;
 await apply();$('width').value=$('height').value=current==='sd15'?512:1024;
};
$('random').onclick=()=>{$('seed').value=-1;};
$('reuse').onclick=()=>{$('seed').value=lastSeed;};
$('folder').onclick=async()=>{try{await api('/folder',{});}catch(e){statusText(e.message,'err');}};
async function generate(fields){
 if(busy)return;
 busy=true;showModels();
 $('resultInfo').hidden=$('resultActions').hidden=$('download').hidden=$('image').hidden=true;
 $('empty').hidden=false;$('emptyTitle').textContent='이미지를 만들고 있습니다';
 $('hint').textContent='모델을 처음 불러오거나 바꿀 때는 시간이 더 걸릴 수 있습니다.';
 if(window.matchMedia('(max-width:820px)').matches)$('result').scrollIntoView({behavior:'smooth'});
 const start=Date.now(),elapsed=()=>((Date.now()-start)/1000).toFixed(1)+'초';
 const tick=()=>statusText(config.presets[fields.model].name+' · 생성 대기 또는 처리 중 · '+elapsed(),'busy');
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
   lastSeed=task.seed;lastRequest=fields;$('resultActions').hidden=false;
   $('resultParams').textContent=task.name+' · '+task.sampler+' · '+task.width+' × '+task.height+' · '+task.steps+'스텝 · CFG '+task.cfg+' · 시드 '+task.seed;
   $('resultPrompt').textContent=task.positive;$('resultNeg').textContent=task.negative||'없음';
   $('resultInfo').hidden=false;
   statusText(task.name+' · '+(task.full?'전신 강조 · ':'')+'시드 '+task.seed+' · '+elapsed());break;
  }
 }catch(e){
  $('emptyTitle').textContent='생성을 완료하지 못했습니다';
  $('hint').textContent='아래 메시지와 실행 창을 확인하세요.';
  statusText(e.message==='Failed to fetch'?'실행 창이 열려 있는지 확인하세요.':e.message,'err');
 }finally{
  clearInterval(timer);busy=false;showModels();
 }
}
$('settings').onsubmit=async event=>{
 event.preventDefault();
 if($('generate').disabled||!await checkPreview()||$('generate').disabled)return;
 const fields={...promptFields(),model:current,mode:isFast()?'lcm':'normal'};
 for(const k of ['width','height','seed','steps','cfg'])fields[k]=Number($(k).value);
 await generate(fields);
};
$('another').onclick=()=>lastRequest&&generate({...lastRequest,seed:-1});
$('sample').onclick();
refresh();
const watcher=setInterval(async()=>{
 await refresh();
 if(Object.keys(states).length===4&&Object.values(states).every(x=>x.phase==='ready'))clearInterval(watcher);
},1400);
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
    if f.get("subfolder") or f.get("type")!="output" or not re.fullmatch(r"ROCm_(?:SD15|LCM|RealVisXL|JuggernautXL)_[0-9_]+\.png",name):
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
            if self.path=="/retry":
                s.models.retry(payload.get("model"))
                return self.reply({"ok":True})
            if self.path=="/preview":
                return self.reply(framing(payload))
            if self.path=="/generate":
                g,info=graph(payload,s.models.names())
                with s.submit:
                    model=payload["model"]
                    if s.last_model and s.last_model!=model:
                        api(s.endpoint+"/free",{"unload_models":True,"free_memory":True},timeout=30)
                    job=api(s.endpoint+"/prompt",{"prompt":g},timeout=90)["prompt_id"]
                    if not re.fullmatch("[0-9a-f-]{36}",job):
                        raise RuntimeError("생성 번호를 확인할 수 없습니다.")
                    s.last_model=model
                    s.jobs[job]=(time.monotonic(),None)
                return self.reply(dict(info,id=job))
        else:
            if self.path=="/models":
                return self.reply(s.models.snapshot())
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

def make_ui(port,endpoint,card,models):
    s=ThreadingHTTPServer((HOST,port),Handler)
    s.authority=HOST+":"+str(s.server_port)
    s.key=secrets.token_hex(24)
    s.endpoint=endpoint
    s.models=models
    s.submit=threading.Lock()
    s.last_model=None
    s.jobs={}
    s.timeout=.75
    cfg={"key":s.key,"engine":endpoint,"gpu":card["name"],"hip":card["hip"],"presets":PRESETS,"apple":APPLE,"sample":EXAMPLE}
    s.page=PAGE.replace("__CONFIG__",json.dumps(cfg).replace("<",r"\u003c")).encode("utf-8")
    return s

def run():
    OUT.mkdir(exist_ok=True,parents=True)
    print("\n[1/4] Windows용 ComfyUI AMD 패키지를 확인합니다.",flush=True)
    install()
    print("\n[2/4] ROCm GPU에서 행렬 연산을 테스트합니다.",flush=True)
    env=clean_env()
    card=check_gpu(env)
    print("\n[3/4] 기존 모델 경로와 SDXL 설치 폴더를 등록합니다.",flush=True)
    config,roots=model_paths()
    port=free_port(8188)
    endpoint=f"http://{HOST}:{port}"
    print("\n[4/4] ComfyUI와 간편 화면을 시작합니다.",flush=True)
    models=Models(endpoint,roots)
    child=start_engine(port,env,card,config)
    try:
        ready(child,endpoint)
        print("\n기존 파일을 먼저 검사한 뒤 없는 모델만 받습니다. XL 두 파일은 합계 약 14.04 GB입니다.",flush=True)
        with make_ui(free_port(7860),endpoint,card,models) as ui:
            threading.Thread(target=models.worker,name="model-setup",daemon=True).start()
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
        models.stop.set()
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

