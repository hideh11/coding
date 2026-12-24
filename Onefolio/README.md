# Onefolio 1.3.9

[Android APK](./Onefolio-1.3.9-release.apk) · [업데이트 내용과 사용 방법](./Onefolio-1.3.9-KO.md) · [소스 패치와 테스트](./Onefolio-1.3.9-patch.zip)

This update keeps the package and signing identity of 1.3.8 and advances the Android version code to 30. It reads USD securities in foreign currency and KRW totals separately. KRW and USD stock deposits and derivatives cash now come from broker fields. Missing cash remains unknown. Records from earlier versions remain available as totals. Existing order submission and order-limit logic are unchanged.

## Build and verify

Extract the patch ZIP or work in [updates/1.3.9](./updates/1.3.9/). Copy the exact signed 1.3.8 APK and the signed 1.3.9 APK from the Onefolio folder into the working directory. Use Python 3.12 with cryptography, Node.js 24 and unzip.

```sh
python sign.py verify Onefolio-1.3.9-release.apk Onefolio-1.3.8-release.apk
unzip -qo Onefolio-1.3.9-release.apk -d extracted
for test in *test*.mjs; do
  node "$test" extracted/assets/www/app.js extracted/assets/www/app.css || exit 1
done
```

The separate mobile browser test uses Playwright with Chromium. It serves the release bundle on a virtual local origin and supplies simulated Android and KIS responses. Set CHROMIUM_PATH to use a specific Chromium executable.

```sh
npm install --no-save playwright
npx playwright install chromium
node browser-check.cjs extracted/assets/www
```

Rebuild from the unmodified [1.3.8 release](./Onefolio-1.3.8-release.apk) in the patch directory. Keep signing material outside the project. Only the matching certificate can update an existing installation.

```sh
python build.py Onefolio-1.3.8-release.apk
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

## Source map

- `stocks139.js` and `load139.js` handle KIS currency, amount checks, independent USD records and per-currency deposits.
- `positions139.js` and `chart139.py` implement allocation, missing values, versioned history and CSV exports.
- `details139.js` and `details139.css` render the account breakdown.
- `changes.py` applies these changes to the 1.3.8 web bundle. `build.py` checks the base APK hash, updates release metadata and preserves the existing native code.

Tests use synthetic data. Actual Android installation and broker connections have not been tested.
