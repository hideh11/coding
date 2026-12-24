# Onefolio 1.4.0

[Android APK](./Onefolio-1.4.0-release.apk) · [업데이트와 사용법](./Onefolio-1.4.0-KO.md) · [소스 패치와 테스트](./Onefolio-1.4.0-patch.zip)

Android version code 31. This update uses settlement-aware deposits for portfolio allocation and the best bid/ask midpoint for watchlist prices. Order submission, buying power and the selected holdings valuation mode are unchanged.

## Implementation

- `settlement140.js` reads KIS overseas derivatives D+1 deposits, transaction fields and signed stock settlement flows. When the two stock queries have different marks, a contemporaneous KRW valuation may be used if it matches the instruments, quantities, independent cash and account total.
- `allocation140.js` verifies each account separately before aggregating cash. Unverified deposits are kept out of the breakdown. `details140.js` exposes the source balances and pending trades. `changes.py` also checks prior records during display and export.
- `watch140.py` reads best quotes from a single snapshot, recalculates change when the previous close is known and labels last-trade fallbacks. It uses the existing watchlist refresh interval.
- `build.py` checks the exact 1.3.9 APK digest, updates the web assets and release version, and preserves native code.

## Rebuild

Extract the patch ZIP or use [updates/1.4.0](./updates/1.4.0/). Place the original [1.3.9 APK](./Onefolio-1.3.9-release.apk) and the new signed release in the working directory. Use Python 3.12 with cryptography, Node.js 24 and unzip. Keep the signing key outside this repository. Only the original signing identity can produce an in-place update.

```sh
python build.py Onefolio-1.3.9-release.apk
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

## Verify the release

```sh
python sign.py verify Onefolio-1.4.0-release.apk Onefolio-1.3.9-release.apk
unzip -qo Onefolio-1.4.0-release.apk -d extracted
for test in *test*.mjs; do
  node "$test" extracted/assets/www/app.js extracted/assets/www/app.css || exit 1
done
npm install --no-save playwright
npx playwright install chromium
node browser-check.cjs extracted/assets/www
```

The 43 Node test files and four mobile browser scenarios use synthetic data. The browser test runs locally at 360px and 393px with mocked Android bridge traffic. To use a separate Chromium executable set CHROMIUM_PATH. Actual broker responses and installation on Android hardware remain unverified.
