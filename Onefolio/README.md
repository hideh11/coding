# Onefolio 1.5.2

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.2-release.apk) · [한국어 업데이트와 사용 방법](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.5.2-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.2-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.5.2)

Android version code 43. This release uses the same signing certificate as 1.5.1.

## Equity option charts

Open **옵션 기반 정보**, choose a US equity or ETF and select an expiry. SPY and QQQ are shortcuts. ES and NQ have been removed from this screen. Dashboard futures charts and the derivatives order screen retain their previous behavior.

- Drag the OI or GEX plot vertically, tap a strike or return to spot. The row selection persists during scrolling. Tap a level card to jump to a candidate support, resistance, directional OTM gamma concentration or minimum intrinsic payout level.
- Use the 5, 20 and 60 observation windows to compare an expiry or a selected strike. The comparison includes matched series only. Locally retained records begin on first lookup. Repeated observations on a trading date replace the previous values.
- Inspect the five largest positive OTM changes and check a selected strike against its own historical volume. The Korean help explains thresholds, price and OI combinations, gaps, expiration effects and limitations.
- OCC Series Search supplies open interest. An ET lookup date is paired with the prior trading close. The downloadable report lacks a settlement timestamp and may lag. The app never reconstructs absent OI. Yahoo Finance daily option volume can fall back to an exact listed KIS option when a suitable account is connected. Option volume data does not set an order price.
- GEX uses historical volatility, standard 100-share contracts and an assumed call-positive, put-negative sign. Dealer positions are unobserved. All levels and thresholds are descriptive. See the Korean guide for the formulas and examples.

## Build and verify

Extract the patch ZIP and supply the unmodified [1.5.1 APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.1-release.apk). Use Python 3.12 with cryptography and Node.js 24. The builder checks the base APK digest. Use your own certificate for a separate build. Updating the installed official app requires the original signing identity.

```sh
python build.py Onefolio-1.5.1-release.apk
python sign.py sign unsigned.apk local.apk /path/to/your-signing.p12
python sign.py verify local.apk
```

For the published release, place both official APKs beside the extracted patch. Install Playwright and Chromium. Set CHROMIUM_PATH to a Chromium executable to enable the IndexedDB persistence test as well.

```sh
set -e
python sign.py verify Onefolio-1.5.2-release.apk Onefolio-1.5.1-release.apk
grep -E 'Onefolio-1\.5\.[12]-release\.apk$' SHA256SUMS | sha256sum -c -
unzip -oq Onefolio-1.5.2-release.apk -d checked
www=checked/assets/www
for file in *152-tests.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *152-play.cjs; do node "$file" "$www"; done
```

The public package includes the complete changes for this version, four focused Node test files and three mobile browser test files. The full local suite passed 76 Node and 15 browser files. Additional checks replayed public data and simulated broker responses. No live broker account, order transmission or physical device installation was used.
