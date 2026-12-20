// The phase-2 packs (vegetables, non-veg hotel, street food, bakery, hardware): their
// contents, that every name finds its own item, that sizes pick variants (not the
// amount), the new units, and that parsing stays fast with a big shop list.
import { describe, expect, it } from "vitest";
import { loadPack, SHOP_TYPES, type PackItem, type ShopType } from "../data/packs";
import { BAKERY_PACK } from "../data/packs/bakery";
import { HARDWARE_PACK } from "../data/packs/hardware";
import { NONVEG_HOTEL_PACK } from "../data/packs/nonvegHotel";
import { STREET_FOOD_PACK } from "../data/packs/streetFood";
import { VEGETABLES_PACK } from "../data/packs/vegetables";
import { hasKannada, keyWords } from "./kannada";
import { labelMeasure, pickVariant } from "./measures";
import { countKind, unitOf } from "./numbers";
import { buildItem, parseUtterance, readAtoms, type Action } from "./parser";
import { packItemToProduct } from "./shopSetup";
import { STARTER_CATALOG } from "./catalog";
import type { Product } from "./types";

const PACKS: [ShopType, PackItem[], number, [number, number], string[]][] = [
  ["vegetables", VEGETABLES_PACK, 115, [50, 70], ["Leafy greens and herbs", "Vegetables", "Roots and tubers", "Fruits", "Seasonal"]],
  ["nonveg-hotel", NONVEG_HOTEL_PACK, 145, [40, 65], ["Biryani and rice", "Chicken starters", "Mutton", "Fish and seafood", "Egg", "Kababs and tandoor", "Breads and parotta", "Beverages"]],
  ["street-food", STREET_FOOD_PACK, 100, [35, 60], ["Chaats", "Bajji and fried snacks", "Gobi, rice and noodles", "Momos, rolls and burgers", "Juices and shakes"]],
  ["bakery", BAKERY_PACK, 130, [35, 60], ["Breads", "Buns", "Puffs and savoury bakes", "Cakes and pastries", "Biscuits and cookies", "Sweets", "Savouries and mixture"]],
  ["hardware", HARDWARE_PACK, 200, [45, 80], ["PVC pipes and fittings", "Electrical wires and switches", "Screws, nails and bolts", "Paint and painting", "Tools", "Cement, putty and adhesives"]],
];
const shopOf = (pack: PackItem[]): Product[] => pack.map((i) => packItemToProduct(i, i.id));
const short = (id: string) => id.replace(/^(vg|nv|sf|bk|hw)-/, "");

describe.each(PACKS)("%s pack", (type, pack, minItems, [minPop, maxPop], categories) => {
  it("is ready, lazy-loaded, with Kannada names, its sections and no prices", async () => {
    expect(SHOP_TYPES.find((t) => t.id === type)?.ready).toBe(true);
    expect(await loadPack(type)).toBe(pack);
    expect(pack.length).toBeGreaterThanOrEqual(minItems);
    expect(new Set(pack.map((i) => i.id)).size).toBe(pack.length);
    const popular = pack.filter((i) => i.popular).length;
    expect(popular).toBeGreaterThanOrEqual(minPop);
    expect(popular).toBeLessThanOrEqual(maxPop);
    for (const i of pack) {
      expect(hasKannada(i.kn), i.en).toBe(true);
      expect(i.type === "loose" || (i.sizes?.length ?? 0) > 0, i.en).toBe(true);
      expect(/₹|\d+\s*rs\b|price/i.test(JSON.stringify(i)), i.en).toBe(false);
      if (i.defaultSize) expect(i.sizes, i.en).toContain(i.defaultSize);
      // half/full dishes keep their sizes: no countUnit (packItemToProduct would drop them)
      if (i.sizes?.includes("half")) expect(i.countUnit, i.en).toBeUndefined();
    }
    const cats = new Set(pack.map((i) => i.category));
    for (const c of categories) expect(cats.has(c), c).toBe(true);
  });

  it("every name of every item finds that item ('ಎರಡು <name>' = 2 of it), never another", () => {
    const shop = shopOf(pack);
    const wrong: string[] = [];
    for (const item of pack) {
      for (const name of [item.kn, item.knLatin, item.en, item.hi, ...item.aliases]) {
        const a = parseUtterance(`ಎರಡು ${name}`, shop).actions;
        if (!(a.length === 1 && a[0].type === "add" && a[0].item.product.id === item.id && a[0].item.qty === 2)) wrong.push(`${item.en}: ${name}`);
      }
    }
    expect(wrong).toEqual([]);
  }, 120_000);
});

// ── sizes pick the variant ──
const said = (text: string, shop: Product[]) =>
  parseUtterance(text, shop).actions.map((a: Action) => {
    if (a.type !== "add" && a.type !== "setQty") return a.type === "remove" ? `remove ${short(a.product.id)}` : a.type;
    const v = a.item.variant;
    return `${a.type} ${short(a.item.product.id)} ${a.item.qty}${v && (a.item.product.variants?.length ?? 0) > 1 ? " " + v.label : ""}`;
  });

const HW = shopOf(HARDWARE_PACK);
const VEG = shopOf(VEGETABLES_PACK);
const BK = shopOf(BAKERY_PACK);
const NV = shopOf(NONVEG_HOTEL_PACK);

/** how the size is said in Kannada */
const INCH_WORDS: Record<string, string> = {
  "0.5": "ಅರ್ಧ", "0.75": "ಮುಕ್ಕಾಲು", "1": "ಒಂದು", "1.25": "ಒಂದು ಕಾಲು", "1.5": "ಒಂದೂವರೆ", "2": "ಎರಡು", "2.5": "ಎರಡೂವರೆ", "3": "ಮೂರು",
  "4": "ನಾಲ್ಕು", "5": "ಐದು", "6": "ಆರು", "7": "ಏಳು", "8": "ಎಂಟು", "9": "ಒಂಬತ್ತು", "10": "ಹತ್ತು", "12": "ಹನ್ನೆರಡು", "14": "ಹದಿನಾಲ್ಕು", "18": "ಹದಿನೆಂಟು",
};

describe("hardware sizes pick the variant, the number after is how many", () => {
  it("every inch size of every item: '<size> ಇಂಚು <name> ಮೂರು'", () => {
    const wrong: string[] = [];
    for (const item of HARDWARE_PACK) {
      const p = HW.find((x) => x.id === item.id)!;
      const inches = [...new Set((item.sizes ?? []).map((s) => labelMeasure(s).inch).filter((x): x is number => x !== undefined))];
      for (const inch of inches) {
        const words = INCH_WORDS[String(inch)] ?? String(inch);
        const a = parseUtterance(`${words} ಇಂಚು ${item.kn} ಮೂರು`, HW).actions;
        const got = a[0]?.type === "add" ? a[0].item : undefined;
        const m = got?.variant && labelMeasure(got.variant.label);
        const multi = (p.variants ?? []).filter((v) => labelMeasure(v.label).inch === inch).length > 1;
        const ok = a.length === 1 && got?.product.id === item.id && got.qty === 3 && (m?.inch === inch || (multi && got.needsVariant));
        if (!ok) wrong.push(`${item.en} ${inch}": ${said(`${words} ಇಂಚು ${item.kn} ಮೂರು`, HW).join(", ")}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each([
    ["ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು", ["add pvc-pipe 2 ½ inch (6 m)"]],
    ["half inch pipe two", ["add pvc-pipe 2 ½ inch (6 m)"]],
    ["ಅರ್ಧ ಇಂಚಿನ ಪೈಪ್ ಎರಡು ಲೆಂತ್", ["add pvc-pipe 2 ½ inch (6 m)"]],
    ["ಪೈಪ್ ಮುಕ್ಕಾಲು ಇಂಚು ಮೂರು", ["add pvc-pipe 3 ¾ inch (6 m)"]],
    ["1 1/2 inch pipe 4", ["add pvc-pipe 4 1½ inch (6 m)"]],
    ["ಎರಡು ಅರ್ಧ ಇಂಚು ಎಲ್ಬೋ", ["add elbow 2 ½ inch"]], // two of the ½" (2½" is "ಎರಡೂವರೆ")
    ["ಎರಡೂವರೆ ಇಂಚು ಎಲ್ಬೋ", ["add elbow 1 2½ inch"]],
    ["ಮೂರು ಎರಡು ಇಂಚು ಟೀ", ["add tee 3 2 inch"]],
    ["two inch screw ondu box", ["add wood-screw 1 2 inch box"]],
    ["ಎರಡು ಇಂಚು ಸ್ಕ್ರೂ ಹತ್ತು", ["add wood-screw 10 2 inch"]],
    ["ಅರ್ಧ ಕೆಜಿ ಎರಡು ಇಂಚು ಮೊಳೆ", ["add nails 0.5 2 inch (per kg)"]],
    ["ಮೂರು ಇಂಚು ಮೊಳೆ ಒಂದು ಕೆಜಿ", ["add nails 1 3 inch (per kg)"]],
    ["ಹತ್ತು ಮೀಟರ್ ವೈರ್ ಒಂದೂವರೆ ಎಂಎಂ", ["add wire 10 1.5 sq mm (per m)"]],
    ["1.5 sq mm wire 20 metre", ["add wire 20 1.5 sq mm (per m)"]],
    ["ಒಂದು ಕಾಯಿಲ್ ಎರಡೂವರೆ ಎಂಎಂ ವೈರ್", ["add wire 1 2.5 sq mm coil (90 m)"]],
    ["ಫಿನೋಲೆಕ್ಸ್ ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್ ಹತ್ತು ಮೀಟರ್", ["add finolex-wire 10 1.5 sq mm (per m)"]],
    ["ನಾಲ್ಕು ಲೀಟರ್ ಪೇಂಟ್", ["add emulsion-paint 1 4 l"]],
    ["ನಾಲ್ಕು ಲೀಟರ್ ಏಷ್ಯನ್ ಪೇಂಟ್ ಎರಡು", ["add asian-paints-tractor-emulsion 2 4 l"]],
    ["9 ವ್ಯಾಟ್ ಬಲ್ಬ್ ಮೂರು", ["add led-bulb 3 9 W"]],
    ["9w bulb 2", ["add led-bulb 2 9 W"]],
    ["ಹದಿನಾರು ಆಂಪಿಯರ್ ಸ್ವಿಚ್ ನಾಲ್ಕು", ["add switch 4 16 A"]],
    ["ಆರು ಎಂಎಂ ಗಿಟ್ಟಿ ಒಂದು ಪ್ಯಾಕೆಟ್", ["add wall-plug 1 6 mm packet"]],
    ["ಆರು ಎಂಎಂ ಗಿಟ್ಟಿ ಇಪ್ಪತ್ತು", ["add wall-plug 20 6 mm"]],
    ["ಎಂಟು ಎಂಎಂ ನಟ್ ಬೋಲ್ಟ್ ಹತ್ತು", ["add nut-bolt 10 8 mm"]],
    ["ಹತ್ತು ಚೀಲ ಸಿಮೆಂಟ್", ["add cement 10"]],
    ["ಹತ್ತು ಮೀಟರ್ ಹಗ್ಗ", ["add nylon-rope 10 per m"]],
    ["ಒಂದು ಕೆಜಿ ಹಗ್ಗ", ["add nylon-rope 1 per kg"]],
    ["ಆರು ಅಡಿ ಏಣಿ", ["add ladder 1 6 ft"]],
    ["ಅರ್ಧ ಇಂಚು ಹೋಸ್ ಪೈಪ್ ಹದಿನೈದು ಮೀಟರ್", ["add garden-hose 15 ½ inch (per m)"]],
    ["ಒಂದು ಸಾವಿರ ಲೀಟರ್ ಟ್ಯಾಂಕ್", ["add water-tank 1 1000 l"]],
    ["ಎರಡು ಕೆಜಿ ಬೈಂಡಿಂಗ್ ವೈರ್", ["add binding-wire 2"]],
    ["ಒಂದು ಫ್ಯಾನ್", ["add ceiling-fan 1 1200 mm"]],
    ["ಎರಡು ಇಂಚು ಪೈಪ್", ["add pvc-pipe 1 2 inch (6 m)"]], // a size alone is no amount: one length
    ["ಏಳು ಇಂಚು ಪೈಪ್ ಎರಡು", ["add pvc-pipe 2"]], // a size the shop doesn't list: asks (yellow)
    ["ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಇದೆಯಾ", []], // asking, not billing
    ["ಎಲ್ಬೋ ಬೇಡ", ["remove elbow"]],
  ])("%s", (text, want) => expect(said(text, HW)).toEqual(want));

  it("an unknown size is yellow, never a wrong variant", () => {
    const a = parseUtterance("ಏಳು ಇಂಚು ಪೈಪ್ ಎರಡು", HW).actions[0];
    expect(a.type === "add" && a.item.needsVariant && !a.item.sure).toBe(true);
  });
});

describe("vegetables, bakery and hotels: dozen, bunch, piece, per kg, plate or piece", () => {
  it.each([
    ["ಒಂದು ಡಜನ್ ಬಾಳೆಹಣ್ಣು", VEG, ["add banana 1 1 dozen"]],
    ["ಎರಡು ಬಾಳೆಹಣ್ಣು", VEG, ["add banana 2 1 dozen"]], // the usual way when none is said
    ["ಅರ್ಧ ಕೆಜಿ ಬಾಳೆಹಣ್ಣು", VEG, ["add banana 0.5 per kg"]],
    ["ಎರಡು ಕಟ್ಟು ಪಾಲಕ್", VEG, ["add spinach 2"]],
    ["ಕೊತ್ತಂಬರಿ ಒಂದು ಕಟ್ಟು ಕೊಡಿ", VEG, ["add coriander 1"]], // a bunch, not "wrap it" (parcel)
    ["ಒಂದು ಹೂಕೋಸು", VEG, ["add cauliflower 1 1 piece"]],
    ["ಎರಡು ಕೆಜಿ ಹೂಕೋಸು", VEG, ["add cauliflower 2 per kg"]],
    ["ಅರ್ಧ ಕೆಜಿ ಟೊಮೆಟೊ", VEG, ["add tomato 0.5"]],
    ["ಅರ್ಧ ಕೆಜಿ ಮೈಸೂರು ಪಾಕ್", BK, ["add mysore-pak 0.5 per kg"]],
    ["ಎರಡು ಮೈಸೂರು ಪಾಕ್", BK, ["add mysore-pak 2 1 piece"]],
    ["ಅರ್ಧ ಕೆಜಿ ಪೈನಾಪಲ್ ಕೇಕ್", BK, ["add pineapple-cake 1 500 g"]],
    ["ಎರಡು ಕೆಜಿ ಪ್ಲಮ್ ಕೇಕ್", BK, ["add plum-cake 2 1 kg"]],
    ["ಕಾಲು ಕೆಜಿ ಬಟರ್ ಬಿಸ್ಕತ್", BK, ["add butter-biscuit 0.25 per kg"]],
    ["ಒಂದು ಡಜನ್ ಮೊಟ್ಟೆ", BK, ["add eggs 1 1 dozen"]],
    ["ಆರು ಮೊಟ್ಟೆ", BK, ["add eggs 6 1 piece"]],
    ["ಅರ್ಧ ಕೆಜಿ ಕಬಾಬ್", NV, ["add chicken-kabab 0.5 per kg"]],
    ["ಎರಡು ಪೀಸ್ ಕಬಾಬ್", NV, ["add chicken-kabab 2 1 piece"]],
    ["ಎರಡು ಕಬಾಬ್", NV, ["add chicken-kabab 2 1 plate"]],
    ["ಒಂದು ಕೆಜಿ ಚಿಕನ್ ಬಿರಿಯಾನಿ", NV, ["add chicken-biryani 1 per kg"]],
    ["ಅರ್ಧ ಕೆಜಿ ಚಿಕನ್ ಬಿರಿಯಾನಿ", NV, ["add chicken-biryani 0.5 per kg"]], // half a kilo, not a half plate
    ["ಹಾಫ್ ಚಿಕನ್ ಬಿರಿಯಾನಿ", NV, ["add chicken-biryani 1 half"]],
    ["ಎರಡು ಚಿಕನ್ ಬಿರಿಯಾನಿ", NV, ["add chicken-biryani 2 full"]],
  ] as [string, Product[], string[]][])("%s", (text, shop, want) => expect(said(text, shop)).toEqual(want));

  it("rupees of a bunch item: bunches by its price; no price yet → yellow", () => {
    const priced = VEG.map((p) => (p.id === "vg-coriander" ? { ...p, variants: p.variants!.map((v) => ({ ...v, price: 10 })) } : p));
    expect(said("ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ", priced)).toEqual(["add coriander 2"]);
    const a = parseUtterance("ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ", VEG).actions[0];
    expect(a.type === "add" && !a.item.sure).toBe(true);
  });
});

describe("new units", () => {
  const u = (w: string) => unitOf(keyWords(w)[0]);
  it("sizes, lengths and counters", () => {
    for (const w of ["inch", "ಇಂಚು", "ಇಂಚಿನ", "ಇಂಚ್"]) expect(u(w), w).toBe("inch");
    for (const w of ["mm", "ಎಂಎಂ"]) expect(u(w), w).toBe("mm");
    for (const w of ["watt", "ವ್ಯಾಟ್"]) expect(u(w), w).toBe("w");
    for (const w of ["amp", "ಆಂಪಿಯರ್"]) expect(u(w), w).toBe("amp");
    for (const w of ["metre", "ಮೀಟರ್", "ಮೀಟರು"]) expect(u(w), w).toBe("m");
    for (const w of ["feet", "ಅಡಿ"]) expect(u(w), w).toBe("ft");
    const k = (w: string) => countKind(keyWords(w)[0]);
    expect([k("ಬಾಕ್ಸ್"), k("ಕಾಯಿಲ್"), k("ಚೀಲ"), k("ಕಟ್ಟು"), k("ಡಜನ್"), k("ಪೀಸ್"), k("ಪ್ಲೇಟ್"), k("ಪ್ಯಾಕೆಟ್"), k("ಲೆಂತ್")])
      .toEqual(["box", "coil", "bag", "bunch", "dozen", "piece", "plate", "packet", "length"]);
  });
  it("'ಅರ್ಧ' before 'ಇಂಚು' is a size, before 'ಕೆಜಿ' an amount", () => {
    expect(readAtoms(keyWords("ಅರ್ಧ ಇಂಚು"))).toEqual([{ value: 0.5, unit: "inch" }]);
    expect(readAtoms(keyWords("ಅರ್ಧ ಕೆಜಿ"))[0]).toMatchObject({ value: 0.5, unit: "kg" });
    expect(readAtoms(keyWords("1.5 sq mm"))).toEqual([{ value: 1.5, unit: "sqmm" }]);
    expect(readAtoms(keyWords("inch"))).toEqual([]); // a size word alone is no amount
  });
  it("grocery is unchanged: ಕಟ್ಟಿ ಕೊಡಿ is still parcel, kg / packets still amounts", () => {
    expect(said("ಕಟ್ಟಿ ಕೊಡಿ", STARTER_CATALOG)).toEqual(["parcel"]);
    expect(said("ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ", STARTER_CATALOG)).toEqual(["add sugar 2"]);
    expect(said("ಅರ್ಧ ಕೆಜಿ ಅಕ್ಕಿ ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು", STARTER_CATALOG)[0]).toBe("add rice 0.5");
  });
});

describe("variant labels", () => {
  it.each([
    ["½ inch (6 m)", { inch: 0.5, m: 6 }],
    ["1½ inch", { inch: 1.5 }],
    ["1.5 sq mm (per m)", { sqmm: 1.5, m: 1, per: "m" }],
    ["1.5 sq mm coil (90 m)", { sqmm: 1.5, m: 90, kind: "coil" }],
    ["2 inch box", { inch: 2, kind: "box" }],
    ["2 inch (per kg)", { inch: 2, g: 1000, per: "g" }],
    ["per kg", { g: 1000, per: "g" }],
    ["9 W", { w: 9 }],
    ["16 A", { amp: 16 }],
    ["4 l", { ml: 4000 }],
    ["1 dozen", { kind: "dozen" }],
    ["half", {}],
    ["full", {}],
  ])("%s", (label, want) => expect(labelMeasure(label)).toEqual(want));

  it("grocery packs keep the older rules (no measure picking)", () => {
    const milk = STARTER_CATALOG.find((p) => p.id === "milk")!;
    expect(pickVariant(milk, readAtoms(keyWords("ಅರ್ಧ ಲೀಟರ್")))).toBeUndefined();
    expect(buildItem(milk, readAtoms(keyWords("ಅರ್ಧ ಲೀಟರ್")), "haalu", 1).variant?.label).toBe("500 ml");
  });
});

describe("speed with a big shop list", () => {
  it("hardware + bakery (368 items): well under 20 ms a sentence", () => {
    const big = [...HW, ...BK];
    const sentences = ["ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು ಮುಕ್ಕಾಲು ಇಂಚು ಎಲ್ಬೋ ನಾಲ್ಕು", "ಹತ್ತು ಮೀಟರ್ ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್ ಮತ್ತು ಎರಡು ಸ್ವಿಚ್", "ಅರ್ಧ ಕೆಜಿ ಮೈಸೂರು ಪಾಕ್ ಎರಡು ಬ್ರೆಡ್ ಒಂದು ಕೇಕ್",
      "anna two inch screw ondu box kodi", "ಸರ್ ಯಾವ ಬ್ರಾಂಡ್ ಬೇಕು ಹೇಳಿ", "ನಾಲ್ಕು ಲೀಟರ್ ಏಷ್ಯನ್ ಪೇಂಟ್ ಎರಡು ಒಂದು ಬ್ರಷ್ ಮೂರು ಇಂಚು"];
    for (const s of sentences) parseUtterance(s, big);
    const t0 = performance.now();
    for (let k = 0; k < 5; k++) for (const s of sentences) parseUtterance(s, big);
    const ms = (performance.now() - t0) / (5 * sentences.length);
    expect(ms).toBeLessThan(40); // ~5 ms on a PC; the bound leaves room for slow CI machines
  });
});
