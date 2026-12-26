# CueNote for Android · 1.0.0

유튜브 영상과 대사를 동시에 보면서 필요한 부분을 다시 듣는 안드로이드 앱입니다. 기본 화면은 한국어이며 전사된 음성은 원래 언어로 표시합니다.

[서명된 APK 받기](https://raw.githubusercontent.com/hideh11/coding/main/CueNote/releases/CueNote-1.0.0.apk) · [한국어 사용 안내](CueNote-1.0.0-KO.md) · [검증과 개선 기록](VALIDATION.md)

## 사용하기

1. Android 8.0 이상 기기에 APK를 설치합니다. Android 시스템 WebView를 최신으로 업데이트하세요.
2. YouTube에서 **공유 → CueNote**를 선택하거나 복사한 주소를 붙여 넣고 **영상 열기**를 누릅니다.
3. 아래 세 방법 중 하나로 스크립트를 만듭니다. 이미 저장한 대사가 있으면 파형 버튼으로 다시 열 수 있습니다.
4. 대사를 누르면 해당 줄 처음부터 재생됩니다. **가가** 메뉴에서 크기를 13~34px로 조절하거나 **누른 단어부터 재생**을 켤 수 있습니다. WebVTT 단어 시각이 있으면 해당 시각을 사용하고 없으면 문자 위치로 추정합니다. 왼쪽 시각은 언제나 줄 처음으로 이동합니다.
5. 돋보기로 검색하거나 위쪽 저장 버튼으로 전체 대사를 복사하고 TXT 또는 SRT 파일로 저장합니다.

| 방식 | 동작과 조건 |
| --- | --- |
| 링크로 자동 전사 | [개인 Gemini API 키](https://aistudio.google.com/apikey)가 필요합니다. 공개 동영상의 주소를 Gemini로 보내며 전사 시작을 누른 후에만 호출합니다. 사용량에 따라 비용이 발생할 수 있습니다. |
| 기기에서 받아쓰기 | Android 12 이상에서 기기 내 음성 인식과 해당 언어팩을 지원해야 합니다. 사용자가 동의한 후 스피커로 재생되는 구간을 마이크로 인식합니다. 주변 소리, 기기 상태, 광고에 영향을 받습니다. |
| 파일 또는 대사 가져오기 | 2 MB 이하 UTF-8 SRT, VTT, 시간 표시가 있는 TXT 또는 복사한 스크립트를 읽습니다. API 키와 마이크 권한이 필요 없습니다. |

영상 길이를 파악한 뒤에는 최대 8시간까지 300초 이내의 구간으로 나눕니다. 잘린 응답에 대해서는 영상 한 편당 최대 4회 추가 요청합니다. 길이를 모를 때는 전체 영상에 대해 1회 요청합니다. 긴 영상은 먼저 잠시 재생해 길이를 확인하세요. 작업을 중지하더라도 이미 보낸 요청에 대한 요금은 부과될 수 있습니다. 완성된 구간은 남습니다.

## 저장과 권한

- 공식 YouTube IFrame 플레이어를 사용하며 영상 재생에는 인터넷이 필요합니다. 외부 재생을 제한한 영상은 원본 YouTube 앱에서 확인할 수 있습니다. 다른 동영상을 보려면 새 링크를 공유하세요.
- 대사, 제목, 재생 위치, 표시 설정은 앱 내부에 저장됩니다. **최근 영상 → 편집**으로 영상 기록을 삭제할 수 있습니다.
- Gemini 키의 기본 보관 기간은 현재 앱 실행 중입니다. 저장을 선택하면 Android Keystore에서 관리하는 키로 암호화합니다. 설정에서 지울 수 있습니다. 키는 재생 화면에 전달되지 않습니다.
- 기기 받아쓰기에만 마이크 권한을 요청합니다. 음성 파일을 보관하지 않으며 앱이 백그라운드로 이동하면 기기 받아쓰기를 종료합니다. 내보내기는 Android 파일 선택기를 사용합니다.
- 영상과 대사를 사용할 권한을 확인하세요. 인식된 내용과 시점은 원음과 다를 수 있습니다.

## 소스 빌드

Android Studio에서 이 디렉터리를 엽니다. Android Gradle Plugin 8.8.2, Gradle 8.10.2, JDK 17, Android SDK 35 조합으로 구성했습니다. 로컬 Gradle을 쓰면 이 폴더에서 다음 명령으로 디버그 APK를 만들 수 있습니다.

```sh
gradle :app:assembleDebug
```

배포용 APK는 Linux용 [build-apk.sh](build-apk.sh)로 빌드했습니다. Android SDK Platform 35 및 Build Tools 35.0.0, Java 21, ECJ 3.39.0, zip이 필요합니다. 다음 환경 변수는 파일이나 디렉터리의 절대 경로로 지정합니다.

| 변수 | 경로 |
| --- | --- |
| BUILD_TOOLS | Android SDK의 build-tools/35.0.0 |
| ANDROID_JAR | Android SDK의 platforms/android-35/android.jar |
| ECJ_JAR | org.eclipse.jdt의 ecj-3.39.0.jar |
| KEYSTORE | 저장소 밖의 개인용 PKCS12 파일 |
| STOREPASS_FILE | 비밀번호만 한 줄 담은 비공개 파일 |
| KEY_ALIAS | 인증서 별칭. 기본값은 cuenote |

```sh
bash build-apk.sh
```

서명된 파일은 build/apk에 생성됩니다. 개인 서명 자료는 배포 소스에 포함되지 않습니다. 직접 서명한 파일은 서명이 다른 배포판 위에 업데이트로 설치할 수 없습니다.

## 테스트

```sh
node --test tests/*.test.js
npm install --no-save --package-lock=false playwright
CHROMIUM_PATH=/usr/bin/chromium node --test tests/ui.cjs
```

UI 검증에는 로컬 Chromium과 모의 응답을 씁니다. 실제 동영상, 음성 녹음, 개인 API 키는 테스트에 사용하지 않습니다.

## 관련 자료

- [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference)
- [YouTube 플레이어 요구 사항](https://developers.google.com/youtube/terms/required-minimum-functionality)
- [YouTube 자막 접근 권한](https://developers.google.com/youtube/v3/docs/captions/download)
- [Gemini YouTube URL 지원 범위](https://ai.google.dev/gemini-api/docs/video-understanding#youtube)
- [Gemini API 요금표](https://ai.google.dev/gemini-api/docs/pricing)
- [Android SpeechRecognizer](https://developer.android.com/reference/android/speech/SpeechRecognizer)
