package app.turncoach;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;

public final class MainActivity extends Activity {
  private WebView page;
  private PolicyFiles files;
  private ValueCallback<Uri[]> imageCallback;
  private static final int OVERLAY = 101, CAPTURE = 102, PICTURE = 103, ALERT = 104;
  private boolean requesting;

  public class Bridge {
    @JavascriptInterface
    public void choosePolicy() {
      runOnUiThread(() -> files.open());
    }

    @JavascriptInterface
    public void saveTrainingFile(String kind, String data) {
      runOnUiThread(() -> files.save(kind, data));
    }

    @JavascriptInterface
    public void start() {
      runOnUiThread(
          () -> {
            if (!requesting && !isFinishing()) {
              requesting = true;
              if (!Settings.canDrawOverlays(MainActivity.this)) {
                try {
                  startActivityForResult(
                      new Intent(
                          Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                          Uri.parse("package:" + getPackageName())),
                      OVERLAY);
                } catch (Exception ex) {
                  cancel("설정에서 턴코치 랩의 다른 앱 위에 표시를 허용해 주세요.");
                }
              } else notifyPermission();
            }
          });
    }
  }

  private void cancel(String message) {
    requesting = false;
    Toast.makeText(this, message, Toast.LENGTH_LONG).show();
  }

  private void notifyPermission() {
    if (Build.VERSION.SDK_INT >= 33
        && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[] {android.Manifest.permission.POST_NOTIFICATIONS}, ALERT);
    else share();
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] p, int[] g) {
    super.onRequestPermissionsResult(code, p, g);
    if (code == ALERT) share();
  }

  private void share() {
    try {
      startActivityForResult(
          getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(), CAPTURE);
    } catch (Exception ex) {
      cancel("이 기기에서 화면 공유 요청을 열 수 없습니다.");
    }
  }

  @Override
  public void onCreate(Bundle b) {
    super.onCreate(b);
    stopService(new Intent(this, CaptureService.class));
    page = LocalPage.create(this, new Bridge());
    files = new PolicyFiles(this, page);
    android.widget.FrameLayout root = new android.widget.FrameLayout(this);
    root.addView(page);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      root.setOnApplyWindowInsetsListener(
          (v, i) -> {
            android.graphics.Insets pad =
                i.getInsets(
                    WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime());
            v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
            return WindowInsets.CONSUMED;
          });
    }
    page.setWebChromeClient(
        new WebChromeClient() {
          @Override
          public boolean onShowFileChooser(
              WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (imageCallback != null) imageCallback.onReceiveValue(null);
            imageCallback = cb;
            try {
              startActivityForResult(
                  new Intent(Intent.ACTION_OPEN_DOCUMENT)
                      .addCategory(Intent.CATEGORY_OPENABLE)
                      .setType("image/*"),
                  PICTURE);
            } catch (Exception e) {
              cb.onReceiveValue(null);
              imageCallback = null;
            }
            return true;
          }
        });
    setContentView(root);
    page.loadUrl(LocalPage.URL);
  }

  @Override
  protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    boolean allowed = result == RESULT_OK && data != null;
    if (files.handleResult(code, allowed ? data : null)) return;
    if (code == PICTURE) {
      if (imageCallback != null) {
        Uri uri = allowed ? data.getData() : null;
        imageCallback.onReceiveValue(
            uri != null && "content".equals(uri.getScheme()) ? new Uri[] {uri} : null);
        imageCallback = null;
      }
    } else if (code == OVERLAY) {
      if (Settings.canDrawOverlays(this)) notifyPermission();
      else cancel("다른 앱 위에 표시 권한이 필요합니다.");
    } else if (code == CAPTURE) {
      if (!allowed) {
        cancel("화면 공유를 취소했습니다.");
        return;
      }
      try {
        startForegroundService(new Intent(this, CaptureService.class).putExtra("grant", data));
        finish();
      } catch (Exception e) {
        cancel("화면 읽기를 시작하지 못했습니다.");
      }
    }
  }

  @Override
  public void onBackPressed() {
    page.evaluateJavascript(
        "typeof appBack==='function' && appBack()",
        result -> {
          if (!"true".equals(result)) finish();
        });
  }

  @Override
  protected void onStop() {
    // Android may hide a WebView before it dispatches visibilitychange.
    if (page != null) page.evaluateJavascript("window.DevicePanel && DevicePanel.pause()", null);
    super.onStop();
  }

  @Override
  protected void onDestroy() {
    if (imageCallback != null) imageCallback.onReceiveValue(null);
    if (files != null) files.close();
    if (page != null) {
      page.removeJavascriptInterface("Turn");
      page.destroy();
    }
    super.onDestroy();
  }
}
