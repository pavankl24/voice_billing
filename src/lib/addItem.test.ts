// The + sheet: saying a price, the spoken name for "Create new", barcode sizes.
import { describe, expect, it } from "vitest";
import { spokenName } from "./catalogSearch";
import { readPriceSpeech } from "./itemsVoice";
import { sizeLabel } from "./openFoodFacts";

describe("saying the price", () => {
  it.each([
    ["nalavattaidu", { price: 45 }],
    ["ನಲವತ್ತೈದು", { price: 45 }],
    ["45", { price: 45 }],
    ["45 rupayi", { price: 45 }],
    ["45 per kg", { price: 45, perUnit: "kg" }],
    ["kg ge 45", { price: 45, perUnit: "kg" }],
    ["45 kg", { price: 45, perUnit: "kg", size: 1000 }],
    ["ondu litre nooru aravattu", { price: 160, perUnit: "litre", size: 1000 }],
    ["ainooru gram eppattu", { price: 70, size: 500 }],
    ["ಐನೂರು ಗ್ರಾಂ ಎಪ್ಪತ್ತು", { price: 70, size: 500 }],
    ["nooru rupayi sari", { price: 100, save: true }],
  ])("%s", (t, want) => {
    expect(readPriceSpeech(t)).toMatchObject(want);
  });

  it("sari / haudu saves, beda goes back", () => {
    expect(readPriceSpeech("sari").save).toBe(true);
    expect(readPriceSpeech("ಹೌದು").save).toBe(true);
    expect(readPriceSpeech("beda").back).toBe(true);
    expect(readPriceSpeech("ಬೇಡ").back).toBe(true);
  });

  it("no number, no price", () => {
    expect(readPriceSpeech("kadle beeja").price).toBeUndefined();
  });
});

describe("the name to create when nothing matches", () => {
  it.each([
    ["hosa product kadle beeja nooru rupayi", "kadle beeja"],
    ["ondu surf excel kodi", "surf excel"],
    ["ಹೆಸರು ಕಾಳು", "ಹೆಸರು ಕಾಳು"],
    ["ಎರಡು ಕೆಜಿ ಬೆಲ್ಲ", "ಬೆಲ್ಲ"],
    ["MTR badam drink", "MTR badam drink"],
  ])("%s → %s", (t, want) => {
    expect(spokenName(t)).toBe(want);
  });
});

describe("pack size from the barcode database", () => {
  it.each([
    ["500 G", "500 g"],
    ["500g", "500 g"],
    ["1 Ltr", "1 l"],
    ["200 ML", "200 ml"],
    ["1 kg", "1 kg"],
    ["1.5 L", "1.5 l"],
    ["", undefined],
  ])("%s → %s", (q, want) => {
    expect(sizeLabel(q)).toBe(want);
  });
});
