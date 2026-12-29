# Onefolio 1.4.7

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.7-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.7-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.7-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.4.7)

Version code 38 removes the holdings panel from the dashboard. Holdings remain available under 내 자산 and in the trading screens. The dashboard now lists gold and WTI crude futures between the indices and the watchlist. Tap a row to open its chart.

## Quotes

The dashboard requests Yahoo Finance GC=F and CL=F prices in USD independently every 30 seconds while visible. Public data may be delayed and can represent a different delivery month from an individual contract. A missing price or change is displayed as a dash. The requests use the existing public GET route and carry no broker credentials. The native code, account storage and order logic are unchanged.

## Rebuild

Extract the patch ZIP and place the [signed 1.4.6 base APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.6-release.apk) alongside the sources. Use Python 3.12 with cryptography and Node.js 24. The builder checks the exact base checksum. The file changes147.py applies the dashboard edits and integrates commodities147.js.

```sh
python build.py Onefolio-1.4.6-release.apk
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

Use your own RSA identity for an independent build. Updating an installed version requires the original signing identity. To verify the distributed release, run these commands with both APKs in the working directory.

```sh
python sign.py verify Onefolio-1.4.7-release.apk Onefolio-1.4.6-release.apk
grep 'Onefolio-1.4.[67]-release.apk$' SHA256SUMS | sha256sum -c -
```

## Verification

Install Playwright with Chromium for browser tests. Set CHROMIUM_PATH to select a custom Chromium binary. The included tests run offline with synthetic responses.

```sh
set -e
unzip -oq Onefolio-1.4.7-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
```

All 60 Node test files and 6 browser test files passed. Coverage includes position visibility, quote updates after 30 seconds, failure isolation, Android request paths, charts, and mobile widths from 320 to 768 pixels. Separate runs replayed public quote and daily chart responses. Physical phone installation and live trading were outside the test scope.
