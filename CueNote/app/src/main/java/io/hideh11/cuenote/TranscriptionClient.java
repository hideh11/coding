package io.hideh11.cuenote;

import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

final class TranscriptionClient {
    private volatile HttpsURLConnection running;
    private volatile boolean cancelled;
    void cancel(){
        cancelled=true;
        HttpsURLConnection c=running;
        if (c!=null) new Thread(c::disconnect).start();
    }
    static String read(InputStream stream, int limit) throws IOException {
        if (stream==null) throw new IOException();
        try (InputStream in=stream; ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] buffer=new byte[16384];
            for(int n; (n=in.read(buffer))!=-1;){
                if(out.size()+n>limit) throw new EOFException();
                out.write(buffer,0,n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
    JSONObject generate(String model,JSONObject body,KeyStoreBox keys) throws IOException {
        String k;
        try {k=keys.get();} catch (Exception e){throw new IOException("Gemini API 키를 다시 등록해 주세요.");}
        if (!model.matches("gemini-[a-z0-9.\\-]{1,70}")) throw new IOException("모델 이름을 확인해 주세요.");
        HttpsURLConnection c = null;
        try {
            URL url = new URL("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent");
            running=c=(HttpsURLConnection)url.openConnection();
            if (cancelled) throw new IOException("전사를 취소했습니다.");
            c.setConnectTimeout(20000);
            c.setReadTimeout(240000);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST");
            c.setRequestProperty("x-goog-api-key",k);
            c.setRequestProperty("Content-Type","application/json; charset=utf-8");
            c.setDoOutput(true);
            byte[] input=body.toString().getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(input.length);
            try (OutputStream out=c.getOutputStream()) {out.write(input);}
            int status=c.getResponseCode();
            if(status!=200) {
                String why="";
                try {why=new JSONObject(read(c.getErrorStream(),16384)).getJSONObject("error").optString("message").toLowerCase(java.util.Locale.ROOT);}catch(Exception ignored){}
                if(status==401||status==403||why.contains("api key")||why.contains("auth key"))
                    throw new IOException("API 키나 프로젝트의 모델 접근 권한을 확인해 주세요. ("+status+")");
                if(status==429) throw new IOException("Gemini 요청 한도에 도달했습니다. 할당량을 확인하거나 잠시 후 다시 시도하세요.");
                if(status==404) throw new IOException("선택한 Gemini 모델을 사용할 수 없습니다. 설정에서 모델 이름을 확인해 주세요.");
                if(status==400) throw new IOException("Gemini가 요청을 처리하지 못했습니다. 공개 영상인지, 모델이 YouTube 입력을 지원하는지 확인해 주세요.");
                throw new IOException("Gemini 요청이 실패했습니다. 잠시 후 다시 시도하세요. ("+status+")");
            }
            try { return new JSONObject(read(c.getInputStream(), 3*1024*1024)); }
            catch(org.json.JSONException ex){throw new IOException("응답 형식을 읽을 수 없습니다.");}
        } catch(SocketTimeoutException e){throw new IOException("Gemini 응답 시간이 초과되었습니다.");}
        catch(UnknownHostException|ConnectException e){throw new IOException("네트워크에 연결할 수 없습니다.");}
        finally{running=null;if(c!=null)c.disconnect();}
    }
}
