# Onefolio 1.4.2

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.2-release.apk) · [업데이트와 사용법](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.2-KO.md) · [소스 패치와 테스트](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.4.2)

Android version code 33. Asset recording now follows CME Globex ES/NQ trading hours. The app stops scheduled balance requests and its foreground recording service during weekends, daily maintenance, full holidays and early closes. It retains the selected cadence and shows the next open in Korea time. Users can still refresh balances during closures.

## Implementation

- `calendar142.js` builds Chicago-time sessions with separate IANA timezone conversion for each open and close. Review the embedded 2026 and 2027 exceptions against [CME notices](https://www.cmegroup.com/trading-hours) when publishing updates. Later dates use recurring rules. Unscheduled closures are outside the offline calendar.
- `schedule142.js` and `changes142.py` guard the foreground timer, bridge callbacks and persistence. A response must start and finish in the same open session to become a history entry.
- `AssetService.java` stops the service at the close and reserves a session callback at reopening. A live hidden WebView can resume through inexact alarms, subject to Android restrictions. The foreground service can start when the Activity is visible. No new permissions or account storage are required.
- `build.py` verifies the 1.4.1 APK hash. `native.py` rebuilds the recorder and keeps the existing Activity hooks. Run the following commands from the extracted patch directory.

## Build

Use Java 21, Python 3.12 with cryptography, Node.js 24 and unzip. Put these tools in a separate directory named tools. The table lists the versions and filenames used for this build.

| Tool | Filename |
| --- | --- |
| [Apktool 2.11.1](https://github.com/iBotPeaches/Apktool/releases/download/v2.11.1/apktool_2.11.1.jar) | apktool.jar |
| [R8 8.6.27 with D8](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.6.27/r8-8.6.27.jar) | r8.jar |
| [Eclipse compiler 3.39.0](https://repo.maven.apache.org/maven2/org/eclipse/jdt/ecj/3.39.0/ecj-3.39.0.jar) | ecj-3.39.0.jar |
| Android SDK platform 35 | android.jar |

Download the [1.4.1 base APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.1-release.apk). Maintain the signing identity separately. Only the original signer can build an in-place update.

```sh
python build.py Onefolio-1.4.1-release.apk tools
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

## Verify the published APK

```sh
python sign.py verify Onefolio-1.4.2-release.apk Onefolio-1.4.1-release.apk
unzip -qo Onefolio-1.4.2-release.apk -d extracted
python mobile142-tests.py tools/ecj-3.39.0.jar AssetService.java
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

The 49 Node test files, JVM service tests and mobile browser checks use synthetic data. The published APK was also verified using Android apksigner. Device installation, power management and live broker responses require on-device testing.
