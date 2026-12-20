@echo off
rem = r"""
setlocal EnableExtensions DisableDelayedExpansion
title SD 1.5 - AMD DirectML and LCM
set "PY311=%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
if not exist "%PY311%" goto :missingpy
"%PY311%" -I -X utf8 -x "%~f0"
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" pause
exit /b %RC%
:missingpy
echo Missing Python 3.11: "%PY311%"
echo Check the installation with py --list-paths
pause
exit /b 1
rem """
# Python 3.11, standard library only.  The batch header calls Python with -x.
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from urllib.parse import urlsplit

BASE = 'v1-5-pruned-emaonly.safetensors'
BASE_SHA = '6ce0161689b3853acaa03779ec93eafe75a02f4ced659bee03f50797806fa2fa'
LCM_SHA = '8f90d840e075ff588a58e22c6586e2ae9a6f7922996ee6649a7f01072333afe4'
LCM_URL = 'https://huggingface.co/latent-consistency/lcm-lora-sdv1-5/resolve/main/pytorch_lora_weights.safetensors'
REPO = 'https://github.com/lshqqytiger/stable-diffusion-webui-amdgpu'
TEST_PROMPT = 'a photo of a single red apple on a wooden table, green leaf, daylight, sharp focus, detailed texture'
MODES = {
    '1': ('일반 20스텝  | DirectML FP32    | 흐림 점검, 권장 시작점', False, True, False),
    '2': ('LCM   4스텝  | DirectML FP32    | 1번이 잘 될 때', True, True, False),
    '3': ('일반 20스텝  | DirectML 기본    | 1번과 정밀도 비교', False, False, False),
    '4': ('LCM   4스텝  | DirectML 기본    | 3번이 잘 될 때', True, False, False),
    '5': ('일반 20스텝  | CPU FP32         | GPU 비교 전용, 매우 느림', False, True, True),
}

def select_mode():
    print('\n  SD 1.5   /   AMD WebUI   /   512 x 512\n')
    for key, (title, *_) in MODES.items():
        print('  [' + key + '] ' + title)
    print('\n  일반 모드는 고정된 사과 사진 프롬프트와 시드로 시작합니다.')
    print('  LCM 모드만 처음 선택할 때 135 MB의 LoRA를 받습니다.')
    print('  모드 변경 시 기존 WebUI 서버를 닫고 이 파일을 다시 실행하세요.\n')
    while True:
        k = input('번호를 선택하세요 [Enter = 1, Q = 종료] > ').strip().lower() or '1'
        if k == 'q':
            return None
        if k in MODES:
            return k

def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def check_root(root):
    for item in ('launch.py','modules/sd_samplers_lcm.py','extensions-builtin/Lora/extra_networks_lora.py'):
        if not (root / item).is_file():
            raise RuntimeError('AMD WebUI 파일을 찾지 못했습니다. ' + str(root / item))
    # Do not execute git.exe from a downloads folder on Windows.
    os.environ["NoDefaultCurrentDirectoryInExePath"] = "1"
    git = shutil.which('git.exe') or shutil.which('git')
    if not git:
        for base in (Path(os.environ.get('ProgramFiles','C:/Program Files')),Path(os.environ['LOCALAPPDATA'])/'Programs'):
            p = base / 'Git/cmd/git.exe'
            if p.is_file():
                git = str(p)
                break
    if not git:
        raise RuntimeError('Git for Windows를 찾지 못했습니다.')
    r = subprocess.run([git, '-C', str(root), 'config','--local','--get','remote.origin.url'],
                       capture_output=True)
    url = r.stdout.decode('utf-8','replace').strip().lower().rstrip('/').removesuffix('.git')
    if r.returncode or url != REPO.lower():
        raise RuntimeError('AMD WebUI 저장소 주소를 확인할 수 없습니다. 예상 주소 ' + REPO)
    venv = root / 'venv-directml-311'
    if not (venv / 'Scripts/python.exe').is_file():
        raise RuntimeError('먼저 기존 Setup-WebUI-AMD.bat로 설치를 완료하세요. ' + str(venv))
    return venv, Path(git)

def find_base(root):
    folder = root / 'models/Stable-diffusion'
    preferred = folder / BASE
    choices = [preferred] + [p for p in folder.rglob('*.safetensors')
        if p != preferred and p.is_file() and 4_250_000_000 <= p.stat().st_size <= 4_290_000_000]
    print('[SD 1.5] 기존 모델의 SHA-256을 검사합니다. 잠시 기다려 주세요.', flush=True)
    for path in choices:
        if path.is_file() and digest(path) == BASE_SHA:
            print('[OK] ' + path.name + ' [6ce0161689]')
            return path
    raise RuntimeError('기존 SD 1.5 모델 파일이 없거나 공식 해시와 다릅니다. 원본은 변경하지 않았습니다.\n'
                       + str(preferred) + '\nhttps://huggingface.co/stable-diffusion-v1-5/'
                       'stable-diffusion-v1-5/resolve/main/' + BASE)

def download_lora(dest):
    print('[LCM] Hugging Face에서 SD 1.5용 LCM-LoRA를 받습니다.', flush=True)
    tmp = None
    try:
        req = urllib.request.Request(LCM_URL, headers={'User-Agent':'SD15-LCM-Launcher/1.0'})
        with urllib.request.urlopen(req, timeout=90) as source:
            if urlsplit(source.geturl()).scheme.lower() != 'https':
                raise RuntimeError('HTTPS 다운로드 주소가 아닙니다.')
            with tempfile.NamedTemporaryFile(dir=dest.parent, prefix='sd15-lcm-', suffix='.part', delete=False) as f:
                tmp = Path(f.name)
                total = 0
                sha = hashlib.sha256()
                last = 0
                while True:
                    block = source.read(1024 * 1024)
                    if not block:
                        break
                    total += len(block)
                    if total > 160_000_000:
                        raise RuntimeError('예상한 LoRA 파일 크기를 초과했습니다.')
                    f.write(block)
                    sha.update(block)
                    if time.monotonic() - last > 0.65:
                        print(f'\r  {total/1_000_000:5.1f} MB / 약 135 MB', end='', flush=True)
                        last = time.monotonic()
        print()
        if sha.hexdigest() != LCM_SHA:
            raise RuntimeError('다운로드한 LoRA의 SHA-256이 일치하지 않아 설치하지 않았습니다.')
        if dest.exists():
            raise RuntimeError('같은 이름의 파일이 생겼습니다. 다시 실행해 주세요.')
        tmp.rename(dest)  # Windows refuses to replace an existing file.
        print('[OK] LCM-LoRA 확인 완료 ' + str(dest))
    finally:
        if tmp is not None:
            tmp.unlink(missing_ok=True)

def ensure_lora(root):
    folder = root / 'models/Lora'
    folder.mkdir(parents=True,exist_ok=True)
    names = ('lcm-sd15','lcm','lcm-lora-sdv1-5','pytorch_lora_weights','lcm-sd15-8f90d840')
    files = [p for p in folder.rglob('*') if p.is_file() and p.suffix.lower() in ('.safetensors','.pt','.ckpt')]
    for name in names:
        matched = [p for p in files if p.stem.lower() == name]
        if len(matched) == 1 and matched[0].suffix.lower() == '.safetensors' and digest(matched[0]) == LCM_SHA:
            print('[OK] 기존 LoRA를 사용합니다. ' + matched[0].name)
            return matched[0].stem
    used = {p.stem.lower() for p in files}
    name = 'lcm-sd15'
    if name in used:
        name = 'lcm-sd15-8f90d840'
    if name in used:
        raise RuntimeError('이미 다른 LoRA가 같은 이름을 사용하고 있습니다. 덮어쓰지 않았습니다.')
    target = folder / (name + '.safetensors')
    download_lora(target)
    return name

def make_profile(path,mode,lora):
    fast = MODES[mode][1]
    if fast and not lora:
        raise ValueError('LCM 모드에 LoRA가 필요합니다.')
    settings = {
        'sd_lora': lora if fast else 'None', 'extra_networks_default_multiplier': 1.0,
        'lora_add_hashes_to_infotext': True, 'onnx_enable': False, 'hide_samplers': [],
        'sd_vae':'None', 'sd_vae_overrides_per_model_preferences':True, 'sd_vae_decode_method':'Full',
        'sd_unet':'None','auto_vae_precision': True, 'CLIP_stop_at_last_layers':1,
        'randn_source':'CPU','live_previews_enable':False, 'samples_format':'png',
        'enable_pnginfo':True, 'samples_save': True, 'samplers_in_dropdown':True,
        'auto_launch_browser':'Local', 'face_restoration': False,
    }
    ui = {}
    for tab in ('txt2img','img2img'):
        prefix = 'customscript/sampler.py/' + tab + '/'
        ui[prefix+'Sampling method/value'] = 'LCM' if fast else 'Euler a'
        ui[prefix+'Schedule type/value'] = 'Automatic'
        ui[prefix+'Sampling steps/value'] = 4 if fast else 20
        ui[tab+'/CFG Scale/value'] = 1.5 if fast else 7.0
        ui[tab+'/Width/value'] = ui[tab+'/Height/value'] = 512
        ui[tab+'/Batch size/value'] = ui[tab+'/Batch count/value'] = 1
        ui['customscript/refiner.py/'+tab+'/Refiner/value'] = False
    ui['txt2img/Hires. fix/value'] = False
    ui['customscript/seed.py/txt2img/Seed/value'] = -1 if fast else 123456
    ui['txt2img/Prompt/value'] = '' if fast else TEST_PROMPT
    ui['txt2img/Negative prompt/value'] = ''
    for filename,obj in [('settings.json',settings),('ui.json',ui)]:
        with (path/filename).open('x',encoding='utf-8') as f:
            json.dump(obj,f,indent=2)

def build_command(venv,base,profile,mode):
    _,_,full,cpu = MODES[mode]
    cmd = [str(venv/'Scripts/python.exe'), '-u', 'launch.py', '--skip-prepare-environment',
           '--ckpt',str(base),'--no-download-sd-model', '--no-prompt-history',
           '--ui-settings-file',str(profile/'settings.json'),'--ui-config-file',str(profile/'ui.json'),
           '--disable-extra-extensions','--autolaunch','--port','7860']
    cmd.extend(['--use-cpu-torch','--use-cpu','all'] if cpu else ['--use-directml'])
    if full:
        cmd.extend(['--no-half','--no-half-vae','--precision','full'])
    return cmd

def main():
    if sys.version_info[:2] != (3,11) or sys.maxsize < 2**32:
        raise RuntimeError('64비트 Python 3.11이 필요합니다.')
    os.chdir(os.environ['USERPROFILE'])
    root = Path(os.environ['USERPROFILE'])/'stable-diffusion-webui-amdgpu'
    mode = select_mode()
    if mode is None:
        return 0
    while True:
        with socket.socket() as sock:
            sock.settimeout(0.5)
            if sock.connect_ex(('127.0.0.1',7860)) != 0:
                break
        print('기존 WebUI가 7860번 포트를 사용 중입니다. 이전 WebUI의 검은 실행 창을 닫으세요.')
        if input('닫은 뒤 Enter를 누르세요. Q는 종료 > ').strip().lower() == 'q':
            return 0
    venv,git = check_root(root)
    base = find_base(root)
    fast = MODES[mode][1]
    lora = ensure_lora(root) if fast else None
    env = os.environ.copy()
    for name in ('COMMANDLINE_ARGS','PYTHONPATH','PYTHONHOME','TORCH_COMMAND','SD_WEBUI_RESTARTING','SD_WEBUI_RESTART'):
        env.pop(name,None)
    env.update(VIRTUAL_ENV=str(venv), VENV_DIR=str(venv), GIT_PYTHON_GIT_EXECUTABLE=str(git),
               PATH=os.pathsep.join([str(venv/'Scripts'),str(git.parent),env.get('PATH','')]))
    tmp = root/'tmp'
    tmp.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=tmp, prefix='sd15-session-',ignore_cleanup_errors=True) as folder:
        profile = Path(folder)
        make_profile(profile,mode,lora)
        cmd = build_command(venv,base,profile,mode)
        print('\n'+ MODES[mode][0])
        if fast:
            print('LCM / 4 steps / CFG 1.5. LoRA 자동 적용. 프롬프트에 태그를 추가하지 마세요.')
        else:
            print('Euler a / 20 steps / CFG 7 / Seed 123456. 그대로 Generate를 눌러 사과를 확인하세요.')
        print('브라우저가 열리면 사용하세요. http://127.0.0.1:7860')
        print('이 창을 열어 두세요. 종료하려면 Ctrl+C를 누르세요.\n',flush=True)
        return subprocess.run(cmd,cwd=root,env=env).returncode

if __name__ == '__main__':
    try:
        sys.exit(main())
    except (KeyboardInterrupt, EOFError):
        print('\n종료합니다.')
    except Exception as exc:
        print('\n[ERROR]',type(exc).__name__,str(exc))
        sys.exit(1)
