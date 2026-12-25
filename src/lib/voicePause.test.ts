// The microphone while Opeska speaks (VoiceEngine.pause / resume), with a pretend recogniser.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeRec {
  static all: FakeRec[] = [];
  onresult?: (e: unknown) => void;
  onend?: () => void;
  onaudiostart?: (e?: { quiet?: boolean }) => void;
  aborted = false;
  constructor() {
    FakeRec.all.push(this);
  }
  start() {}
  stop() {}
  abort() {
    this.aborted = true;
  }
  guess(text: string) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: false })] });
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

describe("a phone whose speech service makes a tone at every start", () => {
  const run = (quiet: boolean) => {
    const rested = vi.fn();
    const heard: string[] = [];
    const e = new VoiceEngine({ onFinal: (a) => heard.push(a[0]), onInterim: () => {}, onStatus: () => {}, onRest: rested });
    void e.start();
    FakeRec.all[0].onaudiostart?.({ quiet });
    return { e, heard, rested };
  };
  const silence = () => {
    vi.advanceTimersByTime(5000);
    FakeRec.all.at(-1)!.onend?.();
    vi.advanceTimersByTime(20000);
  };

  it("nobody speaks: the mic rests, and a tap starts it again", () => {
    const { e, rested } = run(false);
    silence();
    expect(FakeRec.all).toHaveLength(1); // no second start, so no more tones
    expect(e.listening).toBe(false);
    expect(rested).toHaveBeenCalledTimes(1);
    void e.start();
    expect(FakeRec.all).toHaveLength(2);
    e.stop();
  });

  it("goes on listening after something was said", () => {
    const { e, heard } = run(false);
    FakeRec.all[0].hear("2 kg ಸಕ್ಕರೆ");
    FakeRec.all[0].onend?.();
    vi.advanceTimersByTime(100);
    expect(FakeRec.all).toHaveLength(2);
    expect(heard).toEqual(["2 kg ಸಕ್ಕರೆ"]);
    e.stop();
  });

  it("doesn't cut a session short, for that restarts with a tone", () => {
    const { e } = run(false);
    FakeRec.all[0].guess("2 kg ಸಕ್ಕರೆ");
    vi.advanceTimersByTime(1500);
    expect(FakeRec.all[0].aborted).toBe(false);
    e.stop();
  });

  it("a quiet phone listens all the time, as before", () => {
    const { e, rested } = run(true);
    silence();
    expect(FakeRec.all.length).toBeGreaterThan(1);
    expect(e.listening).toBe(true);
    expect(rested).not.toHaveBeenCalled();
    e.stop();
  });
});
