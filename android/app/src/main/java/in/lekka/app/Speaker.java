package in.lekka.app;

import android.content.Context;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Says short things aloud ("ಒಟ್ಟು 450 ರೂಪಾಯಿ"): Android's web view has no speech of its own.
 * Kannada when the phone has a Kannada voice: the phone's usual voice engine first, then Google's
 * (some phones come with another engine that has no Kannada). A Kannada voice on the phone itself
 * comes before one that needs the internet. English otherwise, also when the internet voice fails.
 */
class Speaker {

    interface Done {
        /** lang: "kn" or "en" as spoken; null when the phone can't speak at all */
        void done(String lang);
    }

    private static final String GOOGLE = "com.google.android.tts";
    private static final Locale KANNADA = new Locale("kn", "IN");
    private static final Locale ENGLISH = new Locale("en", "IN");

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech tts;
    /** what the open engine speaks: "kn" or "en"; null until it is ready */
    private String lang;
    private int turn;
    private Done waiting;
    private boolean opening;
    private final List<Runnable> whenOpen = new ArrayList<>();

    Speaker(Context context) {
        this.context = context;
    }

    /** Get the voice ready before it is needed: the first start takes a few seconds on a slow phone. */
    void prepare() {
        if (tts == null && !opening) ready(() -> {});
    }

    /** Say it in Kannada, or the English text when there is no Kannada voice. A newer call replaces an older one. */
    void say(String kn, String en, Done done) {
        stop();
        final int mine = ++turn;
        waiting = done;
        ready(() -> {
            if (mine != turn) return; // stopped, or something newer to say
            if (tts == null || lang == null) {
                finish(mine, null);
                return;
            }
            final boolean kannada = "kn".equals(lang);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String id) {}

                @Override
                public void onDone(String id) {
                    main.post(() -> finishId(id));
                }

                @Override
                public void onError(String id) {
                    main.post(() -> {
                        // the Kannada voice needs the internet and there is none: say it in English
                        if (kannada && mine == turn && waiting != null && tts != null && use(tts, ENGLISH)) {
                            lang = "en";
                            if (speak(en, mine)) return;
                        }
                        finishId(id);
                    });
                }

                @Override
                public void onStop(String id, boolean interrupted) {
                    main.post(() -> finishId(id));
                }
            });
            if (!speak(kannada ? kn : en, mine)) finish(mine, null);
        });
    }

    private boolean speak(String text, int id) {
        return tts.speak(text, TextToSpeech.QUEUE_FLUSH, new Bundle(), String.valueOf(id)) == TextToSpeech.SUCCESS;
    }

    void stop() {
        if (waiting == null) return;
        if (tts != null) tts.stop();
        finish(turn, lang);
        turn++;
    }

    void close() {
        stop();
        if (tts != null) tts.shutdown();
        tts = null;
        lang = null;
    }

    private void finishId(String id) {
        if (id != null && id.equals(String.valueOf(turn))) finish(turn, lang);
    }

    private void finish(int which, String spoken) {
        if (which != turn || waiting == null) return;
        Done d = waiting;
        waiting = null;
        d.done(spoken);
    }

    private void ready(Runnable then) {
        if (opening) {
            whenOpen.add(then);
            return;
        }
        if (tts != null && lang != null) {
            // a Kannada voice may have been installed since: look again, it costs nothing
            if (!"kn".equals(lang) && use(tts, KANNADA)) lang = "kn";
            then.run();
            return;
        }
        opening = true;
        whenOpen.add(then);
        final Runnable opened = () -> {
            opening = false;
            List<Runnable> all = new ArrayList<>(whenOpen);
            whenOpen.clear();
            for (Runnable r : all) r.run();
        };
        open(null, () -> {
            if ("kn".equals(lang)) {
                opened.run();
                return;
            }
            final TextToSpeech usual = tts;
            final String usualLang = lang;
            if (usual != null && GOOGLE.equals(usual.getDefaultEngine())) {
                opened.run();
                return;
            }
            open(GOOGLE, () -> {
                if ("kn".equals(lang) || usualLang == null) {
                    if (usual != null) usual.shutdown();
                } else {
                    if (tts != null) tts.shutdown();
                    tts = usual;
                    lang = usualLang;
                }
                opened.run();
            });
        });
    }

    /** Starts a voice engine (null: the phone's usual one) and picks Kannada, or else English. */
    private void open(String engine, Runnable then) {
        final TextToSpeech[] t = new TextToSpeech[1];
        TextToSpeech.OnInitListener on = (status) -> main.post(() -> {
            if (status != TextToSpeech.SUCCESS) {
                t[0].shutdown();
                tts = null;
                lang = null;
            } else {
                tts = t[0];
                lang = use(tts, KANNADA) ? "kn" : use(tts, ENGLISH) || use(tts, Locale.ENGLISH) ? "en" : null;
            }
            then.run();
        });
        t[0] = engine == null ? new TextToSpeech(context, on) : new TextToSpeech(context, on, engine);
    }

    /** It can speak now: on the phone, or over the internet. */
    private static boolean ready(Voice v) {
        Set<String> f = v.getFeatures();
        return v.isNetworkConnectionRequired() || f == null || !f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
    }

    private static boolean use(TextToSpeech t, Locale l) {
        try {
            if (t.isLanguageAvailable(l) < TextToSpeech.LANG_AVAILABLE || t.setLanguage(l) < TextToSpeech.LANG_AVAILABLE) return false;
            Voice now = t.getVoice();
            if (now == null || ready(now)) return true;
            // the usual voice of this language still has to be downloaded: another one of the same language
            Voice best = null;
            Set<Voice> all = t.getVoices();
            if (all != null) {
                for (Voice v : all) {
                    if (!v.getLocale().getLanguage().equals(new Locale(l.getLanguage()).getLanguage()) || !ready(v)) continue;
                    if (best == null || (best.isNetworkConnectionRequired() && !v.isNetworkConnectionRequired())) best = v;
                }
            }
            return best != null && t.setVoice(best) == TextToSpeech.SUCCESS;
        } catch (RuntimeException e) {
            return false; // some engines fail on a language they don't know
        }
    }
}
