package io.hideh11.cuenote;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.text.InputType;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public final class MainActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net", PLAYER = "https://io.hideh11.cuenote";
    private static final int OPEN = 101, SAVE = 102, MIC = 103;
    private final ExecutorService workers = Executors.newFixedThreadPool(2);
    private final Map<Integer,TranscriptionClient> jobs = new HashMap<>();
    private WebView web;
    private FrameLayout container;
    private View full;
    private WebChromeClient.CustomViewCallback fullCallback;
    private WebMessagePort channel;
    private KeyStoreBox keys;
    private LocalDictation dictation;
    private boolean active;
    private int fileReq=-1, micReq=-1;
    private String exportText, micLanguage, shared;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        keys=new KeyStoreBox(this);
        container=new FrameLayout(this);
        container.setFitsSystemWindows(true);
        container.setBackgroundColor(Color.rgb(247,248,250));
        setContentView(container);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(247,248,250));
        container.addView(web,new FrameLayout.LayoutParams(-1,-1));
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req) {
                Uri u=req.getUrl();
                String host=u.getHost(), path=u.getPath();
                if (!"https".equals(u.getScheme()) || host==null || path==null) return null;
                boolean main="appassets.androidplatform.net".equals(host);
                if(!main && !"io.hideh11.cuenote".equals(host)) return null;
                boolean ok=main ? path.matches("/(index[.]html|app[.]css|app[.]js|timeline[.]js|gemini[.]js)") : path.equals("/player.html");
                if(ok)try {
                    String mime=path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":"text/html";
                    Map<String,String> headers=new HashMap<>();
                    headers.put("Cache-Control","no-store");
                    headers.put("Referrer-Policy","strict-origin-when-cross-origin");
                    headers.put("X-Content-Type-Options","nosniff");
                    if (main) headers.put("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src "+PLAYER+"; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
                    return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,getAssets().open(path.substring(1)));
                } catch (IOException ignored) {}
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!r.isForMainFrame()) return !"https".equals(u.getScheme()) && !"about".equals(u.getScheme());
                if (r.hasGesture() && "https".equals(u.getScheme()) && u.getHost()!=null &&
                    (u.getHost().equals("youtube.com")||u.getHost().endsWith(".youtube.com")||u.getHost().equals("youtu.be")))
                    external(u.toString());
                return true;
            }
            @Override public void onPageFinished(WebView w,String url) {
                if(!url.equals(HOME+"/index.html") || channel!=null) return;
                WebMessagePort[] ports=w.createWebMessageChannel();
                channel=ports[0];
                channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
                    @Override public void onMessage(WebMessagePort port, WebMessage msg){
                        try {handle(new JSONObject(msg.getData()));} catch (Exception ignored) {}
                    }
                });
                w.postWebMessage(new WebMessage("cuenote",new WebMessagePort[]{ports[1]}), Uri.parse(HOME));
                deliverShare();
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onShowCustomView(View v,CustomViewCallback cb) {
                if(full!=null){cb.onCustomViewHidden();return;}
                full=v; fullCallback=cb;
                container.addView(v,new FrameLayout.LayoutParams(-1,-1));
                web.setVisibility(View.INVISIBLE);
            }
            @Override public void onHideCustomView(){hideFull();}
        });
        rememberShare(getIntent());
        web.loadUrl(HOME+"/index.html");
    }
    private void hideFull(){
        if (full==null) return;
        container.removeView(full);
        web.setVisibility(View.VISIBLE);
        full=null;
        WebChromeClient.CustomViewCallback previous=fullCallback;
        fullCallback=null;
        previous.onCustomViewHidden();
    }
    private void rememberShare(Intent intent){
        if(intent==null|| !Intent.ACTION_SEND.equals(intent.getAction())) return;
        CharSequence v=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if(v!=null) shared=v.subSequence(0,Math.min(v.length(),8192)).toString();
    }
    @Override protected void onNewIntent(Intent in){
        super.onNewIntent(in);
        setIntent(in);
        hideFull();
        rememberShare(in);
        deliverShare();
    }
    private void deliverShare(){
        if (channel!=null && shared!=null) {event("share",shared);shared=null;}
    }
    private void post(JSONObject o){
        if(channel!=null) try {channel.postMessage(new WebMessage(o.toString()));}catch(Exception ignored){}
    }
    private void event(String name,Object data){
        try {post(new JSONObject().put("event",name).put("data",data));}catch(JSONException ignored){}
    }
    private void reply(int id,Object result,String error){
        runOnUiThread(()->{try{post(new JSONObject().put("id",id).put("value",result).put("error",error));}catch(JSONException ignored){}});
    }
    private void answer(int id,Object value){reply(id,value,null);}
    private void error(int id,String message){reply(id,null,message);}
    private JSONObject settings() throws JSONException {
        return new JSONObject().put("key",keys.present()).put("persist",keys.saved()).put("speech",LocalDictation.supported(this));
    }
    private void handle(JSONObject req) throws JSONException {
        int id=req.getInt("id");
        JSONObject p=req.getJSONObject("data");
        try {
            switch(req.getString("type")){
            case "config": answer(id,settings()); break;
            case "key": keyPrompt(id); break;
            case "erase": keys.put(null,false);answer(id,settings());break;
            case "studio": external("https://aistudio.google.com/apikey");answer(id,true);break;
            case "exit": finish();break;
            case "openVideo":
                if (!p.getString("video").matches("[A-Za-z0-9_-]{11}")) throw new IllegalArgumentException();
                external("https://www.youtube.com/watch?v="+p.getString("video")+"&t="+Math.max(0,p.optInt("time"))+"s");
                answer(id,true);break;
            case "paste":
                ClipboardManager clipboard=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
                ClipData clip=clipboard.getPrimaryClip();
                CharSequence value=(clip!=null && clip.getItemCount()>0)?clip.getItemAt(0).getText():null;
                if(value==null || value.length()>2000000) error(id,"클립보드에 읽을 수 있는 텍스트가 없습니다.");
                else answer(id,value.toString());
                break;
            case "copy":
                if(p.getString("text").length()>300000){error(id,"클립보드에 담기에는 대사가 너무 깁니다. TXT로 저장해 주세요.");break;}
                ((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("CueNote",p.getString("text")));
                answer(id,true); break;
            case "import": case "export":
                if(fileReq!=-1){error(id,"이미 파일을 선택하고 있습니다.");break;}
                boolean save=req.getString("type").equals("export");
                Intent file=new Intent(save?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
                file.addCategory(Intent.CATEGORY_OPENABLE);
                file.setType(save?"text/plain":"*/*");
                if(save){
                    String name=p.optString("name");
                    if(!name.matches("CueNote_[A-Za-z0-9_-]{11}[.](srt|txt)"))throw new IllegalArgumentException();
                    if(name.endsWith(".srt")){
                        String mime=MimeTypeMap.getSingleton().getMimeTypeFromExtension("srt");
                        file.setType(mime==null?"application/x-subrip":mime);
                    }
                    file.putExtra(Intent.EXTRA_TITLE,name);
                    exportText=p.getString("text");
                }
                startActivityForResult(file,save?SAVE:OPEN);
                fileReq=id; break;
            case "generate":
                if(!keys.present()){error(id,"Gemini API 키를 먼저 등록하세요.");break;}
                if(!jobs.isEmpty()){error(id,"전사가 이미 진행 중입니다.");break;}
                final String model=p.getString("model");
                final JSONObject body=p.getJSONObject("body");
                final TranscriptionClient job=new TranscriptionClient();
                jobs.put(id,job);
                workers.execute(()->{
                    try{
                        JSONObject result=job.generate(model,body,keys);
                        runOnUiThread(()->{if(jobs.remove(id)!=null)answer(id,result);});
                    }catch(Exception e){
                        String msg=e instanceof IOException && e.getMessage()!=null && e.getMessage().matches(".*[가-힣].*") ? e.getMessage() : "Gemini에 연결하지 못했습니다. 네트워크와 API 키를 확인하세요.";
                        runOnUiThread(()->{if(jobs.remove(id)!=null)error(id,msg);});
                    }
                });break;
            case "cancel":
                int target=p.getInt("id");
                TranscriptionClient running=jobs.remove(target);
                if(running!=null){running.cancel();error(target,"전사를 취소했습니다.");}
                answer(id,true);break;
            case "mic":
                if(!active||micReq!=-1||dictation!=null||!LocalDictation.supported(this)){
                    error(id,"이 기기에서 온디바이스 음성 인식을 시작할 수 없습니다.");break;
                }
                micLanguage=p.getString("language");
                if(!micLanguage.matches("[a-z]{2}-[A-Z]{2}"))throw new IllegalArgumentException();
                micReq=id;
                if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
                else beginMic();
                break;
            case "clock":
                if(dictation!=null)dictation.clock(p.optDouble("time",0),p.optBoolean("playing"));
                break;
            case "stopMic": releaseMic(); answer(id,true);break;
            default: error(id,"지원하지 않는 동작입니다.");
            }
        } catch(Exception e){error(id,"작업을 완료하지 못했습니다. 설정을 확인하고 다시 시도하세요.");}
    }
    private void keyPrompt(int id){
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int dp=(int)(22*getResources().getDisplayMetrics().density);
        box.setPadding(dp,dp/2,dp,0);
        EditText entry=new EditText(this);
        entry.setHint("Gemini API 키");
        entry.setSingleLine(true);
        entry.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        entry.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        CheckBox remember=new CheckBox(this);
        remember.setText("이 기기에 암호화해 저장");
        remember.setChecked(keys.saved());
        box.addView(entry);box.addView(remember);
        AlertDialog d=new AlertDialog.Builder(this).setTitle("개인 API 키 등록")
            .setMessage("Google AI Studio에서 발급한 키를 입력하세요. 저장을 선택하지 않으면 앱을 종료할 때 지워집니다.")
            .setView(box).setPositiveButton("등록",null)
            .setNegativeButton("취소",(v,i)->answer(id,false)).setOnCancelListener(v->answer(id,false)).create();
        d.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d.show();
        d.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener(v->{
            String k=entry.getText().toString().trim();
            if(!k.matches("[A-Za-z0-9._-]{16,512}")){entry.setError("키 형식을 확인하세요.");return;}
            try{keys.put(k,remember.isChecked());answer(id,settings());}
            catch(Exception e){error(id,"키를 저장할 수 없습니다. 기기 저장을 해제하고 다시 시도하세요.");}
            entry.setText("");d.dismiss();
        });
    }
    private void external(String url) {
        try{startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));}
        catch(Exception ex){Toast.makeText(this,"링크를 열 앱을 찾을 수 없습니다.",Toast.LENGTH_SHORT).show();}
    }
    private void releaseMic(){if(dictation!=null){dictation.stop();dictation=null;}}
    private void beginMic(){
        int id=micReq;micReq=-1;
        if(id<0)return;
        try {
            dictation=new LocalDictation(this,new LocalDictation.Listener(){
                public void onLine(double start,double end,String text){
                    try{event("line",new JSONObject().put("start",start).put("end",end).put("text",text));}catch(JSONException ignored){}
                }
                public void onStatus(String message,boolean stopped){
                    if(stopped)dictation=null;
                    try{event("micStatus",new JSONObject().put("message",message).put("stopped",stopped));}catch(JSONException ignored){}
                }
            });
            answer(id,true);
            dictation.start(micLanguage);
        } catch(Exception e){releaseMic();event("micStatus",micFailure());}
    }
    private JSONObject micFailure(){
        try{return new JSONObject().put("message","기기에서 음성 인식을 시작할 수 없습니다.").put("stopped",true);}catch(Exception e){return new JSONObject();}
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==MIC&&micReq>=0){
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED){
                if(active)beginMic();
            }else{error(micReq,"마이크 권한을 허용해야 기기 받아쓰기를 사용할 수 있습니다.");micReq=-1;}
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent resultIntent){
        super.onActivityResult(code,result,resultIntent);
        if((code!=OPEN&&code!=SAVE)||fileReq<0)return;
        final int id=fileReq;fileReq=-1;
        final String contents=exportText;exportText=null;
        final Uri uri=resultIntent==null?null:resultIntent.getData();
        if(result!=RESULT_OK||uri==null){answer(id,false);return;}
        if(!"content".equals(uri.getScheme())){error(id,"이 저장 위치를 사용할 수 없습니다.");return;}
        workers.execute(()->{
            try{
                if(code==OPEN)answer(id,TranscriptionClient.read(getContentResolver().openInputStream(uri),2000000));
                else{
                    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                        if(out==null)throw new IOException();
                        out.write(contents.getBytes(StandardCharsets.UTF_8));
                    }
                    answer(id,true);
                }
            }catch(Exception e){error(id,code==OPEN?"2 MB 이하의 UTF-8 자막 파일을 선택하세요.":"저장하지 못했습니다. 다른 폴더를 선택해 주세요.");}
        });
    }
    @Override public void onBackPressed(){
        if(full!=null){hideFull();return;}
        if(channel!=null)event("back",true);else finish();
    }
    @Override protected void onResume(){
        super.onResume();active=true;
        if(web!=null)web.onResume();
        if(micReq>=0&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)beginMic();
    }
    @Override protected void onPause(){
        active=false;
        if(dictation!=null){releaseMic();event("micPaused",true);}
        event("pause",true);
        if(web!=null){web.evaluateJavascript("if(window.cuePause)window.cuePause()",null);web.onPause();}
        super.onPause();
    }
    @Override protected void onDestroy(){
        releaseMic();hideFull();
        for(TranscriptionClient j:jobs.values())j.cancel();
        jobs.clear();
        workers.shutdownNow();
        if(channel!=null){channel.close();channel=null;}
        container.removeAllViews();
        web.destroy();
        super.onDestroy();
    }
}
