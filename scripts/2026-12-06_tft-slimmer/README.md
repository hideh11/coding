# TFT Slimmer

[한국어](#한국어) · [English](#english)

## 한국어

Windows PowerShell 5.1에서 TFT 독립 클라이언트의 패키지 용량을 조회하고, 필요할 때 파일을 삭제합니다. 대상은 `Teamfight Tactics\Live\TFT\Content\Paks` 바로 아래의 `.pak`, `.ucas`, `.utoc` 파일입니다.

> **삭제 전에 확인하세요.** 라이엇 클라이언트가 누락된 파일을 감지하면 롤을 실행하거나 업데이트할 때 복구를 요구할 수 있습니다. TFT 파일을 다시 받으면 확보한 공간도 줄어듭니다.

### 1. 다운로드 및 용량 조회

1. [TFT-Slimmer.ps1](./TFT-Slimmer.ps1)을 열고 오른쪽 위의 **Download raw file** 버튼으로 저장합니다.
2. 파일 탐색기에서 저장한 폴더를 열고 주소창에 `powershell`을 입력한 뒤 Enter를 누릅니다.
3. 아래 명령으로 대상 폴더, 파일 목록, 합계 용량을 확인합니다. 기본 모드인 `Scan`은 조회만 합니다.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\TFT-Slimmer.ps1
```

**디지털 서명 오류가 발생하면** 다운로드한 파일의 출처와 내용을 확인한 후 아래 명령을 한 번 실행하고 조회를 다시 시도합니다.

```powershell
Unblock-File -LiteralPath .\TFT-Slimmer.ps1
```

**설치 경로를 찾지 못하거나 여러 설치본이 감지되면** 아래 예시의 경로를 실제 `Teamfight Tactics` 또는 그 아래 `Live` 폴더의 전체 경로로 바꿉니다. 이 경로에서 삭제하려면 아래 명령 끝에 `-Mode Clean`을 추가합니다.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\TFT-Slimmer.ps1 -TftPath 'D:\Games\Teamfight Tactics'
```

### 2. 패키지 삭제 및 복구

롤과 TFT를 종료하고 작업 표시줄의 알림 영역에서 라이엇 클라이언트도 완전히 종료합니다.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\TFT-Slimmer.ps1 -Mode Clean
```

표시된 폴더와 목록을 확인합니다. 대문자 `TFT`를 입력하고 Enter를 누르면 **목록의 파일이 휴지통을 거치지 않고 영구 삭제**됩니다. Enter만 누르면 취소됩니다.

- `Deleted`는 삭제된 파일 수와 용량, `Skipped`는 처리하지 못한 파일 수입니다. `Drive free space change`는 작업 중 드라이브 전체의 여유 공간 변화량입니다.
- TFT를 다시 플레이하려면 라이엇 클라이언트에 로그인한 뒤 **프로필 → 설정 → 전략적 팀 전투 → 복구**를 선택합니다. [라이엇 복구 안내](https://support.riotgames.com/en-us/riot/connectivity/riot-client-full-repair-tool)

## English

Use Windows PowerShell 5.1 to check how much space the standalone TFT client’s packages use and optionally delete them. The script targets only `.pak`, `.ucas`, and `.utoc` files directly inside `Teamfight Tactics\Live\TFT\Content\Paks`.

> Riot Client may detect missing packages and require a repair when you launch or update League of Legends. Downloading the TFT packages again will use the space you freed.

### 1. Download and scan

1. Open [TFT-Slimmer.ps1](./TFT-Slimmer.ps1) and select **Download raw file** in the upper right.
2. Open the download folder in File Explorer, type `powershell` in the address bar, and press Enter.
3. Run the command below to see the target folder, file list, and total size. The default `Scan` mode is read-only.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\TFT-Slimmer.ps1
```

**If PowerShell reports that the script is not digitally signed**, review the file and its source, then run this command once and retry the scan.

```powershell
Unblock-File -LiteralPath .\TFT-Slimmer.ps1
```

**If the script finds no installation or more than one**, replace the example path with the full path to your `Teamfight Tactics` folder or its `Live` subfolder. To clean up this installation, append `-Mode Clean` to the command below.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\TFT-Slimmer.ps1 -TftPath 'D:\Games\Teamfight Tactics'
```

### 2. Delete and restore packages

Close League of Legends and TFT, then exit Riot Client from the system tray.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\TFT-Slimmer.ps1 -Mode Clean
```

Check the folder and file list. Type `TFT` in uppercase and press Enter to **permanently delete the listed files without sending them to the Recycle Bin**. Press Enter alone to cancel.

- `Deleted` shows the number and total size of deleted files. `Skipped` counts files left unprocessed. `Drive free space change` measures the change in available space across the entire drive during cleanup.
- To play TFT again, sign in to Riot Client and select **Profile → Settings → Teamfight Tactics → Repair**. [Riot repair guide](https://support.riotgames.com/en-us/riot/connectivity/riot-client-full-repair-tool)
