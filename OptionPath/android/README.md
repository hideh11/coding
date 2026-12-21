# Android shell

Android 8.0(API 26) 이상을 지원하는 Java WebView 앱입니다. 모든 계산 화면과 계산 엔진은 APK에 포함되며, 공개 데이터 조회만 네트워크를 사용합니다.

## 빌드

Linux 또는 Windows WSL2에서 Python 3와 JDK 17 이상을 설치한 뒤 프로젝트 루트에서 실행합니다.

```sh
python3 tools/build_android.py
```

공식 Google SDK 35와 빌드 도구를 프로젝트 바깥 `../android-toolchain`에 내려받고 배포본 `dist/OptionPath-1.0.0.apk` 및 SHA-256 파일을 만듭니다. SDK 배포 파일의 공식 체크섬을 확인합니다. SDK 사용에는 Android SDK 라이선스가 적용됩니다.

서명키는 프로젝트 바깥 `../private-optionpath-signing`에 처음 한 번 생성합니다. 이 디렉터리와 비밀번호는 절대 공개 저장소·배포 ZIP에 포함하지 않습니다. 다음 버전에서는 동일한 키를 유지하고 Manifest의 versionCode와 versionName을 올립니다.

```sh
python3 tools/build_android.py --signing /private/optionpath-signing --output dist/OptionPath-1.0.0.apk
```

## 네트워크 경계

웹 페이지는 APK 내부 자산에서만 로드합니다. 외부 웹 페이지는 시스템 브라우저로 열고, 외부 JavaScript는 WebView에서 실행하지 않습니다. HTTP·리디렉션·임의 호스트·임의 경로·파일 접근을 금지합니다. HTTPS 요청만 정확한 공급원 호스트와 허용 경로로 전송합니다. 시세는 JSON으로, 미국 재무부 금리는 지정된 XML 엔드포인트에서 조회합니다. XML은 `{text: 원문}`으로만 넘기며 Java에서 외부 엔티티를 해석하지 않습니다.

- `OptionNative.request(url, requestId, token)` → `OptionNativeResponse(requestId, {ok, status, data, error})`
- 선택적 토큰은 `api.marketdata.app`의 Authorization 헤더에만 전달하고 네이티브 저장소나 로그에 기록하지 않습니다.
- `OptionNative.saveText(filename, text)`는 Android 문서 저장 창으로 CSV/JSON/TXT를 내보냅니다. 저장 권한은 필요하지 않습니다.
- 앱 권한은 인터넷 접근 한 가지입니다. 인증정보 백업 방지를 위해 Android 자동 백업을 끕니다.

## 정책 검증

```sh
mkdir -p /tmp/optionpath-policy
java com.sun.tools.javac.Main -d /tmp/optionpath-policy android/src/main/java/com/optionpath/app/NetworkPolicy.java android/tests/NetworkPolicyTest.java
java -cp /tmp/optionpath-policy com.optionpath.app.NetworkPolicyTest
```

이 검사는 정상 공급원 요청 7종과 공격·오입력 19종을 검증합니다. APK 빌드 시 Android 컴파일, 서명 검증, ZIP 정렬 검증도 자동 수행합니다. 실기기 설치·렌더링·네트워크 동작은 별도로 확인해야 합니다.
