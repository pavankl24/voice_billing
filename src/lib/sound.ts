import { isNativeApp, nativeHush, nativeSay } from "./nativeSpeech";

let ctx: AudioContext | null = null;

/** Short tones, so nobody has to look at the screen: high = added, falling = taken off, low = look at this. */
export function beep(kind: "ok" | "warn" | "start" | "end" | "off" = "ok") {
  try {
    ctx ??= new AudioContext();
    const tones: Record<string, number[]> = { ok: [880], warn: [330, 260], start: [660, 990], end: [990, 660, 880], off: [740, 520] };
    let t = ctx.currentTime;
    for (const f of tones[kind]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.13);
      t += 0.1;
    }
  } catch {
    /* audio not available */
  }
}

interface SpeakHooks {
  /** stop listening while Opeska speaks, or it hears itself: "ಒಟ್ಟು 450 ರೂಪಾಯಿ" would count as a payment */
  pause: () => void;
  resume: () => void;
  notice: (text: string) => void;
}
let hooks: SpeakHooks | undefined;
/** voiceController tells here how to pause the microphone. */
export function setSpeakHooks(h: SpeakHooks) {
  hooks = h;
}

let turn = 0; // a newer phrase replaces an older one; only the newest gives the microphone back
let told = false;

/** Speak a short phrase, in Kannada if the phone has a Kannada voice. */
export function speak(kn: string, en: string) {
  const mine = ++turn;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done = () => {
    clearTimeout(timer);
    if (mine === turn) hooks?.resume();
  };
  if (isNativeApp) {
    hooks?.pause();
    // A voice engine that never answers must not keep the microphone off. It is told to stop first:
    // a slow phone's first words must not come when the microphone is back on.
    timer = setTimeout(() => {
      if (mine === turn) nativeHush();
      done();
    }, 15000 + 150 * Math.max(kn.length, en.length));
    void nativeSay(kn, en).then((lang) => {
      done();
      if (told || !lang || lang === "kn") return;
      told = true;
      hooks?.notice(
        lang === "none"
          ? "This phone has no voice to speak with. Install “Speech Services by Google” from the Play Store"
          : "No Kannada voice on this phone yet, so it spoke English. Add Kannada in the phone's Settings → Text-to-speech",
      );
    });
    return;
  }
  if (!("speechSynthesis" in window)) return;
  const voices = speechSynthesis.getVoices();
  const knVoice = voices.find((v) => v.lang.toLowerCase().startsWith("kn"));
  const u = new SpeechSynthesisUtterance(knVoice ? kn : en);
  if (knVoice) u.voice = knVoice;
  u.lang = knVoice ? "kn-IN" : "en-IN";
  u.rate = 1;
  u.onend = u.onerror = done;
  hooks?.pause();
  timer = setTimeout(done, 6000 + 150 * u.text.length);
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
