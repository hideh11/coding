package app.turncoach;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** User-selected documents only. Imported bytes reach the trusted local page as Base64. */
final class PolicyFiles {
  private static final int OPEN = 201, SAVE = 202;
  private static final int MAX = 256 * 1024;
  private final Activity activity;
  private final WebView page;
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private boolean closed, busy;
  private byte[] outgoing;

  PolicyFiles(Activity activity, WebView page) {
    this.activity = activity;
    this.page = page;
  }

  private void message(String msg) {
    if (!closed) Toast.makeText(activity, msg, Toast.LENGTH_LONG).show();
  }

  private void request(Intent intent, int code) {
    busy = true;
    try {
      activity.startActivityForResult(intent.addCategory(Intent.CATEGORY_OPENABLE), code);
    } catch (RuntimeException ex) {
      busy = false;
      outgoing = null;
      message("문서 선택기를 열 수 없습니다.");
    }
  }

  void open() {
    if (closed || busy) return;
    // JSON often arrives as text/plain or application/octet-stream in Downloads.
    request(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), OPEN);
  }

  void save(String kind, String data) {
    if (closed || busy || data == null) return;
    boolean replay = "replay".equals(kind);
    boolean forecast = "forecast".equals(kind);
    boolean weights = "policy".equals(kind) || forecast;
    if (!weights && !replay && !"feedback".equals(kind)) return;
    byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
    if (bytes.length == 0 || bytes.length > (replay ? 8 * MAX : MAX)) {
      message("저장할 파일의 크기를 확인하세요.");
      return;
    }
    outgoing = bytes;
    request(
        new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .setType(replay ? "text/plain" : weights ? "application/json" : "application/x-ndjson")
            .putExtra(
                Intent.EXTRA_TITLE, replay ? "TurnCoach-review.txt" : forecast ? "TurnCoach-forecast.json" : weights ? "TurnCoach-policy.json" : "TurnCoach-feedback.jsonl"),
        SAVE);
  }

  boolean handleResult(int code, Intent data) {
    if (code != OPEN && code != SAVE) return false;
    byte[] payload = outgoing;
    outgoing = null;
    Uri uri = data == null ? null : data.getData();
    if (!busy
        || closed
        || uri == null
        || !"content".equals(uri.getScheme())
        || code == SAVE && payload == null) {
      busy = false;
      if (data != null) message("파일을 다시 선택해 주세요.");
      return true;
    }
    worker.execute(
        () -> {
          try {
            if (code == SAVE) {
              try (OutputStream out = activity.getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException();
                out.write(payload);
                out.flush();
              }
              complete(null, "파일을 저장했습니다.");
              return;
            }
            try (InputStream in = activity.getContentResolver().openInputStream(uri)) {
              if (in == null) throw new IOException();
              byte[] bytes = readBounded(in);
              complete(Base64.encodeToString(bytes, Base64.NO_WRAP), null);
            }
          } catch (SizeException e) {
            complete(null, "256 KiB 이하의 모델 JSON을 선택하세요.");
          } catch (IOException | RuntimeException e) {
            complete(
                null, code == SAVE ? "저장하지 못했습니다. 다른 위치를 선택하세요." : "파일을 읽지 못했습니다. 저장된 모델은 유지됩니다.");
          }
        });
    return true;
  }

  private static final class SizeException extends IOException {}

  static byte[] readBounded(InputStream input) throws IOException {
    ByteArrayOutputStream buf = new ByteArrayOutputStream();
    byte[] block = new byte[8192];
    int count;
    while ((count = input.read(block, 0, Math.min(block.length, MAX + 1 - buf.size()))) != -1) {
      if (count == 0) throw new IOException();
      if (buf.size() + count > MAX) throw new SizeException();
      buf.write(block, 0, count);
    }
    return buf.toByteArray();
  }

  private void complete(String encoded, String msg) {
    activity.runOnUiThread(
        () -> {
          busy = false;
          if (closed || activity.isFinishing() || activity.isDestroyed()) return;
          if (msg != null) message(msg);
          else if (LocalPage.URL.equals(page.getUrl()))
            page.evaluateJavascript(
                "window.receiveTurnPolicy && window.receiveTurnPolicy('" + encoded + "')", null);
        });
  }

  void close() {
    closed = true;
    outgoing = null;
    worker.shutdownNow();
  }
}
