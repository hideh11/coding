# Onefolio 1.4.4

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.4-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.4-KO.md) · [Patch source and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.4.4)

Android version code 35. An account can now show its independently retrieved cash when the gap between the sum of positions and cash and the reported account total is at most 0.5% of the absolute total. The existing KRW 1 allowance remains for rounding. The app preserves the broker cash and account total, so allocation percentages may add up to slightly more or less than 100%.

## Implementation

- `changes144.py` applies one per-account rule to current cash, stock balances, option deposits, charts, recorded snapshots and CSV. Separate accounts cannot offset errors. Unavailable, incomplete or stale cash stays unverified.
- Stock settlement candidates are compared by absolute discrepancy. An uncorroborated consolidated FX valuation retains its original strict check. Derivatives retain D+1 priority when available.
- `cash144-tests.mjs` covers both sides of the 0.5% boundary, historical records, charts, CSV and account isolation. `sources144-tests.mjs` checks candidate selection and supplemental balances. `browser-check.cjs` runs six synthetic portfolios at two mobile widths.
- The build verifies the [previous release](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.3-KO.md) by SHA-256. It preserves native bytecode, market hours, position quantities, credentials and order submission behavior.

## Rebuild

Download [the signed 1.4.3 base](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.3-release.apk) and [the 1.4.4 patch](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.4-patch.zip). Extract the patch and run the following commands from that directory. Tested with Python 3.12, cryptography, Node.js 24 and unzip.

```sh
python build.py Onefolio-1.4.3-release.apk
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

The signing utility supports a single RSA identity. Only the original signing identity can update an existing installation. For the distributed APK, compare it with the prior signer using `python sign.py verify Onefolio-1.4.4-release.apk Onefolio-1.4.3-release.apk`.

## Verification

The test fixtures use simulated balances, trades and Android bridge responses. They require no brokerage credentials. The mobile tests use Playwright with Chromium. Set `CHROMIUM_PATH` if needed. Run from the extracted patch folder.

```sh
set -e
unzip -oq Onefolio-1.4.4-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
```

For a before and after comparison, extract the base into a separate folder and run `node cash144-tests.mjs base/assets/www/app.js --legacy`. The same test without the flag checks the corrected release. Device installation and a live broker session are outside this test suite.
