package com.optionpath.app;

import java.net.URI;
import java.net.URLDecoder;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** No credentials, redirects or arbitrary host/path selection are permitted. */
public final class NetworkPolicy {
    private NetworkPolicy() { }
    public static boolean allowed(String raw) {
        try {
            if (raw == null || raw.length() > 2048) return false;
            URI uri = new URI(raw);
            if (!"https".equals(uri.getScheme()) || uri.getUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443) || uri.getFragment() != null) return false;
            String host = uri.getHost(), path = uri.getPath();
            if (host == null || path == null || path.contains("..") || path.contains("\\") || path.length() > 240) return false;
            if (!(host.equals("api.onclickmedia.com") || host.equals("api.marketdata.app") || host.equals("home.treasury.gov"))) return false;
            if (!path.matches("/[A-Za-z0-9_./^=-]+")) return false;
            Set<String> queryKeys;
            if (host.equals("api.onclickmedia.com")) {
                if (path.equals("/options/")) queryKeys = new HashSet<>(Arrays.asList("ticker", "date", "expiration", "type", "strike", "data", "output", "list"));
                else if (path.equals("/stock-data/v2/adj/")) queryKeys = new HashSet<>(Arrays.asList("ticker", "period", "extended", "bar_size", "output"));
                else return false;
            } else if (host.equals("home.treasury.gov")) {
                if (!path.equals("/resource-center/data-chart-center/interest-rates/pages/xml")) return false;
                queryKeys = new HashSet<>(Arrays.asList("data", "field_tdr_date_value"));
            } else {
                if (!(path.matches("/v1/stocks/quotes/[A-Za-z0-9.^_-]+/") || path.matches("/v1/options/quotes/[A-Za-z0-9]+/"))) return false;
                queryKeys = new HashSet<>(Arrays.asList("dateformat"));
            }
            String query = uri.getRawQuery();
            Set<String> seen = new HashSet<>();
            if (query != null) {
                for (String pair : query.split("&", -1)) {
                    String[] pieces = pair.split("=", 2);
                    if (pieces.length != 2) return false;
                    String key = URLDecoder.decode(pieces[0], "UTF-8"), value = URLDecoder.decode(pieces[1], "UTF-8");
                    if (!queryKeys.contains(key) || !seen.add(key) || value.length() > 128 || !value.matches("[A-Za-z0-9_.,:^+ -]*")) return false;
                    if (host.equals("home.treasury.gov") && ((key.equals("data") && !value.equals("daily_treasury_yield_curve")) || (key.equals("field_tdr_date_value") && !value.matches("[0-9]{4}")))) return false;
                }
            }
            if (host.equals("home.treasury.gov") && !seen.equals(queryKeys)) return false;
            return true;
        } catch (Exception ignored) { return false; }
    }
}
