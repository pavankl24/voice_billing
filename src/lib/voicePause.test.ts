// The microphone while Opeska speaks (VoiceEngine.pause / resume), with a pretend recogniser.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeRec {
  static all: FakeRec[] = [];
  onresult?: (e: unknown) => void;
  onend?: () => void;
  aborted = false;
  constructor() {
    FakeRec.all.push(this);
  }
  start() {}
  stop() {}
  abort() {
    this.aborted = true;
  }
  hear(text: string) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });
  }
}
vi.stubGlobal("window", Object.assign(globalThis, { webkitSpeechRecognition: FakeRec }));
vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile" });
const { VoiceEngine } = await import("./voice");

const make = () => {
  const heard: string[] = [];
  const e = new VoiceEngine({ onFinal: (a) => heard.push(a[0]), onInterim: () => {}, onStatus: () => {} });
  return { e, heard };
};

beforeEach(() => {
  vi.useFakeTimers();
  FakeRec.all = [];
});
afterEach(() => void vi.useRealTimers());

describe("the microphone while Opeska speaks", () => {
  it("hears nothing until it has finished, then listens again", async () => {
    const { e, heard } = make();
    void e.start();
    const [first] = FakeRec.all;
    first.hear("ಬಿಲ್ ಮುಗಿಸಿ");
    e.pause();
    expect(first.aborted).toBe(true);
    first.hear("ಒಟ್ಟು 450 ರೂಪಾಯಿ"); // its own voice
    first.onend?.();
    vi.advanceTimersByTime(5000); // the watchdog leaves it alone
    expect(FakeRec.all).toHaveLength(1);
    expect(e.listening).toBe(true); // for the shopkeeper the mic is still on
    e.resume();
    expect(FakeRec.all).toHaveLength(2);
    FakeRec.all[1].hear("ಕ್ಯಾಶ್");
    expect(heard).toEqual(["ಬಿಲ್ ಮುಗಿಸಿ", "ಕ್ಯಾಶ್"]);
    e.stop();
  });

  it("switched off while it speaks: stays off", () => {
    const { e } = make();
    void e.start();
    e.pause();
    e.stop();
    e.resume();
    expect(FakeRec.all).toHaveLength(1);
  });

  it("switched on while it speaks: starts when it has finished", () => {
    const { e } = make();
    e.pause();
    void e.start();
    expect(FakeRec.all).toHaveLength(0);
    e.resume();
    expect(FakeRec.all).toHaveLength(1);
    e.stop();
  });
});
