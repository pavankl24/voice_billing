// Setting up a shop from the ready lists: list item → the shop's product, no
// duplicates, sample items replaced at first run, prices, and old phones' settings.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MASTER_CATALOG } from "../data/masterCatalog";
import type { PackItem } from "../data/packs";
import { GROCERY_CATEGORIES, GROCERY_PACK, GROCERY_POPULAR } from "../data/packs/grocery";
import { addItem, startSession } from "./billing";
import { STARTER_CATALOG } from "./catalog";
import { parseUtterance } from "./parser";
import {
  billNewItem, isUntouchedStarter, lineNeedsPrice, mergePackItems, missingPrice, packItemToProduct, priceLine,
  savePrices, shopTypesOf, suggestNewItem,
} from "./shopSetup";
import { DEFAULT_SETTINGS, getState, resetAll, setState } from "./store";
import type { Product, Settings } from "./types";

// the store saves to the phone; here it only needs somewhere to put its timers and data
vi.stubGlobal("window", globalThis);
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const byId = (id: string) => GROCERY_PACK.find((c) => c.id === id)!;

const dosa: PackItem = {
  id: "masala-dosa", en: "Masala Dosa", kn: "ಮಸಾಲೆ ದೋಸೆ", knLatin: "masale dose", hi: "masala dosa",
  aliases: ["masala dose", "masal dosa"], type: "packed", category: "Breakfast", popular: true, countUnit: "plate",
};

describe("list item → the shop's product", () => {
  it("loose items are sold per kg or litre, with no price", () => {
    const p = packItemToProduct(byId("toor-dal"));
    expect(p).toMatchObject({ id: "c-toor-dal", name: "Toor Dal", kn: "ತೊಗರಿ ಬೇಳೆ", type: "loose", unit: "kg", price: 0, catalogId: "toor-dal" });
    expect(p.aliases).toEqual(expect.arrayContaining(["ತೊಗರಿ ಬೇಳೆ", "togari bele", "arhar dal", "tur dal"]));
    expect(p.variants).toBeUndefined();
    expect(packItemToProduct(byId("groundnut-oil")).unit).toBe("litre");
  });

  it("packed items get one pack size per listed size, with sizes read from the label", () => {
    const p = packItemToProduct(byId("sunflower-oil"));
    expect(p.type).toBe("packed");
    expect(p.variants).toEqual([
      { id: "c-sunflower-oil-0", label: "1 l", size: 1000, price: 0 },
      { id: "c-sunflower-oil-1", label: "5 l", size: 5000, price: 0 },
    ]);
    expect(p.defaultVariantId).toBeUndefined(); // two sizes: ask which
    expect(p.price).toBeUndefined();
  });

  it("one pack size is used when none is said", () => {
    const p = packItemToProduct(byId("salt"));
    expect(p.variants).toHaveLength(1);
    expect(p.defaultVariantId).toBe(p.variants![0].id);
  });

  it("dishes sold by count become one size named by the unit: 1 plate", () => {
    const p = packItemToProduct(dosa);
    expect(p.variants).toEqual([{ id: "c-masala-dosa-0", label: "1 plate", size: 0, price: 0 }]);
    expect(p.defaultVariantId).toBe("c-masala-dosa-0");
  });

  it("aliases have no duplicates or blanks", () => {
    const p = packItemToProduct({ ...dosa, aliases: ["masale dose", " ", "MASALE DOSE"] });
    expect(p.aliases).toEqual(["ಮಸಾಲೆ ದೋಸೆ", "masale dose", "masala dosa"]);
  });

  it("a just-converted item is understood by voice once it is the shop's own", () => {
    const p = packItemToProduct(dosa);
    const r = parseUtterance("eradu masale dose", [p]);
    const add = r.actions.find((a) => a.type === "add");
    expect(add && add.type === "add" && add.item.qty).toBe(2);
  });
});

describe("adding picked items without duplicates", () => {
  const shop: Product[] = [{ id: "sugar", name: "Sugar", kn: "ಸಕ್ಕರೆ", aliases: ["sakkare"], type: "loose", unit: "kg", price: 45 }];

  it("skips items the shop has by name, and repeats in the picked list", () => {
    const r = mergePackItems(shop, [byId("sugar"), byId("toor-dal"), byId("toor-dal")]);
    expect(r.added.map((p) => p.id)).toEqual(["c-toor-dal"]);
    expect(r.products.map((p) => p.id)).toEqual(["sugar", "c-toor-dal"]);
    expect(r.products[0].price).toBe(45); // the shop's own item is untouched
  });

  it("skips items added from the list before (same list id)", () => {
    const once = mergePackItems(shop, [byId("toor-dal")]).products;
    expect(mergePackItems(once, [byId("toor-dal")]).added).toEqual([]);
  });

  it("two lists with the same item name add it once (one name = one item for voice)", () => {
    const curdDish: PackItem = { ...dosa, id: "curd-cup", en: "Curd", kn: "ಮೊಸರು", countUnit: "cup" };
    const r = mergePackItems([], [byId("curd"), curdDish]);
    expect(r.added).toHaveLength(1);
  });

  it("an id already taken gets a fresh one", () => {
    const taken: Product[] = [{ id: "c-toor-dal", name: "My dal", kn: "ನನ್ನ ಬೇಳೆ", aliases: [], type: "loose", unit: "kg", price: 150 }];
    const r = mergePackItems(taken, [byId("toor-dal")]);
    expect(r.added).toHaveLength(1);
    expect(r.added[0].id).not.toBe("c-toor-dal");
  });
});

describe("first-run setup replaces the sample items", () => {
  it("knows an untouched sample list, and one the owner changed", () => {
    expect(isUntouchedStarter(structuredClone(STARTER_CATALOG))).toBe(true);
    const changed = structuredClone(STARTER_CATALOG);
    changed[0] = { ...changed[0], price: (changed[0].price ?? 0) + 1 };
    expect(isUntouchedStarter(changed)).toBe(false);
    expect(isUntouchedStarter([...structuredClone(STARTER_CATALOG), packItemToProduct(dosa)])).toBe(false);
  });

  it("keeps a picked sample item's spoken names and pack sizes, without its sample price", () => {
    const r = mergePackItems(structuredClone(STARTER_CATALOG), [byId("sugar"), byId("toor-dal")], { replaceStarter: true });
    expect(r.products.map((p) => p.id)).toEqual(["sugar", "toor-dal"]); // the rest of the samples are gone
    const sugar = r.products[0];
    expect(sugar.price).toBe(0);
    expect(sugar.aliases).toContain("sakkri"); // regional spoken name from the sample list
    expect(sugar.catalogId).toBe("sugar");
    expect(r.products.every(missingPrice)).toBe(true);
  });
});

describe("prices", () => {
  beforeEach(() => resetAll());

  it("missingPrice: no price, or a pack size without one", () => {
    expect(missingPrice(packItemToProduct(byId("toor-dal")))).toBe(true);
    const oil = packItemToProduct(byId("sunflower-oil"));
    oil.variants![0].price = 150;
    expect(missingPrice(oil)).toBe(true);
    oil.variants![1].price = 700;
    expect(missingPrice(oil)).toBe(false);
  });

  it("savePrices fills only what was typed", () => {
    const dal = packItemToProduct(byId("toor-dal"));
    const oil = packItemToProduct(byId("sunflower-oil"));
    setState((s) => ({ ...s, products: [dal, oil] }));
    savePrices({ "c-toor-dal": 160, "c-sunflower-oil/c-sunflower-oil-1": 720, "c-sunflower-oil/c-sunflower-oil-0": 0 });
    const [d, o] = getState().products;
    expect(d.price).toBe(160);
    expect(o.variants!.map((v) => v.price)).toEqual([0, 720]);
  });

  it("an item without a price is billed, shows price?, and typing it once prices the item and its lines", () => {
    const dal = packItemToProduct(byId("toor-dal"));
    setState((s) => ({ ...s, products: [dal] }));
    startSession();
    const line = billNewItem(dal, "eradu kg togari bele")!;
    expect(line.qty).toBe(2);
    expect(line.amount).toBe(0);
    expect(lineNeedsPrice(line, dal)).toBe(true);
    priceLine(line.id, 160);
    expect(getState().products[0].price).toBe(160);
    const now = getState().session.lines[0];
    expect(now.amount).toBe(320);
    expect(lineNeedsPrice(now, getState().products[0])).toBe(false);
  });

  it("a loose item billed by rupees becomes that many rupees' worth once priced", () => {
    const cor = packItemToProduct(byId("coriander-leaves"));
    setState((s) => ({ ...s, products: [cor] }));
    startSession();
    addItem({ product: cor, qty: 10, byAmount: false, sure: true, needsVariant: false, heard: "hattu rupayi kottambari soppu" });
    const id = getState().session.lines[0].id;
    priceLine(id, 80);
    const l = getState().session.lines[0];
    expect(l.byAmount).toBe(true);
    expect(l.amount).toBe(10);
    expect(l.qty).toBe(0.125);
  });

  it("a rupee line from the parser (byAmount, rupees held in qty) becomes that many rupees' worth once priced", () => {
    const cor = packItemToProduct(byId("coriander-leaves"));
    setState((s) => ({ ...s, products: [cor] }));
    startSession();
    addItem({ product: cor, qty: 10, byAmount: true, sure: false, needsVariant: false, heard: "kottambari" });
    const id = getState().session.lines[0].id;
    priceLine(id, 80);
    const l = getState().session.lines[0];
    expect(l.byAmount).toBe(true);
    expect(l.amount).toBe(10);
    expect(l.qty).toBe(0.125);
  });

  it("a dish said with a count goes on the bill as that many plates", () => {
    const p = { ...packItemToProduct(dosa), variants: [{ id: "c-masala-dosa-0", label: "1 plate", size: 0, price: 70 }] };
    setState((s) => ({ ...s, products: [p] }));
    const line = billNewItem(p, "eradu masale dose")!;
    expect(getState().session.status).toBe("active");
    expect(line).toMatchObject({ qty: 2, variantId: "c-masala-dosa-0", amount: 140 });
  });
});

describe("add while billing", () => {
  const shop = [packItemToProduct(byId("sugar"))];
  it("offers a list item the shop doesn't have", () => {
    expect(suggestNewItem("ondu masale dose", [dosa], shop)?.id).toBe("masala-dosa");
    expect(suggestNewItem("ಎರಡು ಕೆಜಿ ತೊಗರಿ ಬೇಳೆ", GROCERY_PACK, shop)?.id).toBe("toor-dal");
  });
  it("never offers what the shop already has, or random talk", () => {
    expect(suggestNewItem("eradu kg sakkare", GROCERY_PACK, shop)).toBeUndefined();
    expect(suggestNewItem("hegiddira swalpa kutkoli", GROCERY_PACK, shop)).toBeUndefined();
  });
});

describe("shop types", () => {
  it("phones set up before shop types existed are grocery shops", () => {
    const old = { shopName: "Sri Lakshmi Stores", setupDone: true } as Partial<Settings>;
    const upgraded: Settings = { ...DEFAULT_SETTINGS, ...old };
    expect(upgraded.shopTypes).toEqual(["grocery"]);
    expect(shopTypesOf(old)).toEqual(["grocery"]);
    expect(shopTypesOf(undefined)).toEqual(["grocery"]);
  });
  it("keeps known types once, drops unknown ones", () => {
    expect(shopTypesOf({ shopTypes: ["veg-hotel", "grocery", "veg-hotel", "medical" as never] })).toEqual(["veg-hotel", "grocery"]);
    expect(shopTypesOf({ shopTypes: [] })).toEqual(["grocery"]);
  });
});

describe("grocery pack", () => {
  it("covers the whole master list, every item in a known section", () => {
    expect(GROCERY_PACK).toHaveLength(MASTER_CATALOG.length);
    for (const c of GROCERY_PACK) expect(GROCERY_CATEGORIES).toContain(c.category);
  });
  it("has 60–80 everyday items ticked, all real list ids", () => {
    const ids = new Set(MASTER_CATALOG.map((c) => c.id));
    for (const id of GROCERY_POPULAR) expect(ids.has(id), id).toBe(true);
    const n = GROCERY_PACK.filter((c) => c.popular).length;
    expect(n).toBeGreaterThanOrEqual(60);
    expect(n).toBeLessThanOrEqual(80);
  });
  it("is sorted by section", () => {
    const order = GROCERY_PACK.map((c) => GROCERY_CATEGORIES.indexOf(c.category));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});
