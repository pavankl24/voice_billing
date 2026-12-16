import { describe, expect, it } from "vitest";
import { variantFromSpeech } from "./billing";
import { STARTER_CATALOG } from "./catalog";
import { parseUtterance } from "./parser";

const surf = STARTER_CATALOG.find((p) => p.id === "surf")!;
const label = (t: string) => variantFromSpeech(surf, t)?.label;

describe("Surf Excel is heard and asks for its size", () => {
  it.each(["ಸರ್ಫ್ ಎಕ್ಸೆಲ್", "surf excel", "ondu surf excel"])("%s adds Surf Excel waiting for a size", (t) => {
    const add = parseUtterance(t, STARTER_CATALOG).actions.find((a) => a.type === "add");
    expect(add?.type === "add" && add.item.product.id).toBe("surf");
    expect(add?.type === "add" && add.item.needsVariant).toBe(true);
  });
  it("a size said with it needs no question", () => {
    const add = parseUtterance("ondu kg surf excel", STARTER_CATALOG).actions.find((a) => a.type === "add");
    expect(add?.type === "add" && add.item.variant?.label).toBe("1 kg");
  });
});

describe("answering 'which size?' by voice", () => {
  it.each([
    ["ondu kg", "1 kg"],
    ["ಒಂದು ಕೆಜಿ", "1 kg"],
    ["1 kg", "1 kg"],
    ["ainooru gram", "500 g"],
    ["ಐನೂರು ಗ್ರಾಂ", "500 g"],
    ["ainooru", "500 g"],
    ["eppattu rupayi", "500 g"],
    ["135", "1 kg"],
    ["chikkadu", "500 g"],
    ["ದೊಡ್ಡದು", "1 kg"],
  ])("%s → %s", (t, want) => {
    expect(label(t)).toBe(want);
  });
  it.each(["haalu", "eradu", "hmm", ""])("%s picks nothing", (t) => {
    expect(label(t)).toBeUndefined();
  });
});
