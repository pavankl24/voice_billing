import { describe, expect, it } from "vitest";
import { STARTER_CATALOG } from "./catalog";
import { parseItemsCommand } from "./itemsVoice";

const p = (t: string) => parseItemsCommand(t, STARTER_CATALOG);

describe("Items page voice", () => {
  it("sets a loose price", () => {
    const c = p("sakkare bele nalavattaidu");
    expect(c?.type === "setPrice" && [c.product.id, c.price]).toEqual(["sugar", 45]);
  });
  it("sets a loose price with 'kg ge'", () => {
    const c = p("akki kg ge aivattu entu rupayi");
    expect(c?.type === "setPrice" && [c.product.id, c.price]).toEqual(["rice", 58]);
  });
  it("sets a pack size price", () => {
    const c = p("cothas ainooru gram munnooru hattu");
    expect(c?.type === "setPrice" && [c.product.id, c.variant?.label, c.price]).toEqual(["cothas", "500 g", 310]);
  });
  it("asks the size when a packed item has many", () => {
    const c = p("cothas munnooru hattu");
    expect(c?.type === "setPrice" && c.needsSize).toBe(true);
  });
  it("asks the price", () => {
    const c = p("togari bele eshtu");
    expect(c?.type === "ask" && c.product.id).toBe("toor-dal");
  });
  it("adds a new loose item", () => {
    const c = p("hosa product kadle beeja nooru nalavattu rupayi kg");
    expect(c?.type === "new" && [c.draft.name, c.draft.type, c.draft.price, c.draft.unit]).toEqual(["Kadle Beeja", "loose", 140, "kg"]);
  });
  it("adds a new packed item", () => {
    const c = p("hosa product sundrop oil ondu litre packet nooru aravattu rupayi");
    expect(c?.type === "new" && [c.draft.type, c.draft.variants?.[0].label, c.draft.variants?.[0].size, c.draft.variants?.[0].price]).toEqual([
      "packed", "1 litre", 1000, 160,
    ]);
  });
  it("keeps a Kannada name", () => {
    const c = p("ಹೊಸ ಸಾಮಾನು ಹುರಿಗಡಲೆ ನೂರು ರೂಪಾಯಿ");
    expect(c?.type === "new" && [c.draft.kn, c.draft.price]).toEqual(["ಹುರಿಗಡಲೆ", 100]);
  });
  it("opens the scanner", () => {
    expect(p("scan maadi")?.type).toBe("scan");
  });
  it("ignores other talk", () => {
    expect(p("nale banni")).toBeNull();
  });
});
