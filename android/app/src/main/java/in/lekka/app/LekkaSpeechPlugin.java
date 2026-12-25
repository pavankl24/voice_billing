package in.lekka.app;

import android.Manifest;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognitionService;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;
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
import java.util.List;
import java.util.Objects;
import org.json.JSONArray;

/**
 * Android's own speech recogniser for the Opeska app.
 *
 * The app's web code was written for Chrome's speech recogniser, which Android's
 * in-app web view doesn't have. This plugin runs android.speech.SpeechRecognizer
 * (Google's, the same engine Chrome uses, offline when the Kannada pack is
 * downloaded) and sends the same events Chrome does: audiostart, speechstart,
 * speechend, result (interim or final, with alternatives), error, end, plus a
 * sound level for the orb. One phrase per session, like Chrome on Android; the
 * web code restarts it after each phrase. Every event carries the id the web
 * code gave the session, so a late event from an old session is ignored there.
 *
 * Speed (every one of these is a hint the phone's recogniser may ignore, and each
 * falls back silently):
 *  - a shorter wait for the end of speech (~700 ms of silence instead of 1–2 s);
 *  - offline recognition when this phone has the language pack (no network round trip);
 *  - Android 12+: the on-device recogniser, only when it reports the language installed;
 *  - Android 13+: the shop's own item names and command words as biasing hints;
 *  - no tones: the recogniser is fed from Opeska's own microphone, trying each of Google's speech
 *    services on the phone until one reads it (nextService);
 *  - the recogniser is kept after a phrase and reused for the next one, so the
 *    gap between phrases (where words are lost) is as short as possible.
 */
@CapacitorPlugin(
    name = "LekkaSpeech",
    permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone") }
)
public class LekkaSpeechPlugin extends Plugin {

    private static final String TAG = "LekkaSpeech";

    /**
     * A session that hears nothing back from Google for this long is ended (some builds never answer).
     * Counted from the last words, never from the start: someone may talk on and on without a pause.
     */
    private static final long SESSION_LIMIT_MS = 15000;
    /** Silence that ends a phrase. Google's default is 1–2 s; shorter makes every reply sooner. */
    private static final long COMPLETE_SILENCE_MS = 700;
    private static final long POSSIBLY_COMPLETE_SILENCE_MS = 500;
    /** Where every start makes a tone: a longer breath is allowed, so one start hears more items. */
    private static final long LOUD_SILENCE_MS = 2000;
    /** How long a recogniser gets to start reading Opeska's microphone before it is given the usual way. */
    private static final long FEED_CHECK_MS = 2500;
    /** After listening stops, the microphone is let go when no new phrase starts within this time. */
    private static final long MIC_LINGER_MS = 1200;
    /** The phone's speech services get updates: try Opeska's microphone again after two days. */
    private static final long FEED_RETRY_MS = 2L * 24 * 3600 * 1000;
    private static final String PREFS = "opeska-speech", FEED_BROKEN_AT = "silentBrokenAt", QUIET_SERVICE = "silentService", TRIED = "silentTried", OWN_CHOICE = "own";
    /** Android 13+ biasing list: the recogniser only takes a short list. */
    private static final int MAX_BIASING = 60;

    private final Handler main = new Handler(Looper.getMainLooper());
    /** the live session's recogniser */
    private SpeechRecognizer rec;
    /** the live session's listener; a callback from any other listener is stale */
    private Listener current;
    /** a recogniser that finished its phrase cleanly, kept to start the next one sooner */
    private SpeechRecognizer idle;
    private boolean idleOnDevice;
    private ComponentName idleWith;
    private int session;
    private long lastLevelAt;
    /** Opeska is in the background: Android won't give it the mic, so a start waits for the return. */
    private boolean paused;
    private PluginCall pending;

    // What this phone can do, learnt once (Android 13+ can tell; older phones: online only).
    private String probedLang;
    /** the phone's recogniser has this language installed for offline use */
    private boolean offlineReady;
    /** Android 12+ on-device recogniser has this language installed */
    private boolean onDeviceReady;
    /** set when offline / on-device / reuse failed once: not tried again this run */
    private boolean offlineBroken, onDeviceBroken, reuseBroken;
    /**
     * No speech service on this phone reads Opeska's microphone: Google's opens the microphone itself
     * (with its tones). Remembered for FEED_RETRY_MS, so the check doesn't cost time at every start.
     */
    private boolean feedBroken;
    /** The phone's speech services, its own choice (null) first: the first one that reads Opeska's microphone is used. */
    private List<ComponentName> services;
    private int service;
    /** the service in use has turned speech into words from Opeska's microphone */
    private boolean proven;
    /** it was picked in an earlier run: if it stops working, start again from the phone's own choice */
    private boolean restored;
    /** sessions in a row where it noticed speech but had no words */
    private int wordless;
    /** Opeska's own microphone, open while listening */
    private MicFeed mic;
    private final Runnable letMicGo = this::closeMic;
    /** says the total and the day's summary aloud */
    private Speaker speaker;

    private boolean debug() {
        return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    private void dlog(String msg) {
        if (debug()) Log.d(TAG, msg);
    }

    @Override
    public void load() {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long at = prefs.getLong(FEED_BROKEN_AT, 0);
        feedBroken = at > 0 && System.currentTimeMillis() - at < FEED_RETRY_MS;
        String known = prefs.getString(QUIET_SERVICE, "");
        proven = known.equals(OWN_CHOICE);
        for (int i = 1; !known.isEmpty() && i < services().size(); i++) {
            if (!known.equals(services().get(i).flattenToString())) continue;
            service = i;
            proven = true;
            restored = true;
        }
    }

    private List<ComponentName> services() {
        if (services != null) return services;
        services = new ArrayList<>();
        services.add(null);
        String own = null;
        try {
            own = Settings.Secure.getString(getContext().getContentResolver(), "voice_recognition_service");
        } catch (RuntimeException ignored) {
            // not told: the phone's choice may then be tried twice, which does no harm
        }
        for (ResolveInfo r : getContext().getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0)) {
            ComponentName c = new ComponentName(r.serviceInfo.packageName, r.serviceInfo.name);
            // Google's only: the shop's sound goes to no company the privacy policy doesn't name
            if (r.serviceInfo.exported && c.getPackageName().startsWith("com.google.android.") && !c.equals(own == null ? null : ComponentName.unflattenFromString(own))) services.add(c);
        }
        return services;
    }

    /** The service in use doesn't work with Opeska's microphone: try the next one; after the last, let Google open the microphone. */
    private void nextService(String why) {
        dropIdle();
        note(why);
        proven = false;
        wordless = 0;
        SharedPreferences.Editor e = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(QUIET_SERVICE);
        if (restored) {
            restored = false;
            service = 0;
        } else if (++service >= services().size()) {
            service = 0;
            feedBroken = true;
            e.putLong(FEED_BROKEN_AT, System.currentTimeMillis());
        }
        e.apply();
    }

    /** What became of each speech service, for Settings → Microphone. */
    private void note(String what) {
        ComponentName c = services().get(service);
        String line = (c == null ? "phone's own" : c.getPackageName()) + " " + what;
        dlog(line);
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String old = prefs.getString(TRIED, "");
        if (!old.contains(line)) prefs.edit().putString(TRIED, old.isEmpty() ? line : old + "; " + line).apply();
    }

    private void works() {
        if (proven) return;
        proven = true;
        note("works");
        ComponentName c = services().get(service);
        getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(QUIET_SERVICE, c == null ? OWN_CHOICE : c.flattenToString()).apply();
    }

    @PluginMethod
    public void available(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        r.put("offline", offlineReady && !offlineBroken);
        r.put("onDevice", onDeviceReady && !onDeviceBroken);
        // for Settings → Microphone: why a phone does or doesn't make tones
        StringBuilder all = new StringBuilder();
        for (ComponentName c : services()) all.append(all.length() == 0 ? "" : ", ").append(c == null ? "phone's own" : c.getPackageName());
        ComponentName used = services().get(service);
        r.put("phone", Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE);
        r.put("quiet", !feedBroken);
        r.put("service", feedBroken || used == null ? "phone's own" : used.getPackageName());
        r.put("services", all.toString());
        r.put("tried", getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(TRIED, ""));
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
                destroyLive();
                emitError(id, "aborted");
                emit("end", id, null);
            }
            call.resolve();
        });
    }

    /**
     * Say something aloud; answers when it has been said. The microphone is let go first, so
     * Opeska never hears its own "ಒಟ್ಟು 450 ರೂಪಾಯಿ" as a payment (the web code starts listening again after).
     */
    @PluginMethod
    public void say(PluginCall call) { // see also hush()
        final String kn = call.getString("kn", ""), en = call.getString("en", "");
        main.post(() -> {
            if (rec != null) {
                int id = session;
                destroyLive();
                emit("end", id, null);
            }
            closeMic();
            if (paused) {
                call.resolve();
                return;
            }
            speaker().say(kn, en, (lang) -> {
                dlog("said in " + lang);
                JSObject r = new JSObject();
                r.put("lang", lang == null ? "" : lang);
                call.resolve(r);
            });
        });
    }

    /** Stop speaking (it took too long, or the shopkeeper wants the microphone). */
    @PluginMethod
    public void hush(PluginCall call) {
        main.post(() -> {
            if (speaker != null) speaker.stop();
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
        final ArrayList<String> biasing = strings(call.getArray("biasing", null));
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
                destroyLive();
                emitError(old, "aborted");
                emit("end", old, null);
            }
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                emitError(id, "service-not-allowed");
                emit("end", id, null);
                call.reject("no speech recogniser on this phone");
                return;
            }
            probe(lang);
            speaker().prepare(); // the total is said soon after
            session = id;
            // Google's start/stop tones: none when the recogniser is fed from Opeska's own microphone
            // (MicFeed). Never by muting streams: the tones are on the notification channel, so that
            // changes the phone's ringer and can leave it muted.
            main.removeCallbacks(letMicGo);
            if (mic == null) mic = new MicFeed();
            final MicFeed.Session feed = feedBroken ? null : mic.session();
            final ComponentName with = feed == null ? null : services().get(service);
            final boolean onDevice = with == null && onDeviceReady && !onDeviceBroken && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
            final boolean offline = with == null && !onDevice && offlineReady && !offlineBroken;

            // Reuse the recogniser that just finished a phrase: no new service connection, so the
            // next phrase starts listening sooner. A fresh one if it was the other kind or broke.
            boolean reused = false;
            SpeechRecognizer mine;
            if (idle != null && !reuseBroken && idleOnDevice == onDevice && Objects.equals(idleWith, with)) {
                mine = idle;
                reused = true;
            } else {
                dropIdle();
                mine = onDevice && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    ? SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext())
                    : SpeechRecognizer.createSpeechRecognizer(getContext(), with);
            }
            idle = null;
            rec = mine;
            final Listener l = new Listener(mine, id, onDevice, offline, reused, with);
            l.feed = feed;
            l.ownMic = feed != null;
            current = l;
            mine.setRecognitionListener(l);

            Intent intent = intent(lang, interim, max, feed == null);
            if (feed != null) feed.into(intent);
            if (offline) intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !biasing.isEmpty()) {
                intent.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, biasing);
            }
            try {
                mine.startListening(intent);
            } catch (RuntimeException e) {
                // a reused recogniser that is no longer usable: say "no speech" so the web code starts a fresh one
                reuseBroken |= reused;
                if (feed != null && !reused) nextService("would not start");
                destroyLive();
                if (feedBroken) closeMic();
                emitError(id, "no-speech");
                emit("end", id, null);
                call.resolve();
                return;
            }
            dlog("start #" + id + (reused ? " reused" : " new") + (onDevice ? " on-device" : "") + (offline ? " offline" : "") + (feed != null ? " own-mic " + (with == null ? "" : with.getPackageName()) : " LOUD") + " bias=" + biasing.size());
            l.stillAlive();
            call.resolve();
        });
    }

    private Intent intent(String lang, boolean interim, int max, boolean loud) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, interim);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, max);
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
        // End the phrase after a short silence (hints: some recognisers keep their own timing).
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, loud ? LOUD_SILENCE_MS : COMPLETE_SILENCE_MS);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, loud ? LOUD_SILENCE_MS : POSSIBLY_COMPLETE_SILENCE_MS);
        return intent;
    }

    private static ArrayList<String> strings(JSONArray a) {
        ArrayList<String> out = new ArrayList<>();
        if (a == null) return out;
        for (int i = 0; i < a.length() && out.size() < MAX_BIASING; i++) {
            String s = a.optString(i, "").trim();
            if (!s.isEmpty() && !out.contains(s)) out.add(s);
        }
        return out;
    }

    /**
     * Android 13+: ask the recogniser (once per language) whether the language is installed for
     * offline use, and whether the on-device recogniser has it. Until the answer comes, and on
     * older phones, sessions run online exactly as before.
     */
    private void probe(String lang) {
        if (lang.equals(probedLang)) return;
        probedLang = lang;
        offlineReady = false;
        onDeviceReady = false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        final String want = lang;
        try {
            final SpeechRecognizer probe = SpeechRecognizer.createSpeechRecognizer(getContext());
            probe.checkRecognitionSupport(intent(lang, false, 1, false), main::post, new RecognitionSupportCallback() {
                @Override
                public void onSupportResult(RecognitionSupport s) {
                    if (want.equals(probedLang)) offlineReady = has(s.getInstalledOnDeviceLanguages(), want);
                    dlog("offline " + want + ": " + offlineReady);
                    probe.destroy();
                }

                @Override
                public void onError(int error) {
                    probe.destroy();
                }
            });
        } catch (RuntimeException ignored) {
            // older Google app: no answer, stay online
        }
        if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) return;
        try {
            final SpeechRecognizer probe = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            probe.checkRecognitionSupport(intent(lang, false, 1, false), main::post, new RecognitionSupportCallback() {
                @Override
                public void onSupportResult(RecognitionSupport s) {
                    if (want.equals(probedLang)) onDeviceReady = has(s.getInstalledOnDeviceLanguages(), want);
                    dlog("on-device " + want + ": " + onDeviceReady);
                    probe.destroy();
                }

                @Override
                public void onError(int error) {
                    probe.destroy();
                }
            });
        } catch (RuntimeException ignored) {
            // no on-device recogniser after all
        }
    }

    /** "kn-IN" matches "kn-IN", "kn_IN" or "kn". */
    private static boolean has(List<String> langs, String lang) {
        if (langs == null) return false;
        String want = lang.replace('_', '-').toLowerCase();
        String base = want.split("-")[0];
        for (String l : langs) {
            String x = l.replace('_', '-').toLowerCase();
            if (x.equals(want) || x.equals(base)) return true;
        }
        return false;
    }

    private Speaker speaker() {
        if (speaker == null) speaker = new Speaker(getContext());
        return speaker;
    }

    private void closeMic() {
        main.removeCallbacks(letMicGo);
        if (mic != null) mic.close();
    }

    /** The phrase is over: the microphone stays open a moment for the next one. */
    private void endFeed(Listener l) {
        if (l == null || l.feed == null) return;
        l.readsOurMic(); // remembered: the pipe closes now
        if (l.heard && !l.readOurs) l.feed.heardElsewhere();
        l.feed.finish();
        l.feed = null;
        main.removeCallbacks(letMicGo);
        main.postDelayed(letMicGo, MIC_LINGER_MS);
    }

    /** End the live session's recogniser for good (errors, aborts, pause). */
    private void destroyLive() {
        endFeed(current);
        current = null;
        if (rec != null) {
            rec.setRecognitionListener(null);
            rec.cancel();
            rec.destroy();
            rec = null;
        }
    }

    private void dropIdle() {
        if (idle != null) {
            idle.destroy();
            idle = null;
        }
    }

    @Override
    protected void handleOnPause() {
        // Another app (WhatsApp, Settings) or the lock screen: let the mic go. The web view keeps
        // running and will ask to start again; that start waits in `pending` until Opeska is back.
        main.post(() -> {
            paused = true;
            if (speaker != null) speaker.stop();
            dropIdle();
            if (rec != null) {
                int id = session;
                destroyLive();
                emit("end", id, null);
            }
            closeMic();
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
        destroyLive();
        dropIdle();
        closeMic();
        if (speaker != null) speaker.close();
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
        private final boolean onDevice, offline, reused;
        private final long startedAt = SystemClock.uptimeMillis();
        private long speechEndedAt;
        private boolean heard;
        private boolean speech;
        /** Opeska's microphone for this session; null: the recogniser opens the microphone itself, with tones */
        private MicFeed.Session feed;
        private boolean ownMic;
        /** the recogniser was seen reading Opeska's microphone */
        private boolean readOurs;
        /** the speech service chosen for this session; null: the phone's own choice */
        private final ComponentName with;

        Listener(SpeechRecognizer owner, int id, boolean onDevice, boolean offline, boolean reused, ComponentName with) {
            this.with = with;
            this.owner = owner;
            this.id = id;
            this.onDevice = onDevice;
            this.offline = offline;
            this.reused = reused;
        }

        private boolean readsOurMic() {
            if (!readOurs && feed != null) readOurs = feed.isRead();
            return readOurs;
        }

        private boolean stale() {
            return current != this;
        }

        private final Runnable giveUp = () -> {
            if (stale()) return;
            destroyLive(); // Google never answered: end it so the web code starts a fresh one
            emitError(getId(), "no-speech");
            emit("end", getId(), null);
        };

        private int getId() {
            return id;
        }

        /** Words came (or it just started): wait another SESSION_LIMIT_MS. */
        void stillAlive() {
            main.removeCallbacks(giveUp);
            main.postDelayed(giveUp, SESSION_LIMIT_MS);
        }

        @Override
        public void onReadyForSpeech(Bundle params) {
            if (stale()) return;
            dlog("#" + id + " ready in " + (SystemClock.uptimeMillis() - startedAt) + " ms");
            JSObject d = new JSObject();
            d.put("quiet", feed != null);
            emit("audiostart", id, d);
            // A recogniser that ignores the sound it is given would hear nothing for ever.
            if (feed != null) {
                main.postDelayed(() -> {
                    if (stale() || feed == null || heard || readsOurMic()) return;
                    nextService("doesn't read our mic");
                    destroyLive(); // what was said meanwhile is kept for the next one
                    if (feedBroken) closeMic();
                    emitError(id, "no-speech");
                    emit("end", id, null);
                }, FEED_CHECK_MS);
            }
        }

        @Override
        public void onBeginningOfSpeech() {
            if (stale()) return;
            speech = true;
            emit("speechstart", id, null);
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
            if (stale()) return;
            speechEndedAt = SystemClock.uptimeMillis();
            endFeed(this); // what is said from now on belongs to the next phrase
            emit("speechend", id, null);
        }

        @Override
        public void onError(int error) {
            if (stale()) return;
            long lived = SystemClock.uptimeMillis() - startedAt;
            String name = errorName(error);
            // A faster path that doesn't work on this phone: drop it for this run and say only
            // "no speech", so the web code starts a fresh session the normal way (no warning shown).
            boolean langErr = error == 12 || error == 13;
            boolean own = ownMic;
            if (onDevice && (langErr || error == SpeechRecognizer.ERROR_CLIENT)) {
                onDeviceBroken = true;
                name = "no-speech";
            } else if (offline && langErr) {
                offlineBroken = true;
                name = "no-speech";
            } else if (reused && !heard && lived < 600 && (error == SpeechRecognizer.ERROR_CLIENT || error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY)) {
                reuseBroken = true;
                name = "no-speech";
            }
            if (own && !heard && (!proven || (with != null && langErr))) {
                boolean silent = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
                if (silent && speech) wordless++;
                boolean ignored = silent && lived > 1000 && !readsOurMic();
                boolean refused = ignored || error == SpeechRecognizer.ERROR_AUDIO || (error == SpeechRecognizer.ERROR_CLIENT && !reused)
                    // a service that isn't the phone's own choice may lack Kannada or refuse other apps
                    || (with != null && (wordless >= 3 || !(silent || name.equals("network") && !langErr)));
                if (refused) {
                    nextService(ignored ? "doesn't read our mic" : langErr ? "has no Kannada" : "error " + error);
                    name = "no-speech";
                }
            }
            dlog("#" + id + " error " + error + " after " + lived + " ms → " + name);
            destroyLive();
            if (feedBroken) closeMic();
            emitError(id, name);
            emit("end", id, null);
        }

        @Override
        public void onResults(Bundle results) {
            if (stale()) return;
            heard = true;
            if (speechEndedAt > 0) dlog("#" + id + " final " + (SystemClock.uptimeMillis() - speechEndedAt) + " ms after speech ended");
            sendResult(results, true);
            // Keep this recogniser for the next phrase (it finished cleanly), then say "end" at once.
            endFeed(this);
            current = null;
            rec = null;
            // It found words without reading our microphone: it used its own, with tones. Not this one again.
            boolean ignored = ownMic && !readOurs;
            if (ignored) nextService("used its own mic");
            if (feedBroken) closeMic();
            if (!ignored && !reuseBroken && !paused) {
                dropIdle();
                idle = owner;
                idleOnDevice = onDevice;
                idleWith = with;
            } else {
                owner.destroy();
            }
            emit("end", id, null);
        }

        @Override
        public void onPartialResults(Bundle partial) {
            if (stale()) return;
            heard = true;
            stillAlive();
            sendResult(partial, false);
        }

        @Override
        public void onEvent(int eventType, Bundle params) {}

        private void sendResult(Bundle b, boolean isFinal) {
            ArrayList<String> texts = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (texts == null || texts.isEmpty()) {
                if (isFinal) emitError(id, "no-speech");
                return;
            }
            if (ownMic && !texts.get(0).trim().isEmpty() && readsOurMic()) works();
            JSArray alts = new JSArray();
            for (String t : texts) alts.put(t);
            JSObject d = new JSObject();
            d.put("final", isFinal);
            d.put("alternatives", alts);
            if (isFinal && speechEndedAt > 0) d.put("afterSpeechMs", SystemClock.uptimeMillis() - speechEndedAt);
            emit("result", id, d);
        }
    }
}
