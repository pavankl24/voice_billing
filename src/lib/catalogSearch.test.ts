import { describe, expect, it } from "vitest";
import { MASTER_CATALOG } from "../data/masterCatalog";
import { STARTER_CATALOG } from "./catalog";
import { inShop, searchCatalog, searchShop, sizeFromLabel } from "./catalogSearch";

const top = (q: string) => searchCatalog(q, 5)[0]?.item.en;

describe("common-items list", () => {
  it("has about 200 items with unique ids and Kannada names", () => {
    expect(MASTER_CATALOG.length).toBeGreaterThan(180);
    expect(new Set(MASTER_CATALOG.map((c) => c.id)).size).toBe(MASTER_CATALOG.length);
    for (const c of MASTER_CATALOG) expect(c.kn).toMatch(/[ಀ-೿]/);
  });
});

describe("search by spoken name (Kannada, Kanglish, English, Hindi)", () => {
  it.each([
    ["ತೊಗರಿ ಬೇಳೆ", "Toor Dal"],
    ["togari bele", "Toor Dal"],
    ["toor dal", "Toor Dal"],
    ["arhar dal", "Toor Dal"],
    ["ಕಡಲೆ ಬೀಜ", "Groundnut"],
    ["kadle beeja", "Groundnut"],
    ["ಗೋಧಿ ಹಿಟ್ಟು", "Wheat Flour (Atta)"],
    ["atta", "Wheat Flour (Atta)"],
    ["ಅವಲಕ್ಕಿ", "Poha (Avalakki)"],
    ["poha", "Poha (Avalakki)"],
    ["ಸರ್ಫ್ ಎಕ್ಸೆಲ್", "Detergent Powder"],
    ["ಈರುಳ್ಳಿ", "Onion"],
    ["pyaz", "Onion"],
    ["ಬೆಳ್ಳುಳ್ಳಿ", "Garlic"],
    ["ಸೂರ್ಯಕಾಂತಿ ಎಣ್ಣೆ", "Sunflower Oil"],
    ["gold winner", "Sunflower Oil"],
    ["ಊದುಬತ್ತಿ", "Agarbatti"],
    ["hosa product ಹೆಸರು ಕಾಳು", "Green Gram"],
    ["ondu kg sakkare beku", "Sugar"],
    ["cheeni", "Sugar"],
    ["ಮೊಸರು", "Curd"],
    ["ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು", "Coriander Leaves"],
  ])("%s → %s", (q, want) => {
    expect(top(q)).toBe(want);
  });

  it("forgives spelling: akki / aki / akkee all find rice", () => {
    for (const q of ["akki", "aki", "akkee", "ಅಕ್ಕಿ", "chawal"]) expect(top(q)).toBe("Rice");
  });

  it("nothing for chatter or empty speech", () => {
    expect(searchCatalog("", 5)).toEqual([]);
    expect(searchCatalog("ondu eradu", 5)).toEqual([]);
    expect(top("ninna maga yelli")).toBeUndefined();
  });

  it("skips items the shop already has", () => {
    const hits = searchCatalog("sakkare", 5, (c) => inShop(c, STARTER_CATALOG));
    expect(hits.map((h) => h.item.en)).not.toContain("Sugar");
  });
});

describe("search the shop's own list", () => {
  it("finds what the shop already sells", () => {
    expect(searchShop("ಸಕ್ಕರೆ", STARTER_CATALOG)[0]?.item.name).toBe("Sugar");
    expect(searchShop("surf excel", STARTER_CATALOG)[0]?.item.id).toBe("surf");
  });
  it("does not claim a different item: garlic is not onion", () => {
    expect(searchShop("ಬೆಳ್ಳುಳ್ಳಿ", STARTER_CATALOG)).toEqual([]);
    expect(searchCatalog("ಬೆಳ್ಳುಳ್ಳಿ", 1)[0]?.item.en).toBe("Garlic");
  });
});

describe("pack size labels", () => {
  it.each([["500 g", 500], ["1 kg", 1000], ["1 l", 1000], ["200 ml", 200], ["1 pack", 0], ["6 pc", 0]] as const)(
    "%s → %d",
    (l, n) => expect(sizeFromLabel(l)).toBe(n),
  );
});
