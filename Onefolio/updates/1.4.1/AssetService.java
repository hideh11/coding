package kr.jhch110398.onefolio;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.lang.ref.WeakReference;

/** One foreground recording session. No account, credential or balance leaves the existing vault. */
public final class AssetService extends Service implements Runnable, AlarmManager.OnAlarmListener {
    private static final String CHANNEL = "asset-records";
    private static final String BRIDGE = "OnefolioRecorder";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static Session current;
    private static AssetService active;
    private long next;
    private AlarmManager alarms;

    public static final class Session {
        private final WeakReference<WebView> page;
        private final WeakReference<Activity> owner;
        private boolean visible = true;
        private int minutes;
        private boolean starting;

        Session(Activity activity, WebView web) {
            owner = new WeakReference<>(activity);
            page = new WeakReference<>(web);
        }

        // This method runs on WebView's bridge thread. Only accept a fixed range of periods.
        @JavascriptInterface
        public void configure(final int period, final boolean ask) {
            switch (period) {
                case 0: case 1: case 3: case 5: case 10: case 15: case 30: case 60: break;
                default: return;
            }
            MAIN.post(() -> {
                if (this != current) return;
                Activity a = owner.get();
                if (a == null || a.isFinishing() || a.isDestroyed()) return;
                boolean changed = minutes != period;
                minutes = period;
                if (period == 0) {
                    if (active != null) active.finish(false);
                    if (changed) status("off");
                    return;
                }
                if (active != null) {
                    if (changed) active.schedule();
                    status("running");
                } else start();
                if (ask && visible && Build.VERSION.SDK_INT >= 33 &&
                        a.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                    try { a.requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 141); }
                    catch (RuntimeException ignored) { /* Optional notification permission. */ }
                }
            });
        }

        void start() {
            Activity a = owner.get();
            if (a == null || !visible || starting || minutes == 0 || active != null) return;
            try {
                starting = true;
                if (a.startForegroundService(new Intent(a, AssetService.class)) == null) {
                    starting = false;
                    status("error");
                }
            } catch (RuntimeException denied) {
                starting = false;
                status("error");
            }
        }

        void status(String state) {
            WebView view = page.get();
            if (view != null && this == current) {
                view.evaluateJavascript("window.__recordStatus141&&window.__recordStatus141('" + state + "')", null);
            }
        }
    }

    public static void attach(Activity a, WebView web) {
        if (active != null) active.finish(false);
        current = new Session(a, web);
        web.addJavascriptInterface(current, BRIDGE);
    }

    public static void pause(WebView web) {
        if (current != null && current.page.get() == web) {
            current.visible = false;
            if (current.minutes > 0 && (active != null || current.starting)) return;
        }
        web.onPause();
    }

    public static void resume(WebView web) {
        web.onResume();
        if (current != null && current.page.get() == web) {
            current.visible = true;
            current.start();
        }
    }

    public static void detach(WebView web) {
        web.removeJavascriptInterface(BRIDGE);
        if (current == null || current.page.get() != web) return;
        current = null;
        if (active != null) active.finish(false);
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (current != null) current.starting = false;
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "자산 기록", NotificationManager.IMPORTANCE_LOW));
            Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
            Notification.Builder note = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(0x7f020000) // original ic_foreground vector
                .setContentTitle("Onefolio 자산 기록 중")
                .setContentText("앱 설정에서 백그라운드 기록을 끌 수 있습니다.")
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setOnlyAlertOnce(true).setOngoing(true);
            if (launch != null) note.setContentIntent(PendingIntent.getActivity(this, 141,
                    launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            startForeground(141, note.build());
            if (!ready()) { finish(false); return START_NOT_STICKY; }
            alarms = getSystemService(AlarmManager.class);
            active = this;
            schedule();
            current.status("running");
        } catch (RuntimeException failed) {
            if (current != null) current.status("error");
            finish(false);
        }
        return START_NOT_STICKY;
    }

    private boolean ready() {
        return current != null && current.minutes > 0 && current.page.get() != null && current.owner.get() != null;
    }
    private void cancel() {
        MAIN.removeCallbacks(this);
        if (alarms != null) try { alarms.cancel(this); } catch (RuntimeException ignored) {}
    }
    private void schedule() {
        cancel();
        long delay = current.minutes * 60000L;
        next = SystemClock.elapsedRealtime() + delay;
        MAIN.postDelayed(this, delay);
        // Inexact wake-up for a sleeping device. No exact-alarm permission or persistent wake lock.
        if (alarms != null) try {
            alarms.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, next, CHANNEL, this, MAIN);
        } catch (RuntimeException ignored) { /* The handler is still armed. */ }
    }
    @Override public void onAlarm() { run(); }
    @Override public void run() {
        if (active != this) return;
        if (!ready()) { finish(false); return; }
        if (SystemClock.elapsedRealtime() < next) return;
        WebView view = current.page.get();
        schedule();
        if (view != null) view.evaluateJavascript("window.__recordTick141&&window.__recordTick141()", null);
    }
    private void finish(boolean timeout) {
        cancel();
        if (active == this) active = null;
        if (timeout && current != null) current.status("timeout");
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }
    @Override public void onTimeout(int id, int type) { finish(true); }
    @Override public void onDestroy() {
        cancel();
        if (active == this) {
            active = null;
            if (current != null) current.status("error");
        }
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
}
