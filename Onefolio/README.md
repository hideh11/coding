# Onefolio 1.5.13

[Android APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.13-release.apk) · [한국어 업데이트와 사용 방법](https://github.com/hideh11/coding/blob/main/Onefolio/Onefolio-1.5.13-KO.md) · [Patch ZIP](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.13-patch.zip) · [Source changes and tests](https://github.com/hideh11/coding/tree/main/Onefolio/updates/1.5.13)

Android version code 54. The release uses the same signer as 1.5.12.

## What changed in 1.5.13

Open **내 자산 → 보유 종목 → 주식**. The list uses tickers and counts each combined holding once. Stocks held across accounts show one row with a share-weighted average cost, summed valuation and profit, return on combined cost and the number of accounts. Stale balances are marked. The displayed quote prefers a fresh snapshot. Separate broker valuations can reflect different quote times.

Domestic and US equities, currencies, long and short positions, and live and simulated accounts stay separate. Derivatives retain their original rows. Tapping a stock opens a single account's order ticket, preferring the selected account when it holds the stock. Combined quantities are for display only. Account balances, total assets and execution are unchanged.

## US calendars

Open **시장 소식 → 발표 일정**. The calendar now checks BLS and BEA calendar subscriptions, Federal Reserve meetings and EIA holiday schedules. Tap the status summary for per-source timestamps and errors. A failed refresh can use a dated local copy. Manual refresh requests new data, subject to the weekly forecast feed's five-minute cache. Only public HTTPS GETs with no account headers or body are permitted for these feeds.

[Marketlight](https://marketlight.ai/economic-calendar) provides selected US releases and previous values near the current date. Source: Marketlight, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app translates labels and reformats units. [Forex Factory](https://www.forexfactory.com/calendar) supplies forecasts for selected US events in its weekly export. An empty field remains unknown. The official date takes precedence and the app matches numbers by US release date and series, including year-over-year versus monthly changes.

[OhEarningsCal](https://earnings.beavern.com/) supplies an earnings calendar and available EPS estimates. The earnings tab can also request Nasdaq data for a specific US date. Missing times retain the US calendar date. Known release times are converted to Seoul time. The Nasdaq daily endpoint returned HTTP 503 during verification. The EPS results path was tested with synthetic data.

## OCC open interest

The options information tab now allows 50 seconds per OCC series request in the WebView, with a single retry for network failures, timeouts and selected temporary server errors. The native connection and read limits still apply. A 403 or 429 ends the attempt and is displayed with the status code. The app does not send credentials to OCC. The endpoint and allowlist are unchanged.

Up to eight recent successful OCC responses can be stored on the device. Each saved view shows its original retrieval time. If a refresh fails, the user can still select an unexpired series saved less than seven days ago. A restored view never adds an observation to today's OI history. A first lookup without a valid snapshot requires a successful connection.

## Option pricing

Stock and futures option tickets now use daily closes inside the previous 30 calendar days, regardless of the chart interval. The sample count can be smaller. Each daily implied volatility uses the same contract, a matching underlying close, the remaining calendar days and the model's rate. At least two valid estimates are required for the arithmetic mean. Equity options use Black–Scholes and futures options use Black–76. A historical close may be asynchronous with the underlying close. This estimate is separate from an IV derived from a live quote.

If the contract has too few observations, the model uses the sample standard deviation of daily log returns ending inside the same window, annualized with the square root of 252. This requires two returns. Futures use the exact listed underlying month. If that series is unavailable or insufficient, ES and NQ can use a labeled SPX or NDX daily historical volatility. Other products do not substitute a continuous future or a different month. An unavailable automatic value leaves the field blank for manual input. The previous fixed 20% assumption and five-minute index estimate have been removed.

This update keeps the 30-day option pricing window, the ES and NQ estimates and the bid/ask midpoint rule. It does not change order execution.

## Chart time

The intraday axis, candle details, selected bar and screen reader description now use Seoul time. This includes the stock screen, dashboard indices and futures charts. The app converts each label using the venue's offset on that date. The displayed time is independent of the phone's current time zone. The dashboard ES and NQ timestamps use KST as well.

The **오늘만** filter still covers the exchange session, even when it spans two calendar dates in Seoul. Daily, weekly and monthly bars retain their trading dates. Quote timestamps include seconds and a candle shows the start of its interval. The stock chart no longer displays a feed name and session counts. Partial data or a failed refresh can still produce a warning.

## Portfolio and ticket behavior

- **Stock prices.** With no candle selected, the four fields below the chart show the trading day's open, high, low and volume. The app fills gaps in snapshot prices from candles. It prefers the current daily record for regular hours and uses the current trading day's minute data in the US overnight and premarket sessions. Intraday US volume can cover fewer exchanges than daily volume. Select a candle for that interval's figures. Tap **현재로** to clear it. Unavailable volume is shown as a dash and a reported zero as zero.
- **Stock orders.** Switching the destination keeps the quote feed, order book, selected candle, chart interval, quantity and limit intact. Each account retains its own buying power for this stock and price. Switching rows does not trigger a new inquiry. The foreground ticket still refreshes buying power every 30 seconds, after an order response, when the price changes and on manual refresh. Account-specific checks run before order confirmation.
- **Portfolio.** The overview keeps the allocation legend, amount and weight modes, period selector and history deletion. It omits the duplicate cash panel, status text, duplicate timestamp and CSV button. Background recording and the handling of missing data are unchanged.

## ES and NQ front-month estimates

The dashboard and the matching futures option model now use the selected strike plus the midpoint of the KIS CME call book. The target is 80% of the last completed cash index close, rounded to two significant digits for ES or three for NQ. Among calls expiring today or in the next seven days, exact strikes come first in expiry order. If necessary the reader checks nearby in-the-money calls within 2% of the target and uses their actual strikes. It checks at most three exact maturities and six contracts in total. It rejects a missing side, a crossed book, an expired option or a quote older than 15 minutes. An eligible KIS overseas derivatives connection is required.

The latest SPY or QQQ price scales the ETF bars since the last US regular close. At that cutoff the ETF closing price sets the reference for all earlier bars, which follow the S&P 500 or Nasdaq 100 cash index. Today starts at the last completed cash close, including on half days. No candles are fabricated to fill gaps. If a current call book is unavailable, the estimate is left empty. Missing ETF inputs limit the available history.

A call can retain time value. The displayed series is a reconstruction with a moving reference and can change when a new book arrives. See the [CME explanation](https://www.cmegroup.com/education/courses/introduction-to-options/calculating-options-moneyness-and-intrinsic-value.html) and [NYSE calendar](https://www.nyse.com/trade/hours-calendars).

## Stock charts

The app now checks Toss Securities first for every chart interval on Korean and US stocks and ETFs when a real Toss connection is configured. The book continues to use the existing market connection when you select another order account. A failed or empty first request can fall back to a compatible KIS account and public data. Chart refresh and interval changes preserve an edited limit and quantity.

The chart uses adjusted 1m and 1d candles. It requests up to 200 per page and follows the returned cursor with the original time offset. Overlapping rows are de-duplicated. The app uses at most eight intraday pages for US stocks and four for Korean stocks. It reloads the current page every minute while visible and retains recent history in memory. The chart refresh button requests fresh history.

US minutes are labeled at the start of the interval. The trading day begins at 20:00 ET on the preceding date. Missing US minutes are left out. The official US daily OHLC covers regular hours only. The week and month views use daily data. See the [Toss FAQ](https://openapi.tossinvest.com/openapi-docs/faq.md) and [REST specification](https://openapi.tossinvest.com/openapi-docs/latest/openapi.json).

## Stock order screen

Select the order account by tapping the account name or the buying power in its row. A check mark and a colored border indicate the selection. Identical account names use matching numbers on the ticket and confirmation screen. The selected row identifies the account used for order preview and submission. Account changes are locked during confirmation. The stock ticket uses the native panel colors, with red for positive and blue for negative returns. Options and order history retain their own account selectors.

## Options

- Search for an equity or ETF in **옵션 기반 정보**. The max pain chart uses a single OCC snapshot to show minimum intrinsic payouts across all available expiries. Dates are evenly spaced in expiry order. Select a point or zoom into five nearby dates to update the OI, GEX and strike panels. Equal minima form a band. Missing observations leave gaps.
- For a selected strike with a matching standard KIS listing and an eligible derivatives account, call and put IV use two-sided quotes, the underlying price and the same expiry. A missing or stale quote leaves the IV unreported. The app keeps up to 1,024 local observations with the latest reading per contract and trading date. It compares the historical IV change on the volume reference day with the corresponding OI increase.
- Help covers possible opening and closing trades, buyer-initiated trades, hedging, volatility and limitations of aggregate open interest. The model does not identify a dealer's holdings or trade initiator.

## Equities

- Connected Toss Securities accounts are queried first for stock prices. A failed quote can fall back to KIS or public data. The selected order account remains unchanged. The broker checks for an order use the account highlighted in the stock panel.
- The portfolio cash component for KIS equity accounts uses reported no-margin KRW and available USD buying power. Reference inquiries follow the KIS example inputs for Samsung Electronics and QQQ. Currency conversion is applied once. A missing amount stays unknown and a reported zero remains zero. The broker total and derivative cash keep their prior meaning.
- The order screen lists the selected stock's aggregate shares, unrealized profit and return, and each account's own buying power for the chosen security. Live and simulated positions are separate. Unsupported, incomplete and stale balances cannot silently become complete totals.

## Rebuild and verify

Extract the ZIP and supply the [signed 1.5.12 APK](https://raw.githubusercontent.com/hideh11/coding/main/Onefolio/Onefolio-1.5.12-release.apk). Use Python 3.12 with cryptography and Node.js 24. The builder verifies the input checksum. Keep any local signing identity private. Only the original signer can update an official installation.

```sh
python build.py Onefolio-1.5.12-release.apk
python sign.py sign unsigned.apk local.apk /path/to/your-signing.p12
python sign.py verify local.apk
```

For the published release put both official APKs in the extracted directory. The mobile browser check requires Playwright and Chromium. Set CHROMIUM_PATH to use a custom Chromium executable.

```sh
set -e
python sign.py verify Onefolio-1.5.13-release.apk Onefolio-1.5.12-release.apk
grep -E 'Onefolio-1\.5\.(12|13)-release\.apk$' SHA256SUMS | sha256sum -c -
unzip -oq Onefolio-1.5.13-release.apk -d checked
www=checked/assets/www
for file in *1513-tests.mjs; do node "$file" "$www/app.js"; done
for file in *1513-play.cjs; do node "$file" "$www"; done
```

The patch includes the changes since 1.5.12 and two offline tests. Synthetic inputs cover account grouping, missing values, currency switching, ordering context and mobile displays. Verification used the signed APK's extracted WebView in Chromium and a signature comparison with the previous version. No physical device or live account was used.
