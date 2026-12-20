// Acting on interim words before the recogniser confirms them, and reconciling
// with the final words without adding anything twice.
import { describe, expect, it } from "vitest";
import { STARTER_CATALOG } from "./catalog";
import { actionKey, billKeys, canCommitEarly, reconcile, undoEarly } from "./earlyCommit";
import { parseUtterance, type Action } from "./parser";
import type { BillLine } from "./types";

const parse = (t: string) => parseUtterance(t, STARTER_CATALOG).actions;
const early = (t: string) => ({ text: t, keys: billKeys(parse(t)) });
const sugar = STARTER_CATALOG.find((p) => p.id === "sugar")!;

describe("what may be acted on early", () => {
  it.each([
    ["ಎರಡು kg ಸಕ್ಕರೆ", true],
    ["ಅಕ್ಕಿ ಅರ್ಧ kg", true], // ends in a unit: complete
    ["ಎರಡು kg ಸಕ್ಕರೆ ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು", true],
    ["ಬಿಲ್ ಶುರು ಎರಡು kg ಸಕ್ಕರೆ", true], // start + a sure add
    ["ಸಕ್ಕರೆ ಎರಡು", false], // ends in a number: "… kg" or "… nooru gram" may follow
    ["ಒಂದು ಸರ್ಫ್ ಎಕ್ಸೆಲ್", false], // a pack size must still be chosen
    ["ಮೊಟ್ಟಿ ಆರು kg", false], // near-miss name: yellow
    ["two kg tomoto", false], // unsure match
    ["ಸಕ್ಕರೆ ತೆಗಿ", false], // remove
    ["ಸಕ್ಕರೆ ಬೆಲೆ ನಲವತ್ತೈದು ಮಾಡಿ", false], // price change
    ["ಹಾಲು ಮೂರು ಮಾಡಿ", false], // quantity change
    ["ಬಿಲ್ ಮುಗಿಸಿ", false], // payment step
    ["ಬಿಲ್ ಕ್ಯಾನ್ಸಲ್", false], // clear
    ["ಎರಡು kg ಸಕ್ಕರೆ ಬಿಲ್ ಮುಗಿಸಿ", false], // an add with "end": wait for the final words
    ["ಸ್ವಲ್ಪ ಸಕ್ಕರೆ ಕೊಡಿ", true], // rules alone: sure (understand() makes it yellow, see below)
    ["ಈರುಳ್ಳಿ ಇದೆಯಾ", false], // talk
  ])("%s → %s", (text, ok) => {
    expect(canCommitEarly(text, parse(text))).toBe(ok);
  });

  it("an unsure (yellow) add is never early", () => {
    const actions = parse("ಎರಡು kg ಸಕ್ಕರೆ").map((a) => (a.type === "add" ? { ...a, item: { ...a.item, sure: false } } : a));
    expect(canCommitEarly("ಎರಡು kg ಸಕ್ಕರೆ", actions)).toBe(false);
  });
});

describe("reconciling with the final words", () => {
  it("same words: nothing more to do", () => {
    expect(reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), "ಎರಡು kg ಸಕ್ಕರೆ", parse("ಎರಡು kg ಸಕ್ಕರೆ"))).toEqual({ kind: "same" });
  });

  it("other spelling, same action: nothing more (no double add)", () => {
    expect(reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), "2 kg sakkare", parse("2 kg sakkare"))).toEqual({ kind: "same" });
    expect(reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), "ಎರಡು kg ಸಕ್ಕರೆ ಕೊಡಿ", parse("ಎರಡು kg ಸಕ್ಕರೆ ಕೊಡಿ"))).toEqual({ kind: "same" });
  });

  it("the final words go on: only the rest is added", () => {
    const final = "ಎರಡು kg ಸಕ್ಕರೆ ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು";
    const r = reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), final, parse(final));
    expect(r.kind).toBe("extend");
    expect(r.kind === "extend" && r.rest.map(actionKey)).toEqual([actionKey(parse("ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು")[0])]);
  });

  it("the final words go on with a command: it is done once", () => {
    const final = "ಎರಡು kg ಸಕ್ಕರೆ ಬಿಲ್ ಮುಗಿಸಿ";
    const r = reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), final, parse(final));
    expect(r.kind === "extend" && r.rest.map((a) => a.type)).toEqual(["end"]);
  });

  it("a 'start' in the final words is not counted twice", () => {
    const final = "ಬಿಲ್ ಶುರು ಎರಡು kg ಸಕ್ಕರೆ";
    expect(reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), final, parse(final))).toEqual({ kind: "same" });
  });

  it("a different amount: the early line is replaced", () => {
    const final = "ಮೂರು kg ಸಕ್ಕರೆ";
    expect(reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), final, parse(final))).toEqual({ kind: "replace" });
  });

  it("a different item: replaced", () => {
    expect(reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), "ಎರಡು kg ಅಕ್ಕಿ", parse("ಎರಡು kg ಅಕ್ಕಿ"))).toEqual({ kind: "replace" });
  });

  it("it turned out to be talk: replaced by nothing", () => {
    expect(reconcile(early("ಎರಡು kg ಸಕ್ಕರೆ"), "ಎರಡು kg ಸಕ್ಕರೆ ಬೆಲೆ ಜಾಸ್ತಿ", [])).toEqual({ kind: "replace" });
  });

  it("action keys tell amounts, packs and money apart", () => {
    const k = (t: string) => billKeys(parse(t));
    expect(k("ಎರಡು kg ಸಕ್ಕರೆ")).toEqual(["add sugar - 2"]);
    expect(k("ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ")).toEqual(["add coriander - 0.125 rs"]);
    expect(k("ಒಂದು ಲೀಟರ್ ಹಾಲು")).toEqual(["add milk milk-1 1"]);
    expect(actionKey({ type: "setPrice", product: sugar, price: 45 } as Action)).toBe("setPrice sugar - 45");
  });
});

describe("taking an early commit back", () => {
  const line = (id: string, productId: string, qty: number): BillLine => ({ id, productId, qty, rate: 1, amount: qty, heard: "", check: false });

  it("removes the line it added", () => {
    const before = [line("a", "rice", 1)];
    const after = [...before, line("b", "sugar", 2)];
    expect(undoEarly(before, after, after)).toEqual([{ remove: "b" }]);
  });

  it("puts a grown pack line back to its old count", () => {
    const before = [line("m", "milk", 1)];
    const after = [line("m", "milk", 2)];
    expect(undoEarly(before, after, after)).toEqual([{ id: "m", qty: 1 }]);
  });

  it("leaves alone a line the shopkeeper changed or deleted meanwhile", () => {
    const before = [line("a", "rice", 1)];
    const after = [...before, line("b", "sugar", 2), line("c", "salt", 1)];
    const now = [before[0], line("b", "sugar", 5)]; // b edited, c deleted
    expect(undoEarly(before, after, now)).toEqual([]);
  });

  it("nothing to undo when nothing changed", () => {
    const lines = [line("a", "rice", 1)];
    expect(undoEarly(lines, lines, lines)).toEqual([]);
  });
});
