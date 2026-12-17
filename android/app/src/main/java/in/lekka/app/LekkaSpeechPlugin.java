package in.lekka.app;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Android's own speech recogniser for the Lekka app.
 *
 * The app's web code was written for Chrome's speech recogniser, which Android's
 * in-app web view doesn't have. This plugin runs android.speech.SpeechRecognizer
 * (Google's, the same engine Chrome uses, offline when the Kannada pack is
 * downloaded) and sends the same events Chrome does: audiostart, speechstart,
 * speechend, result (interim or final, with alternatives), error, end, plus a
 * sound level for the orb. One phrase per session, like Chrome on Android; the
 * web code restarts it after each phrase. Every event carries the id the web
 * code gave the session, so a late event from an old session is ignored there.
 */
@CapacitorPlugin(
    name = "LekkaSpeech",
    permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone") }
)
public class LekkaSpeechPlugin extends Plugin {

    /** A session that hears nothing back from Google for this long is ended (some builds never answer). */
    private static final long SESSION_LIMIT_MS = 15000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer rec;
    private int session;
    private long lastLevelAt;
    /** Lekka is in the background: Android won't give it the mic, so a start waits for the return. */
    private boolean paused;
    private PluginCall pending;

    @PluginMethod
    public void available(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "afterPermission");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            begin(call);
        } else {
            int id = call.getInt("id", 0);
            emitError(id, "not-allowed");
            emit("end", id, null);
            call.reject("not-allowed");
        }
    }

    /** Only acts on the session it names, so a late stop can't end a newer session. */
    @PluginMethod
    public void stop(PluginCall call) {
        final int id = call.getInt("id", 0);
        main.post(() -> {
            if (pending != null && pending.getInt("id", 0) == id) dropPending();
            else if (rec != null && id == session) rec.stopListening(); // the result (or an error) and "end" follow
            call.resolve();
        });
    }

    @PluginMethod
    public void abort(PluginCall call) {
        final int id = call.getInt("id", 0);
        main.post(() -> {
            if (pending != null && pending.getInt("id", 0) == id) dropPending();
            else if (rec != null && id == session) {
                destroy();
                emitError(id, "aborted");
                emit("end", id, null);
            }
            call.resolve();
        });
    }

    private void dropPending() {
        int old = pending.getInt("id", 0);
        pending.resolve();
        pending = null;
        emitError(old, "aborted");
        emit("end", old, null);
    }

    private void begin(PluginCall call) {
        final int id = call.getInt("id", 0);
        final String lang = call.getString("lang", "kn-IN");
        final boolean interim = call.getBoolean("interim", true);
        final int max = call.getInt("maxAlternatives", 3);
        main.post(() -> {
            if (paused) {
                // started while in the background (e.g. right after sharing a bill): wait for the return
                if (pending != null) dropPending();
                pending = call;
                return;
            }
            if (rec != null) {
                // a newer start replaces the live session: tell the web code that one ended
                int old = session;
                destroy();
                emitError(old, "aborted");
                emit("end", old, null);
            }
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                emitError(id, "service-not-allowed");
                emit("end", id, null);
                call.reject("no speech recogniser on this phone");
                return;
            }
            session = id;
            final SpeechRecognizer mine = SpeechRecognizer.createSpeechRecognizer(getContext());
            rec = mine;
            mine.setRecognitionListener(new Listener(mine, id));
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, interim);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, max);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
            // No beep-hiding by muting streams: on phones that changes the ringer and can leave it muted.
            mine.startListening(intent);
            main.postDelayed(() -> {
                if (rec == mine) { // Google never answered: end it so the web code starts a fresh one
                    destroy();
                    emitError(id, "no-speech");
                    emit("end", id, null);
                }
            }, SESSION_LIMIT_MS);
            call.resolve();
        });
    }

    private void destroy() {
        if (rec != null) {
            rec.setRecognitionListener(null);
            rec.cancel();
            rec.destroy();
            rec = null;
        }
    }

    @Override
    protected void handleOnPause() {
        // Another app (WhatsApp, Settings) or the lock screen: let the mic go. The web view keeps
        // running and will ask to start again; that start waits in `pending` until Lekka is back.
        main.post(() -> {
            paused = true;
            if (rec != null) {
                int id = session;
                destroy();
                emit("end", id, null);
            }
        });
    }

    @Override
    protected void handleOnResume() {
        main.post(() -> {
            paused = false;
            if (pending != null) {
                PluginCall c = pending;
                pending = null;
                begin(c);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        destroy();
    }

    private void emit(String event, int id, JSObject data) {
        JSObject d = data == null ? new JSObject() : data;
        d.put("id", id);
        notifyListeners(event, d);
    }

    private void emitError(int id, String error) {
        JSObject d = new JSObject();
        d.put("error", error);
        emit("error", id, d);
    }

    /** Android error codes, as Chrome's speech recogniser names them (the web code knows those). */
    static String errorName(int code) {
        switch (code) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "no-speech";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER:
            case 11: // ERROR_SERVER_DISCONNECTED
                return "network";
            case SpeechRecognizer.ERROR_AUDIO:
                return "audio-capture";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "not-allowed";
            case 12: // ERROR_LANGUAGE_NOT_SUPPORTED
                return "language-not-supported";
            case 13: // ERROR_LANGUAGE_UNAVAILABLE: the language pack isn't ready yet; keep retrying
                return "network";
            default: // ERROR_CLIENT, ERROR_RECOGNIZER_BUSY, ERROR_TOO_MANY_REQUESTS
                return "aborted";
        }
    }

    private final class Listener implements RecognitionListener {

        private final SpeechRecognizer owner;
        private final int id;

        Listener(SpeechRecognizer owner, int id) {
            this.owner = owner;
            this.id = id;
        }

        private boolean stale() {
            return rec != owner;
        }

        private void finish() {
            if (stale()) return;
            destroy();
            emit("end", id, null);
        }

        @Override
        public void onReadyForSpeech(Bundle params) {
            if (!stale()) emit("audiostart", id, null);
        }

        @Override
        public void onBeginningOfSpeech() {
            if (!stale()) emit("speechstart", id, null);
        }

        @Override
        public void onRmsChanged(float rmsdB) {
            long now = SystemClock.uptimeMillis();
            if (stale() || now - lastLevelAt < 80) return;
            lastLevelAt = now;
            JSObject d = new JSObject();
            d.put("level", Math.max(0f, Math.min(1f, (rmsdB + 2f) / 12f)));
            emit("level", id, d);
        }

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {
            if (!stale()) emit("speechend", id, null);
        }

        @Override
        public void onError(int error) {
            if (stale()) return;
            emitError(id, errorName(error));
            finish();
        }

        @Override
        public void onResults(Bundle results) {
            if (stale()) return;
            sendResult(results, true);
            finish();
        }

        @Override
        public void onPartialResults(Bundle partial) {
            if (!stale()) sendResult(partial, false);
        }

        @Override
        public void onEvent(int eventType, Bundle params) {}

        private void sendResult(Bundle b, boolean isFinal) {
            ArrayList<String> texts = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (texts == null || texts.isEmpty()) {
                if (isFinal) emitError(id, "no-speech");
                return;
            }
            JSArray alts = new JSArray();
            for (String t : texts) alts.put(t);
            JSObject d = new JSObject();
            d.put("final", isFinal);
            d.put("alternatives", alts);
            emit("result", id, d);
        }
    }
}
