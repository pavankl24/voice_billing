// The five phase-2 trades, as people talk at the counter (Kannada, English, mixed),
// through the same understand() the app uses, with the trained model loaded. Each shop
// ticked its whole ready list (packItemToProduct, as setup does) and set a few prices,
// so rupee orders ("ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ") can be worked out. Each sentence is its own
// test; the last line of each block prints the score (before/after numbers for a model).
import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Product } from "../lib/types";
import { TRADES, summariseTrade } from "./evalTradesData";
import { NluModel, setModel, type Manifest } from "./nlu";
import { understand } from "./understand";

const hasModel = existsSync("public/models/nlu.json") && existsSync("public/models/nlu.bin");

export const summariseIn = (text: string, shop: Product[]) => understand(text, shop).actions.map(summariseTrade);

describe.skipIf(!hasModel)("phase 2 trades (model + rules)", () => {
  beforeAll(() => {
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const manifest = JSON.parse(readFileSync("public/models/nlu.json", "utf8")) as Manifest;
    const b = readFileSync("public/models/nlu.bin");
    setModel(NluModel.fromBuffers(manifest, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
  });
  afterAll(() => setModel(null));

  for (const trade of TRADES) {
    describe(trade.name, () => {
      let right = 0;
      afterAll(() => console.log(`${trade.name} check: ${right}/${trade.cases.length}`));
      it.each(trade.cases)("%s", (text, want) => {
        expect(summariseIn(text, trade.shop)).toEqual(want);
        right++;
      });
    });
  }
});
