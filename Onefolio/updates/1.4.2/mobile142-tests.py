"""Check the Android asset recorder against deterministic Android and clock doubles.

Usage: python mobile142-tests.py path/to/ecj.jar path/to/AssetService.java
The compiler and test run in a temporary directory. Only the service's wall-clock
call is substituted in a private source copy. No broker or Android SDK is needed.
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
    public static long base = java.time.Instant.parse("2026-12-21T15:00:00Z").toEpochMilli()-now;
    public static long wallTime() {return base+now;}
    public static void moveTo(long ms) {
        if (ms < wallTime()) throw new IllegalArgumentException("cannot reverse elapsed time");
        now+=ms-wallTime();
    }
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
        assert delay > 0 : "immediate or negative repeating deadline";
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
    public static final int ELAPSED_REALTIME_WAKEUP=2, RTC_WAKEUP=0, RTC=1, ELAPSED_REALTIME=3;
    public interface OnAlarmListener {void onAlarm();}
    public long next;
    public boolean deny;
    public OnAlarmListener pending;
    public void set(int type, long time, String tag, OnAlarmListener callback, Handler handler) {
        assert (type==ELAPSED_REALTIME_WAKEUP || type==RTC_WAKEUP || type==RTC || type==ELAPSED_REALTIME);
        assert pending==null && handler!=null;
        if(type==RTC_WAKEUP || type==RTC) time-=android.os.SystemClock.base;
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
    public int pauses,resumes,ticks,edges;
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
        if (script.equals("window.__marketChanged142&&window.__marketChanged142()")) {edges++; return;}
        for(String state:List.of("running","off","timeout","error","waiting","limited","background","paused")) {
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
    void schedule(long until, long opens, int minutes) {
        bridge.market(until,opens);
        configure(minutes,false);
    }
    void enableMarket() {
        long until=SystemClock.wallTime()+6*3600000L;
        bridge.market(until, until+3600000L);
        Handler.drain();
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
        assert Handler.delayed.get(service)==due;
        assert service.clock.pending==service && service.clock.next==due;
    }
    static void stopped(AssetService service) {
        assert !Handler.delayed.containsKey(service) && service.clock.pending==null;
        assert service.removed && service.stopped;
    }
    void recording() throws Exception {
        assert bridge.getClass().getMethod("configure",int.class,boolean.class)
            .isAnnotationPresent(JavascriptInterface.class);
        assert bridge.getClass().getMethod("market",double.class,double.class)
            .isAnnotationPresent(JavascriptInterface.class);
        for(int n:new int[]{-1,2,4,6,20,59,61,Integer.MAX_VALUE}) configure(n,true);
        assert owner.starts==0 && owner.asks==0;
        AssetService.pause(web);
        assert web.pauses==1;
        enableMarket();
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
        schedule(0,0,0);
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
        enableMarket();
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
        assert "error".equals(web.status) && !Handler.delayed.containsKey(resumed) && resumed.clock.pending==null;
        AssetService.detach(web);
    }
    void replacement() {
        enableMarket();
        Build.VERSION.SDK_INT=32;
        configure(10,true);
        assert owner.starts==1 && owner.asks==0;
        AssetService old=start(new AssetService());
        bridge.configure(1,true);
        TestAssetService other=new TestAssetService();
        Handler.drain();
        stopped(old);
        other.enableMarket();
        other.configure(3,false);
        AssetService next=other.start(new AssetService());
        old.onTimeout(1,1);
        assert "running".equals(other.web.status) : "old timeout affected live session";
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
        enableMarket();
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
    void idle() {
        assert owner.clock.pending==null && Handler.delayed.isEmpty() : "unexpected reminder left armed";
    }
    void expectBoundary(long epoch) {
        long due=epoch-SystemClock.base;
        assert Handler.delayed.get(bridge)==due : "wrong boundary or fallback timer";
        assert owner.clock.pending==bridge && owner.clock.next==due : "wrong backup alarm";
    }
    void finish() {
        schedule(0,0,0);
        AssetService.detach(web);
        idle();
    }
    // At a close, a queued interval callback must never issue a late refresh.
    void closeAndReopen() {
        long close=SystemClock.wallTime()+60000L;
        long open=close+3600000L;
        schedule(close,open,1);
        AssetService service=start(new AssetService());
        AssetService.pause(web);
        expectBoundary(close);
        SystemClock.moveTo(close-1);
        assert web.ticks==0 && !service.stopped;
        int before=web.edges;
        SystemClock.moveTo(close);
        service.onAlarm();
        bridge.run();
        bridge.onAlarm();
        assert web.edges==before+1 && web.ticks==0 : "duplicate market close or out of session tick";
        stopped(service);
        schedule(0,open,0);
        service.onDestroy();
        expectBoundary(open);
        SystemClock.moveTo(open-1);
        service.onAlarm();
        bridge.run();
        assert web.ticks==0 && owner.starts==1;
        expectBoundary(open);
        before=web.edges;
        SystemClock.moveTo(open);
        owner.clock.fire();
        bridge.run();
        assert web.edges==before+1 : "duplicate market open";
        long nextClose=open+23*3600000L;
        schedule(nextClose,nextClose+3600000L,1);
        assert owner.starts==1 : "must not start a foreground service from the background";
        expectBoundary(open+60000L);
        int ticks=web.ticks;
        // A cancelled alarm can arrive after another deadline has been armed.
        SystemClock.moveTo(open+30000L);
        bridge.onAlarm();
        expectBoundary(open+60000L);
        SystemClock.moveTo(open+60000L);
        Handler.fire(bridge);
        bridge.onAlarm();
        assert web.ticks==ticks+1;
        expectBoundary(open+120000L);
        AssetService.resume(web);
        assert owner.starts==2 : "did not resume foreground service";
        AssetService resumed=start(new AssetService());
        armed(resumed,1);
        expectBoundary(nextClose);
        finish();
        stopped(resumed);
    }
    void closedLaunch() {
        // A long weekend must not start the service or poll even once.
        long open=SystemClock.wallTime()+72*3600000L;
        schedule(0,open,0);
        AssetService.pause(web);
        assert owner.starts==0;
        expectBoundary(open);
        SystemClock.moveTo(open-1);
        bridge.run();
        assert web.ticks==0 && owner.starts==0;
        expectBoundary(open);
        int before=web.edges;
        SystemClock.moveTo(open+900000L);
        AssetService.resume(web);
        bridge.run();
        assert web.edges>before && web.ticks==0;
        long close=open+23*3600000L;
        schedule(close,close+3600000L,3);
        assert owner.starts==1;
        AssetService active=start(new AssetService());
        armed(active,3);
        finish();
        stopped(active);
    }
    void disabledWhileClosed() {
        long open=SystemClock.wallTime()+3600000L;
        schedule(0,open,0);
        expectBoundary(open);
        AlarmManager.OnAlarmListener alreadyQueued=owner.clock.pending;
        schedule(0,0,0);
        idle();
        int before=web.edges;
        SystemClock.moveTo(open);
        alreadyQueued.onAlarm();
        bridge.run();
        assert before==web.edges && owner.starts==0 && web.ticks==0;
        idle();
        AssetService.detach(web);
    }
    void detachedReminder() {
        long open=SystemClock.wallTime()+3600000L;
        schedule(0,open,0);
        expectBoundary(open);
        AlarmManager.OnAlarmListener stale=owner.clock.pending;
        AssetService.detach(web);
        idle();
        int before=web.edges;
        SystemClock.moveTo(open);
        stale.onAlarm();
        assert web.edges==before && web.ticks==0 && owner.starts==0;
    }
    void missedClose() {
        long close=SystemClock.wallTime()+35000L;
        long open=close+3600000L;
        schedule(close,open,5);
        AssetService service=start(new AssetService());
        AssetService.pause(web);
        expectBoundary(close);
        SystemClock.moveTo(close+900000L);
        // Android may resume the Activity before a deferred alarm is delivered.
        AssetService.resume(web);
        assert owner.starts==1 && web.ticks==0;
        stopped(service);
        schedule(0,open,0);
        expectBoundary(open);
        finish();
    }
    void overdueStart() {
        long close=SystemClock.wallTime()+5000L, open=close+3600000L;
        schedule(close,open,1);
        assert owner.starts==1;
        SystemClock.moveTo(close);
        AssetService late=start(new AssetService());
        stopped(late);
        assert web.ticks==0;
        Handler.fire(bridge);
        schedule(0,open,0);
        expectBoundary(open);
        finish();
    }
    void marketClockFallback() {
        long close=SystemClock.wallTime()+30000L, open=close+3600000L;
        owner.clock.deny=true;
        schedule(close,open,15);
        AssetService service=start(new AssetService());
        int before=web.edges;
        for(double bogus: new double[]{-42,Double.NaN,Double.POSITIVE_INFINITY}) {
            bridge.market(bogus,0); bridge.market(0,bogus); Handler.drain();
            assert !service.stopped;
        }
        assert owner.clock.pending==null;
        SystemClock.moveTo(close);
        Handler.fire(bridge);
        assert web.edges==before+1 && web.ticks==0;
        stopped(service);
        schedule(0,open,0);
        SystemClock.moveTo(open);
        Handler.fire(bridge);
        assert web.edges==before+2;
        finish();
    }
    void timeoutCloseOpen() {
        long close=SystemClock.wallTime()+5*60000L, open=close+3600000L;
        schedule(close,open,1);
        AssetService expired=start(new AssetService());
        AssetService.pause(web);
        expired.onTimeout(1,1);
        expired.onDestroy();
        assert "timeout".equals(web.status);
        stopped(expired);
        expectBoundary(close);
        SystemClock.moveTo(close);
        Handler.fire(bridge);
        schedule(0,open,0);
        expectBoundary(open);
        SystemClock.moveTo(open);
        owner.clock.fire();
        long nextClose=open+23*3600000L;
        schedule(nextClose,nextClose+3600000L,1);
        assert web.ticks==0 && owner.starts==1;
        expectBoundary(nextClose);
        AssetService.resume(web);
        assert owner.starts==2;
        AssetService resumed=start(new AssetService());
        armed(resumed,1);
        finish();
        stopped(resumed);
    }
    public static void main(String[] args) throws Exception {
        if (!TestAssetService.class.desiredAssertionStatus()) throw new IllegalStateException();
        new TestAssetService().recording();
        System.out.println("PASS native bridge, permission, private notification, all intervals, dual callback deduplication, off");
        new TestAssetService().failures();
        System.out.println("PASS foreground denial, optional notification permission, alarm fallback, timeout and recovery");
        new TestAssetService().replacement();
        new TestAssetService().cancelled();
        System.out.println("PASS stale session timeouts, detach, cancellation during startup and orphan service shutdown");
        Build.VERSION.SDK_INT=36;
        new TestAssetService().closeAndReopen();
        new TestAssetService().closedLaunch();
        System.out.println("PASS closed launch, close boundary, no background FGS start, hidden session ticks and foreground recovery");
        new TestAssetService().disabledWhileClosed();
        new TestAssetService().detachedReminder();
        new TestAssetService().missedClose();
        System.out.println("PASS opt-out, cancelled and late alarms, stale session and delayed close on resume");
        new TestAssetService().overdueStart();
        new TestAssetService().marketClockFallback();
        new TestAssetService().timeoutCloseOpen();
        System.out.println("PASS delayed launch, invalid windows, missing alarms and timeout across market reopening");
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
        original = service.read_text(encoding="utf-8")
        if original.count("System.currentTimeMillis()") != 1:
            raise ValueError("Expected one wall clock access")
        injected = Path(work, "AssetService.java")
        injected.write_text(original.replace("System.currentTimeMillis()", "android.os.SystemClock.wallTime()"), encoding="utf-8")
        inputs = [str(injected)]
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
