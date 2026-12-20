import { describe, expect, it } from "vitest";
import { encodeWav, orderHints, PhraseDetector, resample, serverLang, type VadEvent } from "./serverSpeech";

const RATE = 16000;

/** `ms` of a tone at loudness `amp` (RMS ≈ amp / √2), or silence-ish noise. */
function tone(ms: number, amp: number, freq = 220): Float32Array {
  const n = Math.round((RATE * ms) / 1000);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / RATE);
  return out;
}
const silence = (ms: number) => tone(ms, 0.001);

/** Feed audio in odd-sized blocks (like a microphone), collect events. */
function run(det: PhraseDetector, ...parts: Float32Array[]): VadEvent[] {
  const events: VadEvent[] = [];
  for (const p of parts) for (let i = 0; i < p.length; i += 128) events.push(...det.push(p.subarray(i, i + 128)));
  return events;
}
const types = (ev: VadEvent[]) => ev.map((e) => e.type);

describe("PhraseDetector", () => {
  it("cuts one phrase at a 700 ms pause, keeping a little before and after", () => {
    const det = new PhraseDetector({ sampleRate: RATE });
    const ev = run(det, silence(1000), tone(1200, 0.2), silence(1000));
    expect(types(ev)).toEqual(["start", "end"]);
    const end = ev[1] as Extract<VadEvent, { type: "end" }>;
    // 1.2 s of speech + up to 300 ms before + 300 ms after
    const sec = end.audio.length / RATE;
    expect(sec).toBeGreaterThan(1.2);
    expect(sec).toBeLessThanOrEqual(1.2 + 0.3 + 0.3 + 0.03);
    expect(end.speechMs).toBeGreaterThanOrEqual(1100);
  });

  it("does not end the phrase at a short pause between words", () => {
    const det = new PhraseDetector({ sampleRate: RATE });
    const ev = run(det, silence(500), tone(400, 0.2), silence(400), tone(400, 0.2), silence(900));
    expect(types(ev)).toEqual(["start", "end"]);
  });

  it("splits two phrases separated by a long pause", () => {
    const det = new PhraseDetector({ sampleRate: RATE });
    const ev = run(det, silence(500), tone(600, 0.2), silence(900), tone(600, 0.2), silence(900));
    expect(types(ev)).toEqual(["start", "end", "start", "end"]);
  });

  it("drops blips shorter than 300 ms (a cough, a click)", () => {
    const det = new PhraseDetector({ sampleRate: RATE });
    const ev = run(det, silence(500), tone(160, 0.3), silence(900));
    expect(types(ev)).toEqual(["start", "discard"]);
  });

  it("ignores quiet background and sends nothing", () => {
    const det = new PhraseDetector({ sampleRate: RATE });
    expect(run(det, tone(3000, 0.005))).toEqual([]);
  });

  it("cuts a phrase that never pauses at 12 s, and then stops hearing steady noise as speech", () => {
    const det = new PhraseDetector({ sampleRate: RATE });
    const fan = tone(30000, 0.05, 120); // a loud steady fan, louder than the minimum level
    const ev = run(det, fan);
    const ends = ev.filter((e) => e.type === "end") as Extract<VadEvent, { type: "end" }>[];
    expect(ends.length).toBe(1);
    expect(ends[0].audio.length / RATE).toBeLessThanOrEqual(12.4);
    // speech, clearly louder than the fan, is still heard
    const voice = new Float32Array(RATE);
    const t = tone(1000, 0.3);
    const f = tone(1000, 0.05, 120);
    for (let i = 0; i < voice.length; i++) voice[i] = t[i] + f[i];
    const more = run(det, voice, tone(1000, 0.05, 120));
    expect(types(more)).toEqual(["start", "end"]);
  });

  it("flush finishes a phrase in progress when the mic closes", () => {
    const det = new PhraseDetector({ sampleRate: RATE });
    run(det, silence(300), tone(800, 0.2));
    expect(det.speaking).toBe(true);
    expect(types(det.flush())).toEqual(["end"]);
    expect(det.speaking).toBe(false);
  });

  it("frames match the sample rate (48 kHz microphones)", () => {
    const det = new PhraseDetector({ sampleRate: 48000 });
    const hi = (ms: number, amp: number) => {
      const n = Math.round((48000 * ms) / 1000);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * 220 * i) / 48000);
      return out;
    };
    const ev = run(det, hi(500, 0.001), hi(800, 0.2), hi(900, 0.001));
    expect(types(ev)).toEqual(["start", "end"]);
  });
});

describe("resample", () => {
  it("48 kHz → 16 kHz keeps the length in time and the loudness", () => {
    const n = 48000;
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * 200 * i) / 48000);
    const y = resample(x, 48000, 16000);
    expect(y.length).toBe(16000);
    let peak = 0;
    for (const v of y) peak = Math.max(peak, Math.abs(v));
    expect(peak).toBeGreaterThan(0.45);
    expect(peak).toBeLessThanOrEqual(0.5);
  });

  it("44.1 kHz → 16 kHz (a fractional ratio)", () => {
    expect(resample(new Float32Array(44100).fill(0.25), 44100, 16000).every((v) => Math.abs(v - 0.25) < 1e-6)).toBe(true);
    expect(resample(new Float32Array(44100), 44100, 16000).length).toBe(16000);
  });

  it("same rate is a copy", () => {
    const x = new Float32Array([0.1, 0.2]);
    const y = resample(x, 16000, 16000);
    expect(Array.from(y)).toEqual(Array.from(x));
    expect(y).not.toBe(x);
  });
});

describe("encodeWav", () => {
  it("writes a 16 kHz mono 16-bit PCM WAV the server can read", () => {
    const samples = new Float32Array([0, 1, -1, 0.5, 2, -2]);
    const buf = encodeWav(samples, 16000);
    const v = new DataView(buf);
    const str = (at: number, n: number) => String.fromCharCode(...new Uint8Array(buf, at, n));
    expect(buf.byteLength).toBe(44 + samples.length * 2);
    expect(str(0, 4)).toBe("RIFF");
    expect(v.getUint32(4, true)).toBe(36 + samples.length * 2);
    expect(str(8, 4)).toBe("WAVE");
    expect(str(12, 4)).toBe("fmt ");
    expect(v.getUint16(20, true)).toBe(1); // PCM
    expect(v.getUint16(22, true)).toBe(1); // mono
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint32(28, true)).toBe(32000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(str(36, 4)).toBe("data");
    expect(v.getUint32(40, true)).toBe(samples.length * 2);
    const pcm = [0, 1, 2, 3, 4, 5].map((i) => v.getInt16(44 + i * 2, true));
    expect(pcm).toEqual([0, 32767, -32768, 16384, 32767, -32768]); // clipped, not wrapped
  });
});

describe("request details", () => {
  it("maps the app's language to the server's", () => {
    expect(serverLang("kn-IN")).toBe("kn");
    expect(serverLang("en-IN")).toBe("en");
    expect(serverLang("hi-IN")).toBe("hi");
    expect(serverLang("ta-IN")).toBe("kn");
  });

  it("puts the shop's item names before the command words, without separators inside a name", () => {
    expect(orderHints(["ಕೆಜಿ", "ಟೋಟಲ್", "ತೊಗರಿ ಬೇಳೆ", "togari, bele", "akki"])).toBe("ತೊಗರಿ ಬೇಳೆ,togari bele,akki,ಕೆಜಿ,ಟೋಟಲ್");
  });
});
