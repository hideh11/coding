package com.optionpath.app;
public class NetworkPolicyTest {
    private static int checks;
    private static void check(String url, boolean expected) {
        checks++;
        if (NetworkPolicy.allowed(url) != expected) throw new AssertionError(url);
    }
    public static void main(String[] args) {
        check("https://api.onclickmedia.com/options/?ticker=SPY&list=date", true);
        check("https://api.onclickmedia.com/options/?ticker=SPY&date=2026-03-05&expiration=2026-03-20&type=call&strike=600&data=all&output=json-v1", true);
        check("https://api.onclickmedia.com/stock-data/v2/adj/?ticker=SPY&period=2026-03-05&extended=false&bar_size=1d&output=json-v1", true);
        check("https://api.marketdata.app/v1/stocks/quotes/SPY/", true);
        check("https://api.marketdata.app/v1/options/quotes/SPY261218C00600000/?dateformat=timestamp", true);
        check("http://api.onclickmedia.com/options/?ticker=SPY", false);
        check("https://api.onclickmedia.com.evil.example/options/?ticker=SPY", false);
        check("https://api.onclickmedia.com@evil.example/options/?ticker=SPY", false);
        check("https://name@api.onclickmedia.com/options/?ticker=SPY", false);
        check("https://api.onclickmedia.com:444/options/?ticker=SPY", false);
        check("https://api.onclickmedia.com/options/../secret?x=1", false);
        check("https://api.onclickmedia.com/options/%2e%2e/secret?x=1", false);
        check("https://api.onclickmedia.com/options/?ticker=SPY&ticker=AAPL", false);
        check("https://api.onclickmedia.com/options/?ticker=SPY&token=private", false);
        check("https://api.onclickmedia.com/options/?ticker=SPY%0A", false);
        check("https://api.onclickmedia.com/options/?ticker=SPY#x", false);
        check("https://api.marketdata.app/v1/options/chain/SPY/", false);
        check("https://stocks.onclickmedia.com/options/?ticker=SPY", false);
        check("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=2026", true);
        check("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?field_tdr_date_value=2025&data=daily_treasury_yield_curve", true);
        check("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=private&field_tdr_date_value=2026", false);
        check("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=2026&token=x", false);
        check("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve", false);
        check("https://home.treasury.gov/other?data=daily_treasury_yield_curve&field_tdr_date_value=2026", false);
        check("file:///etc/passwd", false);
        check("javascript:alert(1)", false);
        System.out.println("NetworkPolicy: " + checks + " checks passed");
    }
}
