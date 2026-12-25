// Speaking on the Items page: items go on the bill; only a clear price sentence changes a price.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STARTER_CATALOG } from "./catalog";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.stubGlobal("window", globalThis);
const { getState, setState } = await import("./store");
const { handleSpeech, onItemsCommand, setVoiceContext } = await import("./voiceController");

let commands: string[] = [];
onItemsCommand((c) => void commands.push(c.type));
const bill = () => getState().session.lines.map((l) => `${l.productId} ${l.qty}`);

beforeEach(() => {
  commands = [];
  setState((s) => ({
    ...s, products: structuredClone(STARTER_CATALOG), settings: { ...s.settings, beep: false },
    session: { ...s.session, status: "idle", lines: [] },
  }));
  setVoiceContext("items");
});

describe("voice on the Items page", () => {
  it("bills an item said with an amount, opening the bill", () => {
    handleSpeech(["ಸಕ್ಕರೆ ಎರಡು ಕೆಜಿ"], 1);
    expect(bill()).toEqual(["sugar 2"]);
    expect(getState().session.status).toBe("active");
  });
  it("bills an item said alone, and shows it in the list", () => {
    handleSpeech(["ಸಕ್ಕರೆ"], 1);
    expect(bill()).toEqual(["sugar 1"]);
    expect(commands).toEqual(["ask"]);
  });
  it("bills the dal, whose name sounds like the word for price", () => {
    handleSpeech(["togari bele eradu kg"], 1);
    expect(bill()).toEqual(["toor-dal 2"]);
  });
  it("puts an amount and an item split by a breath together", () => {
    handleSpeech(["ಹತ್ತು ಕೆಜಿ"], 1);
    handleSpeech(["ಸಕ್ಕರೆ"], 2);
    expect(bill()).toEqual(["sugar 10"]);
  });
  it("a bare number is an amount, never a new price", () => {
    handleSpeech(["ಸಕ್ಕರೆ ಎರಡು"], 1);
    expect(commands).not.toContain("setPrice");
    expect(bill()).toHaveLength(1);
  });
  it.each(["sakkare bele nalavattaidu", "sakkare kg ge nalavattaidu"])("changes a price only when it is clearly one: %s", (t) => {
    handleSpeech([t], 1);
    expect(commands).toEqual(["setPrice"]);
    expect(bill()).toEqual([]);
  });
  it("a price question bills nothing", () => {
    handleSpeech(["ಸಕ್ಕರೆ ಎಷ್ಟು"], 1);
    expect(commands).toEqual(["ask"]);
    expect(bill()).toEqual([]);
  });
  it("people talking bills nothing", () => {
    handleSpeech(["ನಾಳೆ ಬನ್ನಿ"], 1);
    expect(bill()).toEqual([]);
  });
});
