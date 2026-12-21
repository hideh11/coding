package com.optionpath.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import javax.net.ssl.HttpsURLConnection;

/** Bundled local UI only. Public data requests use a restricted native bridge. */
public final class MainActivity extends Activity {
    private static final String APP_ORIGIN = "https://appassets.androidplatform.net";
    private static final int LIMIT = 8 * 1024 * 1024;
    private WebView web;
    private final ExecutorService network = Executors.newFixedThreadPool(3);
    private byte[] pendingExport;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(0xfff4f7fb);
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        web = new WebView(this);
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frame);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebContentsDebuggingEnabled(false);
        web.addJavascriptInterface(new Bridge(), "OptionNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost())) return false;
                if (request.isForMainFrame() && "https".equals(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (Exception ignored) { Toast.makeText(MainActivity.this, "브라우저를 열 수 없습니다.", Toast.LENGTH_SHORT).show(); }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost())) {
                    String path = uri.getPath();
                    if (path == null || path.equals("/")) path = "/index.html";
                    if (!path.matches("/[A-Za-z0-9_./-]+") || path.contains("..")) return blocked();
                    try {
                        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "application/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".svg") ? "image/svg+xml" : path.endsWith(".json") || path.endsWith(".webmanifest") ? "application/json" : path.endsWith(".png") ? "image/png" : "text/plain";
                        return new WebResourceResponse(mime, "UTF-8", getAssets().open(path.substring(1)));
                    } catch (Exception ignored) { return blocked(); }
                }
                return blocked();
            }
        });
        web.loadUrl(APP_ORIGIN + "/index.html");
    }

    private static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", null, new ByteArrayInputStream(new byte[0]));
    }

    private void reply(String id, JSONObject result) {
        runOnUiThread(() -> {
            if (web != null && !isFinishing()) web.evaluateJavascript("window.OptionNativeResponse && window.OptionNativeResponse(" + JSONObject.quote(id) + "," + result.toString() + ");", null);
        });
    }

    private final class Bridge {
        @JavascriptInterface public String version() { return "1.0.0"; }
        @JavascriptInterface public void request(String raw, String id, String token) {
            if (id == null || !id.matches("[A-Za-z0-9_-]{1,80}")) return;
            try { network.execute(() -> fetch(raw, id, token)); }
            catch (RejectedExecutionException ignored) { }
        }
        @JavascriptInterface public void saveText(String name, String value) {
            if (name == null || !name.matches("[A-Za-z0-9_.-]{1,100}\\.(csv|json|txt)") || value == null || value.length() > 2 * 1024 * 1024) return;
            runOnUiThread(() -> {
                if (pendingExport != null) return;
                pendingExport = value.getBytes(StandardCharsets.UTF_8);
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(name.endsWith(".csv") ? "text/csv" : name.endsWith(".json") ? "application/json" : "text/plain")
                    .putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(intent, 41); }
                catch (Exception ignored) { pendingExport = null; Toast.makeText(MainActivity.this, "파일 저장 창을 열 수 없습니다.", Toast.LENGTH_SHORT).show(); }
            });
        }
    }

    private void fetch(String raw, String id, String token) {
        JSONObject result = new JSONObject();
        HttpsURLConnection connection = null;
        try {
            if (raw == null || raw.length() > 2048) throw new IllegalArgumentException("요청 주소가 올바르지 않습니다.");
            Uri uri = Uri.parse(raw);
            if (!NetworkPolicy.allowed(raw)) throw new IllegalArgumentException("허용된 공개 데이터 주소가 아닙니다.");
            connection = (HttpsURLConnection) new URL(raw).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(15000); connection.setReadTimeout(15000);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept", "home.treasury.gov".equals(uri.getHost()) ? "application/xml,text/xml" : "application/json");
            connection.setRequestProperty("User-Agent", "OptionPath/1.0.0 (personal options calculator)");
            if (token != null && !token.isEmpty()) {
                if (!"api.marketdata.app".equals(uri.getHost()) || token.length() > 2048 || !token.matches("[A-Za-z0-9._~+/-]+={0,2}")) throw new IllegalArgumentException("데이터 키를 보낼 주소가 올바르지 않습니다.");
                connection.setRequestProperty("Authorization", "Bearer " + token);
            }
            int status = connection.getResponseCode();
            result.put("status", status);
            if (status != 200 && status != 203) throw new IllegalStateException("공급원 응답 HTTP " + status);
            if (connection.getContentLengthLong() > LIMIT) throw new IllegalStateException("응답 크기 제한을 초과했습니다.");
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (InputStream stream = connection.getInputStream()) {
                byte[] buffer = new byte[16384]; int count;
                while ((count = stream.read(buffer)) != -1) {
                    if (bytes.size() + count > LIMIT) throw new IllegalStateException("응답 크기 제한을 초과했습니다.");
                    bytes.write(buffer, 0, count);
                }
            }
            // Parse before crossing into JavaScript; no network text is evaluated as code.
            Object data = "home.treasury.gov".equals(uri.getHost()) ? new JSONObject().put("text", bytes.toString("UTF-8")) : new org.json.JSONTokener(bytes.toString("UTF-8")).nextValue();
            if (!(data instanceof JSONObject) && !(data instanceof org.json.JSONArray)) throw new IllegalStateException("JSON 응답을 읽지 못했습니다.");
            result.put("ok", true); result.put("data", data);
        } catch (Exception error) {
            try { result.put("ok", false); result.put("error", error instanceof IllegalArgumentException || error instanceof IllegalStateException ? error.getMessage() : "네트워크 요청에 실패했습니다. 연결과 데이터 공급원 상태를 확인하세요."); } catch (Exception ignored) { }
        } finally { if (connection != null) connection.disconnect(); }
        reply(id, result);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != 41) return;
        byte[] bytes = pendingExport; pendingExport = null;
        if (result != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
        try (java.io.OutputStream out = getContentResolver().openOutputStream(data.getData())) {
            if (out == null) throw new java.io.IOException();
            out.write(bytes);
            Toast.makeText(this, "파일을 저장했습니다.", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) { Toast.makeText(this, "파일을 저장하지 못했습니다.", Toast.LENGTH_SHORT).show(); }
    }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() {
        network.shutdownNow();
        if (web != null) { web.removeJavascriptInterface("OptionNative"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
