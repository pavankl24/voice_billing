// Voice engine: Kannada speech recognition (the browser's built-in recogniser,
// which Chrome on Android provides for kn-IN) plus a microphone level meter
// that drives the water orb animation.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Rec = any;

export type VoiceStatus = "off" | "listening" | "error";

export interface VoiceCallbacks {
  /** final text, with up to 3 alternatives from the recogniser */
  onFinal: (alternatives: string[]) => void;
  onInterim: (text: string) => void;
  onStatus: (s: VoiceStatus, message?: string) => void;
  /**
   * May these words be used before the recogniser confirms them? (Say no when
   * the phrase is clearly unfinished, e.g. it ends in "eradu kg".)
   */
  canSettle?: (text: string) => boolean;
}

/**
 * Google confirms a phrase only after about 1–2 s of silence. When the words on
 * screen have not changed for this long, use them at once: the reply feels instant.
 */
const SETTLE_MS = 900;

const SR: any =
  typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined;

export const speechSupported = Boolean(SR);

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
  private lastFinal = "";
  private lastFinalAt = 0;
  private restartTimer: number | undefined;
  private watchdog: number | undefined;

  constructor(cb: VoiceCallbacks, lang = "kn-IN") {
    this.cb = cb;
    this.lang = lang;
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
    this.want = true;
    this.cb.onStatus("listening");
    if (!isPhone) this.startMeter();
    if (!SR) return; // no recogniser: the typed input still works
    this.spawn();
    // Keep listening nonstop: if the recogniser ever stops on its own, start it again.
    clearInterval(this.watchdog);
    this.watchdog = window.setInterval(() => {
      if (this.want && !this.running) this.spawn();
    }, 1500);
  }

  stop() {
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
  private deliver(alts: string[]) {
    const first = alts[0] ?? "";
    const now = Date.now();
    if (!first || (first === this.lastFinal && now - this.lastFinalAt < 2500)) return;
    this.lastFinal = first;
    this.lastFinalAt = now;
    this.cb.onFinal(alts.filter(Boolean));
  }

  private spawn() {
    const rec: Rec = new SR();
    // Words heard but not yet confirmed. On phones the recogniser sometimes
    // closes without confirming the last phrase; then these words were lost and
    // the shopkeeper had to say it twice. Now they are used when it closes.
    let unconfirmed = "";
    let settled = false; // words already used early: ignore this recogniser's late results
    let settleTimer: number | undefined;
    rec.lang = this.lang;
    // Android Chrome's "continuous" mode repeats and drops results; one phrase per
    // session with an immediate restart (onend below) is the reliable way there.
    rec.continuous = !isPhone;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.onspeechstart = () => {
      this.speaking = true;
    };
    rec.onspeechend = () => {
      this.speaking = false;
    };
    rec.onresult = (e: any) => {
      if (settled) return;
      clearTimeout(settleTimer);
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const alts: string[] = [];
          for (let j = 0; j < r.length; j++) alts.push(r[j].transcript.trim());
          this.deliver(alts);
        } else interim += r[0].transcript;
      }
      unconfirmed = interim.trim();
      if (unconfirmed && (this.cb.canSettle?.(unconfirmed) ?? true)) {
        settleTimer = window.setTimeout(() => {
          if (this.rec !== rec || settled || !unconfirmed || !this.want) return;
          settled = true;
          const text = unconfirmed;
          unconfirmed = "";
          this.deliver([text]);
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
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        this.want = false;
        clearInterval(this.watchdog);
        this.cb.onStatus("error", "Tap the orb to turn on the mic. If Chrome asks, tap Allow.");
      } else if (e.error === "language-not-supported") {
        this.want = false;
        clearInterval(this.watchdog);
        this.cb.onStatus("error", "This browser cannot recognise Kannada. Use Chrome on Android.");
      }
      // "no-speech", "aborted", "network", "audio-capture": onend / watchdog restart it
    };
    rec.onend = () => {
      clearTimeout(settleTimer);
      if (this.rec !== rec) return; // an older recogniser finishing late
      this.running = false;
      this.speaking = false;
      if (unconfirmed && this.want) this.deliver([unconfirmed]);
      unconfirmed = "";
      // restart at once: words spoken while it is off are lost
      if (this.want) this.restartTimer = window.setTimeout(() => this.want && !this.running && this.spawn(), 0);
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
      this.running = false;
      clearTimeout(this.restartTimer);
      this.restartTimer = window.setTimeout(() => this.want && !this.running && this.spawn(), 250);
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
