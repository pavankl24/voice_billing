// In the Android app (Capacitor) there is no browser speech recogniser: Android's
// in-app web view doesn't have one. The LekkaSpeech plugin
// (android/app/src/main/java/in/lekka/app/LekkaSpeechPlugin.java) runs Android's
// own recogniser instead, and NativeRecognition below looks to voice.ts exactly
// like Chrome's webkitSpeechRecognition, so the voice code is the same in both.

/* eslint-disable @typescript-eslint/no-explicit-any */
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

type PermState = "granted" | "denied" | "prompt" | "prompt-with-rationale";

interface LekkaSpeechPlugin {
  /** offline / onDevice: this phone recognises the language without the network (learnt after the first start) */
  available(): Promise<{ available: boolean; offline?: boolean; onDevice?: boolean; phone?: string; quiet?: boolean; service?: string; services?: string; tried?: string }>;
  start(o: { id: number; lang: string; interim: boolean; maxAlternatives: number; biasing: string[] }): Promise<void>;
  stop(o: { id: number }): Promise<void>;
  abort(o: { id: number }): Promise<void>;
  /** says it aloud, Kannada if the phone has that voice; answers when done. lang "" = the phone can't speak */
  say(o: { kn: string; en: string }): Promise<{ lang?: "kn" | "en" | "" } | undefined>;
  hush(): Promise<void>;
  checkPermissions(): Promise<{ microphone: PermState }>;
  requestPermissions(o?: { permissions: string[] }): Promise<{ microphone: PermState }>;
  addListener(event: string, fn: (d: any) => void): Promise<PluginListenerHandle>;
}

export const isNativeApp = Capacitor.isNativePlatform();
const LekkaSpeech = registerPlugin<LekkaSpeechPlugin>("LekkaSpeech");

const sessions = new Map<number, NativeRecognition>();
let nextId = 1;
let listening: Promise<unknown> | null = null;

function on(event: string, fn: (r: NativeRecognition, d: any) => void) {
  return LekkaSpeech.addListener(event, (d) => {
    const r = sessions.get(d?.id);
    if (r) fn(r, d);
  });
}

function listen() {
  listening ??= Promise.all([
    on("audiostart", (r, d) => r.onaudiostart?.({ quiet: d.quiet })),
    on("speechstart", (r) => r.onspeechstart?.()),
    on("speechend", (r) => r.onspeechend?.()),
    on("level", (r, d) => r.onlevel?.(Number(d.level) || 0)),
    on("result", (r, d) => {
      // the shape Chrome gives: results[i][j].transcript, results[i].isFinal
      const alts: any = (d.alternatives as string[]).map((transcript) => ({ transcript }));
      alts.isFinal = Boolean(d.final);
      r.onresult?.({ resultIndex: 0, results: [alts], afterSpeechMs: d.afterSpeechMs });
    }),
    on("error", (r, d) => r.onerror?.({ error: String(d.error) })),
    on("end", (r, d) => {
      sessions.delete(d.id);
      r.onend?.();
    }),
  ]);
  return listening;
}

/** Same surface as webkitSpeechRecognition, as far as voice.ts uses it. */
export class NativeRecognition {
  lang = "kn-IN";
  continuous = false; // Android: one phrase per session; voice.ts restarts it
  interimResults = true;
  maxAlternatives = 3;
  /** Android 13+: words this shop says most (item names, commands), to help the recogniser */
  biasing: string[] = [];
  /** quiet: false = the phone's own speech service opened the microphone, with a tone at every start and stop */
  onaudiostart?: (e?: { quiet?: boolean }) => void;
  onspeechstart?: () => void;
  onspeechend?: () => void;
  onresult?: (e: any) => void;
  onerror?: (e: { error: string }) => void;
  onend?: () => void;
  /** 0..1 loudness while listening (for the orb); Chrome has no such event */
  onlevel?: (level: number) => void;
  private id = 0;

  /** stopped before the plugin was even asked to start (the very first start waits for listeners) */
  private cancelled = false;

  start() {
    this.id = nextId++;
    sessions.set(this.id, this);
    const id = this.id;
    listen()
      .then(() => {
        if (this.cancelled) return this.finish("aborted");
        return LekkaSpeech.start({ id, lang: this.lang, interim: this.interimResults, maxAlternatives: this.maxAlternatives, biasing: this.biasing }).catch(() => {
          // the plugin has already sent "error" and "end" for this session
        });
      })
      .catch(() => this.finish("audio-capture")); // the plugin couldn't be reached
  }

  stop() {
    this.cancelled = true;
    void LekkaSpeech.stop({ id: this.id });
  }

  abort() {
    this.cancelled = true;
    void LekkaSpeech.abort({ id: this.id });
  }

  private finish(error: string) {
    if (!sessions.delete(this.id)) return;
    this.onerror?.({ error });
    this.onend?.();
  }
}

/** Say it with the phone's own voice (the in-app web view has none). Resolves when it has been said. */
export async function nativeSay(kn: string, en: string): Promise<"kn" | "en" | "none" | undefined> {
  try {
    const r = await LekkaSpeech.say({ kn, en });
    return r?.lang === "" ? "none" : r?.lang;
  } catch {
    return "none";
  }
}

export function nativeHush() {
  void LekkaSpeech.hush().catch(() => {});
}

/** Microphone permission in the app: Android's own "Allow Opeska to record audio?" pop-up. */
export async function nativeMicState(): Promise<"granted" | "denied" | "prompt"> {
  const { microphone } = await LekkaSpeech.checkPermissions();
  return microphone === "granted" ? "granted" : microphone === "denied" ? "denied" : "prompt";
}

export async function askNativeMic(): Promise<"granted" | "denied" | "prompt"> {
  const { microphone } = await LekkaSpeech.requestPermissions({ permissions: ["microphone"] });
  return microphone === "granted" ? "granted" : microphone === "denied" ? "denied" : "prompt";
}

/** Can this phone recognise speech offline (pack installed)? Known after the first start; Android 13+ only. */
export async function nativeSpeechInfo(): Promise<{ offline: boolean; onDevice: boolean; about?: string }> {
  if (!isNativeApp) return { offline: false, onDevice: false };
  try {
    const r = await LekkaSpeech.available();
    const about = `${r.phone}. Speech by ${r.service}, ${r.quiet ? "without tones" : "with tones"}. On this phone: ${r.services}${r.tried ? `. Tried: ${r.tried}` : ""}`;
    return { offline: Boolean(r.offline), onDevice: Boolean(r.onDevice), about };
  } catch {
    return { offline: false, onDevice: false };
  }
}
