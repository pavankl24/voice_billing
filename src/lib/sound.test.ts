// Opeska speaks ("ಒಟ್ಟು 450 ರೂಪಾಯಿ") while its microphone is on: it must never hear itself.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const log: string[] = [];
const said: { kn: string; en: string; end: (lang?: string) => void }[] = [];
vi.mock("./nativeSpeech", () => ({
  isNativeApp: true,
  nativeHush: () => log.push("hush"),
  nativeSay: (kn: string, en: string) => new Promise((r) => said.push({ kn, en, end: (lang = "kn") => r(lang) })),
}));

const load = async () => {
  vi.resetModules();
  const m = await import("./sound");
  m.setSpeakHooks({ pause: () => log.push("pause"), resume: () => log.push("resume"), notice: (t) => log.push(`notice ${t.slice(0, 20)}`) });
  return m;
};
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  said.length = log.length = 0;
});
afterEach(() => void vi.useRealTimers());

describe("speaking in the Android app", () => {
  it("doesn't listen until it has finished", async () => {
    const { speak } = await load();
    speak("ಒಟ್ಟು 450 ರೂಪಾಯಿ", "Total 450 rupees");
    await settle();
    expect(log).toEqual(["pause"]);
    expect(said[0].kn).toBe("ಒಟ್ಟು 450 ರೂಪಾಯಿ");
    said[0].end();
    await settle();
    expect(log).toEqual(["pause", "resume"]);
  });

  it("a newer phrase takes over: listening waits for the last one", async () => {
    const { speak } = await load();
    speak("ಒಂದು", "one");
    speak("ಎರಡು", "two");
    said[0].end();
    await settle();
    expect(log).not.toContain("resume");
    said[1].end();
    await settle();
    expect(log.filter((x) => x === "resume")).toHaveLength(1);
  });

  it("a voice that never answers gives the microphone back anyway", async () => {
    const { speak } = await load();
    speak("ಒಟ್ಟು", "Total");
    await vi.advanceTimersByTimeAsync(9000);
    expect(log).toEqual(["pause"]); // a slow phone's first words: still waiting
    await vi.advanceTimersByTimeAsync(10000);
    expect(log).toEqual(["pause", "hush", "resume"]);
  });

  it("says once that the phone has no Kannada voice", async () => {
    const { speak } = await load();
    for (let i = 0; i < 2; i++) {
      speak("ಒಟ್ಟು", "Total");
      said[i].end("en");
      await settle();
    }
    expect(log.filter((x) => x.startsWith("notice"))).toEqual(["notice No Kannada voice on "]);
  });
});
