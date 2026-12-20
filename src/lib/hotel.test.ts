// Hotel billing by the rules (no model): the veg hotel pack, dish orders, half/full
// plates, parcel, "more / less" changes against the bill, and rupees for an item
// with no price yet.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { VEG_HOTEL_PACK } from "../data/packs/vegHotel";
import { hasKannada } from "./kannada";
import { PARCEL_ID } from "./parcel";
import { buildItem, findProducts, PARCEL_PRODUCT_ID, parseUtterance, readAtoms, resolveChanges, type Action } from "./parser";
import { STARTER_CATALOG } from "./catalog";
import { keyWords } from "./kannada";
import { packItemToProduct } from "./shopSetup";
import type { BillLine, Product } from "./types";

beforeAll(() => {
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
});

const HOTEL: Product[] = VEG_HOTEL_PACK.map((i) => packItemToProduct(i, i.id));
const byId = (id: string) => HOTEL.find((p) => p.id === id)!;
const short = (id: string) => id.replace(/^vh-/, "");

function said(text: string, catalog: Product[] = HOTEL): string[] {
  return parseUtterance(text, catalog).actions.map((a) => {
    if (a.type === "add" || a.type === "setQty") {
      const v = a.item.variant?.label;
      return `${a.type} ${short(a.item.product.id)} ${a.item.qty}${v === "half" || v === "full" ? " " + v : ""}`;
    }
    if (a.type === "remove") return `remove ${short(a.product.id)}`;
    if (a.type === "parcel") return `parcel ${a.on ? "on" : "off"}`;
    if (a.type === "changeQty") return `${a.sign > 0 ? "more" : "less"} ${a.product ? short(a.product.id) : "last"}`;
    return a.type;
  });
}

describe("veg hotel pack", () => {
  it("is a full darshini list with Kannada names and no prices", () => {
    expect(VEG_HOTEL_PACK.length).toBeGreaterThanOrEqual(150);
    const ids = new Set(VEG_HOTEL_PACK.map((i) => i.id));
    expect(ids.size).toBe(VEG_HOTEL_PACK.length);
    const popular = VEG_HOTEL_PACK.filter((i) => i.popular).length;
    expect(popular).toBeGreaterThanOrEqual(40);
    expect(popular).toBeLessThanOrEqual(60);
    for (const i of VEG_HOTEL_PACK) {
      expect(hasKannada(i.kn), i.en).toBe(true);
      expect(i.type).toBe("packed");
      expect(i.sizes?.length, i.en).toBeGreaterThan(0);
      expect(/₹|\d+\s*rs/i.test(JSON.stringify(i)), i.en).toBe(false);
    }
    const cats = new Set(VEG_HOTEL_PACK.map((i) => i.category));
    for (const c of ["Breakfast", "Dosa", "Meals and rice", "North Indian", "Chinese", "Snacks", "Hot drinks", "Sweets", "Extras"]) expect(cats.has(c)).toBe(true);
  });

  it("every name of every dish finds that dish ('ಎರಡು <name>' = 2 of it)", () => {
    const wrong: string[] = [];
    for (const it of VEG_HOTEL_PACK) {
      for (const name of [it.kn, it.knLatin, it.en, it.hi, ...it.aliases]) {
        const a = parseUtterance(`ಎರಡು ${name}`, HOTEL).actions;
        if (!(a.length === 1 && a[0].type === "add" && a[0].item.product.id === it.id && a[0].item.qty === 2)) wrong.push(`${it.en}: ${name}`);
      }
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it("half and full dishes become two plates; the rest one", () => {
    expect(byId("vh-meals").variants?.map((v) => v.label)).toEqual(["half", "full"]);
    expect(byId("vh-idli").variants?.length).toBe(1);
  });
});

describe("hotel orders", () => {
  it.each([
    ["ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ", ["add masala-dosa 2", "add filter-coffee 1"]],
    ["two idli vada", ["add idli-vada 2"]],
    ["ಮೂರು ಪ್ಲೇಟ್ ಇಡ್ಲಿ", ["add idli 3"]],
    ["ಒಂದು ಪ್ಲೇಟ್ ಇಡ್ಲಿ ವಡೆ", ["add idli-vada 1"]],
    ["ಎರಡು ಇಡ್ಲಿ ಒಂದು ವಡೆ", ["add idli 2", "add medu-vada 1"]],
    ["set dosa ondu vada sambar eradu", ["add set-dosa 1", "add sambar-vada 2"]],
    ["ಎರಡು ಕಪ್ ಕಾಫಿ", ["add filter-coffee 2"]],
    ["ಪ್ಲೇಟ್ ಇಡ್ಲಿ", ["add idli 1"]],
    // half / full
    ["ಹಾಫ್ ಮೀಲ್ಸ್", ["add meals 1 half"]],
    ["full meals", ["add meals 1 full"]],
    ["ಫುಲ್ ಮೀಲ್ಸ್", ["add meals 1 full"]],
    ["ಎರಡು ಮೀಲ್ಸ್", ["add meals 2 full"]],
    ["ಎರಡು ಹಾಫ್ ಬಿರಿಯಾನಿ", ["add veg-biryani 2 half"]],
    ["ಎರಡು ಫುಲ್ ಬಿರಿಯಾನಿ", ["add veg-biryani 2 full"]],
    ["ಅರ್ಧ ಪ್ಲೇಟ್ ಫ್ರೈಡ್ ರೈಸ್", ["add veg-fried-rice 1 half"]],
    ["ಎರಡು ಪ್ಲೇಟ್ ಹಾಫ್ ನೂಡಲ್ಸ್", ["add veg-noodles 2 half"]],
    ["ಮೀಲ್ಸ್ ಹಾಫ್ ಎರಡು", ["add meals 2 half"]],
    // casual endings
    ["ಎರಡು ಇಡ್ಲಿ ಕೊಡಪ್ಪ", ["add idli 2"]],
    ["ಒಂದು ಕಾಫಿ ತಗೊಂಡು ಬಾ", ["add filter-coffee 1"]],
    ["ಕಾಫಿ ಕೊಡೋ", ["add filter-coffee 1"]],
  ])("%s", (text, want) => expect(said(text)).toEqual(want));

  it("only the shop's ticked dishes are heard", () => {
    const ticked = HOTEL.filter((p) => VEG_HOTEL_PACK.find((i) => i.id === p.id)?.popular);
    expect(said("ಎರಡು ಮಸಾಲೆ ದೋಸೆ", ticked)).toEqual(["add masala-dosa 2"]);
    expect(said("ಎರಡು ಪನೀರ್ ಟಿಕ್ಕಾ", ticked)).toEqual([]);
  });
});

describe("parcel", () => {
  it.each([
    ["ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ ಪಾರ್ಸೆಲ್", ["add masala-dosa 2", "add filter-coffee 1", "parcel on"]],
    ["ಪಾರ್ಸೆಲ್ ಎರಡು ಇಡ್ಲಿ", ["add idli 2", "parcel on"]],
    ["ಪಾರ್ಸೆಲ್", ["parcel on"]],
    ["parcel maadi", ["parcel on"]],
    ["ಎರಡು ಇಡ್ಲಿ ಪಾರ್ಸೆಲ್ ಮಾಡಿ", ["add idli 2", "parcel on"]], // "maadi" goes with parcel: not a change of amount
    ["ಕಟ್ಟಿ ಕೊಡಿ", ["parcel on"]],
    ["kattu kodi", ["parcel on"]],
    ["two tea take away", ["add tea 2", "parcel on"]],
    ["packing", ["parcel on"]],
    ["ಇಲ್ಲೇ ತಿಂತಾರೆ", ["parcel off"]],
    ["ille tintare", ["parcel off"]],
    ["eat here", ["parcel off"]],
    ["dine in", ["parcel off"]],
    ["parcel beda", ["parcel off"]],
    ["ಪಾರ್ಸೆಲ್ ಬೇಡ", ["parcel off"]],
    ["ಎರಡು ಟೀ ಪಾರ್ಸೆಲ್ ಬೇಡ", ["add tea 2", "parcel off"]], // "beda" is about the parcel, the tea stays
    ["ಪಾರ್ಸೆಲ್ ರೆಡಿನಾ", []], // asking, not ordering
  ])("%s", (text, want) => expect(said(text)).toEqual(want));

  it("a bunch is not a parcel: 'ಒಂದು ಕಟ್ಟು ಕೊತ್ತಂಬರಿ'", () => {
    expect(said("ಒಂದು ಕಟ್ಟು ಕೊತ್ತಂಬರಿ", STARTER_CATALOG)).not.toContain("parcel on");
  });

  it("the parcel charge line is never matched as an item", () => {
    expect(PARCEL_PRODUCT_ID).toBe(PARCEL_ID);
    const charge: Product = { id: PARCEL_ID, name: "Parcel charge", kn: "ಪಾರ್ಸೆಲ್ ಶುಲ್ಕ", aliases: [], type: "packed", variants: [{ id: "p0", label: "parcel", size: 0, price: 10 }] };
    expect(findProducts(keyWords("parcel charge"), [charge])).toEqual([]);
    expect(findProducts(keyWords("ಪಾರ್ಸೆಲ್ ಶುಲ್ಕ"), [charge])).toEqual([]);
  });
});

// ── more / less against the bill ──
const line = (productId: string, qty: number, extra: Partial<BillLine> = {}): BillLine => ({
  id: `${productId}-line`, productId, qty, rate: 50, amount: qty * 50, heard: "", check: false, ...extra,
});
const sugar = STARTER_CATALOG.find((p) => p.id === "sugar")!;
function resolved(text: string, lines: BillLine[], catalog: Product[] = STARTER_CATALOG): string[] {
  return resolveChanges(parseUtterance(text, catalog).actions, lines, catalog).map((a: Action) =>
    a.type === "add" || a.type === "setQty"
      ? `${a.type} ${short(a.item.product.id)} ${a.item.qty}${a.item.variant ? " " + a.item.variant.label : ""}`
      : a.type === "remove"
        ? `remove ${short(a.product.id)}`
        : a.type,
  );
}

describe("more / less (companion phrases)", () => {
  it("'ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ' adds 1 kg to the rice on the bill (was: set to 1 kg)", () => {
    expect(resolved("ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", [line("rice", 2)])).toEqual(["setQty rice 3"]);
  });
  it("still sets when it says a new amount: 'ಅಕ್ಕಿ ಅರ್ಧ ಕೆಜಿ ಮಾಡೋ ಹಿಂಗೆ ಮಾಡಿ'", () => {
    expect(resolved("ಅಕ್ಕಿ ಅರ್ಧ ಕೆಜಿ ಮಾಡೋ ಹಿಂಗೆ ಮಾಡಿ", [line("rice", 2)])).toEqual(["setQty rice 0.5"]);
  });
  it("still removes: 'ಸಕ್ಕರೆ ಬೇಡ ಅಂತೆ ತೆಗೆದುಬಿಡು'", () => {
    expect(resolved("ಸಕ್ಕರೆ ಬೇಡ ಅಂತೆ ತೆಗೆದುಬಿಡು", [line("sugar", 1)])).toEqual(["remove sugar"]);
    expect(resolved("ಸಕ್ಕರೆ ತೆಗೆದುಬಿಡು", [line("sugar", 1)])).toEqual(["remove sugar"]);
  });
  it("'ಹಾಲು ಇನ್ನೊಂದು ಹಾಕು': one more packet of the same size", () => {
    expect(resolved("ಹಾಲು ಇನ್ನೊಂದು ಹಾಕು", [line("milk", 1, { variantId: "milk-1" })])).toEqual(["add milk 1 1 litre"]);
    expect(resolved("ಹಾಲು ಇನ್ನೊಂದು ಹಾಕು", [])).toEqual(["add milk 1 500 ml"]);
  });
  it("less: 'ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ', to nothing removes", () => {
    expect(resolved("ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ", [line("sugar", 2)])).toEqual(["setQty sugar 1.5"]);
    expect(resolved("ಸಕ್ಕರೆ ಒಂದು ಕೆಜಿ ಕಡಿಮೆ ಮಾಡಿ", [line("sugar", 1)])).toEqual(["remove sugar"]);
    expect(resolved("ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ", [])).toEqual([]);
  });
  it("no item named: the last line ('ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ', 'ಅದೇ ಇನ್ನೊಂದು ಕೊಡಿ')", () => {
    expect(resolved("ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", [line("sugar", 1), line("rice", 2)])).toEqual(["setQty rice 3"]);
    expect(resolved("ಅದೇ ಇನ್ನೊಂದು ಕೊಡಿ", [line("vh-meals", 1, { variantId: "vh-meals-0" })], HOTEL)).toEqual(["add meals 1 half"]);
  });
  it("the parcel line is never 'the last item'", () => {
    const lines = [line("rice", 2), line(PARCEL_ID, 1)];
    expect(resolved("ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", lines)).toEqual(["setQty rice 3"]);
    // "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" (the model's setLastQty)
    const last = resolveChanges([{ type: "setLastQty", atoms: readAtoms(keyWords("ಅರ್ಧ kg")) }], lines, STARTER_CATALOG);
    expect(last.map((a) => (a.type === "setQty" ? `${a.item.product.id} ${a.item.qty}` : a.type))).toEqual(["rice 0.5"]);
  });
  it("hotel: 'ಇನ್ನೊಂದು ಕಾಫಿ', 'ಇನ್ನು ಎರಡು ಇಡ್ಲಿ', 'ಒಂದು ಇಡ್ಲಿ ಕಮ್ಮಿ ಮಾಡಿ'", () => {
    const coffee = line("vh-filter-coffee", 2, { variantId: "vh-filter-coffee-0" });
    const idli = line("vh-idli", 3, { variantId: "vh-idli-0" });
    expect(resolved("ಇನ್ನೊಂದು ಕಾಫಿ", [coffee], HOTEL)).toEqual(["add filter-coffee 1 1 cup"]);
    expect(resolved("ಇನ್ನು ಎರಡು ಇಡ್ಲಿ", [idli], HOTEL)).toEqual(["add idli 2 1 plate"]);
    expect(resolved("ಒಂದು ಇಡ್ಲಿ ಕಮ್ಮಿ ಮಾಡಿ", [idli], HOTEL)).toEqual(["setQty idli 2 1 plate"]);
  });
  it("not a change: price talk, talk, less sugar in the coffee, 'one more minute'", () => {
    expect(said("ಸಕ್ಕರೆ ಬೆಲೆ ಕಮ್ಮಿ ಮಾಡಿ", STARTER_CATALOG)).toEqual([]);
    expect(said("ಸಕ್ಕರೆ ಬೆಲೆ ಜಾಸ್ತಿ ಆಗಿದೆ", STARTER_CATALOG)).toEqual([]);
    expect(said("haalu innu bandilla", STARTER_CATALOG)).toEqual([]);
    expect(said("ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಕಮ್ಮಿ")).toEqual(["add filter-coffee 1"]);
    expect(said("ಕಾಫಿ ಒಂದು ಸಕ್ಕರೆ ಕಮ್ಮಿ")).toEqual(["add filter-coffee 1"]);
    expect(said("ಇನ್ನೊಂದು ನಿಮಿಷ")).toEqual([]);
    expect(said("ಇನ್ನು ಹತ್ತು ರೂಪಾಯಿ ಕೊಡಿ", STARTER_CATALOG)).toEqual([]);
    expect(said("ಸಕ್ಕರೆ ಕಮ್ಮಿ ಮಾಡಿ", STARTER_CATALOG)).toEqual([]); // how much less? not said
  });
});

describe("rupees for an item with no price yet", () => {
  const noPrice: Product = { ...STARTER_CATALOG.find((p) => p.id === "coriander")!, price: 0 };
  it("'hattu rupayi kothambari' is ₹10 worth (byAmount, rupees kept in qty), never 10 kg", () => {
    const a = parseUtterance("hattu rupayi kothambari", [noPrice]).actions[0];
    expect(a.type).toBe("add");
    if (a.type !== "add") return;
    expect(a.item.byAmount).toBe(true);
    expect(a.item.qty).toBe(10);
    expect(a.item.sure).toBe(false);
    const undef = buildItem({ ...noPrice, price: undefined }, readAtoms(keyWords("ಹತ್ತು ರೂಪಾಯಿ")), "", 1);
    expect([undef.byAmount, undef.qty]).toEqual([true, 10]);
  });
  it("with a price it is still rupees / price", () => {
    const a = buildItem(sugar, readAtoms(keyWords("ಐವತ್ತು ರೂಪಾಯಿ")), "", 1);
    expect([a.byAmount, Math.round(a.qty * 1000) / 1000]).toEqual([true, 1.111]);
  });
  it("more rupees on a no-price line: its own ₹ line, no NaN", () => {
    const l = line("coriander", 10, { rate: 0, amount: 0, byAmount: true });
    const out = resolveChanges(parseUtterance("ಕೊತ್ತಂಬರಿ ಇನ್ನು ಹತ್ತು ರೂಪಾಯಿ", [noPrice]).actions, [l], [noPrice]);
    expect(out.map((a) => (a.type === "add" ? [a.item.qty, a.item.byAmount] : a.type))).toEqual([[10, true]]);
  });
});
