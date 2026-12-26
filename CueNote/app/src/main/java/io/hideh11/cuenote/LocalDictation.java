package io.hideh11.cuenote;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.ArrayList;
import java.util.Locale;

/** Main thread only. The activity owns consent, microphone permission and lifecycle. */
final class LocalDictation {
    interface Listener {
        void onLine(double start, double end, String text);
        void onStatus(String message, boolean stopped);
    }

    private final Context context;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable resume = this::listen;
    private final Runnable lostClock = () -> fail("영상의 재생 상태를 확인할 수 없어 마이크를 껐습니다.");
    private SpeechRecognizer recognizer;
    private Round current;
    private Intent request;
    private boolean active, playing;
    private double position;
    private long lastTick, lastProgress;
    private int silent, interruptions;

    static boolean supported(Context context) {
        if (Build.VERSION.SDK_INT < 31) return false;
        try {
            return context.getPackageManager().hasSystemFeature(PackageManager.FEATURE_MICROPHONE)
                    && SpeechRecognizer.isOnDeviceRecognitionAvailable(context);
        } catch (RuntimeException ex) {
            return false;
        }
    }

    LocalDictation(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    void start(String languageTag) {
        stop();
        active = true;
        if (!supported(context)) {
            fail("이 기기에서는 기기 내 음성 인식을 사용할 수 없습니다.");
            return;
        }
        if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            fail("받아쓰기를 시작하려면 마이크 권한이 필요합니다.");
            return;
        }
        String tag = languageTag == null ? "" : languageTag.trim().replace('_', '-');
        if (tag.isEmpty() || "auto".equalsIgnoreCase(tag)) tag = Locale.getDefault().toLanguageTag();
        request = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, tag)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        if (Build.VERSION.SDK_INT >= 33) {
            request.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING,
                    RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY);
        }
        silent = interruptions = 0;
        lastTick = 0;
        listener.onStatus("영상을 스피커로 재생하면 받아쓰기를 시작합니다.", false);
    }

    void stop() {
        active = playing = false;
        release();
    }

    private void fail(String reason) {
        if (!active) return;
        stop();
        listener.onStatus(reason, true);
    }

    private void release() {
        // Invalidate the listener before cancellation. Late results must never cross a seek.
        current = null;
        main.removeCallbacksAndMessages(null);
        if (recognizer != null) {
            try { recognizer.cancel(); } catch (RuntimeException ignored) { }
            try { recognizer.destroy(); } catch (RuntimeException ignored) { }
            recognizer = null;
        }
    }

    void clock(double seconds, boolean isPlaying) {
        if (!active) return;
        if (!Double.isFinite(seconds) || seconds < 0) {
            lostClock.run();
            return;
        }
        long now = SystemClock.elapsedRealtime();
        double delta = seconds - position;
        long elapsed = now - lastTick;
        if (playing && elapsed > 2000) {
            lostClock.run();
            return;
        }
        // Allow clock jitter and fast playback without assigning speech to a distant seek target.
        boolean seek = lastTick != 0 && (delta < -0.25 ||
                delta > Math.max(1.25, (playing ? elapsed * 0.0025 : 0) + 0.4));
        boolean wasPlaying = playing;
        if (seek) release();
        position = seconds;
        lastTick = now;
        playing = isPlaying;
        main.removeCallbacks(lostClock);
        if (!playing) {
            if (!wasPlaying) return;
            main.removeCallbacks(resume);
            if (current != null && now - current.opened < 2500 && ++interruptions >= 3) {
                fail("영상 재생이 반복해서 중단됩니다. 다른 녹음 앱을 닫고 다시 시도해 주세요.");
                return;
            }
            // Stop microphone input immediately, but let a final result arrive after a pause.
            if (current != null) current.finish();
            else release();
            if (active) listener.onStatus("재생이 멈춰 마이크를 껐습니다.", false);
            return;
        }
        if (!wasPlaying || seek || delta > 0.001) lastProgress = now;
        if (now - lastProgress > 2000) {
            lostClock.run();
            return;
        }
        if (!wasPlaying || seek) {
            if (current != null) release();
            main.postDelayed(resume, seek ? 300 : 0);
        }
        main.postDelayed(lostClock, 2000);
    }

    private void listen() {
        if (!active || !playing || current != null) return;
        try {
            // Never fall back to a network recognizer, even when an offline model is missing.
            if (recognizer == null) recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
            current = new Round();
            recognizer.setRecognitionListener(current);
            main.postDelayed(current.limit, 40000);
            recognizer.startListening(request);
        } catch (SecurityException ex) {
            fail("마이크 권한과 기기의 마이크 사용 설정을 확인해 주세요.");
        } catch (RuntimeException ex) {
            fail("기기 내 음성 인식을 시작할 수 없습니다. 언어팩과 녹음 상태를 확인해 주세요.");
        }
    }

    private final class Round implements RecognitionListener {
        final long opened = SystemClock.elapsedRealtime();
        final Runnable limit = this::finish;
        final Runnable timeout = () -> {
            if (current != this) return;
            if (!playing) release();
            else fail("음성 인식기가 응답하지 않아 받아쓰기를 중단했습니다.");
        };
        double begin = position, end = -1;
        boolean finishing;

        void finish() {
            if (current != this || finishing) return;
            finishing = true;
            if (end < 0) end = position;
            main.removeCallbacks(limit);
            main.postDelayed(timeout, 3500);
            try { recognizer.stopListening(); }
            catch (RuntimeException ex) { timeout.run(); }
        }

        @Override public void onReadyForSpeech(Bundle params) {
            if (current == this && playing) listener.onStatus("기기 내 받아쓰기 중 · 마이크 사용 중", false);
        }
        @Override public void onBeginningOfSpeech() {
            if (current == this && !finishing) begin = Math.max(begin, position - 0.3);
        }
        @Override public void onEndOfSpeech() {
            if (current == this && end < 0) end = position;
        }
        @Override public void onResults(Bundle results) {
            if (current != this) return;
            ArrayList<String> choices = results == null ? null
                    : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            String text = choices == null || choices.isEmpty() ? null : choices.get(0);
            if (text == null || text.trim().isEmpty()) {
                onError(SpeechRecognizer.ERROR_NO_MATCH);
                return;
            }
            silent = interruptions = 0;
            complete(150);
            listener.onLine(begin, Math.max(begin + 0.1, end >= 0 ? end : position), text.trim());
        }
        @Override public void onError(int error) {
            if (current != this) return;
            if (!playing) { release(); return; }
            switch (error) {
                case SpeechRecognizer.ERROR_NO_MATCH:
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                    if (++silent < 3) {
                        complete(500L * silent);
                        listener.onStatus("말소리를 기다립니다. 스피커 음량을 확인해 주세요.", false);
                    } else fail("말소리를 세 번 인식하지 못했습니다. 음량과 언어를 확인해 주세요.");
                    break;
                case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
                    fail("기기의 음성 인식기가 선택한 언어를 지원하지 않습니다.");
                    break;
                case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:
                    fail("선택한 언어의 오프라인 음성 인식 언어팩을 설치해 주세요.");
                    break;
                case SpeechRecognizer.ERROR_AUDIO:
                case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                    fail("마이크를 사용할 수 없습니다. 다른 녹음 앱과 마이크 권한을 확인해 주세요.");
                    break;
                case SpeechRecognizer.ERROR_TOO_MANY_REQUESTS:
                    fail("기기의 음성 인식 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.");
                    break;
                default:
                    fail("기기 내 음성 인식이 중단되었습니다. 오류 코드 " + error);
            }
        }

        private void complete(long delay) {
            current = null;
            main.removeCallbacks(limit);
            main.removeCallbacks(timeout);
            if (playing) main.postDelayed(resume, delay);
            else release();
        }

        @Override public void onRmsChanged(float rms) { }
        @Override public void onBufferReceived(byte[] buffer) { }
        @Override public void onPartialResults(Bundle partial) { }
        @Override public void onEvent(int type, Bundle params) { }
    }
}
