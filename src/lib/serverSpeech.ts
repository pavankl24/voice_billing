// Opeska's own speech server (asr/) as a recogniser, for every browser whose
// built-in one is missing or blocked: Brave (blocks Google's speech service),
// Firefox (has none), Chrome and others on iPhone (only Safari has one).
//
// ServerRecognition looks to voice.ts exactly like Chrome's webkitSpeechRecognition
// (the same trick as NativeRecognition in nativeSpeech.ts). It records the
// microphone itself, cuts the sound into phrases at pauses (PhraseDetector below),
// and sends each phrase as a small 16 kHz WAV to `${VITE_ASR_URL}/transcribe`.
//
// Privacy: audio is kept in memory only, and nothing goes anywhere except the
// configured speech server. Each answer carries its sound (`clip`), which the app
// stores on the phone only while the shop has "Save voice clips" on (learning.ts).

/* eslint-disable @typescript-eslint/no-explicit-any */
import { COMMAND_HINTS } from "./parser";

const env = (import.meta as any).env ?? {};

/** The speech server, e.g. http://localhost:8765 (empty: this engine is off). */
export const ASR_URL = String(env.VITE_ASR_URL ?? "").trim().replace(/\/+$/, "");
/** Optional shared secret (LEKKA_ASR_TOKEN on the server). It ships inside the app, so it only keeps out casual callers. */
const ASR_TOKEN = String(env.VITE_ASR_TOKEN ?? "").trim();

/** Can this browser use the speech server? (address set, and the page may record the mic) */
export const serverSpeechAvailable =
  Boolean(ASR_URL) && typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof window !== "undefined";

/** Phrases are sent to the server at this rate: small uploads, and what Whisper expects. */
export const SERVER_RATE = 16000;
/** No answer from the server in this long: treat as a network failure. */
const REQUEST_TIMEOUT_MS = 20000;
/** Keep the microphone open this long after the last session lets go (voice.ts restarts sessions). */
const MIC_GRACE_MS = 2000;

// ── phrase detection (voice-activity detection by loudness) ────────────────────────

export interface VadOptions {
  sampleRate: number;
  /** analysis frame */
  frameMs?: number;
  /** a pause this long ends the phrase */
  endSilenceMs?: number;
  /** a phrase is cut (and sent) at this length even if the speaker goes on */
  maxPhraseMs?: number;
  /** less voiced sound than this in a phrase is a blip (a cough, a click): dropped */
  minSpeechMs?: number;
  /** sound kept from just before the speech started, so the first syllable isn't cut */
  preRollMs?: number;
  /** silence kept after the speech (the rest of the closing pause is trimmed) */
  tailMs?: number;
  /** quietest loudness (RMS) that can count as speech */
  minLevel?: number;
  /** speech must be this many times louder than the background */
  ratio?: number;
}

export type VadEvent =
  | { type: "start" }
  /** a phrase: samples at the detector's sample rate */
  | { type: "end"; audio: Float32Array; speechMs: number }
  /** speech started but was too short to be words */
  | { type: "discard" };

/**
 * Splits a stream of microphone samples into phrases. The threshold follows the
 * background noise (fan, traffic): speech must be `ratio` times louder than it.
 */
export class PhraseDetector {
  /** loudness (RMS) of the latest frame, for the orb */
  level = 0;
  private readonly frameLen: number;
  private readonly frameMs: number;
  private readonly o: Required<Omit<VadOptions, "sampleRate" | "frameMs">>;
  private partial: Float32Array;
  private partialLen = 0;
  private noise: number;
  private inSpeech = false;
  private preRoll: Float32Array[] = [];
  private chunks: Float32Array[] = [];
  private voicedFrames = 0;
  private silentFrames = 0;
  private quietest = Infinity;

  constructor(opts: VadOptions) {
    this.frameMs = opts.frameMs ?? 20;
    this.frameLen = Math.max(1, Math.round((opts.sampleRate * this.frameMs) / 1000));
    this.o = {
      endSilenceMs: opts.endSilenceMs ?? 700,
      maxPhraseMs: opts.maxPhraseMs ?? 12000,
      minSpeechMs: opts.minSpeechMs ?? 300,
      preRollMs: opts.preRollMs ?? 300,
      tailMs: opts.tailMs ?? 300,
      minLevel: opts.minLevel ?? 0.01,
      ratio: opts.ratio ?? 3,
    };
    this.partial = new Float32Array(this.frameLen);
    this.noise = this.o.minLevel / this.o.ratio;
  }

  get speaking() {
    return this.inSpeech;
  }

  /** Feed samples of any length; returns what happened. */
  push(samples: Float32Array): VadEvent[] {
    const events: VadEvent[] = [];
    let i = 0;
    while (i < samples.length) {
      const n = Math.min(this.frameLen - this.partialLen, samples.length - i);
      this.partial.set(samples.subarray(i, i + n), this.partialLen);
      this.partialLen += n;
      i += n;
      if (this.partialLen === this.frameLen) {
        const frame = this.partial;
        this.partial = new Float32Array(this.frameLen);
        this.partialLen = 0;
        this.frame(frame, events);
      }
    }
    return events;
  }

  /** The microphone is closing: finish the phrase in progress (if it has enough speech). */
  flush(): VadEvent[] {
    const events: VadEvent[] = [];
    if (this.inSpeech) this.finish(events);
    this.preRoll = [];
    this.partialLen = 0;
    return events;
  }

  private frame(frame: Float32Array, events: VadEvent[]) {
    let sum = 0;
    for (let k = 0; k < frame.length; k++) sum += frame[k] * frame[k];
    const rms = Math.sqrt(sum / frame.length);
    this.level = rms;
    const threshold = Math.max(this.o.minLevel, this.noise * this.o.ratio);
    if (!this.inSpeech) {
      this.preRoll.push(frame);
      const keep = Math.max(1, Math.round(this.o.preRollMs / this.frameMs));
      if (this.preRoll.length > keep) this.preRoll.shift();
      if (rms > threshold) {
        this.inSpeech = true;
        this.chunks = this.preRoll;
        this.preRoll = [];
        this.voicedFrames = 1;
        this.silentFrames = 0;
        this.quietest = rms;
        events.push({ type: "start" });
      } else {
        // background: falls fast, rises slowly (speech must not lift it)
        this.noise += (rms - this.noise) * (rms < this.noise ? 0.2 : 0.01);
      }
      return;
    }
    this.chunks.push(frame);
    this.quietest = Math.min(this.quietest, rms);
    // a little hysteresis: the end of a word is quieter than its start
    if (rms > threshold * 0.7) {
      this.voicedFrames++;
      this.silentFrames = 0;
    } else this.silentFrames++;
    if (this.silentFrames * this.frameMs >= this.o.endSilenceMs) this.finish(events);
    else if (this.chunks.length * this.frameMs >= this.o.maxPhraseMs) {
      // never paused for 12 s: maybe it is steady noise, not speech. Raise the
      // background to the quietest moment so steady noise stops counting as speech.
      this.noise = Math.max(this.noise, this.quietest);
      this.finish(events);
    }
  }

  private finish(events: VadEvent[]) {
    this.inSpeech = false;
    const speechMs = this.voicedFrames * this.frameMs;
    const tailFrames = Math.round(this.o.tailMs / this.frameMs);
    const drop = Math.max(0, this.silentFrames - tailFrames);
    const chunks = drop ? this.chunks.slice(0, this.chunks.length - drop) : this.chunks;
    this.chunks = [];
    this.voicedFrames = 0;
    this.silentFrames = 0;
    if (speechMs < this.o.minSpeechMs) {
      events.push({ type: "discard" });
      return;
    }
    events.push({ type: "end", audio: concat(chunks), speechMs });
  }
}

function concat(chunks: Float32Array[]): Float32Array {
  let n = 0;
  for (const c of chunks) n += c.length;
  const out = new Float32Array(n);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

// ── audio encoding ───────────────────────────────────────────────────────────────

/** Change the sample rate (averaging, which also filters out what the lower rate can't hold). */
export function resample(input: Float32Array, from: number, to = SERVER_RATE): Float32Array {
  if (from === to || input.length === 0) return input.slice();
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  if (ratio > 1) {
    for (let i = 0; i < out.length; i++) {
      const a = Math.floor(i * ratio);
      const b = Math.min(input.length, Math.max(a + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let k = a; k < b; k++) sum += input[k];
      out[i] = sum / (b - a);
    }
  } else {
    // upsampling (a microphone below 16 kHz): straight lines between samples
    for (let i = 0; i < out.length; i++) {
      const x = i * ratio;
      const a = Math.floor(x);
      const b = Math.min(input.length - 1, a + 1);
      out[i] = input[a] + (input[b] - input[a]) * (x - a);
    }
  }
  return out;
}

/** 16-bit PCM mono WAV. */
export function encodeWav(samples: Float32Array, sampleRate = SERVER_RATE): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true); // fmt chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // bytes per second
  v.setUint16(32, 2, true); // bytes per frame
  v.setUint16(34, 16, true); // bits per sample
  text(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
  }
  return buf;
}

/** "kn-IN" → "kn" (the server knows kn, hi, en). */
export function serverLang(lang: string): string {
  const code = lang.toLowerCase().split(/[-_]/)[0];
  return code === "en" || code === "hi" ? code : "kn";
}

const COMMANDS = new Set(COMMAND_HINTS);
/**
 * The server fits hints into part of the model's prompt, in order: the shop's item
 * names go first, the command words (already in the model's own Kannada) after.
 */
export function orderHints(hints: string[]): string {
  const names = hints.filter((h) => !COMMANDS.has(h));
  const commands = hints.filter((h) => COMMANDS.has(h));
  return [...names, ...commands].map((h) => h.replace(/[\n,;|\s]+/g, " ").trim()).filter(Boolean).join(",");
}

// ── the microphone, shared by successive sessions ─────────────────────────────────

interface MicUser {
  opened(rate: number): void;
  audio(samples: Float32Array): void;
  failed(error: string): void;
}

// Runs on the audio thread: hands each block of samples to the page.
const WORKLET = `class OpeskaTap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor("opeska-tap", OpeskaTap);`;

/**
 * One open microphone for all ServerRecognition sessions. voice.ts starts a new
 * session after an error or a restart; the mic stays open across that (no
 * re-opening, no gap), and closes shortly after the last session lets go, and at
 * once when the page is hidden (it opens again when the page comes back).
 */
class SharedMic {
  private users = new Set<MicUser>();
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private nodes: AudioNode[] = [];
  private rate = 0;
  private opening = false;
  private closeTimer: number | undefined;
  private watching = false;

  add(u: MicUser) {
    this.users.add(u);
    clearTimeout(this.closeTimer);
    this.watchPage();
    if (this.ctx) u.opened(this.rate);
    else void this.open();
  }

  /** `now`: close at once, because the phone's own recogniser needs the microphone next */
  remove(u: MicUser, now = false) {
    if (!this.users.delete(u)) return;
    if (!this.users.size) {
      clearTimeout(this.closeTimer);
      if (now) this.close();
      else this.closeTimer = window.setTimeout(() => this.close(), MIC_GRACE_MS);
    }
  }

  private watchPage() {
    if (this.watching || typeof document === "undefined") return;
    this.watching = true;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.close();
      else if (this.users.size) void this.open();
    });
  }

  private async open() {
    if (this.opening || this.ctx || (typeof document !== "undefined" && document.hidden)) return;
    this.opening = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (!this.users.size || (typeof document !== "undefined" && document.hidden)) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const ctx = new AudioContext();
      await ctx.resume().catch(() => {});
      const src = ctx.createMediaStreamSource(stream);
      const sink = ctx.createGain();
      sink.gain.value = 0; // the tap must reach the speakers to run, but silently
      sink.connect(ctx.destination);
      const send = (samples: Float32Array) => this.users.forEach((u) => u.audio(samples));
      let tap: AudioNode;
      try {
        if (!ctx.audioWorklet) throw new Error("no worklet");
        const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
        try {
          await ctx.audioWorklet.addModule(url);
        } finally {
          URL.revokeObjectURL(url);
        }
        const node = new AudioWorkletNode(ctx, "opeska-tap", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
        node.port.onmessage = (e) => send(e.data as Float32Array);
        tap = node;
      } catch {
        // older browsers: the deprecated but universal ScriptProcessor
        const sp = ctx.createScriptProcessor(4096, 1, 1);
        sp.onaudioprocess = (e) => send(e.inputBuffer.getChannelData(0).slice(0));
        tap = sp;
      }
      src.connect(tap);
      tap.connect(sink);
      stream.getAudioTracks().forEach((t) =>
        t.addEventListener("ended", () => {
          // unplugged earbuds, or another app took the mic
          this.close();
          this.users.forEach((u) => u.failed("audio-capture"));
        }),
      );
      this.stream = stream;
      this.ctx = ctx;
      this.nodes = [src, tap, sink];
      this.rate = ctx.sampleRate;
      this.users.forEach((u) => u.opened(this.rate));
    } catch (e) {
      const name = (e as { name?: string })?.name;
      const error = name === "NotAllowedError" || name === "SecurityError" ? "not-allowed" : "audio-capture";
      this.close();
      this.users.forEach((u) => u.failed(error));
    } finally {
      this.opening = false;
    }
  }

  private close() {
    clearTimeout(this.closeTimer);
    this.nodes.forEach((n) => {
      try {
        n.disconnect();
      } catch {
        /* already */
      }
    });
    this.nodes = [];
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

let mic: SharedMic | null = null;

/**
 * Record one phrase on this phone and hand it back as a 16 kHz WAV; it is sent
 * nowhere. Used for voice clips where the phone's own recogniser does the hearing
 * (stop that first: they can't share the microphone). null: nothing was said.
 */
export function recordPhrase({ signal, onReady, onLevel, timeoutMs = 8000 }: {
  signal: AbortSignal;
  /** the microphone is open: speak now */
  onReady?: () => void;
  onLevel?: (level: number) => void;
  timeoutMs?: number;
}): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return resolve(null);
    const m = (mic ??= new SharedMic());
    let rate = 0;
    let detector: PhraseDetector | null = null;
    let heard = false; // in the middle of a phrase
    const deadline = Date.now() + timeoutMs;
    const finish = (done: () => void) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", nothing);
      m.remove(user, true);
      done();
    };
    const nothing = () => finish(() => resolve(null));
    const timer = setTimeout(() => !heard && nothing(), timeoutMs);
    const user: MicUser = {
      opened: (r) => {
        rate = r;
        detector = new PhraseDetector({ sampleRate: r });
        onReady?.();
      },
      audio: (samples) => {
        if (!detector) return;
        for (const ev of detector.push(samples)) {
          heard = ev.type === "start";
          if (ev.type !== "end") continue;
          const wav = encodeWav(resample(ev.audio, rate, SERVER_RATE), SERVER_RATE);
          return finish(() => resolve(new Blob([wav], { type: "audio/wav" })));
        }
        if (!heard && Date.now() >= deadline) return nothing(); // only a cough or a click
        onLevel?.(Math.min(1, detector.level * 6));
      },
      failed: (error) => finish(() => reject(new Error(error))),
    };
    signal.addEventListener("abort", nothing);
    m.add(user);
  });
}

// ── the recogniser ───────────────────────────────────────────────────────────────

interface Answer {
  text?: string;
  ignored?: string;
  error?: string;
}

/** Same surface as webkitSpeechRecognition, as far as voice.ts uses it. */
export class ServerRecognition {
  lang = "kn-IN";
  /** Always continuous: the mic stays open and each phrase is answered as it ends. */
  continuous = true;
  interimResults = true; // no interim words: the server answers once per phrase
  maxAlternatives = 3;
  /** words this shop says most (item names, commands): sent as the server's hints */
  biasing: string[] = [];
  onstart?: () => void;
  onaudiostart?: () => void;
  onspeechstart?: () => void;
  onspeechend?: () => void;
  onresult?: (e: any) => void;
  onerror?: (e: { error: string }) => void;
  onend?: () => void;
  /** 0..1 loudness while listening (for the orb) */
  onlevel?: (level: number) => void;

  private state: "new" | "running" | "stopping" | "ended" = "new";
  private detector: PhraseDetector | null = null;
  private rate = 0;
  private started = false;
  private queue: Promise<void> = Promise.resolve();
  private inflight = new Set<AbortController>();
  private user: MicUser = {
    opened: (rate) => this.opened(rate),
    audio: (s) => this.audio(s),
    failed: (error) => this.fail(error),
  };

  start() {
    if (this.state !== "new") throw new Error("InvalidStateError: already started");
    this.state = "running";
    mic ??= new SharedMic();
    mic.add(this.user);
  }

  /** Stop listening; phrases already sent are still answered, then onend. */
  stop() {
    if (this.state !== "running") return;
    if (this.detector) for (const ev of this.detector.flush()) this.handle(ev);
    this.state = "stopping";
    mic?.remove(this.user);
    void this.queue.then(() => this.end());
  }

  /** Stop at once and drop everything not answered yet. */
  abort() {
    if (this.state === "ended") return;
    this.state = "ended";
    mic?.remove(this.user);
    this.inflight.forEach((c) => c.abort());
    this.inflight.clear();
    setTimeout(() => this.onend?.(), 0);
  }

  private end() {
    if (this.state === "ended") return;
    this.state = "ended";
    mic?.remove(this.user);
    this.onend?.();
  }

  private fail(error: string) {
    if (this.state === "ended") return;
    this.onerror?.({ error });
    this.state = "ended";
    mic?.remove(this.user);
    this.inflight.forEach((c) => c.abort());
    this.onend?.();
  }

  private opened(rate: number) {
    if (this.state !== "running") return;
    this.rate = rate;
    this.detector = new PhraseDetector({ sampleRate: rate }); // also after the page was hidden and came back
    if (!this.started) {
      this.started = true;
      this.onstart?.();
    }
    this.onaudiostart?.();
  }

  private audio(samples: Float32Array) {
    if (this.state !== "running" || !this.detector) return;
    for (const ev of this.detector.push(samples)) this.handle(ev);
    this.onlevel?.(Math.min(1, this.detector.level * 6));
  }

  private handle(ev: VadEvent) {
    if (ev.type === "start") this.onspeechstart?.();
    else {
      this.onspeechend?.();
      if (ev.type === "end") this.send(ev.audio);
    }
  }

  /** Send one phrase; answers are passed on in the order the phrases were spoken. */
  private send(audio: Float32Array) {
    const endedAt = Date.now();
    const wav = encodeWav(resample(audio, this.rate, SERVER_RATE), SERVER_RATE);
    const ctrl = new AbortController();
    this.inflight.add(ctrl);
    const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
    const answer = transcribe(wav, serverLang(this.lang), orderHints(this.biasing), ctrl.signal).finally(() => {
      clearTimeout(timer);
      this.inflight.delete(ctrl);
    });
    this.queue = this.queue.then(async () => {
      const a = await answer;
      if (this.state === "ended") return; // aborted
      if (a.error) {
        this.onerror?.({ error: a.error });
        return;
      }
      const text = (a.text ?? "").trim();
      if (!text || a.ignored) return; // nothing said, or not the shopkeeper's voice
      const alts: any = [{ transcript: text }];
      alts.isFinal = true;
      this.onresult?.({ resultIndex: 0, results: [alts], afterSpeechMs: Date.now() - endedAt, clip: new Blob([wav], { type: "audio/wav" }) });
    });
  }
}

async function transcribe(wav: ArrayBuffer, lang: string, hints: string, signal: AbortSignal): Promise<Answer> {
  const form = new FormData();
  form.append("audio", new Blob([wav], { type: "audio/wav" }), "phrase.wav");
  form.append("lang", lang);
  if (hints) form.append("hints", hints);
  try {
    const r = await fetch(`${ASR_URL}/transcribe`, {
      method: "POST",
      body: form,
      signal,
      headers: ASR_TOKEN ? { Authorization: `Bearer ${ASR_TOKEN}` } : undefined,
    });
    if (r.ok) return (await r.json()) as Answer;
    // 400 / 413: this phrase couldn't be read (too long, odd audio): skip it.
    // 401 / 5xx: the server can't help right now: tell voice.ts, which shows a message.
    if (r.status === 400 || r.status === 413) return {};
    return { error: "network" };
  } catch {
    // offline, server down, blocked, or timed out (an aborted session ignores this answer anyway)
    return { error: "network" };
  }
}
