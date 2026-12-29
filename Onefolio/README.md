# Onefolio 1.4.6

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.6-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.6-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.6-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.4.6)

Android version code 37 removes the standalone **현재 보유 주식** subtotal above the chart in **내 자산**. It previously appeared when holdings existed without a current chart sample. The portfolio total, chart allocation, per-position values, cash, and retry message are unchanged. The native code, data storage, network requests, and order handling are identical to [1.4.5](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.5-KO.md).

## Rebuild

Unpack the patch ZIP. Place the [signed 1.4.5 base](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.5-release.apk) in the same directory. Use Python 3.12 with cryptography and Node.js 24. The builder checks the base checksum and modifies the stock subtotal component, its two CSS rules and the release metadata.

```sh
python build.py Onefolio-1.4.5-release.apk
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

Use your own RSA identity for an independent build. Updating an installed version requires the original signing identity. To check the published build against the base, run the following commands in the directory containing both APKs and the extracted patch.

```sh
python sign.py verify Onefolio-1.4.6-release.apk Onefolio-1.4.5-release.apk
grep 'Onefolio-1.4.[56]-release.apk$' SHA256SUMS | sha256sum -c -
```

## Verification

Install Playwright with Chromium for browser testing. Set CHROMIUM_PATH for a custom Chromium executable. All tests use synthetic inputs. No broker connection is required.

```sh
set -e
unzip -oq Onefolio-1.4.6-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
```

All 59 Node test files and 5 browser test files passed. The new assets146-play.cjs test reproduces a missing second balance, checks for removal of the extra subtotal, and exercises total and position currency toggles at 360px and 393px. Tests also cover complete and partial balances, current and historical charts, and navigation. Physical device installation and live accounts were outside the test scope.
