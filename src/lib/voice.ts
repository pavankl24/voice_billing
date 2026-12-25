// Voice engine: Kannada speech recognition (the browser's built-in recogniser,
// which Chrome on Android provides for kn-IN) plus a microphone level meter
// that drives the water orb animation.

/* eslint-disable @typescript-eslint/no-explicit-any */
import { STABLE_MS } from "./earlyCommit";
import { isNativeApp, NativeRecognition } from "./nativeSpeech";
import { ServerRecognition, serverSpeechAvailable } from "./serverSpeech";

type Rec = any;

export type VoiceStatus = "off" | "listening" | "error";

export interface VoiceCallbacks {
  /**
   * final text, with up to 3 alternatives from the recogniser; `session` names the recogniser
   * session; `clip` is its sound (only Opeska's own speech server hands it over)
   */
  onFinal: (alternatives: string[], session?: number, clip?: Blob) => void;
  /**
   * The interim words have not changed for STABLE_MS: the app may act on them now
   * (earlyCommit.ts) and reconcile when the final words of the same session come.
   */
  onStable?: (text: string, session: number) => void;
  onInterim: (text: string) => void;
  onStatus: (s: VoiceStatus, message?: string) => void;
  /**
   * May these words be used before the recogniser confirms them? (Say no when
   * the phrase is clearly unfinished, e.g. it ends in "eradu kg".)
   */
  canSettle?: (text: string) => boolean;
  /** this phone makes a tone at every start, and nobody is speaking: the microphone went off until it is tapped */
  onRest?: () => void;
  /** a one-off note for the shopkeeper (e.g. voice moved to Opeska's own speech server) */
  onNotice?: (message: string) => void;
}

/**
 * Google confirms a phrase only after about 1–2 s of silence. When the words on
 * screen have not changed for this long, use them at once: the reply feels instant.
 */
const SETTLE_MS = 900;

/** Wait before starting the next session after one ends. The Android plugin has
 *  already cleaned up when it says "end", so it restarts at once; Chrome needs a beat. */
const RESTART_MS = isNativeApp ? 0 : 60;

const DEV = Boolean(import.meta.env?.DEV);

// In the Android app, Android's own recogniser stands in for the browser's (nativeSpeech.ts).
const WebSR: any =
  !isNativeApp && typeof window !== "undefined"
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : undefined;

/**
 * Which recogniser turns speech into text:
 * native  — the Android app: Android's own recogniser
 * browser — the browser's built-in one (Chrome, Edge, Safari: Google's / Apple's service)
 * server  — Opeska's own speech server (serverSpeech.ts), where the browser has none or it is blocked
 * none    — no way to hear here (the app explains and offers typing)
 */
export type SpeechEngineKind = "native" | "browser" | "server" | "none";

export function chooseEngine(o: { native: boolean; webSpeech: boolean; brave: boolean; server: boolean; webFailed?: boolean }): SpeechEngineKind {
  if (o.native) return "native";
  if (o.webSpeech && !o.brave && !o.webFailed) return "browser";
  if (o.server) return "server";
  // Brave without a speech server: try anyway (and explain when it fails, as before)
  return o.webSpeech ? "browser" : "none";
}

/** The browser's service failed this many times in a row while online: use the speech server instead. */
export const WEB_FAILURES_TO_SWITCH = 2;

export function shouldSwitchToServer(failuresInARow: number, online: boolean, server: boolean): boolean {
  return server && online && failuresInARow >= WEB_FAILURES_TO_SWITCH;
}

const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
/** iPhone / iPad: every browser there is Safari underneath; only Safari itself has speech recognition. */
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document);

/**
 * Brave has the speech API but blocks the Google speech service behind it, so every
 * attempt fails with a "network" error even when the internet works.
 */
export const isBrave = !isNativeApp && typeof navigator !== "undefined" && "brave" in navigator;
const BRAVE_MESSAGE = "Brave blocks the speech service that voice needs. Open Opeska in Chrome or Edge for voice. You can type or scan here.";

let engineKind: SpeechEngineKind = chooseEngine({ native: isNativeApp, webSpeech: Boolean(WebSR), brave: isBrave, server: serverSpeechAvailable });

/** The recogniser in use right now (it can change once: browser → server, when the browser's service fails). */
export function speechEngine(): SpeechEngineKind {
  return engineKind;
}

export const speechSupported = engineKind !== "none";

function recogniserClass(): any {
  return engineKind === "native" ? NativeRecognition : engineKind === "server" ? ServerRecognition : WebSR;
}

const SERVER_NOTICE = "Using Opeska's own speech server";

/** Firefox (and some others) have no speech recognition at all: say so plainly. */
export const noSpeechMessage = isIOS
  ? "On iPhone, voice works in Safari: open this same address in Safari (and turn on Settings → Siri → Dictation). You can type here."
  : /Firefox\//.test(ua)
    ? "Firefox can't turn speech into text. Open Opeska in Chrome (or Edge) for voice. You can type here."
    : "This browser can't turn speech into text. Open Opeska in Chrome for voice. You can type here.";

/** The phone refused Opeska the microphone (the banner then shows how to allow it). */
export const MIC_BLOCKED_MESSAGE = "Microphone not allowed. Tap “Turn on mic”, or see the steps above to allow it.";

/** The recogniser exists but doesn't do Kannada (some iPhones). */
const noKannadaMessage = isNativeApp
  ? "This phone's speech recogniser has no Kannada. Install or update the Google app, then in Settings → Google → Voice add Kannada (offline speech). Or choose “English (India)” in Settings."
  : isIOS
    ? "This iPhone can't recognise Kannada speech. In Settings choose “English (India)” and speak the same words (akki ardha kg): Opeska understands them."
  : "This browser cannot recognise Kannada. Use Chrome on Android, or choose “English (India)” in Settings.";

// On phones, opening the microphone a second time for the level meter steals it
// from speech recognition, which then stops after every phrase. So phones use
// the recogniser's own sound events to animate the orb instead.
const isPhone = typeof navigator !== "undefined" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

export class VoiceEngine {
  private rec: Rec | null = null;
  private want = false;
  private cb: VoiceCallbacks;
  private lang: string;
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private buf: Float32Array<ArrayBuffer> | null = null;
  private synthetic = 0;
  private speaking = false;
  private running = false;
  /** Opeska is speaking: nothing is heard until it has finished (its own voice would be billed) */
  private held = false;
  private lastFinal = "";
  private lastFinalAt = 0;
  private restartTimer: number | undefined;
  private watchdog: number | undefined;
  /** sessions that ended almost at once, in a row: back off instead of spinning */
  private quickEnds = 0;
  /** no restart before this time (the watchdog must not undo the slow-down) */
  private nextSpawnAt = 0;
  /** the same hard error ("network", "audio-capture") in a row */
  private badErrors = 0;
  /** the browser's speech service failed ("network" / "service-not-allowed") this many times in a row */
  private webFailures = 0;
  private log: { at: number; text: string }[] = [];
  private hints: string[] = [];
  private sessionNo = 0;
  /** when the last session ended (dev timing: the gap until the next one listens) */
  private endedAt = 0;

  constructor(cb: VoiceCallbacks, lang = "kn-IN") {
    this.cb = cb;
    this.lang = lang;
  }

  /** What the microphone did lately (Settings → Mic check). */
  recentEvents() {
    return this.log;
  }

  private note(text: string) {
    this.log = [{ at: Date.now(), text }, ...this.log].slice(0, 30);
  }

  /** Words to help the recogniser (Android 13+): the shop's most-used item names and commands. */
  setHints(words: string[]) {
    this.hints = words;
  }

  /** Development builds only: timings in the Mic check log and the console. */
  private timing(text: string) {
    if (!DEV) return;
    this.note(`⏱ ${text}`);
    console.debug(`[voice] ${text}`);
  }

  setLang(lang: string) {
    this.lang = lang;
    if (this.rec) this.rec.lang = lang;
  }

  get listening() {
    return this.want;
  }

  async start() {
    if (this.want) return;
    if (engineKind === "none") {
      // Don't show "Listening…" when nothing can ever be heard.
      this.note("this browser has no speech recognition");
      this.cb.onStatus("error", noSpeechMessage);
      return;
    }
    // Only one engine may use the microphone. When the app's code is updated
    // while the page stays open, an old engine can still be running: two
    // recognisers then cancel each other and nothing is heard. Stop the old one.
    const w = window as unknown as { __lekkaEngine?: VoiceEngine };
    if (w.__lekkaEngine && w.__lekkaEngine !== this) w.__lekkaEngine.stop();
    w.__lekkaEngine = this;
    this.note("mic on");
    this.want = true;
    this.cb.onStatus("listening");
    if (!isPhone) this.startMeter();
    this.spawn();
    // Keep listening nonstop: if the recogniser ever stops on its own, start it again.
    clearInterval(this.watchdog);
    this.watchdog = window.setInterval(() => {
      // respect the slow-down after repeated quick failures (onend sets nextSpawnAt)
      if (this.want && !this.running && Date.now() >= this.nextSpawnAt) this.spawn();
    }, 1500);
  }

  stop() {
    if (this.want) this.note("mic off");
    this.want = false;
    clearTimeout(this.restartTimer);
    clearInterval(this.watchdog);
    try {
      this.rec?.stop();
    } catch {
      /* already stopped */
    }
    this.rec = null;
    this.running = false;
    this.speaking = false;
    this.stopMeter();
    this.cb.onStatus("off");
  }

  /** Don't listen for a moment (Opeska speaks). The mic stays "on" for the shopkeeper; resume() goes on. */
  pause() {
    if (this.held) return;
    this.held = true;
    clearTimeout(this.restartTimer);
    const rec = this.rec;
    this.rec = null;
    this.running = false;
    this.speaking = false;
    try {
      rec?.abort();
    } catch {
      /* already gone */
    }
  }

  resume() {
    if (!this.held) return;
    this.held = false;
    if (this.want && !this.running) this.spawn();
  }

  /** 0..1 microphone loudness for the animation */
  level(): number {
    if (this.analyser && this.buf) {
      this.analyser.getFloatTimeDomainData(this.buf);
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
      const rms = Math.sqrt(sum / this.buf.length);
      return Math.min(1, rms * 6);
    }
    // phones: gentle movement while someone is speaking, bigger on each recognised word
    this.synthetic *= 0.92;
    const talk = this.speaking ? 0.25 + 0.12 * Math.sin(performance.now() / 90) : 0;
    return Math.max(this.synthetic, talk);
  }

  /** Make the orb react when there is no level meter (or for typed input). */
  pulse(v = 0.8) {
    this.synthetic = Math.max(this.synthetic, v);
  }

  /** Pass on a finished phrase once (Android sometimes delivers the same one twice). */
  private deliver(alts: string[], session?: number, clip?: Blob) {
    if (this.held) return;
    const first = alts[0] ?? "";
    const now = Date.now();
    if (!first || (first === this.lastFinal && now - this.lastFinalAt < 2500)) return;
    this.lastFinal = first;
    this.lastFinalAt = now;
    this.note(`heard: ${first}`);
    this.cb.onFinal(alts.filter(Boolean), session, clip);
  }

  private spawn() {
    if (this.held) return; // resume() starts it
    const kind = engineKind;
    const SR = recogniserClass();
    const rec: Rec = new SR();
    const session = ++this.sessionNo;
    let stableTimer: number | undefined;
    let stableSent = "";
    let speechEndAt = 0;
    let lastChangeAt = 0;
    if (kind !== "browser" && this.hints.length) rec.biasing = this.hints;
    // Words heard but not yet confirmed. On phones the recogniser sometimes
    // closes without confirming the last phrase; then these words were lost and
    // the shopkeeper had to say it twice. Now they are used when it closes.
    let unconfirmed = "";
    let loud = false; // each start and stop of this session makes a tone
    let words = false;
    let settled = false; // words already used early: ignore this recogniser's late results
    let settleTimer: number | undefined;
    rec.lang = this.lang;
    // Android Chrome's "continuous" mode repeats and drops results; one phrase per
    // session with an immediate restart (onend below) is the reliable way there.
    rec.continuous = !isPhone;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    const startedAt = Date.now();
    rec.onaudiostart = (e?: { quiet?: boolean }) => {
      loud = e?.quiet === false;
      this.note(loud ? "listening (the phone makes tones)" : "listening");
      if (this.endedAt) this.timing(`mic back ${Date.now() - this.endedAt} ms after the last phrase`);
    };
    rec.onlevel = (v: number) => this.pulse(v * 0.9); // the Android app reports loudness; Chrome doesn't
    rec.onspeechstart = () => {
      this.speaking = true;
      this.note("speech started");
    };
    rec.onspeechend = () => {
      this.speaking = false;
      speechEndAt = Date.now();
    };
    rec.onresult = (e: any) => {
      if (settled) return;
      words = true;
      clearTimeout(settleTimer);
      this.webFailures = 0;
      if (this.badErrors) {
        this.badErrors = 0;
        this.cb.onStatus("listening"); // working again: clear the warning
      }
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const alts: string[] = [];
          for (let j = 0; j < r.length; j++) alts.push(r[j].transcript.trim());
          if (DEV) {
            const after = e.afterSpeechMs ?? (speechEndAt ? Date.now() - speechEndAt : undefined);
            // how much sooner the steady interim words were handed over (and could be acted on)
            const early = stableSent && lastChangeAt ? ` · steady words ${Date.now() - lastChangeAt - STABLE_MS} ms before it` : "";
            if (after !== undefined) this.timing(`final ${after} ms after speech ended${early}`);
          }
          this.deliver(alts, session, e.clip);
        } else interim += r[0].transcript;
      }
      const prev = unconfirmed;
      unconfirmed = interim.trim();
      // words that stop changing may be acted on before Google confirms them
      // (the clock restarts only when the words change, not on every repeat)
      if (unconfirmed !== prev) {
        clearTimeout(stableTimer);
        lastChangeAt = Date.now();
      }
      if (unconfirmed !== prev && unconfirmed && this.cb.onStable && unconfirmed !== stableSent) {
        stableTimer = window.setTimeout(() => {
          if (this.rec !== rec || settled || !this.want || !unconfirmed || unconfirmed === stableSent) return;
          stableSent = unconfirmed;
          this.cb.onStable?.(unconfirmed, session);
        }, STABLE_MS);
      }
      // (where a restart makes a tone, one session hears as much as it can)
      if (!loud && unconfirmed && (this.cb.canSettle?.(unconfirmed) ?? true)) {
        settleTimer = window.setTimeout(() => {
          if (this.rec !== rec || settled || !unconfirmed || !this.want) return;
          settled = true;
          this.note("used before Google confirmed (faster)");
          const text = unconfirmed;
          unconfirmed = "";
          this.deliver([text], session);
          try {
            rec.abort(); // drop the late confirmation; onend starts a fresh recogniser
          } catch {
            /* already ending */
          }
        }, SETTLE_MS);
      }
      if (interim) {
        this.pulse(0.6);
        this.cb.onInterim(interim);
      }
    };
    rec.onerror = (e: any) => {
      if (e.error !== "no-speech" && e.error !== "aborted") this.note(`error: ${e.error}`);
      if (kind === "browser" && (e.error === "network" || e.error === "service-not-allowed") && serverSpeechAvailable) {
        // Brave-like browsers block the speech service: after two failures in a row while
        // online, use Opeska's own speech server for the rest of this visit.
        const online = typeof navigator === "undefined" || navigator.onLine !== false;
        if (shouldSwitchToServer(++this.webFailures, online, serverSpeechAvailable)) {
          engineKind = "server";
          this.badErrors = 0;
          this.note("browser speech service failing · switched to Opeska's speech server");
          this.cb.onStatus("listening");
          this.cb.onNotice?.(SERVER_NOTICE);
          return; // onend starts the next recogniser: the server one
        }
        if (online && e.error === "service-not-allowed") return; // once more before switching
      }
      if (e.error === "network" || e.error === "audio-capture") {
        // keep retrying, but tell the shopkeeper why nothing is heard
        if (++this.badErrors >= 2) {
          this.cb.onStatus(
            "error",
            e.error !== "network"
              ? "No microphone found. Check the mic or earbuds."
              : kind === "server"
                ? "Can't reach Opeska's speech server. Type or scan meanwhile; voice comes back by itself."
                : isBrave
                ? BRAVE_MESSAGE
                : typeof navigator !== "undefined" && navigator.onLine === false
                  ? "No internet. Kannada voice needs it. Type or scan meanwhile."
                  : "Can't reach the speech service right now. Type or scan meanwhile; voice comes back by itself.",
          );
        }
      }
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        this.want = false;
        clearInterval(this.watchdog);
        this.note("error: microphone not allowed");
        this.cb.onStatus("error", MIC_BLOCKED_MESSAGE);
      } else if (e.error === "language-not-supported") {
        this.want = false;
        clearInterval(this.watchdog);
        this.note(`error: ${this.lang} not supported here`);
        this.cb.onStatus("error", noKannadaMessage);
      }
      // "no-speech", "aborted", "network", "audio-capture": onend / watchdog restart it
    };
    rec.onend = () => {
      clearTimeout(settleTimer);
      clearTimeout(stableTimer);
      if (this.rec !== rec) return; // an older recogniser finishing late
      this.running = false;
      this.speaking = false;
      this.endedAt = Date.now();
      if (unconfirmed && this.want) this.deliver([unconfirmed], session);
      unconfirmed = "";
      // Restart quickly (words said while it is off are lost) — but if sessions
      // keep ending at once (mic busy, no network), slow down instead of spinning.
      const lived = Date.now() - startedAt;
      if (loud && !words && this.want && lived > 1000) {
        this.note("quiet, so the mic rests");
        this.stop();
        this.cb.onRest?.();
        return;
      }
      this.quickEnds = lived < 400 && !settled ? this.quickEnds + 1 : 0;
      if (this.quickEnds === 3) this.note("mic keeps stopping · retrying slower");
      const delay = this.quickEnds >= 3 ? Math.min(3000, 250 * 2 ** (this.quickEnds - 2)) : RESTART_MS;
      this.nextSpawnAt = Date.now() + delay;
      if (this.want) this.restartTimer = window.setTimeout(() => this.want && !this.running && this.spawn(), delay);
    };
    if (this.rec && this.rec !== rec) {
      try {
        this.rec.abort();
      } catch {
        /* already gone */
      }
    }
    this.rec = rec;
    this.running = true; // starting; onend sets it false
    try {
      rec.start();
    } catch {
      // the previous one is still closing: try again shortly (the watchdog is the backstop)
      this.note("start failed · retrying");
      this.running = false;
      clearTimeout(this.restartTimer);
      this.restartTimer = window.setTimeout(() => this.want && !this.running && this.spawn(), 150);
    }
  }

  private async startMeter() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!this.want) return this.stopMeter();
      this.ctx = new AudioContext();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.buf = new Float32Array(this.analyser.fftSize);
      src.connect(this.analyser);
    } catch {
      // No meter (permission or device busy): the orb uses synthetic pulses.
    }
  }

  private stopMeter() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.analyser = null;
    this.buf = null;
  }
}
