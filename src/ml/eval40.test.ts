// The 40-sentence check: everyday counter sentences (the recording script in
// voice-tests/SCRIPT.md plus the three that used to go wrong) through the same
// understand() the app uses, with the trained model loaded. Each sentence is its
// own test so a failure names the sentence; the last test prints the score.
import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { STARTER_CATALOG } from "../lib/catalog";
import { NluModel, setModel, type Manifest } from "./nlu";
import { understand } from "./understand";

const hasModel = existsSync("public/models/nlu.json") && existsSync("public/models/nlu.bin");

export const EVAL_40: [string, string[]][] = [
  // quantity first
  ["1 kg ಸಕ್ಕರೆ ಕೊಡಿ", ["add sugar 1"]],
  ["ಅರ್ಧ kg ಬೆಲ್ಲ", ["add jaggery 0.5"]],
  ["ಮುಕ್ಕಾಲ್ kg ಕಡಲೆ ಬೀಜ", ["add groundnut 0.75"]],
  ["ಕಾಲ್ kg ಏಲಕ್ಕಿ", ["add cardamom 0.25"]],
  ["ಎರಡು kg ಅಕ್ಕಿ", ["add rice 2"]],
  ["ಒಂದೂವರೆ kg ತೊಗರಿ ಬೇಳೆ", ["add toor-dal 1.5"]],
  ["ಐನೂರು ಗ್ರಾಂ ಉದ್ದಿನ ಬೇಳೆ", ["add urad-dal 0.5"]],
  ["ಒಂದು ಲೀಟರ್ ಕಡಲೆಕಾಯಿ ಎಣ್ಣೆ", ["add gn-oil 1"]],
  // item first
  ["ಅಕ್ಕಿ ಅರ್ಧ kg", ["add rice 0.5"]],
  ["ಸಕ್ಕರೆ ಎರಡು kg", ["add sugar 2"]],
  ["ಈರುಳ್ಳಿ ಒಂದು kg", ["add onion 1"]],
  // packets, sizes, money
  ["ಎರಡು ಪ್ಯಾಕೆಟ್ ಹಾಲು", ["add milk 2"]],
  ["ಮೂರು ಮ್ಯಾಗಿ", ["add maggi 3"]],
  ["ಐನೂರು ಗ್ರಾಂ ಕೊತಾಸ್ ಕಾಫಿ", ["add cothas 1"]],
  ["ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ", ["add coriander 0.125"]],
  ["ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಹಸಿ ಮೆಣಸಿನಕಾಯಿ", ["add chilli 0.333"]],
  ["ಎರಡು ಉಪ್ಪು", ["add salt 2"]],
  ["ಒಂದು ಪ್ಯಾಕೆಟ್ ಪಾರ್ಲೆ ಜಿ", ["add parleg 1"]],
  // several items in one breath
  ["ಎರಡು kg ಸಕ್ಕರೆ ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು", ["add sugar 2", "add milk 1"]],
  ["ಒಂದು kg ಟೊಮೆಟೊ ಮತ್ತೆ ಅರ್ಧ kg ಈರುಳ್ಳಿ", ["add tomato 1", "add onion 0.5"]],
  ["ek kilo chawal aadha kilo cheeni", ["add rice 1", "add sugar 0.5"]],
  // fast and local
  ["ಒಂದ್ kg ಸಕ್ರೆ ಕೊಡಿ", ["add sugar 1"]],
  ["ಎರಡ್ kg ಅಕ್ಕಿ ಹಾಕಿ", ["add rice 2"]],
  ["ಅರ್ಧ ಕೇಜಿ ಬೆಲ್ಲ ಕೊಡ್ರಿ", ["add jaggery 0.5"]],
  ["ಕಾಲ್ ಕೇಜಿ ಶೇಂಗಾ", ["add groundnut 0.25"]],
  ["dedh kilo atta", ["add atta 1.5"]],
  // commands
  ["ಸಕ್ಕರೆ ತೆಗಿ", ["remove sugar"]],
  ["ಹಾಲು ಮೂರು ಮಾಡಿ", ["setQty milk 3"]],
  ["ಸಕ್ಕರೆ ಬೆಲೆ ನಲವತ್ತೈದು ಮಾಡಿ", ["setPrice sugar 45"]],
  ["ಬಿಲ್ ಶುರು", ["start"]],
  ["ಬಿಲ್ ಮುಗಿಸಿ", ["end"]],
  // corrections and removes
  ["ಅಕ್ಕಿ ಎರಡು kg ಬೇಡ ಮೂರು kg ಮಾಡಿ", ["setQty rice 3"]],
  ["ಬೇಡ, ಅರ್ಧ kg ಸಾಕು", ["setLastQty"]],
  ["ಟೊಮೆಟೊ ಬೇಡ", ["remove tomato"]],
  // talk
  ["ಈರುಳ್ಳಿ ಇದೆಯಾ", []],
  ["ನಿನ್ನ ಮಗ ಎಲ್ಲಿ", []],
  ["ಆರು ಮೊಟ್ಟೆ", ["add egg 6"]],
  // the three that used to go wrong
  ["ಮೊಟ್ಟಿ ಆರು", ["add egg 6"]], // egg misheard (ಮೊಟ್ಟೆ → ಮೊಟ್ಟಿ): yellow, but added
  ["ಒಂದು ಅರ್ಧ kg ಗೋಧಿ ಹಿಟ್ಟು", ["add atta 0.5"]], // "ondu" is "a", not 1½
  ["ಅಣ್ಣ 150", []], // talk with a number: no quantity changes
];

export function summarise(text: string): string[] {
  return understand(text, STARTER_CATALOG).actions.map((a) =>
    a.type === "add" || a.type === "setQty"
      ? `${a.type} ${a.item.product.id} ${Math.round(a.item.qty * 1000) / 1000}`
      : a.type === "remove"
        ? `remove ${a.product.id}`
        : a.type === "setPrice"
          ? `setPrice ${a.product.id} ${a.price}`
          : a.type,
  );
}

describe.skipIf(!hasModel)("40 everyday sentences (model + rules)", () => {
  let right = 0;
  beforeAll(() => {
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const manifest = JSON.parse(readFileSync("public/models/nlu.json", "utf8")) as Manifest;
    const b = readFileSync("public/models/nlu.bin");
    setModel(NluModel.fromBuffers(manifest, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
  });
  afterAll(() => {
    console.log(`40-sentence check: ${right}/${EVAL_40.length}`);
    setModel(null);
  });

  it("has 40 sentences", () => expect(EVAL_40.length).toBe(40));

  it.each(EVAL_40)("%s", (text, want) => {
    expect(summarise(text)).toEqual(want);
    right++;
  });
});
