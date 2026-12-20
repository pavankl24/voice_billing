// Half-heard item names, "ondu" as "a", and numbers in chat.
import { describe, expect, it } from "vitest";
import { decode } from "../ml/decode";
import { tokenize, type Tag } from "../ml/features";
import { confirmedNearMisses } from "../ml/learning";
import type { Tagged } from "../ml/nlu";
import { STARTER_CATALOG } from "./catalog";
import { keyWords, looseKey } from "./kannada";
import { readNumber } from "./numbers";
import { forgetAliases, parseUtterance } from "./parser";
import type { BillLine, Product } from "./types";

const adds = (text: string, catalog: Product[] = STARTER_CATALOG) =>
  parseUtterance(text, catalog).actions.map((a) =>
    a.type === "add" ? `${a.item.product.id} ${a.item.qty}${a.item.sure ? "" : " ?"}${a.item.fuzzy ? " fuzzy" : ""}` : a.type,
  );

describe("near-miss item names", () => {
  it("loose key: ಮೊಟ್ಟಿ and ಮೊಟ್ಟೆ sound the same", () => {
    expect(looseKey(keyWords("ಮೊಟ್ಟಿ")[0])).toBe(looseKey(keyWords("ಮೊಟ್ಟೆ")[0]));
  });

  it.each([
    ["ಮೊಟ್ಟಿ ಆರು", ["egg 6 ? fuzzy"]],
    ["ಆರು ಮೊಟ್ಟಿ", ["egg 6 ? fuzzy"]],
    ["motti aaru", ["egg 6 ? fuzzy"]],
    ["ಎರಡು kg ಸಕ್ಕರೆ ಮೊಟ್ಟಿ ಆರು", ["sugar 2", "egg 6 ? fuzzy"]],
  ])("%s → a yellow guess", (text, want) => {
    expect(adds(text)).toEqual(want);
  });

  it.each([
    "ಮೊಟ್ಟಿ ಎಲ್ಲಿದೆ", // no amount: talk
    "ಐದು ನಿಮಿಷ ಬನ್ನಿ",
    "ಎರಡು ದಿನ ಆಯ್ತು",
    "ಅಣ್ಣ 150",
    "ಮೂರು ಮಕ್ಕಳು",
    "ಎರಡು ಬಾರಿ ಹೇಳಿದೆ",
  ])("chat is not turned into items: %s", (text) => {
    expect(adds(text).filter((a) => a !== "start")).toEqual([]);
  });

  it("two items equally close: no guess", () => {
    const moth: Product = { id: "moth", name: "Moth", kn: "ಮೋಟು", aliases: ["ಮೋಟು", "motu"], type: "loose", unit: "kg", price: 90 };
    const egg2: Product = { ...STARTER_CATALOG.find((p) => p.id === "egg")!, id: "egg2" }; // same names twice
    expect(adds("ಮೊಟ್ಟಿ ಆರು", [...STARTER_CATALOG, egg2])).toEqual([]);
    // a name that differs in the last vowel is told apart (egg "muti" vs "mut")
    expect(adds("ಮೊಟ್ಟಿ ಆರು", [...STARTER_CATALOG, moth])).toEqual(["egg 6 ? fuzzy"]);
  });

  it("the model's item word, misheard, is guessed too (yellow)", () => {
    const t: Tagged = { tokens: tokenize("ಮೊಟ್ಟಿ ಆರು"), tags: ["IB", "QP"] as Tag[], probs: [0.99, 0.99], talk: 0.01, logits: [], talkLogit: 0 };
    const d = decode(t, STARTER_CATALOG);
    expect(d.unknownItems).toEqual([]);
    expect(d.actions.map((a) => (a.type === "add" ? `${a.item.product.id} ${a.item.qty} ${a.item.sure}` : a.type))).toEqual(["egg 6 false"]);
  });

  it("once confirmed, the heard word is the shop's name for it: sure next time", () => {
    const line: BillLine = { id: "l1", productId: "egg", qty: 6, rate: 7, amount: 42, heard: "moti", check: false };
    expect(confirmedNearMisses([line], STARTER_CATALOG)).toEqual([{ productId: "egg", heard: "moti" }]);
    expect(confirmedNearMisses([{ ...line, check: true }], STARTER_CATALOG)).toEqual([]); // still yellow: not confirmed
    expect(confirmedNearMisses([{ ...line, heard: "mote" }], STARTER_CATALOG)).toEqual([]); // already its name
    // what billing.learnAlias then does:
    const egg = STARTER_CATALOG.find((p) => p.id === "egg")!;
    const learnt = { ...egg, aliases: [...egg.aliases, "moti"] };
    forgetAliases(learnt);
    const catalog = STARTER_CATALOG.map((p) => (p.id === "egg" ? learnt : p));
    expect(adds("ಮೊಟ್ಟಿ ಆರು", catalog)).toEqual(["egg 6"]);
  });
});

describe('"ondu ardha" is a half', () => {
  const n = (t: string) => readNumber(keyWords(t), 0);
  it.each([
    ["ಒಂದು ಅರ್ಧ", 0.5, 2],
    ["ondu ardha", 0.5, 2],
    ["ek aadha", 0.5, 2],
    ["ಒಂದೂವರೆ", 1.5, 1],
    ["ondu vare", 1.5, 2],
    ["ondu kaalu", 1.25, 2],
    ["eradu ardha", 2.5, 2],
  ])("%s = %s", (text, value, len) => {
    expect(n(text)).toEqual({ value, len });
  });

  it("in a sentence", () => {
    expect(adds("ಒಂದು ಅರ್ಧ kg ಗೋಧಿ ಹಿಟ್ಟು")).toEqual(["atta 0.5"]);
    expect(adds("ಗೋಧಿ ಹಿಟ್ಟು ಒಂದು ಅರ್ಧ kg")).toEqual(["atta 0.5"]);
    expect(adds("ಒಂದೂವರೆ kg ಗೋಧಿ ಹಿಟ್ಟು")).toEqual(["atta 1.5"]);
  });
});

describe("a bare number in chat changes nothing", () => {
  const tagged = (spec: string): Tagged => {
    const parts = spec.split(" ").map((p) => p.split("/"));
    const tokens = parts.flatMap(([w]) => tokenize(w));
    const tags = parts.flatMap(([w, t]) => tokenize(w).map(() => (t ?? "O") as Tag));
    return { tokens, tags, probs: tags.map(() => 0.99), talk: 0.1, logits: [], talkLogit: 0 };
  };
  const types = (spec: string) => decode(tagged(spec), STARTER_CATALOG).actions.map((a) => a.type);

  it.each([
    ["ಅಣ್ಣ 150/QP", []],
    ["sir ಎರಡು/QP", []],
    ["ಬೇಡ ಅರ್ಧ/QP kg/QP ಸಾಕು", ["setLastQty"]], // a correction word and a unit
    ["ಅರ್ಧ/QP kg/QP", ["setLastQty"]], // a unit
    ["ಬೇಡ ಎರಡು/QP ಸಾಕು", ["setLastQty"]], // "no, two is enough"
    ["ಅಣ್ಣ ಎರಡು/QP ಕೊಡಿ", ["setLastQty"]], // "give two"
    ["ಮೂರು/QP ಮಾಡಿ", ["setLastQty"]],
    ["ಇದೆ ಸರ್ 1/QP kg/QP ಕೊಡ್ಲಾ", []], // the shopkeeper asking "shall I give 1 kg?"
    ["ಅರ್ಧ/QP kg/QP ಸಾಕಾ", []],
  ])("%s → %j", (spec, want) => {
    expect(types(spec)).toEqual(want);
  });
});
