package app.turncoach;

import android.content.Context;
import android.net.Uri;
import android.webkit.*;
import java.io.ByteArrayInputStream;
import java.util.Collections;

final class LocalPage {
  static final String URL = "https://turncoach.invalid/index.html";

  static WebView create(Context context, Object bridge) {
    WebView v = new WebView(context);
    WebSettings s = v.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(context instanceof MainActivity);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setTextZoom(100);
    v.setBackgroundColor(0xfff5f6fa);
    v.setWebViewClient(
        new WebViewClient() {
          @Override
          public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
            return true;
          }

          @Override
          public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
            Uri u = r.getUrl();
            String p = u.getPath();
            if ("https".equals(u.getScheme())
                && "turncoach.invalid".equals(u.getHost())
                && p != null
                && p.matches("/[a-zA-Z0-9.-]+\\.(html|css|js|txt|png)")
                && !p.contains("..")) {
              String mime =
                  p.endsWith(".js")
                      ? "application/javascript"
                      : p.endsWith(".css")
                          ? "text/css"
                          : p.endsWith(".png") ? "image/png" : p.endsWith(".txt") ? "text/plain" : "text/html";
              try {
                return new WebResourceResponse(
                    mime,
                    p.endsWith(".png") ? null : "UTF-8",
                    200,
                    "OK",
                    Collections.singletonMap("Cache-Control", "no-store"),
                    context.getAssets().open(p.substring(1)));
              } catch (Exception ignored) {
              }
            }
            return new WebResourceResponse(
                "text/plain", "UTF-8", 404, "Missing", null, new ByteArrayInputStream(new byte[0]));
          }
        });
    v.addJavascriptInterface(bridge, "Turn");
    return v;
  }
}
