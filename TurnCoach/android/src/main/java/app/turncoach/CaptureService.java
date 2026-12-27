package app.turncoach;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.util.*;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.webkit.*;
import android.widget.*;
import java.io.ByteArrayOutputStream;
import java.nio.Buffer;
import java.nio.ByteBuffer;

public final class CaptureService extends Service {
  private static final String CHANNEL = "turncoach";
  private final Handler ui = new Handler(Looper.getMainLooper());
  private final HandlerThread thread = new HandlerThread("frame-reader");
  private Handler worker;
  private MediaProjection projection;
  private VirtualDisplay display;
  private volatile ImageReader reader;
  private volatile PreviewRequest preview;
  private Context overlayContext;
  private WindowManager wm;
  private WindowManager.LayoutParams params;
  private LinearLayout panel;
  private WebView web;
  private boolean collapsed, large, editing;
  private volatile boolean ready, paused, closed, hidden;
  private volatile long next;
  // Retain at most one queued live JPEG while the overlay thread is busy.
  private volatile boolean liveQueued;
  private int width, height;
  // UI owns request lifetime. Only the image worker claims frames.
  private static final class PreviewRequest {
    final long token;
    volatile ImageReader target;
    boolean claimed;

    PreviewRequest(long token) {
      this.token = token;
    }
  }

  private final MediaProjection.Callback callback =
      new MediaProjection.Callback() {
        @Override
        public void onStop() {
          stopCapture();
        }

        @Override
        public void onCapturedContentResize(int w, int h) {
          resize(w, h);
        }

        @Override
        public void onCapturedContentVisibilityChanged(boolean visible) {
          hidden = !visible;
          if (!visible) finishPreview(preview, null);
          if (!visible && web != null)
            web.evaluateJavascript("window.lostFrame && lostFrame()", null);
        }
      };

  public class Bridge {
    @JavascriptInterface
    public void ready() {
      ready = true;
      next = 0;
    }

    @JavascriptInterface
    public void pause(boolean value) {
      paused = value;
    }

    @JavascriptInterface
    public void requestPreview(long token) {
      if (token > 0 && !closed) ui.post(() -> beginPreview(token));
    }

    @JavascriptInterface
    public void expand(boolean value) {
      ui.post(
          () -> {
            large = value;
            layout();
          });
    }

    @JavascriptInterface
    public void keyboard(boolean focus) {
      ui.post(
          () -> {
            if (web == null || editing == focus) return;
            editing = focus;
            if (focus) params.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
            else {
              overlayContext
                  .getSystemService(InputMethodManager.class)
                  .hideSoftInputFromWindow(web.getWindowToken(), 0);
              params.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
            }
            layout();
            if (focus) {
              web.requestFocus();
              web.postDelayed(
                  () -> {
                    if (web != null && editing)
                      overlayContext
                          .getSystemService(InputMethodManager.class)
                          .showSoftInput(web, InputMethodManager.SHOW_IMPLICIT);
                  },
                  180);
            }
          });
    }
  }

  @Override
  public IBinder onBind(Intent i) {
    return null;
  }

  @Override
  public int onStartCommand(Intent start, int flags, int id) {
    if (start == null || "stop".equals(start.getAction())) {
      stopCapture();
      return START_NOT_STICKY;
    }
    if (projection != null) return START_NOT_STICKY;
    try {
      Intent grant = start.getParcelableExtra("grant");
      if (grant == null) {
        stopSelf();
        return START_NOT_STICKY;
      }
      NotificationManager nm = getSystemService(NotificationManager.class);
      nm.createNotificationChannel(
          new NotificationChannel(CHANNEL, "화면 공유", NotificationManager.IMPORTANCE_LOW));
      PendingIntent stop =
          PendingIntent.getService(
              this,
              9,
              new Intent(this, CaptureService.class).setAction("stop"),
              PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      Notification n =
          new Notification.Builder(this, CHANNEL)
              .setSmallIcon(R.drawable.notify)
              .setContentTitle("턴코치 랩 · 화면 공유 중")
              .setContentText("여기를 누르면 화면 공유와 플로팅 창이 종료됩니다.")
              .setContentIntent(stop)
              .setOngoing(true)
              .addAction(new Notification.Action.Builder(null, "공유 종료", stop).build())
              .build();
      if (Build.VERSION.SDK_INT >= 29)
        startForeground(25, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
      else startForeground(25, n);
      thread.start();
      worker = new Handler(thread.getLooper());
      projection =
          getSystemService(MediaProjectionManager.class)
              .getMediaProjection(Activity.RESULT_OK, grant);
      if (projection == null) throw new IllegalStateException();
      projection.registerCallback(callback, ui);
      Context displayContext = this;
      if (Build.VERSION.SDK_INT >= 30) {
        Display screen = getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY);
        displayContext =
            createDisplayContext(screen)
                .createWindowContext(WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, null);
      }
      overlayContext = new ContextThemeWrapper(displayContext, R.style.Theme);
      wm = overlayContext.getSystemService(WindowManager.class);
      makePanel();
      Point p = screen();
      resize(p.x, p.y);
    } catch (Exception e) {
      fail();
    }
    return START_NOT_STICKY;
  }

  private void fail() {
    if (!closed)
      Toast.makeText(this, "화면 공유를 시작할 수 없습니다. 캡처 이미지로 분석해 주세요.", Toast.LENGTH_LONG).show();
    stopCapture();
  }

  private void stopCapture() {
    hidden = true;
    finishPreview(preview, null);
    stopSelf();
  }

  private Point screen() {
    if (Build.VERSION.SDK_INT >= 30) {
      Rect r = wm.getMaximumWindowMetrics().getBounds();
      return new Point(r.width(), r.height());
    }
    Point p = new Point();
    wm.getDefaultDisplay().getRealSize(p);
    return p;
  }

  private void resize(int w, int h) {
    if (closed || w <= 0 || h <= 0 || projection == null) return;
    float ratio = Math.min(1f, 1440f / Math.max(w, h));
    int x = Math.max(1, Math.round(w * ratio)), y = Math.max(1, Math.round(h * ratio));
    if (width == x && height == y) return;
    finishPreview(preview, null);
    try {
      attachReader(x, y, null);
    } catch (RuntimeException e) {
      fail();
    }
  }

  private void attachReader(int x, int y, PreviewRequest request) {
    ImageReader old = reader;
    ImageReader fresh = ImageReader.newInstance(x, y, PixelFormat.RGBA_8888, 3);
    try {
      int dpi = getResources().getConfiguration().densityDpi;
      fresh.setOnImageAvailableListener(this::read, worker);
      if (request != null) request.target = fresh;
      reader = fresh;
      if (display == null) {
        display =
            projection.createVirtualDisplay(
                "TurnCoach",
                x,
                y,
                dpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                fresh.getSurface(),
                null,
                ui);
        if (display == null) throw new IllegalStateException();
      } else {
        if (width != x || height != y) display.resize(x, y, dpi);
        display.setSurface(fresh.getSurface());
      }
      width = x;
      height = y;
    } catch (RuntimeException e) {
      reader = old;
      worker.post(fresh::close);
      throw e;
    }
    if (old != null) worker.post(old::close);
  }

  private void beginPreview(long token) {
    if (closed || web == null) return;
    if (preview != null && preview.token == token) return;
    finishPreview(preview, null);
    PreviewRequest request = new PreviewRequest(token);
    preview = request;
    if (!ready || hidden || display == null || width < height || !panel.isAttachedToWindow()) {
      finishPreview(request, null);
      return;
    }
    // A modal pauses normal analysis. A single scan must neither unpause it
    // nor use one of its cached frames, which can include the overlay itself.
    ui.postDelayed(() -> finishPreview(request, null), 2400);
    params.alpha = 0f;
    params.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
    try {
      wm.updateViewLayout(panel, params);
    } catch (RuntimeException e) {
      finishPreview(request, null);
      return;
    }
    // Let the window compositor hide the overlay before attaching a fresh
    // buffer queue. Reuse the granted display, including on Android 14+.
    ui.postDelayed(
        () -> {
          if (preview != request || closed) return;
          try {
            attachReader(width, height, request);
          } catch (RuntimeException e) {
            finishPreview(request, null);
          }
        },
        120);
  }

  private void finishPreview(PreviewRequest request, String jpeg) {
    if (request == null || preview != request) return;
    preview = null;
    if (closed || web == null) return;
    if (params.alpha == 0f) {
      params.alpha = 1f;
      params.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
      try {
        if (panel.isAttachedToWindow()) wm.updateViewLayout(panel, params);
      } catch (RuntimeException e) {
        stopSelf();
        return;
      }
    }
    if (jpeg == null || hidden || request.target != reader)
      web.evaluateJavascript("window.previewFailure && window.previewFailure(" + request.token + ")", null);
    else
      web.evaluateJavascript(
          "window.previewFrame && window.previewFrame(" + request.token + ",'" + jpeg + "')", null);
  }

  private void read(ImageReader source) {
    try (Image image = source.acquireLatestImage()) {
      if (image == null || !ready || hidden || closed || source != reader) return;
      PreviewRequest request = preview;
      if (request == null) {
        if (paused || liveQueued || SystemClock.elapsedRealtime() < next) return;
        next = SystemClock.elapsedRealtime() + 420;
      } else if (request.target != source || request.claimed) return;
      int w = image.getWidth(), h = image.getHeight();
      if (w < h) return;
      Image.Plane p = image.getPlanes()[0];
      int stride = p.getRowStride();
      if (p.getPixelStride() != 4 || stride < 4 * w) return;
      ByteBuffer pixels = p.getBuffer();
      Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
      try {
        if (stride == 4 * w) bmp.copyPixelsFromBuffer(pixels);
        else {
          ByteBuffer dest = ByteBuffer.allocateDirect(4 * w * h);
          // Use Android's Buffer-returning methods even when built with JDK 17+.
          Buffer rows = pixels;
          for (int i = 0; i < h; i++) {
            rows.limit(i * stride + 4 * w).position(i * stride);
            dest.put(pixels);
          }
          bmp.copyPixelsFromBuffer(((Buffer) dest).flip());
        }
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        if (!bmp.compress(Bitmap.CompressFormat.JPEG, request == null ? 95 : 98, buf)) return;
        String data = Base64.encodeToString(buf.toByteArray(), Base64.NO_WRAP);
        if (request != null) {
          request.claimed = true;
          ui.post(() -> finishPreview(request, data));
          return;
        }
        liveQueued = true;
        if (!ui.post(
            () -> {
              try {
                if (web != null && !paused && !hidden && !closed && preview == null && reader == source)
                  web.evaluateJavascript("window.liveFrame && liveFrame('" + data + "')", null);
              } finally {
                liveQueued = false;
              }
            })) liveQueued = false;
      } finally {
        bmp.recycle();
      }
    } catch (RuntimeException ignored) {
      /* A frame may become invalid when the shared window changes. */
    }
  }

  private int dp(int n) {
    return Math.round(getResources().getDisplayMetrics().density * n);
  }

  private TextView control(LinearLayout bar, String label, String desc, int w) {
    TextView t = new TextView(overlayContext);
    t.setText(label);
    t.setContentDescription(desc);
    t.setTextSize(w == 0 ? 13 : 17);
    t.setTypeface(Typeface.DEFAULT_BOLD);
    t.setTextColor(Color.WHITE);
    t.setGravity(Gravity.CENTER);
    t.setBackgroundColor(0xff322a76);
    bar.addView(t, new LinearLayout.LayoutParams(dp(w), dp(35), w == 0 ? 1 : 0));
    return t;
  }

  private String panelTitle() {
    String name = "⠿  턴코치 랩";
    try {
      String version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
      return version == null || version.isEmpty() ? name : name + " " + version;
    } catch (android.content.pm.PackageManager.NameNotFoundException ex) {
      return name;
    }
  }

  private void makePanel() {
    panel = new LinearLayout(overlayContext);
    panel.setOrientation(LinearLayout.VERTICAL);
    panel.setBackgroundColor(0xfff5f6fa);
    LinearLayout bar = new LinearLayout(overlayContext);
    panel.addView(bar, new LinearLayout.LayoutParams(-1, dp(35)));
    String title = panelTitle();
    TextView handle = control(bar, title, title + " · 드래그하여 이동", 0);
    handle.setSingleLine();
    handle.setEllipsize(android.text.TextUtils.TruncateAt.END);
    TextView fold = control(bar, "−", "접기 또는 펼치기", 40);
    TextView close = control(bar, "×", "화면 공유 종료", 40);
    web = LocalPage.create(overlayContext, new Bridge());
    panel.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
    params =
        new WindowManager.LayoutParams(
            dp(258),
            dp(222),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
            PixelFormat.TRANSLUCENT);
    params.gravity = Gravity.TOP | Gravity.LEFT;
    params.x = dp(10);
    params.y = dp(8);
    params.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
    handle.setOnTouchListener(
        new View.OnTouchListener() {
          int x, y;
          float a, b;

          public boolean onTouch(View v, MotionEvent e) {
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) {
              x = params.x;
              y = params.y;
              a = e.getRawX();
              b = e.getRawY();
            } else if (e.getActionMasked() == MotionEvent.ACTION_MOVE) {
              params.x = x + (int) (e.getRawX() - a);
              params.y = y + (int) (e.getRawY() - b);
              layout();
            }
            return true;
          }
        });
    fold.setOnClickListener(
        v -> {
          collapsed = !collapsed;
          handle.setText(collapsed ? "⠿  턴코치 랩" : title);
          fold.setText(collapsed ? "+" : "−");
          if (collapsed) new Bridge().keyboard(false);
          web.setVisibility(collapsed ? View.GONE : View.VISIBLE);
          layout();
        });
    close.setOnClickListener(v -> stopCapture());
    wm.addView(panel, params);
    layout();
    web.loadUrl(LocalPage.URL + "?live");
  }

  private void layout() {
    if (panel == null || closed || !panel.isAttachedToWindow() && panel.getParent() == null) return;
    Point p = screen();
    params.width = Math.min(p.x - dp(10), dp(collapsed ? 168 : large ? 348 : 258));
    params.height = Math.min(p.y - dp(36), collapsed ? dp(35) : large ? dp(525) : dp(222));
    params.x = Math.max(0, Math.min(params.x, p.x - params.width));
    params.y = Math.max(0, Math.min(params.y, p.y - params.height - dp(28)));
    wm.updateViewLayout(panel, params);
  }

  @Override
  public void onConfigurationChanged(Configuration c) {
    super.onConfigurationChanged(c);
    if (panel == null) return;
    finishPreview(preview, null);
    layout();
    if (Build.VERSION.SDK_INT < 34) {
      Point p = screen();
      resize(p.x, p.y);
    }
  }

  @Override
  public void onDestroy() {
    closed = true;
    ready = false;
    preview = null;
    ui.removeCallbacksAndMessages(null);
    if (display != null) display.release();
    if (projection != null) {
      projection.unregisterCallback(callback);
      projection.stop();
    }
    if (reader != null && worker != null) worker.post(reader::close);
    if (thread.isAlive()) thread.quitSafely();
    if (panel != null && panel.isAttachedToWindow()) wm.removeViewImmediate(panel);
    if (web != null) {
      web.removeJavascriptInterface("Turn");
      web.destroy();
      web = null;
    }
    stopForeground(STOP_FOREGROUND_REMOVE);
    super.onDestroy();
  }
}
