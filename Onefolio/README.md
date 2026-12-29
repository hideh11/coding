# Onefolio 1.5.0

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.0-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.5.0-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.0-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.5.0)

Version code 41. ES and NQ share a front price across the dashboard, option analytics and the option valuation panel. Futures orders and amendments remain disabled. Existing orders can be cancelled. Closing a futures position requires a separate platform.

## Cash-index futures charts

* Apply the cost of carry to each spot candle with the prevailing 13-week bill rate and annual dividend assumptions of 1.2% for ES and 0.6% for NQ. Only the underlying spot index and interest rate enter the baseline. No delayed ES or NQ futures quotes are blended in.
* Choose eligible calls on the same front contract by increasing expiration and strike, starting with same-day expiry and searching up to seven days. Invert the two-sided midpoint through Black-76. Subtract the most recent cash-based theoretical close and add the resulting single point offset to every OHLC field in the rolling week. Each refresh uses the unadjusted series. The displayed history therefore changes with the current midpoint and is unsuitable for replaying historical executions.
* With no usable KIS overseas derivatives account or quote, use the baseline alone. Reject stale, crossed, mismatched and implausible books. Keep broker credentials on broker routes. The percentage move compares the latest value with the previous cash close at theoretical carry for the active trading date.
* The Today view labels the latest available New York cash session by date. Merge an official close into the final cash bar, including early closes. Never turn isolated overnight quotes into candles. A selected timestamp stays fixed on refresh.

## Other features retained

* Stock OI is matched by symbol, expiry, strike and option side using the OCC series report. For futures options, use an appropriately licensed Barchart OnDemand account or paste strike, call OI and put OI for one selected expiry. Weekly series coverage depends on the provider. A Barchart request runs only after an explicit tap, using the typed key for that request. There is no persistent key or URL cache for that feed. Each response or paste stays in app memory for up to 24 hours, scoped to one underlying and expiry. No position data is substituted for market open interest.
* Aggregate net gamma is the sum of (call gamma times call OI minus put gamma times put OI) times each listed multiplier. It is a sign convention and does not establish dealer holdings. Multiplying by 0.01 and the squared underlying price gives USD exposure for a one-percent move. Only paired observations contribute. Missing values stay distinct from zero.
* Valuation and aggregate gamma share a volatility per underlying. Stock volatility uses a 30-day window of daily log returns with zero dividend yield assumed. ES and NQ use recent five-minute realized volatility. A selected contract's midpoint IV is shown separately if synchronized bid and ask data permit inversion. Black-76 values futures options with the financing rate as the dividend yield. Quotes for a different index quarter use the front price and remaining carry differential. Annual dividend assumptions for that differential are 1.2% for ES and 0.6% for NQ. Other futures require the exact listed contract or a manual input. The trading calculator uses a 20% volatility fallback and a zero rate if no input is available. No early-exercise premium is modeled.
* Account credentials stay on the broker route. Trading and quote handling remain separate. Reference prices do not populate an order ticket.

## Reproduce the release

Extract the patch ZIP. Supply the [signed 1.4.9 APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.4.9-release.apk). The builder checks the base APK checksum. Use Python 3.12 with cryptography, and Node.js 24.

```sh
python build.py Onefolio-1.4.9-release.apk
python sign.py sign unsigned.apk local.apk /path/to/your-signing.p12
python sign.py verify local.apk
```

Use your own identity for a separate build. An in-place update requires the original signing identity. To verify the published release, put both official APKs in the working directory. Install Playwright and Chromium for browser checks. CHROMIUM_PATH can point to a custom Chromium executable.

```sh
set -e
python sign.py verify Onefolio-1.5.0-release.apk Onefolio-1.4.9-release.apk
grep -E 'Onefolio-1\.(4\.9|5\.0)-release\.apk$' SHA256SUMS | sha256sum -c -
unzip -oq Onefolio-1.5.0-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
```


All 67 Node test files and 10 Chromium test files passed. Additional replays used public index data, rates, instrument listings and simulated option books. Verification covered signer continuity, version code, unchanged native code and resource alignment. No live KIS account, on-device installation or real orders were used.
