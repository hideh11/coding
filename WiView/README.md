# WiView 1.0.0

같은 Wi-Fi에 연결된 Android 11 이상 휴대폰을 Windows 10 또는 11 x64 PC에서 보고 조작합니다. 휴대폰에서 처음 한 번 연결을 승인합니다. USB 연결과 별도 휴대폰 앱 설치는 필요 없습니다.

**[Windows x64용 다운로드](https://raw.githubusercontent.com/hideh11/coding/main/WiView/WiView-1.0.0-Windows-x64.zip)** · [한국어 사용법](WiView-1.0.0-KO.md) · [검증 기록](VERIFICATION.md) · [SHA-256](SHA256SUMS.txt)

## 시작하기

1. ZIP을 푼 뒤 `WiView-1.0.0.exe`를 실행합니다. 기본 브라우저에서 이 PC 전용 설정 창이 열립니다.
2. 휴대폰에서 **설정 → 개발자 옵션 → 무선 디버깅**을 엽니다. 신뢰하는 PC와 개인 네트워크에서만 허용하세요.
3. **페어링 코드로 기기 페어링**을 누르고 팝업에 표시된 주소와 6자리 코드를 WiView에 입력합니다. QR 등록도 지원합니다.
4. **다시 연결** 탭에서 대상 기기를 확인한 뒤 **미러링 시작**을 누릅니다. 자동으로 연결되지 않으면 무선 디버깅 기본 화면의 IP와 포트를 입력합니다. 페어링용 포트와 연결용 포트를 구분하세요.
5. 별도 미러링 창에서 휴대폰을 조작합니다. 우클릭은 뒤로 가기, 휠 클릭은 홈, F11은 전체 화면 전환입니다. 설정 창의 **종료**를 누르고 휴대폰에서 무선 디버깅을 끕니다.

## 작동 방식

- Go 실행 파일에 한국어 설정 화면을 내장했습니다. 로컬 웹 서버는 `127.0.0.1`의 임시 포트만 사용합니다. API는 Host, Origin, 매 실행마다 생성한 세션 키와 JSON 요청을 검사합니다. 설정 창을 새로고침할 수 있게 해당 키는 탭의 세션 저장소에 둡니다. 페어링 코드는 명령행 인수나 WiView 로그에 남기지 않습니다.
- 첫 실행 시 [공식 scrcpy 5.2 Windows ZIP](https://github.com/Genymobile/scrcpy/releases/download/v5.2/scrcpy-win64-v5.2.zip)을 내려받습니다. 미리 받은 동일 ZIP이 실행 파일 옆에 있어도 됩니다. 공식 SHA-256은 `f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa`입니다. 검증한 원본을 `%LOCALAPPDATA%\WiView`에 저장하고, 실행할 때마다 재검증한 뒤 별도 임시 폴더에 풉니다. 공식 패키지는 이 저장소에서 재배포하지 않습니다.
- scrcpy가 휴대폰에 임시 서버를 전송해 화면과 입력을 처리합니다. WiView는 영상을 브라우저나 외부 중계 서버에 전송하지 않습니다. 클립보드 자동 동기화는 꺼져 있습니다. PC 소리 전송은 선택 사항입니다.
- ADB는 WiView용 포트에서 실행되고, 해당 Windows 사용자의 일반 ADB 인증 키와 기기 등록 정보를 사용합니다. WiView에서 **보기 전용**을 선택해도 페어링한 PC의 ADB 권한 자체는 유지됩니다. 등록을 해제하려면 휴대폰의 무선 디버깅에서 해당 PC를 삭제하세요.
- **미러링 중지**는 영상 창을 닫습니다. 설정 탭만 닫으면 진행 중인 미러링은 계속됩니다. 미러링이 없고 설정 창에서 약 150초 동안 응답이 없으면 WiView가 종료됩니다. 즉시 종료하려면 설정 창에서 **종료**를 누르세요.
- 수동 입력은 RFC 1918 사설 IPv4 주소와 포트를 사용합니다. 기기 검색이 막혀도 직접 연결할 수 있지만, 네트워크 자체가 기기 간 통신을 차단하면 연결할 수 없습니다.
- 실행 파일에는 코드 서명이 없습니다. 게시된 해시와 비교할 수 있습니다. 보호된 앱의 화면이나 입력은 제한될 수 있습니다.

## 빌드와 테스트

Go 1.24 이상이 필요합니다. 이 배포본은 Go 1.27.5로 빌드했습니다. Windows x64 PowerShell에서 프로젝트 폴더의 `./build.ps1`을 실행하면 테스트 후 실행 파일을 생성합니다. 명령줄에서도 빌드할 수 있습니다.

```powershell
go test -buildvcs=false ./...
go vet -buildvcs=false ./...
go build -buildvcs=false -trimpath -ldflags="-s -w -H=windowsgui" -o WiView-1.0.0.exe .
```

저장소의 `rsrc_windows_amd64.syso`에는 아이콘과 버전 정보가 들어 있습니다. 아이콘 원본은 `web/mark.svg`이며 PNG 리소스와 메타데이터는 `winres/`에 있습니다. 리소스 재생성에는 `go run github.com/tc-hib/go-winres@v0.3.3 make --arch amd64`를 사용합니다. 테스트 전용 모의 응답은 `_test.go`에만 있고 배포 실행 파일에 들어가지 않습니다.

## 외부 프로젝트

[Genymobile scrcpy](https://github.com/Genymobile/scrcpy)와 [Android Debug Bridge](https://developer.android.com/tools/adb)를 사용합니다. WiView는 독립적으로 만든 실행 도구입니다. 각 외부 도구의 라이선스와 배포 조건은 해당 프로젝트를 따릅니다.
