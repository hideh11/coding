# Onefolio 1.5.1

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.1-release.apk) · [한국어 업데이트 안내](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.5.1-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.1-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.5.1)

Version code 42. In-place upgrade from 1.5.0 using the same signing certificate.

## Open interest and gamma exposure

The default is SPY. Open the options information tab, choose a ticker and an expiration, and switch between OI and GEX. Puts appear on the left and calls on the right. Touch the largest levels or the current price to center the chart, or tap a strike for exact values. American equity and ETF chains come from the OCC Series Search report, based on previous settlement. OCC identifiers are chart-only. No mapping into KIS orders is performed.

ES and NQ use the listed front-month options and the same underlying as the dashboard. Select a date, then connect a licensed Barchart OnDemand key for that query. The provider may omit weekly series. Keys are not persisted. Results remain in memory for up to 24 hours per underlying and expiry. The previous summary, manual table, theoretical prices and quote panels have been removed. SPY and QQQ data never populate ES or NQ charts.

## Portfolio and contract search

- Both portfolio screens add up signed unrealized position profits once, using the available KRW conversion rate. Partial results are flagged. Tapping a stock opens its order screen with the matching account and verifies the security without placing a trade.
- Cash is restricted to deposits directly reported by the broker. Foreign derivatives use the next-day TKR field with the current TKR field as fallback. Asset weights use the sum of the available components. The native total remains distinct. Legacy records retain their original contents, with historical cash of uncertain origin and allocation percentages hidden in charts and exports.
- Contract search is available without broker login. Blank strikes include all strikes for the selected month, paginated by tens for stock options. Master downloads are validated before caching and retry once. A missing futures master no longer blocks the options list. Modern WebViews use native raw DEFLATE. The bundled pako 2.1.0 fallback includes the MIT and zlib notices in pako-inflate-2.1.0.js.

## Option marks

* All option marks, including those for KRX, US equity and futures options, come from a two-sided best bid and offer in a single response. Reject non-positive, crossed or malformed prices and levels with an explicit zero quantity. Apply the verified contract scale before taking the midpoint. Leave unavailable marks blank.
* Ignore the legacy choice of option pricing basis. The watchlist, position valuation, P/L, trading header and order book center all use the midpoint. The daily change is hidden without an independent previous close. Prior trades, broker-supplied current prices, cached balance prices and theoretical values never replace missing market quotes.
* For KIS overseas options, read bid, ask and contract metadata from opt-price. Use validated levels from opt-asking-price for depth. Read domestic quotes from inquire-asking-price. Preserve order history, fills, average cost, historical candlesticks and ordinary stock and futures semantics.
* Retain user-edited limits. The normal submission and tick checks still apply. A displayed midpoint can be between two permissible ticks.
* Revalue the option component once, with a sign for long or short positions. Suppress incomplete account marks and skip incomplete automatic snapshots. Unavailable multiplier or FX data may prevent a full valuation even when a premium can be displayed.

## Cash-index futures charts

* Apply the cost of carry to each spot candle with the prevailing 13-week bill rate and annual dividend assumptions of 1.2% for ES and 0.6% for NQ. Only the underlying spot index and interest rate enter the baseline. No delayed ES or NQ futures quotes are blended in.
* Choose eligible calls on the same front contract by increasing expiration and strike, starting with same-day expiry and searching up to seven days. Invert the two-sided midpoint through Black-76. Subtract the most recent cash-based theoretical close and add the resulting single point offset to every OHLC field in the rolling week. Each refresh uses the unadjusted series. The displayed history therefore changes with the current midpoint and is unsuitable for replaying historical executions.
* With no usable KIS overseas derivatives account or quote, use the baseline alone. Reject stale, crossed, mismatched and implausible books. Keep broker credentials on broker routes. The percentage move compares the latest value with the previous cash close at theoretical carry for the active trading date.
* The Today view labels the latest available New York cash session by date. Merge an official close into the final cash bar, including early closes. Never turn isolated overnight quotes into candles. A selected timestamp stays fixed on refresh.

## Other features retained

* Aggregate net gamma is the sum of (call gamma times call OI minus put gamma times put OI) times each listed multiplier. It is a sign convention and does not establish dealer holdings. Multiplying by 0.01 and the squared underlying price gives USD exposure for a one-percent move. Only paired observations contribute. Missing values stay distinct from zero.
* Valuation and aggregate gamma share a volatility per underlying. Stock volatility uses a 30-day window of daily log returns with zero dividend yield assumed. ES and NQ use recent five-minute realized volatility. Black-76 values futures options with the financing rate as the dividend yield. Quotes for a different index quarter use the front price and remaining carry differential. Annual dividend assumptions for that differential are 1.2% for ES and 0.6% for NQ. Other futures require the exact listed contract or a manual input. The trading calculator uses a 20% volatility fallback and a zero rate if no input is available. No early-exercise premium is modeled.
* Account credentials stay on the broker route. Trading and quote handling remain separate. Reference prices do not populate an order ticket.

## Reproduce the release

Extract the patch ZIP. Supply the [signed 1.5.0 APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.0-release.apk). The builder checks the base APK checksum. Use Python 3.12 with cryptography, and Node.js 24.

```sh
python build.py Onefolio-1.5.0-release.apk
python sign.py sign unsigned.apk local.apk /path/to/your-signing.p12
python sign.py verify local.apk
```

Use your own identity for a separate build. An in-place update requires the original signing identity. To verify the published release, put both official APKs in the working directory. Install Playwright and Chromium for browser checks. CHROMIUM_PATH can point to a custom Chromium executable.

```sh
set -e
python sign.py verify Onefolio-1.5.1-release.apk Onefolio-1.5.0-release.apk
grep -E 'Onefolio-1\.5\.[01]-release\.apk$' SHA256SUMS | sha256sum -c -
unzip -oq Onefolio-1.5.1-release.apk -d checked
www=checked/assets/www
for file in *test*.mjs; do node "$file" "$www/app.js" "$www/app.css"; done
for file in *.cjs; do node "$file" "$www"; done
```


All 72 Node test files and 13 Chromium test files passed in the complete local suite. This public package includes a reduced test set of 25 Node files and one browser test and omits fixtures containing simulated authentication data. The release APK and all build sources are unchanged. Offline KIS fixtures deliberately give the last and balance prices values far from the midpoint. Separate regression replays also exercised public contract masters, equity and index data, OCC open interest, and simulated broker quotes. No live broker or paid Barchart account, order submission or phone installation was used.
