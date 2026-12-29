# Onefolio 1.4.8

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.8-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.8-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.8-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.4.8)

Version code 39 adds a one-week dashboard chart for each of the two nearest unexpired quarterly CME index futures. Tap S&P 500 선물 (ES) or 나스닥 100 선물 (NQ) for the chart. Drag to inspect prices and Eastern times. Spot indices, gold and WTI keep their existing charts.

## Data and limitations

The dashboard series is indicative. Never use it for placing orders or marking account balances. The trading screen, account storage, and native app code are unchanged. No broker credentials are sent to public quote providers.

* The visible dashboard refreshes every 30 seconds. It keeps a rolling seven-day window, with up to five public cash trading sessions. Observations are not a continuous overnight tape. The change percentage uses the prior modeled cash-session close.
* The inputs are the S&P 500 and Nasdaq-100 spot indices. Completed five-minute pairs with the corresponding ES or NQ reference month give a rolling median of up to nine normalized futures bases. Otherwise the model uses the 13-week bill yield and annual dividend assumptions of 1.2% for ES and 0.6% for NQ. Historical bill closes enter on the next day. Missing inputs may leave gaps.
* With an unlocked live KIS overseas derivatives account (08), the app checks listed calls on the same underlying future in expiry order, through the seventh Chicago calendar day. It scans strikes in ascending order, up to six quote requests per index per cycle. Subsequent cycles resume the search and recheck the lowest strike. It requires positive two-sided size, a noncrossed book, a uniquely recent timestamp and a plausible midpoint. A quote without a UTC offset must have exactly one recent interpretation in Seoul, Chicago or UTC. Real venue timestamps should be confirmed on device.
* The Black-76 inversion uses the call midpoint, its own expiration, a recent realized volatility estimate (20% fallback) and the bill rate (zero if unavailable). An observation within six minutes of a model point can affect subsequent points for up to 30 minutes, capped at the option expiry. An overnight observation stands alone. No past option book is inferred from the latest quote. The device keeps at most one observation per five-minute bucket per root for the current contract. Only observed quotes are retained. No account identifiers appear in that history.

## Rebuild

Extract the patch ZIP and place the [signed 1.4.7 base APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.7-release.apk) alongside the sources. Use Python 3.12 with cryptography and Node.js 24. The builder checks the exact base checksum. The file changes148.py integrates fair148.js, feed148.js, option148.js, panel148.js and panel148.css.

```sh
python build.py Onefolio-1.4.7-release.apk
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

Use your own RSA identity for an independent build. Updating an installed version requires the original signing identity. To verify the distributed release, run these commands with both APKs in the working directory.

```sh
python sign.py verify Onefolio-1.4.8-release.apk Onefolio-1.4.7-release.apk
grep 'Onefolio-1.4.[78]-release.apk$' SHA256SUMS | sha256sum -c -
```

## Verification

Install Playwright with Chromium for browser tests. Set CHROMIUM_PATH to select a custom Chromium binary. The included tests run offline with synthetic responses.

```sh
set -e
unzip -oq Onefolio-1.4.8-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
```

All 62 Node test files and 7 browser test files passed. Tests cover contract selection, expiration and holiday boundaries, quote validation, midpoint inversion, delayed or unavailable references, one-week retention, mobile layout (320 to 768 pixels) and existing features. A separate replay used public chart responses, the KIS futures and options masters, and simulated option books. There was no on-device installation, live account query or order submission.
