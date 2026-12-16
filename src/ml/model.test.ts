// Tests with the TRAINED model (public/models/nlu.*). Skipped until a model exists.
import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { applyActions, startSession } from "../lib/billing";
import { STARTER_CATALOG } from "../lib/catalog";
import { getState } from "../lib/store";
import { Dialogue } from "./dialogue";
import { NluModel, setModel, type Manifest } from "./nlu";
import { understand } from "./understand";

const hasModel = existsSync("public/models/nlu.json") && existsSync("public/models/nlu.bin");

function loadFromDisk(): NluModel {
  const manifest = JSON.parse(readFileSync("public/models/nlu.json", "utf8")) as Manifest;
  const b = readFileSync("public/models/nlu.bin");
  return NluModel.fromBuffers(manifest, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
}

const summary = (text: string) =>
  understand(text, STARTER_CATALOG).actions.map((a) =>
    a.type === "add" || a.type === "setQty"
      ? `${a.type} ${a.item.product.id} ${Math.round(a.item.qty * 1000) / 1000}`
      : a.type === "remove"
        ? `remove ${a.product.id}`
        : a.type,
  );

describe.skipIf(!hasModel)("trained model", () => {
  let model: NluModel;
  beforeAll(() => {
    // the app's store saves to the browser; give it a stand-in here
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    model = loadFromDisk();
    setModel(model);
  });

  it("the phone's TypeScript model gives the same numbers as PyTorch", () => {
    const rows = JSON.parse(readFileSync("src/ml/nlu-parity.json", "utf8")) as { tokens: string[]; tag_logits: number[][]; talk_logit: number }[];
    let worst = 0;
    for (const r of rows) {
      const out = model.runTokens(r.tokens);
      r.tag_logits.forEach((row, t) => row.forEach((v, k) => (worst = Math.max(worst, Math.abs(v - out.logits[t][k])))));
      worst = Math.max(worst, Math.abs(r.talk_logit - out.talkLogit));
    }
    expect(worst).toBeLessThan(2e-3);
  });

  it.each([
    // any word order
    ["akki ardha kg", ["add rice 0.5"]],
    ["ardha kg akki", ["add rice 0.5"]],
    ["ಅಕ್ಕಿ ಅರ್ಧ ಕೆಜಿ", ["add rice 0.5"]],
    ["anna sakkare ondu kg akki eradu kg", ["add sugar 1", "add rice 2"]],
    ["ondu kg sakkare akki eradu kg haalu ondu packet", ["add sugar 1", "add rice 2", "add milk 1"]],
    ["eradu kg sakkare ondu packet haalu", ["add sugar 2", "add milk 1"]],
    // Hindi fractions
    ["dedh kilo atta", ["add atta 1.5"]],
    ["paune kilo cheeni", ["add sugar 0.75"]],
    ["sava kilo akki", ["add rice 1.25"]],
    ["dhai kilo atta", ["add atta 2.5"]],
    ["paav kilo toor dal", ["add toor-dal 0.25"]],
    ["aadha kilo bella", ["add jaggery 0.5"]],
    // corrections are changes, not removes
    ["akki eradu kg beda mooru kg maadi", ["setQty rice 3"]],
    ["eradu kg alla mooru kg sakkare", ["setQty sugar 3"]],
    ["ಬೇಡ, ಅರ್ಧ kg ಸಾಕು", ["setLastQty"]],
    // removes
    ["sakkare byaada", ["remove sugar"]],
    ["ಟೊಮೆಟೊ ಬೇಡ", ["remove tomato"]],
    // talk
    ["ಈರುಳ್ಳಿ ಇದೆಯಾ", []],
    ["haalu innu bandilla", []],
    ["ninna maga elli", []],
    // sizes and money
    ["500 gram akki", ["add rice 0.5"]],
    ["hattu rupayi kothambari", ["add coriander 0.125"]],
  ])("%s", (text, want) => {
    expect(summary(text)).toEqual(want);
  });

  it("your shop conversation, sentence by sentence", () => {
    startSession();
    const dialogue = new Dialogue();
    const conversation = [
      "ಅಣ್ಣ, ಈರುಳ್ಳಿ ಇದೆಯಾ?",
      "ಇದೆ ಸರ್, 1 kg ಕೊಡ್ಲಾ?",
      "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು.",
      "ಆಲೂಗೆಡ್ಡೆ 1 kg ಕೊಡಿ.",
      "ಟೊಮೊಟೊ ಬೇಕಾ ಸರ್?",
      "ಬೇಡ, ಟೊಮೊಟೊ ಬೇಡ.",
      "ಹಸಿಮೆಣಸಿನ್ಕಾಯಿ ಸ್ವಲ್ಪ ಕೊಡಿ.",
      "ಅಣ್ಣ, ಸ್ವಲ್ಪ ಸಕ್ಕರೆ ಕೊಡಿ.",
      "ಎಷ್ಟು ಬೇಕು ಸರ್?",
      "ಅರ್ಧ kg ಕೊಡಿ.",
      "ಇಲ್ಲ, 1 kg ಕೊಡಿ.",
      "ಸರಿ ಸರ್.",
      "ನನ್ನ 2 kg ಅಕ್ಕಿ ಕೊಡಿ.",
      "ಸರಿ ಸರ್.",
      "1 ನಿಮಿಷ 2 kg ಬೇಡ, 3 kg ಮಾಡಿ.",
      "ಆಯ್ತು ಸರ್.",
      "ತೊಗರಿಬೇಳೆ 1 kg ಬೇಡ, ಅರ್ಧ kg ಸಾಕು.",
      "ಸರಿ ಸರ್, ಬದಲಾಯಿಸ್ತೀನಿ.",
      "ಪರವಾಗಿಲ್ಲ ಅಣ್ಣ, ಸರಿಯಾಗಿ ಪ್ಯಾಕ್ ಮಾಡಿ ಕೊಡಿ.",
      "ಬಾಟ್ಲಿಯಲ್ಲಿ ಮುಚ್ಚಳ ಸರಿಯಾಗಿರಲಿಲ್ಲ, ಸ್ವಲ್ಪ ಎಣ್ಣೆ ಸೋರಿಕೆಯಾಗಿದೆ.",
      "ಕ್ಷಮಿಸಿ ಸರ್, ನಿಮಗೆ ಹೊಸ ಬಾಟ್ಲಿ ಕೊಡ್ತೀನಿ.",
      "ಹಾಲಿನ ಪುಡಿ ಪ್ಯಾಕೆಟ್ ಕೂಡ ತೋರಿಸಿ.",
      "ಈಗ ನಿಮ್ಮ ಹಾಲಿನ ಬೆಲೆ ಎಷ್ಟು?",
    ];
    const trace: string[] = [];
    for (const text of conversation) {
      const lines = getState().session.lines.map((l) => l.productId);
      const u = understand(text, STARTER_CATALOG);
      const actions = dialogue.resolve(u.ignored ? [] : u.actions, lines);
      dialogue.note(text, STARTER_CATALOG, u.ignored ? [] : actions);
      applyActions(actions);
      trace.push(`${text}  →  ${actions.map((a) => a.type).join(", ") || "(nothing)"}  [${u.source}]`);
    }
    const bill = Object.fromEntries(getState().session.lines.map((l) => [l.productId, l.qty]));
    console.log(trace.join("\n") + "\nBILL " + JSON.stringify(bill));
    expect(bill.onion).toBe(0.5); // "ಈರುಳ್ಳಿ ಇದೆಯಾ?" … "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು"
    expect(bill.potato).toBe(1);
    expect(bill.tomato).toBeUndefined(); // "ಟೊಮೊಟೊ ಬೇಡ"
    expect(bill.chilli).toBeDefined();
    expect(bill.sugar).toBe(1); // ½ kg, then "ಇಲ್ಲ, 1 kg"
    expect(bill.rice).toBe(3); // 2 kg, then "2 kg ಬೇಡ, 3 kg ಮಾಡಿ"
    expect(bill["toor-dal"]).toBe(0.5);
    expect(Object.keys(bill).sort()).toEqual(["chilli", "onion", "potato", "rice", "sugar", "toor-dal"]);
  });
});
