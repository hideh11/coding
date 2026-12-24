"""Exercise the actual Onefolio Android service against deterministic Android doubles.

Usage: python mobile141-tests.py path/to/ecj.jar path/to/AssetService.java
All Java sources except the service, plus compiled classes, live in a temporary directory.
No device, broker, clock changes or Android SDK are required.
"""

from pathlib import Path
import subprocess
import sys
import tempfile


APP = "kr.jhch110398.onefolio"
SOURCES = {
    "android.os.IBinder": "public interface IBinder {}",
    "android.os.Build": """
public class Build {
    public static class VERSION { public static int SDK_INT = 36; }
}
""",
    "android.os.Looper": """
public class Looper {
    public static Looper getMainLooper() {return new Looper();}
}
""",
    "android.os.SystemClock": """
public class SystemClock {
    public static long now = 7500;
    public static long elapsedRealtime() {return now;}
}
""",
    "android.os.Handler": """
import java.util.*;
public class Handler {
    private static final Queue<Runnable> ready = new ArrayDeque<>();
    public static final Map<Runnable, Long> delayed = new IdentityHashMap<>();
    public Handler(Looper looper) {}
    public boolean post(Runnable r) {return ready.add(r);}
    public boolean postDelayed(Runnable r, long delay) {
        assert delay > 0;
        assert delayed.put(r,SystemClock.now + delay)==null : "timer duplicated";
        return true;
    }
    public void removeCallbacks(Runnable r) {delayed.remove(r);}
    public static void drain() {while (!ready.isEmpty()) ready.remove().run();}
    public static void fire(Runnable r) {
        assert delayed.containsKey(r) && delayed.remove(r)<=SystemClock.now;
        r.run();
    }
}
""",
    "android.content.pm.PackageManager": """
import android.content.Intent;
public class PackageManager {
    public static final int PERMISSION_GRANTED = 0;
    public Intent getLaunchIntentForPackage(String name) {return new Intent();}
}
""",
    "android.content.Context": """
import android.app.*;
import android.content.pm.PackageManager;
public class Context {
    public final AlarmManager clock = new AlarmManager();
    public final NotificationManager notifications = new NotificationManager();
    public <T> T getSystemService(Class<T> type) {
        if (type == AlarmManager.class) return type.cast(clock);
        if (type == NotificationManager.class) return type.cast(notifications);
        throw new AssertionError("unexpected system service");
    }
    public PackageManager getPackageManager() {return new PackageManager();}
    public String getPackageName() {return "kr.jhch110398.onefolio";}
}
""",
    "android.content.Intent": """
public class Intent {
    public static final int FLAG_ACTIVITY_SINGLE_TOP=0x20000000, FLAG_ACTIVITY_CLEAR_TOP=0x04000000;
    public String action;
    public Class<?> target;
    public int flags;
    public Intent() {}
    public Intent(Context owner, Class<?> cls) {target = cls;}
    public Intent setAction(String v) {action = v; return this;}
    public String getAction() {return action;}
    public Intent addFlags(int v) {flags |= v; return this;}
}
""",
    "android.content.ComponentName": "public class ComponentName {}",
    "android.app.Activity": """
import android.content.*;
public class Activity extends Context {
    public int starts, asks, permission = -1;
    public boolean finishing, destroyed, deny, unavailable, noDialog;
    public Intent request;
    public boolean isFinishing() {return finishing;}
    public boolean isDestroyed() {return destroyed;}
    public int checkSelfPermission(String permissionName) {
        assert permissionName.equals("android.permission.POST_NOTIFICATIONS");
        return permission;
    }
    public void requestPermissions(String[] names, int id) {
        assert names.length==1 && names[0].equals("android.permission.POST_NOTIFICATIONS");
        asks++;
        if (noDialog) throw new IllegalStateException();
    }
    public ComponentName startForegroundService(Intent intent) {
        starts++;
        if (deny) throw new SecurityException();
        if (unavailable) return null;
        request=intent;
        return new ComponentName();
    }
}
""",
    "android.app.AlarmManager": """
import android.os.Handler;
public class AlarmManager {
    public static final int ELAPSED_REALTIME_WAKEUP=2;
    public interface OnAlarmListener {void onAlarm();}
    public long next;
    public boolean deny;
    public OnAlarmListener pending;
    public void set(int type, long time, String tag, OnAlarmListener callback, Handler handler) {
        assert type==ELAPSED_REALTIME_WAKEUP && pending==null && handler!=null;
        if (deny) throw new SecurityException();
        pending=callback;
        next=time;
    }
    public void cancel(OnAlarmListener cb) {if (pending==cb) {pending=null;next=0;}}
    public void fire() {
        OnAlarmListener cb=pending;
        assert cb!=null;
        pending=null;
        cb.onAlarm();
    }
}
""",
    "android.app.Service": """
import android.content.*;
import android.os.IBinder;
public abstract class Service extends Context {
    public static final int START_NOT_STICKY=2, STOP_FOREGROUND_REMOVE=1;
    public Notification shown;
    public boolean denyForeground, stopped, removed;
    public void startForeground(int id, Notification value) {
        assert id!=0;
        if (denyForeground) throw new SecurityException();
        shown=value;
    }
    public void stopForeground(int flags) {removed=flags==STOP_FOREGROUND_REMOVE;}
    public void stopSelf() {stopped=true;}
    public abstract int onStartCommand(Intent intent,int flags,int id);
    public abstract IBinder onBind(Intent intent);
    public void onTimeout(int id, int type) {}
    public void onDestroy() {}
}
""",
    "android.webkit.JavascriptInterface": """
@java.lang.annotation.Retention(java.lang.annotation.RetentionPolicy.RUNTIME)
public @interface JavascriptInterface {}
""",
    "android.webkit.WebView": """
import java.util.*;
public class WebView {
    public Object bridge;
    public int pauses,resumes,ticks;
    public String status;
    public void addJavascriptInterface(Object session,String name) {
        assert name.equals("OnefolioRecorder");
        bridge=session;
    }
    public void removeJavascriptInterface(String name) {
        assert name.equals("OnefolioRecorder");
        bridge=null;
    }
    public void onPause() {pauses++;}
    public void onResume() {resumes++;}
    public void evaluateJavascript(String script, Object callback) {
        if (script.equals("window.__recordTick141&&window.__recordTick141()")) {ticks++; return;}
        for(String state:List.of("running","off","timeout","error")) {
            if (script.equals("window.__recordStatus141&&window.__recordStatus141('"+state+"')")) {
                status=state;
                return;
            }
        }
        throw new AssertionError("unexpected WebView instruction");
    }
}
""",
    "android.app.PendingIntent": """
import android.content.*;
public class PendingIntent {
    public static final int FLAG_IMMUTABLE=0x04000000, FLAG_UPDATE_CURRENT=0x08000000;
    public final Intent intent;
    public final int flags;
    private PendingIntent(Intent i, int f) {intent=i; flags=f;}
    public static PendingIntent getActivity(Context owner,int request,Intent i,int flags) {
        return new PendingIntent(i, flags);
    }
}
""",
    "android.app.NotificationChannel": """
public class NotificationChannel {
    public final String id;
    public final int importance;
    public NotificationChannel(String id,CharSequence name,int importance) {
        this.id=id; this.importance=importance;
    }
    public void setShowBadge(boolean value) {}
}
""",
    "android.app.NotificationManager": """
public class NotificationManager {
    public static final int IMPORTANCE_LOW = 2;
    public NotificationChannel channel;
    public void createNotificationChannel(NotificationChannel c) {channel=c;}
}
""",
    "android.app.Notification": """
import android.content.Context;
public class Notification {
    public static final int VISIBILITY_PRIVATE=0;
    public int visibility=-1;
    public String channel, title, text;
    public PendingIntent tap;
    public int icon;
    public boolean ongoing;
    public static class Builder {
        private final Notification n=new Notification();
        public Builder(Context owner) {}
        public Builder(Context owner,String id) {n.channel=id;}
        public Builder setContentTitle(CharSequence s) {n.title=s.toString(); return this;}
        public Builder setContentText(CharSequence s) {n.text=s.toString(); return this;}
        public Builder setSmallIcon(int id) {n.icon=id; return this;}
        public Builder setOngoing(boolean b) {n.ongoing=b; return this;}
        public Builder setVisibility(int v) {n.visibility=v; return this;}
        public Builder setOnlyAlertOnce(boolean b) {return this;}
        public Builder setContentIntent(PendingIntent p) {n.tap=p; return this;}
        public Notification build() {return n;}
    }
}
""",
    APP + ".TestAssetService": """
import android.app.*;
import android.os.*;
import android.webkit.*;
public class TestAssetService {
    final Activity owner=new Activity();
    final WebView web=new WebView();
    final AssetService.Session bridge;
    TestAssetService() {
        AssetService.attach(owner,web);
        bridge=(AssetService.Session)web.bridge;
    }
    void configure(int minutes,boolean ask) {
        bridge.configure(minutes,ask);
        Handler.drain();
    }
    AssetService start(AssetService service) {
        assert owner.request.target==AssetService.class;
        assert service.onStartCommand(owner.request,0,1)==Service.START_NOT_STICKY;
        assert service.onBind(owner.request)==null;
        return service;
    }
    static void armed(AssetService service, int minutes) {
        long due=SystemClock.now + minutes*60000L;
        assert Handler.delayed.size()==1 && Handler.delayed.get(service)==due;
        assert service.clock.pending==service && service.clock.next==due;
    }
    static void stopped(AssetService service) {
        assert Handler.delayed.isEmpty() && service.clock.pending==null;
        assert service.removed && service.stopped;
    }
    void recording() throws Exception {
        assert bridge.getClass().getMethod("configure",int.class,boolean.class)
            .isAnnotationPresent(JavascriptInterface.class);
        for(int n:new int[]{-1,2,4,6,20,59,61,Integer.MAX_VALUE}) configure(n,true);
        assert owner.starts==0 && owner.asks==0;
        AssetService.pause(web);
        assert web.pauses==1;
        configure(5,true);
        assert owner.starts==0 && owner.asks==0;
        AssetService.resume(web);
        assert owner.starts==1 && web.resumes==1;
        configure(5,true);
        assert owner.starts==1 && owner.asks==1;
        AssetService.pause(web);
        assert web.pauses==1;
        AssetService service=start(new AssetService());
        assert "running".equals(web.status);
        Notification note=service.shown;
        assert note.ongoing && note.icon!=0 && note.visibility==Notification.VISIBILITY_PRIVATE;
        assert note.channel.equals(service.notifications.channel.id);
        assert service.notifications.channel.importance==NotificationManager.IMPORTANCE_LOW;
        assert (note.tap.flags & PendingIntent.FLAG_IMMUTABLE)!=0;
        assert note.title.contains("Onefolio") && note.text.contains("설정");
        armed(service,5);
        for(int n:new int[]{1,3,5,10,15,30,60,1}) {
            configure(n,false);
            armed(service,n);
            long due=service.clock.next;
            SystemClock.now=due-1;
            configure(n,false);
            service.run();
            assert web.ticks==0 && service.clock.next==due;
        }
        SystemClock.now++;
        service.clock.fire();
        service.run(); // a queued main callback races with the alarm
        assert web.ticks==1;
        armed(service,1);
        SystemClock.now+=60000;
        Handler.fire(service);
        service.onAlarm(); // opposite race
        assert web.ticks==2;
        armed(service,1);
        SystemClock.now+=600000;
        service.clock.fire(); // delayed alarm: no catch-up storm
        assert web.ticks==3;
        armed(service,1);
        configure(0,false);
        assert "off".equals(web.status);
        stopped(service);
        SystemClock.now+=60000;
        service.onAlarm();
        service.onDestroy();
        assert web.ticks==3 && "off".equals(web.status);
        AssetService.resume(web);
        AssetService.pause(web);
        assert web.pauses==2 && owner.starts==1;
        AssetService.detach(web);
        assert web.bridge==null;
    }
    void failures() {
        owner.deny=true;
        configure(1,false);
        assert "error".equals(web.status);
        owner.deny=false;
        owner.unavailable=true;
        web.status=null;
        configure(1,false);
        assert "error".equals(web.status);
        owner.unavailable=false;
        owner.noDialog=true;
        configure(1,true);
        AssetService failed=new AssetService();
        failed.denyForeground=true;
        web.status=null;
        stopped(start(failed));
        assert "error".equals(web.status) && owner.asks==1;
        owner.permission=0;
        configure(3,true);
        assert owner.asks==1;
        AssetService fallback=new AssetService();
        fallback.clock.deny=true;
        start(fallback);
        assert fallback.clock.pending==null && "running".equals(web.status);
        AssetService.pause(web);
        SystemClock.now+=180000;
        Handler.fire(fallback);
        assert web.ticks==1;
        fallback.onTimeout(1,1);
        stopped(fallback);
        fallback.onDestroy();
        assert "timeout".equals(web.status);
        AssetService.resume(web);
        AssetService resumed=start(new AssetService());
        armed(resumed,3);
        resumed.onDestroy();
        assert "error".equals(web.status) && Handler.delayed.isEmpty() && resumed.clock.pending==null;
        AssetService.detach(web);
    }
    void replacement() {
        Build.VERSION.SDK_INT=32;
        configure(10,true);
        assert owner.starts==1 && owner.asks==0;
        AssetService old=start(new AssetService());
        bridge.configure(1,true);
        TestAssetService other=new TestAssetService();
        Handler.drain();
        stopped(old);
        other.configure(3,false);
        AssetService next=other.start(new AssetService());
        AssetService.detach(web);
        configure(0,false);
        armed(next,3);
        assert !next.stopped && other.owner.starts==1;
        AssetService.detach(other.web);
        stopped(next);
        other.configure(1,true);
        assert other.owner.starts==1;
    }
    void cancelled() {
        owner.finishing=true;
        configure(1,true);
        owner.finishing=false;
        owner.destroyed=true;
        configure(1,true);
        assert owner.starts==0;
        owner.destroyed=false;
        configure(1,false);
        configure(0,false); // switched off before onStartCommand
        stopped(start(new AssetService()));
        AssetService.detach(web);
        AssetService stale=new AssetService();
        assert stale.onStartCommand(null,0,2)==Service.START_NOT_STICKY;
        stopped(stale);
    }
    public static void main(String[] args) throws Exception {
        if (!TestAssetService.class.desiredAssertionStatus()) throw new IllegalStateException();
        new TestAssetService().recording();
        System.out.println("PASS native bridge, permission, private notification, all intervals, dual callback deduplication, off");
        new TestAssetService().failures();
        System.out.println("PASS foreground denial, optional notification permission, alarm fallback, timeout and recovery");
        new TestAssetService().replacement();
        new TestAssetService().cancelled();
        System.out.println("PASS stale sessions, detach, cancellation during startup and orphan service shutdown");
    }
}
""",
}


def run(ecj: Path, service: Path) -> None:
    if not ecj.is_file() or not service.is_file():
        raise SystemExit("Pass the Eclipse compiler JAR and AssetService.java")
    with tempfile.TemporaryDirectory(prefix="onefolio-service-test-") as work:
        classes = Path(work, "classes")
        classes.mkdir()
        inputs = [str(service.resolve())]
        for name, definition in SOURCES.items():
            package, cls = name.rsplit(".", 1)
            source = Path(work, *package.split("."), cls + ".java")
            source.parent.mkdir(parents=True, exist_ok=True)
            source.write_text(f"package {package};\n{definition}\n", encoding="utf-8")
            inputs.append(str(source))
        subprocess.run(["java", "-jar", str(ecj.resolve()), "-proc:none", "-17", "-d", str(classes), *inputs],
                       check=True, timeout=60)
        subprocess.run(["java", "-ea", "-cp", str(classes), APP + ".TestAssetService"], check=True, timeout=30)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    run(Path(sys.argv[1]), Path(sys.argv[2]))
