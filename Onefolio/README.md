# Onefolio 1.4.3

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.3-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.3-KO.md) · [Source patch and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.4.3)

Android version code 34. This release updates how Onefolio reads Korean Investment & Securities US equity executions and deposits. Existing Android service code, the market calendar, storage format and order submission logic are unchanged.

## Implementation

- `equity143.py` reads executed quantities from CTRP6504R, checks the KRW and foreign-currency responses against TTTS3012R, and handles paginated responses.
- `fills143.js` checks recent US executions using TTTS3035R. It ignores unfilled quantities and repeated rows. An unmatched purchase appears separately from confirmed positions. Execution prices can supply a missing average only for a corroborated new holding. `retry143.js` schedules two bounded foreground refreshes during an open market session.
- `cash143.js` reconciles independent deposit and settlement fields against each account total. `deriv143.py` checks OTFM1411R consolidated KRW deposits, D+1 and receivables. `display143.js` keeps partial and unsettled balances separate from verified percentages and history.
- `changes143.py` applies these changes to the exact 1.4.2 bundle. `build.py` verifies the input hash, updates the Android manifest and build metadata, checks JavaScript syntax and preserves native bytecode. The source archive is incremental and contains no private signing material.

## Rebuild

Download [the signed 1.4.2 base](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.2-release.apk) and [the 1.4.3 patch](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.3-patch.zip). Extract the patch and run the following commands from that directory. Tested with Python 3.12, cryptography, Node.js 24 and unzip.

```sh
python build.py Onefolio-1.4.2-release.apk
python sign.py sign unsigned.apk local.apk /path/to/private-signing.p12
python sign.py verify local.apk
```

The signing utility supports a single RSA identity. Only the original signing identity can update an existing installation. For the distributed APK, compare it with the prior signer using `python sign.py verify Onefolio-1.4.3-release.apk Onefolio-1.4.2-release.apk`.

## Verification

The test fixtures use simulated balances, trades and Android bridge responses. They require no brokerage credentials. The mobile tests use Playwright with Chromium. Set `CHROMIUM_PATH` if needed. Run from the extracted patch folder.

```sh
set -e
unzip -oq Onefolio-1.4.3-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
```

For a before and after comparison, extract the base into a separate folder and run `node combined143-tests.mjs base/assets/www/app.js --legacy`. The same test without the flag checks the corrected release. Device installation and a live broker session are outside this test suite.

## Reference

- [KIS execution balance](https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/overseas_stock/inquire_present_balance)
- [KIS foreign holdings](https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/overseas_stock/inquire_balance)
- [KIS execution history](https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/overseas_stock/inquire_ccnl)
- [KIS derivatives deposits](https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/overseas_futureoption/inquire_deposit)
- [Previous release and market calendar](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.2-KO.md)
