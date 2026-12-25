import { describe, expect, it } from "vitest";
import { clipsForTraining, type AudioClip, type LearnRecord } from "../ml/learning";
import { findProducts, parseUtterance } from "./parser";
import { keyWords } from "./kannada";
import { clipText, readSaid } from "./sayItem";
import type { Product } from "./types";

const loose = (id: string, name: string, kn: string, aliases: string[] = []): Product => ({ id, name, kn, aliases: [kn, ...aliases].filter(Boolean), type: "loose", unit: "kg", price: 50 });
const pack = (id: string, name: string, kn: string, aliases: string[] = []): Product => ({
  id, name, kn, aliases: [kn, ...aliases].filter(Boolean), type: "packed", variants: [{ id: `${id}-0`, label: "1 l", size: 1000, price: 160 }], defaultVariantId: `${id}-0`,
});
const shop = [loose("sugar", "Sugar", "ಸಕ್ಕರೆ", ["sakkare", "cheeni"]), loose("rice", "Rice", "ಅಕ್ಕಿ", ["akki"])];

describe("say it your way", () => {
  it("takes the shop's word without the amount", () => {
    expect(readSaid("ondu Gold Winner", shop)).toEqual({ ok: true, said: { word: "Gold Winner", heard: "ondu Gold Winner" } });
    expect(readSaid("  ಎರಡು ಪ್ಯಾಕೆಟ್  ಗೋಲ್ಡಿನ್ನರ್ ಕೊಡಿ ", shop)).toMatchObject({ ok: true, said: { word: "ಗೋಲ್ಡಿನ್ನರ್" } });
  });

  it("refuses an amount or a command alone, and a word that names another item", () => {
    expect(readSaid("ondu kg", shop)).toEqual({ ok: false, why: "noName" });
    expect(readSaid("bill total", shop)).toEqual({ ok: false, why: "noName" });
    expect(readSaid("", shop)).toEqual({ ok: false, why: "noName" });
    expect(readSaid("ondu kg cheeni", shop)).toMatchObject({ ok: false, why: "taken", by: { id: "sugar" } });
  });

  it("billing knows the item by that word", () => {
    const r = readSaid("ondu yellow enne", shop);
    if (!r.ok) throw new Error(r.why);
    const before = pack("gold", "Gold Winner", "ಗೋಲ್ಡ್ ವಿನ್ನರ್");
    const after = { ...before, aliases: [...before.aliases, r.said.word], said: [r.said.word] };
    expect(findProducts(keyWords("eradu yellow enne"), [...shop, before])).toEqual([]);
    const adds = parseUtterance("eradu yellow enne", [...shop, after]).actions.filter((a) => a.type === "add");
    expect(adds).toMatchObject([{ item: { product: { id: "gold" }, qty: 2 } }]);
  });

  it("a recording of the item's own name is saved with its proper spelling, another word as said", () => {
    expect(clipText({ word: "ಗೋಲ್ಡ್ ವಿನರ್", heard: "ಒಂದು ಗೋಲ್ಡ್ ವಿನರ್" }, "ಗೋಲ್ಡ್ ವಿನ್ನರ್")).toBe("ಒಂದು ಗೋಲ್ಡ್ ವಿನ್ನರ್");
    expect(clipText({ word: "ಚೀನಿ", heard: "ಒಂದು ಕೆಜಿ ಚೀನಿ" }, "ಸಕ್ಕರೆ")).toBe("ಒಂದು ಕೆಜಿ ಚೀನಿ");
    expect(clipText({ word: "Gold Winner", heard: "ondu Gold Winner" }, "")).toBe("ondu Gold Winner");
  });
});

describe("voice clips for training", () => {
  it("item names always count; a billing sentence only once its bill was saved as heard", () => {
    const clip = (id: string, rec?: string) => ({ id, rec }) as AudioClip;
    const rec = (id: string, outcome: LearnRecord["outcome"]) => ({ id, outcome }) as LearnRecord;
    const clips = [clip("name"), clip("good", "a"), clip("fixed", "b"), clip("open", "c"), clip("lost", "x")];
    const records = [rec("a", "confirmed"), rec("b", "corrected"), rec("c", "pending")];
    expect(clipsForTraining(clips, records).map((c) => c.id)).toEqual(["name", "good"]);
  });
});
