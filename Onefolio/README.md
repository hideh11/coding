# Onefolio 1.4.5

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.5-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.5-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.5-patch.zip) · [Source changes](updates/1.4.5)

Android version code 36. Open 시장 소식 → 뉴스 and submit a ticker or topic to search Korean and English news. Choose 24 hours, 7 days or 30 days. The calendar adds Treasury auctions and weekly oil and natural gas release dates. The news panel includes links to original sources and shows the latest available official data. Availability depends on the network and external feeds.

## Implementation

- The versioned folder and patch archive contain incremental source changes and reproducible test fixtures for the exact [signed 1.4.4 release](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.4-release.apk). The public endpoints are listed in `sources145.json` and the dated US Treasury schedule in `treasury145.json`.
- `changes145.py` integrates the calendar and React controls. `market145.js` handles RSS validation, headline deduplication, Treasury data, and Eastern time conversion. `energy145.js` only accepts the expected EIA weekly time series and units.
- `feeds145.js` limits official data concurrency and keeps drafts and saved lists local. Explicit searches and topic selections use Google News. Google and agency requests carry no brokerage credentials. `native145.py` restricts the additional network routes to fixed government URLs and bounded Google News RSS queries with GET, no user headers, no request body and no redirects.
- The included calendar covers Treasury auctions through May 4, 2027 and weekly EIA releases through December 2027. Check agency announcements for revisions. Users must confirm orders and balances with their broker.

## Rebuild

Unpack the patch ZIP. Use Python 3.12 with cryptography, Node.js 24, Java 21 and [Apktool 2.11.1](https://github.com/iBotPeaches/Apktool/releases/tag/v2.11.1). The builder checks the SHA-256 of the base and tool before applying the patch. Place the signed base and Apktool jar in the extracted directory.

```sh
python build.py Onefolio-1.4.4-release.apk apktool.jar
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

Use your own RSA identity for an independent build. Updating a previous installation requires the original signing identity. Compare the published APK to the base with `python sign.py verify Onefolio-1.4.5-release.apk Onefolio-1.4.4-release.apk`. The release checksum is in [SHA256SUMS](SHA256SUMS).

## Verification

Use Playwright with Chromium for the browser tests. Set CHROMIUM_PATH to the browser executable if needed. All packaged tests use fixtures and require no broker access. Run from the extracted patch directory.

```sh
set -e
unzip -oq Onefolio-1.4.5-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
python - <<'PY'
import json, subprocess
with open("sources145.json") as f:
    urls = list(json.load(f).values())
subprocess.run(["python", "native145-tests.py", "Onefolio-1.4.4-release.apk", "apktool.jar", *urls, "--built", "Onefolio-1.4.5-release.apk"], check=True)
PY
```

The test suite covers calendar and RSS parsing, mobile layouts, keyword persistence, transport restrictions, failure states and existing brokerage behavior with mock responses. Live-device installation and real orders are outside this verification.
