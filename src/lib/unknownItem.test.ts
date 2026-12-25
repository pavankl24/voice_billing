// An item the shop doesn't have must never give its amount to the item next to it,
// and the shopkeeper must be told about it.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { loadPack } = await import("../data/packs");
const { packItemToProduct } = await import("./shopSetup");
const { NluModel, setModel } = await import("../ml/nlu");
const { understand } = await import("../ml/understand");

const shop = (await loadPack("grocery")).map((c) => packItemToProduct(c)).filter((p) => !/oil/i.test(p.name));
const bill = (text: string) => {
  const u = understand(text, shop);
  return { adds: u.actions.flatMap((a) => (a.type === "add" ? [`${a.item.product.name} ${a.item.qty}`] : [])), missed: u.missed ?? [] };
};

function cases() {
  it.each<[string, string[], string[]]>([
    ["ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ ಅರ್ಧ ಕೆಜಿ ತೊಗರಿ ಬೇಳೆ", ["Toor Dal 0.5"], ["ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ"]],
    ["ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ, ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ, ಅರ್ಧ ಕೆಜಿ ತೊಗರಿ ಬೇಳೆ", ["Sugar 2", "Toor Dal 0.5"], ["ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ"]],
    ["ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ ಕೊಡಿ", ["Sugar 2"], ["ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ"]],
    ["ಸಕ್ಕರೆ ಎರಡು ಕೆಜಿ ಎಣ್ಣೆ ಒಂದು ಲೀಟರ್", ["Sugar 2"], ["ಎಣ್ಣೆ ಒಂದು ಲೀಟರ್"]],
    ["three litre zorbo oil two kg sugar", ["Sugar 2"], ["three litre zorbo oil"]],
  ])("%s", (text, adds, missed) => {
    const got = bill(text);
    expect(got.adds).toEqual(adds);
    expect(got.missed).toEqual(missed);
  });

  it("a hotel dish that isn't on the menu, said without a unit", () => {
    expect(bill("ಎರಡು ಪರೋಟ ಮೂರು ಪ್ಯಾಕೆಟ್ ಹಾಲು").missed).toEqual(["ಎರಡು ಪರೋಟ"]);
    expect(bill("ಎರಡು ಪರೋಟ ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ ಮೂರು ಕೆಜಿ ಸಕ್ಕರೆ")).toEqual({ adds: ["Sugar 3"], missed: ["ಎರಡು ಪರೋಟ", "ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ"] });
  });

  it("a describing word is not an unknown item", () => {
    expect(bill("ಎರಡು ದೊಡ್ಡ ಪ್ಯಾಕೆಟ್ ಉಪ್ಪು").adds[0]).toMatch(/ 2$/);
    expect(bill("ಮೂರು ಕೆಜಿ ಚೆನ್ನಾಗಿರೋ ಸಕ್ಕರೆ")).toEqual({ adds: ["Sugar 3"], missed: [] });
  });

  it.each<[string, string[]]>([
    ["ಮೂರು ಕೆಜಿ ಒಳ್ಳೆ ಸಕ್ಕರೆ", ["add Sugar 3"]],
    ["ಒಳ್ಳೆ ಸಕ್ಕರೆ ಎರಡು ಕೆಜಿ ಕೊಡಿ", ["add Sugar 2"]],
    ["ಒಳ್ಳೆ ಸಕ್ಕರೆ ಕೊಡಿ", ["add Sugar 1"]],
    ["ಒಳ್ಳೆಯ ತೊಗರಿ ಬೇಳೆ ಅರ್ಧ ಕೆಜಿ", ["add Toor Dal 0.5"]],
    ["olle sakkare eradu kg kodi", ["add Sugar 2"]],
    ["ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಒಳ್ಳೆ ತೊಗರಿ ಬೇಳೆ", ["add Sugar 2", "add Toor Dal 0.5"]],
    ["ಸಕ್ಕರೆ ಒಲ್ಲೆ", ["remove Sugar"]],
    ["sakkare olle", ["remove Sugar"]],
    ["ಸಕ್ಕರೆ ಒಲ್ಲೆ ಅಣ್ಣ", ["remove Sugar"]],
  ])("good / don't want: %s", (text, want) => {
    const got = understand(text, shop).actions.flatMap((a) => (a.type === "add" ? [`add ${a.item.product.name} ${a.item.qty}`] : a.type === "remove" ? [`remove ${a.product.name}`] : []));
    expect(got).toEqual(want);
  });

  it("talk after an order is not reported as an item", () => {
    expect(bill("ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ ಕೊಡಿ ಹತ್ತು ನಿಮಿಷ ಬರ್ತೀನಿ").missed).toEqual([]);
  });
}

describe("unknown item next to a known one: rules", cases);
describe("unknown item next to a known one: with the trained model", () => {
  beforeAll(() => {
    const bin = readFileSync("public/models/nlu.bin");
    const buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer;
    setModel(NluModel.fromBuffers(JSON.parse(readFileSync("public/models/nlu.json", "utf8")), buf));
  });
  afterAll(() => setModel(null));
  cases();
});

it("knows sunflower oil written in Kannada", async () => {
  const all = (await loadPack("grocery")).map((c) => packItemToProduct(c));
  const adds = understand("ಒಂದು ಲೀಟರ್ ಸನ್ ಫ್ಲವರ್ ಎಣ್ಣೆ ಅರ್ಧ ಕೆಜಿ ತೊಗರಿ ಬೇಳೆ", all).actions.flatMap((a) => (a.type === "add" ? [`${a.item.product.name} ${a.item.qty}`] : []));
  expect(adds).toEqual(["Sunflower Oil 1", "Toor Dal 0.5"]);
});
