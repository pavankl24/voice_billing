// The hotel + companion check: hotel orders (counts, plates, half/full, combo dishes),
// parcel, "more / less" changes and casual counter talk, through the same understand()
// the app uses, with the trained model loaded. Hotel sentences use a veg hotel's
// items made from the veg hotel pack the way setup makes them (packItemToProduct);
// grocery ones the starter list. Each sentence is its own test; the last line prints
// the score (before/after numbers for a new model).
import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { VEG_HOTEL_PACK } from "../data/packs/vegHotel";
import { STARTER_CATALOG } from "../lib/catalog";
import { packItemToProduct } from "../lib/shopSetup";
import type { Action } from "../lib/parser";
import type { Product } from "../lib/types";
import { NluModel, setModel, type Manifest } from "./nlu";
import { understand } from "./understand";

const hasModel = existsSync("public/models/nlu.json") && existsSync("public/models/nlu.bin");

/** A veg hotel that ticked every dish in the pack (ids as in the pack, e.g. "vh-idli") */
export const HOTEL: Product[] = VEG_HOTEL_PACK.map((i) => packItemToProduct(i, i.id));

const id = (x: string) => x.replace(/^vh-/, "");
export function summariseAction(a: Action): string {
  switch (a.type) {
    case "add":
    case "setQty": {
      const v = a.item.variant?.label;
      return `${a.type} ${id(a.item.product.id)} ${Math.round(a.item.qty * 1000) / 1000}${v === "half" || v === "full" ? " " + v : ""}`;
    }
    case "remove":
      return `remove ${id(a.product.id)}`;
    case "changeQty":
      return `${a.sign > 0 ? "more" : "less"} ${a.product ? id(a.product.id) : "last"}${a.atoms.map((x) => ` ${x.value}${x.unit ?? ""}`).join("")}`;
    case "parcel":
      return `parcel ${a.on ? "on" : "off"}`;
    case "setPrice":
      return `setPrice ${a.product.id} ${a.price}`;
    default:
      return a.type;
  }
}

type Shop = "hotel" | "grocery";
export const EVAL_HOTEL: [string, Shop, string[]][] = [
  // hotel orders: counts, plates, cups, combo dishes
  ["ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ", "hotel", ["add masala-dosa 2", "add filter-coffee 1"]],
  ["ಎರಡು ಮಸಾಲ ದೋಸಾ ಒಂದು ಕಾಫಿ", "hotel", ["add masala-dosa 2", "add filter-coffee 1"]],
  ["two idli vada", "hotel", ["add idli-vada 2"]],
  ["ಮೂರು ಪ್ಲೇಟ್ ಇಡ್ಲಿ", "hotel", ["add idli 3"]],
  ["ಒಂದು ಪ್ಲೇಟ್ ಇಡ್ಲಿ ವಡೆ", "hotel", ["add idli-vada 1"]],
  ["ಒಂದು ಸೆಟ್ ದೋಸೆ", "hotel", ["add set-dosa 1"]],
  ["ಎರಡು ವಡೆ ಸಾಂಬಾರ್", "hotel", ["add sambar-vada 2"]],
  ["ಮೂರು ಕಾಫಿ ಎರಡು ಟೀ", "hotel", ["add filter-coffee 3", "add tea 2"]],
  ["ಎರಡು ಕಪ್ ಟೀ", "hotel", ["add tea 2"]],
  ["ಒಂದು ಗ್ಲಾಸ್ ಮಜ್ಜಿಗೆ", "hotel", ["add buttermilk 1"]],
  ["ಖಾರಾಬಾತ್ ಒಂದು ಕೇಸರಿಬಾತ್ ಒಂದು", "hotel", ["add khara-bath 1", "add kesari-bath 1"]],
  ["ಎರಡು ಚೌ ಚೌ ಬಾತ್", "hotel", ["add chow-chow-bath 2"]],
  ["ನಾಲ್ಕು ಚಪಾತಿ ಒಂದು ದಾಲ್ ಫ್ರೈ", "hotel", ["add chapati 4", "add dal-fry 1"]],
  ["ಒಂದು ಬಿಸಿಬೇಳೆ ಬಾತ್ ಒಂದು ಮೊಸರನ್ನ", "hotel", ["add bisi-bele-bath 1", "add curd-rice 1"]],
  ["ಎರಡು ಸಮೋಸ ಒಂದು ಬೈಟು ಕಾಫಿ", "hotel", ["add samosa 2", "add by-two-coffee 1"]],
  ["ಮಸಾಲೆ ದೋಸೆ ಎರಡು ಕೊಡಪ್ಪ", "hotel", ["add masala-dosa 2"]],
  // half / full
  ["ಹಾಫ್ ಮೀಲ್ಸ್", "hotel", ["add meals 1 half"]],
  ["full meals", "hotel", ["add meals 1 full"]],
  ["ಎರಡು ಮೀಲ್ಸ್", "hotel", ["add meals 2 full"]],
  ["ಎರಡು ಹಾಫ್ ಬಿರಿಯಾನಿ", "hotel", ["add veg-biryani 2 half"]],
  ["ಅರ್ಧ ಪ್ಲೇಟ್ ಫ್ರೈಡ್ ರೈಸ್", "hotel", ["add veg-fried-rice 1 half"]],
  ["ಒಂದು ಫುಲ್ ನೂಡಲ್ಸ್ ಒಂದು ಗೋಬಿ ಮಂಚೂರಿ", "hotel", ["add veg-noodles 1 full", "add gobi-manchurian 1 full"]],
  // parcel
  ["ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ ಪಾರ್ಸೆಲ್", "hotel", ["add masala-dosa 2", "add filter-coffee 1", "parcel on"]],
  ["ಎರಡು ಮಸಾಲ ದೋಸೆ ಒಂದು ಕಾಫಿ ಒಂದು ಫುಲ್ ಮೀಲ್ಸ್ ಪಾರ್ಸೆಲ್", "hotel", ["add masala-dosa 2", "add filter-coffee 1", "add meals 1 full", "parcel on"]],
  ["ಪಾರ್ಸೆಲ್", "hotel", ["parcel on"]],
  ["ಎಲ್ಲಾ ಕಟ್ಟಿ ಕೊಡಿ", "hotel", ["parcel on"]],
  ["two tea take away", "hotel", ["add tea 2", "parcel on"]],
  ["ಇಲ್ಲೇ ತಿಂತಾರೆ", "hotel", ["parcel off"]],
  ["ಪಾರ್ಸೆಲ್ ಬೇಡ", "hotel", ["parcel off"]],
  // companion: more / less, the same, casual endings
  ["ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", "grocery", ["more rice 1kg"]],
  ["ಅಕ್ಕಿ ಅರ್ಧ ಕೆಜಿ ಮಾಡೋ ಹಿಂಗೆ ಮಾಡಿ", "grocery", ["setQty rice 0.5"]],
  ["ಸಕ್ಕರೆ ಬೇಡ ಅಂತೆ ತೆಗೆದುಬಿಡು", "grocery", ["remove sugar"]],
  ["ಹಾಲು ಇನ್ನೊಂದು ಹಾಕು", "grocery", ["more milk"]],
  ["ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ", "grocery", ["less sugar 0.5kg"]],
  ["ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", "grocery", ["more last 1kg"]],
  ["ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಹಾಕ್ಬಿಡು", "grocery", ["add rice 2"]],
  ["ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಕೊಡಪ್ಪ", "grocery", ["add sugar 1"]],
  ["ಇನ್ನೊಂದು ಕಾಫಿ", "hotel", ["more filter-coffee"]],
  // talk: nothing changes
  ["ಸಕ್ಕರೆ ಬೆಲೆ ಕಮ್ಮಿ ಮಾಡಿ", "grocery", []],
  ["ಊಟ ಆಯ್ತಾ", "hotel", []],
  ["ಇನ್ನೊಂದು ನಿಮಿಷ", "hotel", []],
  ["ದೋಸೆ ರೆಡಿನಾ", "hotel", []],
  ["ಖಾರ ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ", "hotel", []],
  ["ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಕಮ್ಮಿ", "hotel", ["add filter-coffee 1"]], // less sugar IN the coffee
];

export const summariseHotel = (text: string, shop: Shop) =>
  understand(text, shop === "hotel" ? HOTEL : STARTER_CATALOG).actions.map(summariseAction);

describe.skipIf(!hasModel)("hotel + companion sentences (model + rules)", () => {
  let right = 0;
  beforeAll(() => {
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const manifest = JSON.parse(readFileSync("public/models/nlu.json", "utf8")) as Manifest;
    const b = readFileSync("public/models/nlu.bin");
    setModel(NluModel.fromBuffers(manifest, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
  });
  afterAll(() => {
    console.log(`hotel + companion check: ${right}/${EVAL_HOTEL.length}`);
    setModel(null);
  });

  it.each(EVAL_HOTEL)("%s", (text, shop, want) => {
    expect(summariseHotel(text, shop)).toEqual(want);
    right++;
  });
});
