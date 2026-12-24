# Onefolio 1.4.1

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.1-release.apk) · [업데이트와 사용법](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.1-KO.md) · [소스 패치와 테스트](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.4.1)

Android version code 32. This release adds optional background balance recording, date-based history cleanup, editable news keywords, and seven chart intervals. Intraday charts through one hour can show the venue's current calendar day or the full retrieved window. The watchlist continues to use the best bid and ask when both are available.

## Implementation

- `AssetService.java`, `native.py` and `background141.py` connect a non-exported Android dataSync foreground service to the active WebView. A main-thread timer and inexact alarm share one deadline. No credentials are passed to the service. Recording requires the original unlocked session, stops with the task, and respects the [Android service timeout](https://developer.android.com/develop/background-work/services/fgs/timeout).
- `history141.py` applies a strict Korea-time cutoff and requires confirmation. The active live account group is the default scope. Other groups require a separate selection.
- `news141.py` keeps local keywords separate from watchlist membership. `charts141.py` maps periods, handles paged data and resamples OHLCV when necessary.
- `build.py` verifies the base APK digest and preserves the other resources. Run all commands from the extracted patch directory. The original 1.4.0 APK is a required input.

## Build

Use Java 21, Python 3.12 with cryptography, Node.js 24 and unzip. Put these tools in a separate directory named tools. The table lists the versions and filenames used for this build.

| Tool | Filename |
| --- | --- |
| [Apktool 2.11.1](https://github.com/iBotPeaches/Apktool/releases/download/v2.11.1/apktool_2.11.1.jar) | apktool.jar |
| [R8 8.6.27 with D8](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.6.27/r8-8.6.27.jar) | r8.jar |
| [Eclipse compiler 3.39.0](https://repo.maven.apache.org/maven2/org/eclipse/jdt/ecj/3.39.0/ecj-3.39.0.jar) | ecj-3.39.0.jar |
| Android SDK platform 35 | android.jar |

Download the [1.4.0 base APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.0-release.apk). Maintain the signing identity separately. Only the original signer can build an in-place update.

```sh
python build.py Onefolio-1.4.0-release.apk tools
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

## Verify the published APK

```sh
python sign.py verify Onefolio-1.4.1-release.apk Onefolio-1.4.0-release.apk
unzip -qo Onefolio-1.4.1-release.apk -d extracted
python mobile141-tests.py tools/ecj-3.39.0.jar AssetService.java
npm install --no-save playwright
npx playwright install chromium
export CHROMIUM_PATH="$(node -p 'require("playwright").chromium.executablePath()')"
for test in *test*.mjs; do
  node "$test" extracted/assets/www/app.js extracted/assets/www/app.css || exit 1
done
for test in browser-check.cjs settings-news141.cjs charts141-play.cjs; do
  node "$test" extracted/assets/www || exit 1
done
```

The 47 Node test files, JVM service tests and mobile browser checks use synthetic data. The published APK was also verified using Android apksigner. Device installation, power management and live broker responses require on-device testing.
