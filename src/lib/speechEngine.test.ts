import { describe, expect, it } from "vitest";
import { chooseEngine, shouldSwitchToServer } from "./voice";

const base = { native: false, webSpeech: true, brave: false, server: true };

describe("which recogniser hears the shopkeeper", () => {
  it("the Android app always uses Android's own recogniser", () => {
    expect(chooseEngine({ ...base, native: true })).toBe("native");
    expect(chooseEngine({ ...base, native: true, webSpeech: false, brave: true, webFailed: true })).toBe("native");
  });

  it("Chrome / Edge / Safari use the browser's recogniser while it works", () => {
    expect(chooseEngine(base)).toBe("browser");
    expect(chooseEngine({ ...base, server: false })).toBe("browser");
  });

  it("Brave goes straight to Opeska's server (Brave blocks the browser's service)", () => {
    expect(chooseEngine({ ...base, brave: true })).toBe("server");
  });

  it("Firefox and Chrome on iPhone (no browser recogniser) use the server", () => {
    expect(chooseEngine({ ...base, webSpeech: false })).toBe("server");
  });

  it("after the browser's service failed, the server takes over", () => {
    expect(chooseEngine({ ...base, webFailed: true })).toBe("server");
  });

  it("without a server address, behaves as before", () => {
    const off = { ...base, server: false };
    expect(chooseEngine({ ...off, brave: true })).toBe("browser"); // tries, then explains Brave
    expect(chooseEngine({ ...off, webSpeech: false })).toBe("none"); // "open in Chrome" message
  });
});

describe("when to switch to the server", () => {
  it("only after two failures in a row, while online, with a server", () => {
    expect(shouldSwitchToServer(1, true, true)).toBe(false);
    expect(shouldSwitchToServer(2, true, true)).toBe(true);
    expect(shouldSwitchToServer(3, true, true)).toBe(true);
    expect(shouldSwitchToServer(2, false, true)).toBe(false); // offline: the server can't help either
    expect(shouldSwitchToServer(2, true, false)).toBe(false);
  });
});
