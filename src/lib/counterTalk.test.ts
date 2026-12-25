// Joined words, taking off without naming the item, asking the total, and side talk (rules and controller).
import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MASTER_CATALOG } from "../data/masterCatalog";

vi.stubGlobal("window", globalThis);
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const spoken: string[] = [];
vi.mock("./sound", () => ({ beep: () => {}, setSpeakHooks: () => {}, speak: (kn: string) => void spoken.push(kn) }));
const { STARTER_CATALOG } = await import("./catalog");
const { keyWords } = await import("./kannada");
const { NluModel, setModel } = await import("../ml/nlu");
const { splitJoined } = await import("./joined");
const { asSaid, parseUtterance } = await import("./parser");
const { SHOP_TYPES, loadPack } = await import("../data/packs");
const { applyActions } = await import("./billing");
const { loadPool } = await import("./shopSetup");
const { getState, setState } = await import("./store");
const { handleSpeech, onVoicePayment, setVoiceContext } = await import("./voiceController");

const none = () => false;
const split = (w: string) => splitJoined(keyWords(w).join(""), none);
const say = (...phrases: string[]) => phrases.forEach((p) => handleSpeech([p]));
const bill = () => getState().session.lines.map((l) => `${l.productId} ${l.qty}`);

describe("words said as one", () => {
  it.each([["ಒಂದೊಳ್ಳೆ", 2], ["ಎರಡ್ಕೆಜಿ", 2], ["ಹತ್ಕೆಜಿ", 2], ["ಅರ್ಧಕೆಜಿ", 2], ["ಒಂದ್ಲೀಟರ್", 2], ["ಮೂರ್ಪ್ಯಾಕೆಟ್", 2], ["ಒಂದೆರಡು", 1], ["ಒಂದರ್ಧ", 1]] as [string, number][])("%s", (w, parts) => {
    expect(split(w)).toHaveLength(parts);
  });
  it("other words stay whole", () => {
    for (const w of ["ಸಕ್ಕರೆ", "ಹತ್ತು", "ಇಪ್ಪತ್ತೈದು", "ಒಂದೂವರೆ", "ಎರಡೂ", "ಆರೋಗ್ಯ", "ಐದನೇ", "ಹತ್ತಿರ", "ಮೂರನೇ"]) expect(split(w), w).toBeNull();
  });
  it("never takes an item name of any trade apart", async () => {
    const all = [...MASTER_CATALOG, ...(await Promise.all(SHOP_TYPES.map((t) => loadPack(t.id)))).flat()];
    const names = all.flatMap((c) => [c.kn, c.en, c.knLatin, ...c.aliases]).filter(Boolean).flatMap((n) => keyWords(n));
    expect([...new Set(names)].filter((k) => splitJoined(k, none))).toEqual([]);
  });
});

describe("at the counter", () => {
  beforeEach(() => {
    spoken.length = 0;
    setState((s) => ({ ...s, products: STARTER_CATALOG, session: { status: "active", lines: [], parked: [], heard: [] } }));
    setVoiceContext("bill");
    say("ಸಕ್ಕರೆ 1 kg", "ಅಕ್ಕಿ 5 kg");
  });

  it("so much off the last item, then the item, then everything", () => {
    say("ಎರಡು ಕೆಜಿ ತೆಗಿ");
    expect(bill()).toEqual(["sugar 1", "rice 3"]);
    say("ಮೂರು ಕೆಜಿ ತೆಗಿ");
    expect(bill()).toEqual(["sugar 1"]);
    say("ಅಕ್ಕಿ 5 kg", "ಅದೆಲ್ಲ ತೆಗೆದುಹಾಕು");
    expect(bill()).toEqual([]);
  });

  it("two items off at once: the message names both", () => {
    say("ಎರಡೂ ತೆಗಿ");
    expect(bill()).toEqual([]);
    expect(applyActions([{ type: "remove", product: STARTER_CATALOG[0] }]).feedback).toEqual([]); // nothing left to remove
    setState((s) => ({ ...s, session: { ...s.session, status: "active" } }));
    say("ಸಕ್ಕರೆ 1 kg", "ಅಕ್ಕಿ 5 kg");
    const both = ["sugar", "rice"].map((id) => ({ type: "remove" as const, product: STARTER_CATALOG.find((p) => p.id === id)! }));
    expect(applyActions(both).feedback.map((f) => f.text)).toEqual(["Removed ಸಕ್ಕರೆ, ಅಕ್ಕಿ"]);
  });

  it("a discount or a paper bill is not an item to take off", () => {
    say("ಹತ್ತು ರೂಪಾಯಿ ತೆಗಿ", "ಬಿಲ್ ಬೇಡ", "ಬೇಡ", "ಎರಡು ಲೀಟರ್ ತೆಗಿ");
    expect(bill()).toEqual(["sugar 1", "rice 5"]);
  });

  it("the total is said and the bill stays open; more can be added", () => {
    say("ಟೋಟಲ್ ಅಮೌಂಟ್");
    expect(spoken).toHaveLength(1);
    expect(getState().session.status).toBe("active");
    say("ಬೆಲ್ಲ 1 kg");
    expect(bill()).toHaveLength(3);
  });

  it("“cash” right after the total closes the bill with that payment", () => {
    say("ಟೋಟಲ್ ಎಷ್ಟು", "ಕ್ಯಾಶ್");
    expect(getState().session.status).toBe("review");
    const got: string[] = [];
    onVoicePayment((p) => got.push(p.method))(); // the payment page opens
    expect(got).toEqual(["cash"]);
    say("ಟೋಟಲ್ ಅಮೌಂಟ್"); // and says it again when asked there
    expect(spoken).toHaveLength(2);
  });

  it("“cash” in the middle of a bill changes nothing", () => {
    say("ಕ್ಯಾಶ್ ಇಲ್ಲ");
    expect(getState().session.status).toBe("active");
  });
});

describe("a breath in the middle of an order (spoken phrases)", () => {
  beforeAll(() => {
    const b = readFileSync("public/models/nlu.bin"); // with the trained model, as on the phone
    setModel(NluModel.fromBuffers(JSON.parse(readFileSync("public/models/nlu.json", "utf8")), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
    return () => setModel(null);
  });
  let session = 100;
  const hear = (...phrases: string[]) => phrases.forEach((p) => handleSpeech([p], ++session));
  beforeEach(() => {
    vi.useFakeTimers();
    setState((s) => ({ ...s, products: STARTER_CATALOG, session: { status: "active", lines: [], parked: [], heard: [] } }));
    setVoiceContext("bill");
    return () => void vi.useRealTimers();
  });
  it.each([
    [["ಹತ್ತು ಕೆಜಿ", "ಸಕ್ಕರೆ"], ["sugar 10"]],
    [["ಸಕ್ಕರೆ 1 kg", "ಎರಡು ಕೆಜಿ", "ಅಕ್ಕಿ"], ["sugar 1", "rice 2"]], // the sugar stays 1 kg
    [["ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಎರಡು ಕೆಜಿ", "ಅಕ್ಕಿ ಅರ್ಧ ಕೆಜಿ ಬೆಲ್ಲ"], ["sugar 1", "rice 2", "jaggery 0.5"]],
    [["ಸಕ್ಕರೆ", "ಎರಡು ಕೆಜಿ"], ["sugar 2"]], // item first
    [["ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ", "ಸಕ್ಕರೆ ಒಂದು ಕೆಜಿ"], ["rice 2", "sugar 1"]],
    [["ಸಕ್ಕರೆ 1 kg", "ಎರಡು ಕೆಜಿ", "ಅರ್ಧ ಕೆಜಿ ಬೆಲ್ಲ"], ["sugar 2", "jaggery 0.5"]], // a correction, then a full order
  ] as [string[], string[]][])("%j", (phrases, want) => {
    hear(...phrases);
    expect(bill()).toEqual(want);
  });
  it("not after a long wait", () => {
    hear("ಹತ್ತು ಕೆಜಿ");
    vi.advanceTimersByTime(20000);
    hear("ಸಕ್ಕರೆ");
    expect(bill()).toEqual(["sugar 1"]);
  });
});

describe("with the trained model, as on the phone", () => {
  beforeAll(() => {
    const b = readFileSync("public/models/nlu.bin");
    setModel(NluModel.fromBuffers(JSON.parse(readFileSync("public/models/nlu.json", "utf8")), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
    return () => setModel(null);
  });
  beforeEach(() => {
    spoken.length = 0;
    setState((s) => ({ ...s, products: STARTER_CATALOG, session: { status: "active", lines: [], parked: [], heard: [] } }));
    setVoiceContext("bill");
    say("ಸಕ್ಕರೆ 1 kg", "ಅಕ್ಕಿ 5 kg");
  });
  it.each([
    "ಎಷ್ಟು total cash", "ಎಷ್ಟು ಟೋಟಲ್", "ಟೋಟಲ್ ಅಮೌಂಟ್ ಎಷ್ಟಾಯ್ತು", "ಟೋಟಲ್ ಕ್ಯಾಶ್ ಎಷ್ಟು", "total cash eshtu", "ಒಟ್ಟು ಎಷ್ಟು ಕೊಡಬೇಕು", "ಬಿಲ್ ಅಮೌಂಟ್ ಎಷ್ಟು", "ಎಲ್ಲಾ ಸೇರಿ ಎಷ್ಟಾಯ್ತು",
    "how much is it", "what is the total", "ಎಷ್ಟು ದುಡ್ಡು", "ಎಷ್ಟು ಆಯ್ತು ಒಟ್ಟು", "ಅಣ್ಣ ಎಷ್ಟಾಗಿದೆ ಟೋಟಲ್", "ಟೋಟಲ್ ಎಷ್ಟು ಆಗುತ್ತೆ",
  ])("asks the total: %s", (q) => {
    say(q);
    expect(spoken).toHaveLength(1);
    expect(getState().session.status).toBe("active");
    expect(bill()).toEqual(["sugar 1", "rice 5"]);
  });
  it.each(["ಶರ್ಟ್ ಎಷ್ಟಾಯ್ತು ನಿಂಗೆ", "ಇವತ್ತು ಒಟ್ಟು ಎಷ್ಟು ವ್ಯಾಪಾರ ಆಯ್ತು", "ಸಕ್ಕರೆ ಬೆಲೆ ಎಷ್ಟು"])("doesn't ask this bill's total: %s", (q) => {
    say(q);
    expect(spoken).toHaveLength(0);
  });
  it("an item of the ready list that was never ticked is billed and asks its price", async () => {
    await loadPool(["grocery"]); // as when the Bill screen opens
    setVoiceContext("bill");
    await Promise.resolve();
    await Promise.resolve();
    say("ಅರ್ಧ ಕೆಜಿ ರಾಜ್ಮಾ", "ಎರಡು ಕೆಜಿ ಗೋಧಿ ಒಂದು ಕೆಜಿ ಸಬ್ಬಕ್ಕಿ ಮೂರು ಕೆಜಿ ಬೆಲ್ಲ");
    const names = getState().session.lines.map((l) => `${getState().products.find((p) => p.id === l.productId)!.name} ${l.qty}`);
    expect(names).toEqual(expect.arrayContaining(["Rajma 0.5", "Wheat 2", "Sabudana 1", "Jaggery 3"]));
    expect(getState().session.lines).toHaveLength(6);
    say("ಅರ್ಧ ಕೆಜಿ ಝೋರ್ಬೋ"); // no such thing in any list: said, never guessed
    expect(getState().session.lines).toHaveLength(6);
  });
});

it("never shows the app's own spelling of a word", () => {
  expect(asSaid(["erd", "keji", "2"], "ಎರಡು ಕೆಜಿ")).toBe("ಕೆಜಿ 2");
  const r = parseUtterance("ಒಂದು ಲೀಟರ್ ಝೋರ್ಬೋ ಅರ್ಧ ಕೆಜಿ ಸಕ್ಕರೆ", STARTER_CATALOG);
  expect(r.missed?.join(" ") ?? "").not.toMatch(/[a-z]/);
});
