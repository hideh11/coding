# Onefolio 1.5.6

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.6-release.apk) · [한국어 업데이트와 사용 방법](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.5.6-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.6-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.5.6)

Android version code 47. The release uses the same signer as 1.5.5.

## Stock charts

The app now checks Toss Securities first for every chart interval on Korean and US stocks and ETFs when a real Toss connection is configured. The order book, buying power, order checks and destination still follow the selected account. A failed or empty first request can fall back to a compatible KIS account and public data. The chart shows the active feed. Chart refresh and interval changes preserve an edited limit and quantity.

The chart uses adjusted 1m and 1d candles. It requests up to 200 per page and follows the returned cursor with the original time offset. Overlapping rows are de-duplicated. The app uses at most eight intraday pages for US stocks and four for Korean stocks. It reloads the current page every minute while visible and retains recent history in memory. The chart refresh button requests fresh history.

US minutes are labeled at the start of the interval. The trading day begins at 20:00 ET on the preceding date. Day and premarket counts refer to received one-minute candles with positive volume on the latest displayed trading day. Missing US minutes are left out. The official US daily OHLC covers regular hours only. The week and month views use daily data. See the [Toss FAQ](https://openapi.tossinvest.com/openapi-docs/faq.md) and [REST specification](https://openapi.tossinvest.com/openapi-docs/latest/openapi.json).

[Preview with simulated figures](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.5.6-preview.png)

## Stock order screen

Select the order account by tapping the account name or the buying power in its row. A check mark and a colored border indicate the selection. Identical account names use matching numbers on the ticket and confirmation screen. Switching accounts refreshes the quote and limits, while tapping the selected row preserves the entry. Account changes are locked during confirmation. The stock ticket uses the native panel colors, with red for positive and blue for negative returns. Options and order history retain their own account selectors.

## ES and NQ cash-based estimates

The Android dashboard and futures option calculations share one underlying price. Onefolio matches the most recent valid call trade to the latest cash observation available by that instant. It keeps the resulting difference from the cost-of-carry estimate fixed when newer cash prices arrive. A delayed cash observation may refine a previously incomplete match. The timestamp follows the most recent input, and all chart intervals use actual cash-session observation times.

The KIS tick reader requests HHDFO55020200 for verified CME calls. It pairs price and execution time within each row. For unzoned timestamps the reader assumes Korea time based on the public example linked in the release notes. Displayed option prices still use two-sided midpoints. A missing match leaves the cash estimate available, and a temporary request failure can reuse a valid pair for the same signed-in account and contract. No bars are generated during a cash-market closure.

## Options

- Search for an equity or ETF in **옵션 기반 정보**. The max pain chart uses a single OCC snapshot to show minimum intrinsic payouts across all available expiries. Dates are evenly spaced in expiry order. Select a point or zoom into five nearby dates to update the OI, GEX and strike panels. Equal minima form a band. Missing observations leave gaps.
- For a selected strike with a matching standard KIS listing and an eligible derivatives account, call and put IV use two-sided quotes, the underlying price and the same expiry. A missing or stale quote leaves the IV unreported. The app keeps up to 1,024 local observations with the latest reading per contract and trading date. It compares the historical IV change on the volume reference day with the corresponding OI increase.
- Help covers possible opening and closing trades, buyer-initiated trades, hedging, volatility and limitations of aggregate open interest. The model does not identify a dealer's holdings or trade initiator.

## Equities

- Connected Toss Securities accounts are queried first for stock prices. A failed quote can fall back to KIS or public data. The selected order account remains unchanged. Account-specific limits, book requests on the order screen and pre-order checks stay tied to that broker.
- The portfolio cash component for KIS equity accounts uses reported no-margin KRW and available USD buying power. Reference inquiries follow the KIS example inputs for Samsung Electronics and QQQ. Currency conversion is applied once. A missing amount stays unknown and a reported zero remains zero. The broker total and derivative cash keep their prior meaning.
- The order screen lists the selected stock's aggregate shares, unrealized profit and return, and each account's own buying power for the chosen security. Live and simulated positions are separate. Unsupported, incomplete and stale balances cannot silently become complete totals.

## Rebuild and verify

Extract the ZIP and supply the [signed 1.5.5 APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.5-release.apk). Use Python 3.12 with cryptography and Node.js 24. The builder verifies the input checksum. Keep any local signing identity private. Only the original signer can update an official installation.

```sh
python build.py Onefolio-1.5.5-release.apk
python sign.py sign unsigned.apk local.apk /path/to/your-signing.p12
python sign.py verify local.apk
```

For the published release put both official APKs in the extracted directory. The mobile browser check requires Playwright and Chromium. Set CHROMIUM_PATH to use a custom Chromium executable.

```sh
set -e
python sign.py verify Onefolio-1.5.6-release.apk Onefolio-1.5.5-release.apk
grep -E 'Onefolio-1\.5\.[56]-release\.apk$' SHA256SUMS | sha256sum -c -
unzip -oq Onefolio-1.5.6-release.apk -d checked
www=checked/assets/www
for file in *156-tests.mjs; do node "$file" "$www/app.js"; done
for file in *156-play.cjs; do node "$file" "$www"; done
```

The ZIP contains the 1.5.5 to 1.5.6 source changes, the builder, offline adapter and history tests, and a mobile UI test. It uses simulated data. Live broker responses, order transmission and physical device installation were outside the verification run.
