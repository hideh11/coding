# Onefolio 1.4.9

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.9-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.4.9-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.9-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.4.9)

Version code 40. The dashboard now uses the common candle renderer for ES and NQ over a rolling week. The cursor follows the selected timestamp. The options analytics page defaults to ES and supports NQ and standard US equity and ETF options from the KIS listing. Futures orders and amendments are disabled. Existing orders can still be cancelled. Closing a futures position requires a separate trading platform.

## Market data and risk calculations

* One-minute and five-minute candles use actual spot OHLC inputs with the carry and valid option offsets from 1.4.8. Longer bars are grouped from available observations. A single overnight mark belongs to just one observation interval. The chart uses Eastern time and a Globex trading date.
* Stock OI is matched by symbol, expiry, strike and option side using the OCC series report. For futures options, use an appropriately licensed Barchart OnDemand account or paste strike, call OI and put OI for one selected expiry. Weekly series coverage depends on the provider. A Barchart request runs only after an explicit tap, using the typed key for that request. There is no persistent key or URL cache for that feed. Each response or paste stays in app memory for up to 24 hours, scoped to one underlying and expiry. No position data is substituted for market open interest.
* Aggregate net gamma is the sum of (call gamma times call OI minus put gamma times put OI) times each listed multiplier. It is a sign convention and does not establish dealer holdings. Multiplying by 0.01 and the squared underlying price gives USD exposure for a one-percent move. Only paired observations contribute. Missing values stay distinct from zero.
* Valuation and aggregate gamma share a volatility per underlying. Stock volatility uses a 30-day window of daily log returns with zero dividend yield assumed. ES and NQ use recent five-minute realized volatility. A selected contract's midpoint IV is shown separately if synchronized bid and ask data permit inversion. Black-76 values futures options with the financing rate as the dividend yield. Quotes for a different index quarter use the front price and remaining carry differential. Annual dividend assumptions for that differential are 1.2% for ES and 0.6% for NQ. Other futures require the exact listed contract or a manual input. The trading calculator uses a 20% volatility fallback and a zero rate if no input is available. No early-exercise premium is modeled.
* Account credentials stay on the broker route. The Android URL policy adds two constrained, headerless GET patterns. Trading and quote handling remain separate. Reference prices do not populate an order ticket.

## Reproduce the release

Extract the patch ZIP. Supply the [signed 1.4.8 APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.8-release.apk) and [Apktool 2.11.1](https://github.com/iBotPeaches/Apktool/releases/tag/v2.11.1). The JAR SHA-256 used here is 56d59c524fc764263ba8d345754d8daf55b1887818b15cd3b594f555d249e2db. The builder checks the base APK checksum. Use Java, Python 3.12 with cryptography, and Node.js 24.

```sh
python build.py Onefolio-1.4.8-release.apk apktool.jar
python sign.py sign unsigned.apk local.apk /path/to/your-signing.p12
python sign.py verify local.apk
```

Use your own identity for a separate build. An in-place update requires the original signing identity. To verify the published release, put both official APKs in the working directory. Install Playwright and Chromium for browser checks. CHROMIUM_PATH can point to a custom Chromium executable.

```sh
set -e
python sign.py verify Onefolio-1.4.9-release.apk Onefolio-1.4.8-release.apk
grep 'Onefolio-1.4.[89]-release.apk$' SHA256SUMS | sha256sum -c -
python native149-tests.py Onefolio-1.4.8-release.apk Onefolio-1.4.9-release.apk apktool.jar
unzip -oq Onefolio-1.4.9-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
```

All 66 Node test files and 9 Chromium test files passed, along with the native policy comparison. A separate replay used public quote and master files. No live KIS account, paid Barchart query, on-device installation or live order was used.
