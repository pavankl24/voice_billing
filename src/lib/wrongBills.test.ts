// Sentences that once put the wrong thing on a bill (found with the owner's second
// recording script), and sentences close to them that must keep working.
// Checked with the rules alone and with the trained model, as on the phone.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { BillLine, Product } from "./types";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { loadPack } = await import("../data/packs");
const { packItemToProduct } = await import("./shopSetup");
const { parsePayment, paysOldBalance, resolveChanges, saysPayMethod } = await import("./parser");
const { NluModel, setModel } = await import("../ml/nlu");
const { understand } = await import("../ml/understand");
type Act = ReturnType<typeof understand>["actions"][number];

const pack = async (t: Parameters<typeof loadPack>[0]) => (await loadPack(t)).map((c) => {
  const p = packItemToProduct(c);
  return p.type === "loose" ? { ...p, price: 100 } : { ...p, variants: p.variants!.map((v) => ({ ...v, price: 10 })) };
});
const grocery = await pack("grocery");
const hotel = await pack("veg-hotel");
const meat = await pack("nonveg-hotel");
const street = await pack("street-food");
const bakery = await pack("bakery");
const veg = await pack("vegetables");
const hardware = await pack("hardware");

/** "Sugar 2", "Toothpaste[100 g] 1", "Rice ₹50"; "?" = yellow */
function show(a: Act): string {
  if (a.type === "add" || a.type === "setQty" || a.type === "swap") {
    const { product: p, variant: v, qty, byAmount, sure, needsVariant } = a.item;
    const size = needsVariant ? "[?]" : v && p.variants!.length > 1 ? `[${v.label}]` : "";
    const head = a.type === "add" ? "" : a.type === "setQty" ? "= " : `${a.from.name} → `;
    return `${head}${p.name}${size} ${byAmount ? `₹${qty * (p.price || 1)}` : qty}${sure ? "" : "?"}`;
  }
  if (a.type === "remove") return `- ${a.product.name}`;
  if (a.type === "setPrice") return `${a.product.name} price ${a.price}`;
  return a.type;
}
const say = (shop: Product[], text: string) => {
  const u = understand(text, shop);
  return u.ignored ? [] : u.actions.map(show);
};
const line = (shop: Product[], name: string, qty: number, size?: string): BillLine => {
  const p = shop.find((x) => x.name === name)!;
  const v = p.variants?.find((x) => (size ? x.label === size : true));
  return { id: name, productId: p.id, variantId: v?.id, qty, rate: 10, amount: qty * 10, byAmount: false, heard: "", check: false } as unknown as BillLine;
};
const onBill = (shop: Product[], text: string, lines: BillLine[]) => resolveChanges(understand(text, shop).actions, lines, shop).map(show);

function cases() {
  it.each<[string, Product[], string, string[]]>([
    // hundreds with "-aa" before the rest
    ["₹130, not ₹30", grocery, "ಹೆಸರು ಬೇಳೆ ಬೆಲೆ ನೂರಾ ಮೂವತ್ತು ಮಾಡಿ", ["Moong Dal price 130"]],
    ["₹125", grocery, "ಅಕ್ಕಿ ಬೆಲೆ ನೂರಾ ಇಪ್ಪತ್ತೈದು ಮಾಡಿ", ["Rice price 125"]],
    ["150 g, not 50 g", grocery, "ನೂರಾ ಐವತ್ತು ಗ್ರಾಂ ಜೀರಿಗೆ", ["Cumin (Jeera) 0.15"]],
    ["ten in English", grocery, "two kg sugar ten rupees coriander", ["Sugar 2", "Coriander Leaves ₹10"]],
    ["two, written 'too'", grocery, "too kilo sugar", ["Sugar 2"]],
    // talk
    ["yesterday is not nine", grocery, "ನಿನ್ನೆ ತೆಗೆದುಕೊಂಡ ಅಕ್ಕಿ ಚೆನ್ನಾಗಿತ್ತು", []],
    ["bought yesterday", grocery, "ನಿನ್ನೆ ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ತಗೊಂಡಿದ್ದೆ", []],
    ["yesterday's rice, but an order", grocery, "ನಿನ್ನೆ ಕೊಟ್ಟ ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಕೊಡಿ", ["Rice 2"]],
    ["asking for money", grocery, "ಇನ್ನು ಹತ್ತು ರೂಪಾಯಿ ಕೊಡಿ", []],
    ["cash is no item", grocery, "ಎರಡು ಸಾವಿರ ಕ್ಯಾಶ್ ಕೊಟ್ಟಿದ್ದಾರೆ", []],
    ["the day's business", grocery, "ಇವತ್ತು ಒಟ್ಟು ಎಷ್ಟು ವ್ಯಾಪಾರ ಆಯ್ತು", []],
    // which item
    ["chilli powder", grocery, "ನೂರು ಗ್ರಾಂ ಅರಿಶಿನ ಪುಡಿ ಇನ್ನೂರು ಗ್ರಾಂ ಮೆಣಸಿನ ಪುಡಿ", ["Turmeric Powder 0.1", "Chilli Powder 0.2"]],
    ["pepper powder is still pepper", grocery, "ಕಾಲು ಕೆಜಿ ಕರಿ ಮೆಣಸಿನ ಪುಡಿ", ["Black Pepper 0.25"]],
    ["Dairy Milk is no milk", grocery, "ನಾಲ್ಕು ಡೈರಿ ಮಿಲ್ಕ್ ಹತ್ತು ರೂಪಾಯಿದು", ["Chocolate 4"]],
    ["Rin and Vim", grocery, "ಮೂರು ರಿನ್ ಸೋಪ್ ಎರಡು ವಿಮ್ ಬಾರ್", ["Detergent Bar 3", "Dishwash Bar 2"]],
    ["Colgate's 100 g", grocery, "ಒಂದು ಕೋಲ್ಗೇಟ್ ನೂರು ಗ್ರಾಂ ಒಂದು ಬ್ರಷ್", ["Toothpaste[100 g] 1", "Toothbrush 1"]],
    ["a quarter kilo, not pav bread", grocery, "ಪಾವ್ ಕಿಲೋ ಸಕ್ಕರೆ", ["Sugar 0.25"]],
    ["ten sachets", grocery, "ಒಂದು ಸನ್‌ಸಿಲ್ಕ್ ಶಾಂಪೂ ಹತ್ತು ಸ್ಯಾಶೆ", ["Shampoo[1 sachet] 10"]],
    ["lemon soda", street, "ಎರಡು ಲೆಮನ್ ಸೋಡಾ ಒಂದು ಮಸಾಲ ಸೋಡಾ", ["Lime Soda 2", "Masala Soda 1"]],
    ["fish meals", meat, "ಒಂದು ಫಿಶ್ ಕರಿ ಮೀಲ್ಸ್", ["Fish Thali 1"]],
    // one item said with two names
    ["rock salt once", grocery, "ಎರಡು ಕೆಜಿ ಉಪ್ಪು ಕಲ್ಲುಪ್ಪು", ["Crystal Salt 2?"]],
    ["Nandini ghee, no milk", grocery, "ಒಂದು ತುಪ್ಪ ಅರ್ಧ ಲೀಟರ್ ನಂದಿನಿ", ["Ghee[500 ml] 1"]],
    ["ghee and milk are two", grocery, "ಒಂದು ತುಪ್ಪ ಅರ್ಧ ಲೀಟರ್ ಹಾಲು", ["Ghee[?] 1?", "Milk[500 ml] 1"]],
    ["one kind of banana", veg, "ಎರಡು ಡಜನ್ ಬಾಳೆಹಣ್ಣು ಏಲಕ್ಕಿ ಬಾಳೆ", ["Yelakki Banana[1 dozen] 2?"]],
    ["pineapple cake", bakery, "ಒಂದು ಕೆಜಿ ಕೇಕ್ ಪೈನಾಪಲ್", ["Pineapple Cake[1 kg] 1"]],
    ["rice and rice flour are two", grocery, "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಅಕ್ಕಿ ಹಿಟ್ಟು", ["Rice 2", "Rice Flour 1"]],
    ["tea and lemon tea are two", street, "ಎರಡು ಟೀ ಒಂದು ಲೆಮನ್ ಟೀ", ["Tea 2", "Lemon Tea 1"]],
    // how many
    ["ten jalebis, not ten kilos", bakery, "ಹತ್ತು ಜಿಲೇಬಿ", ["Jalebi[1 piece] 10"]],
    ["jalebi by weight", bakery, "ಅರ್ಧ ಕೆಜಿ ಜಿಲೇಬಿ", ["Jalebi[per kg] 0.5"]],
    ["100 screws", hardware, "ನೂರು ಸ್ಕ್ರೂ ಒಂದೂವರೆ ಇಂಚು", ["Wood Screw[1½ inch] 100"]],
    ["two nail sizes", hardware, "ಒಂದು ಕೆಜಿ ಎರಡು ಇಂಚು ಮೊಳೆ ಅರ್ಧ ಕೆಜಿ ಒಂದು ಇಂಚು", ["Nails[2 inch (per kg)] 1", "Nails[1 inch (per kg)] 0.5"]],
    ["nails, then screws", hardware, "ಒಂದು ಕೆಜಿ ಮೂರು ಇಂಚು ಮೊಳೆ ಐವತ್ತು ಸ್ಕ್ರೂ ಒಂದು ಇಂಚು", ["Nails[3 inch (per kg)] 1", "Wood Screw[1 inch] 50"]],
    ["16 A", hardware, "ಎರಡು ಎಂಸಿಬಿ ಹದಿನಾರು ಆಂಪ್", ["MCB[16 A] 2"]],
    ["money for both: yellow", grocery, "ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಕರಿಬೇವು ಕೊತ್ತಂಬರಿ ಎರಡೂ", ["Curry Leaves ₹20?", "Coriander Leaves ₹20?"]],
    ["both is still two before a unit", grocery, "ಸಕ್ಕರೆ ಎರಡೂ ಕೆಜಿ", ["Sugar 2"]],
    // "no" that is not about the item
    ["eggs without the tray", grocery, "ಹತ್ತು ಮೊಟ್ಟೆ ಒಂದು ಟ್ರೇ ಬೇಡ", ["Eggs[1 pc] 10"]],
    ["puri without onion", street, "ಎರಡು ಮಸಾಲ ಪುರಿ ಈರುಳ್ಳಿ ಬೇಡ", ["Masala Puri 2"]],
    ["a dozen eggs", grocery, "ಒಂದು ಡಜನ್ ಮೊಟ್ಟೆ", ["Eggs[1 pc] 12"]],
    ["coffee without sugar", hotel, "ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಬೇಡ", ["Filter Coffee 1"]],
    ["peeled", veg, "ಕಾಲು ಕೆಜಿ ಬೆಳ್ಳುಳ್ಳಿ ಸಿಪ್ಪೆ ತೆಗೆದದ್ದು", ["Garlic 0.25"]],
    ["only one of them is refused", grocery, "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಕೊಡಿ ಸಕ್ಕರೆ ಬೇಡ", ["Rice 2", "- Sugar"]],
    ["one out, one in", bakery, "ಕೇಕ್ ಬೇಡ ಪೇಸ್ಟ್ರಿ ಎರಡು ಕೊಡಿ", ["- Birthday Cake", "Pastry 2"]],
    ["only nails", hardware, "ಸ್ಕ್ರೂ ಬೇಡ ಮೊಳೆ ಮಾತ್ರ", ["- Wood Screw"]],
    ["both refused", grocery, "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಎರಡೂ ಬೇಡ", ["- Rice", "- Sugar"]],
    ["no, rice", grocery, "ಬೇಡ ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಕೊಡಿ", ["Rice 2"]],
    ["plain refusal", grocery, "ಸಕ್ಕರೆ ಬೇಡ", ["- Sugar"]],
    ["remove in English", grocery, "remove sugar two kg rice", ["- Sugar", "Rice 2"]],
    // the last amount counts
    ["three is enough", grocery, "ಅಕ್ಕಿ ಐದು ಕೆಜಿ ಜಾಸ್ತಿ ಆಯ್ತು ಮೂರು ಸಾಕು", ["= Rice 3"]],
    ["half a kilo is enough", veg, "ಈರುಳ್ಳಿ ಕಮ್ಮಿ ಮಾಡಿ ಅರ್ಧ ಕೆಜಿ ಕೊಡಿ ಸಾಕು", ["= Onion 0.5"]],
    ["five, not two", grocery, "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಬೇಡ ಐದು ಕೆಜಿ ಕೊಡಿ", ["= Rice 5"]],
    ["a plain amount with 'enough'", grocery, "ಅರ್ಧ ಕೆಜಿ ಸಕ್ಕರೆ ಸಾಕು", ["Sugar 0.5"]],
    // commands
    ["how much is it", grocery, "ಎಷ್ಟಾಯ್ತು ಒಟ್ಟು ಹೇಳಿ", ["total"]],
    ["how much is sugar", grocery, "ಸಕ್ಕರೆ ಎಷ್ಟು", []],
    ["hold", grocery, "ಈ ಬಿಲ್ ಸ್ವಲ್ಪ ನಿಲ್ಲಿಸಿ ಮುಂದಿನವರದು ಮಾಡಿ", ["hold"]],
    ["open the bill on hold", grocery, "ಹಳೇ ಬಿಲ್ ತೆಗೆಯಿರಿ", ["resume"]],
    ["remove the last line", grocery, "ಕೊನೆಯಲ್ಲಿ ಹಾಕಿದ್ದು ತೆಗೆದುಬಿಡಿ", ["undo"]],
  ])("%s: %#", (_, shop, text, want) => expect(say(shop, text)).toEqual(want));

  it("not that item, this one: the amount moves over", () => {
    expect(onBill(grocery, "ಅದು ಸಕ್ಕರೆ ಅಲ್ಲ ಬೆಲ್ಲ", [line(grocery, "Sugar", 2)])).toEqual(["- Sugar", "Jaggery 2"]);
    expect(onBill(grocery, "ಅದು ಸಕ್ಕರೆ ಅಲ್ಲ ಬೆಲ್ಲ", [])).toEqual([]);
    expect(onBill(grocery, "ಸಕ್ಕರೆ ಅಲ್ಲ ಬೆಲ್ಲ ಎರಡು ಕೆಜಿ", [line(grocery, "Sugar", 5)])).toEqual(["- Sugar", "Jaggery 2"]);
  });
  it("takes off only what was said", () => {
    expect(onBill(hotel, "ಕಾಫಿ ಒಂದು ಕ್ಯಾನ್ಸಲ್", [line(hotel, "Filter Coffee", 3)])).toEqual(["= Filter Coffee 2"]);
    expect(onBill(hotel, "ಕಾಫಿ ಒಂದು ಕ್ಯಾನ್ಸಲ್", [line(hotel, "Filter Coffee", 1)])).toEqual(["- Filter Coffee"]);
    expect(onBill(hotel, "ಕಾಫಿ ಬೇಡ", [line(hotel, "Filter Coffee", 3)])).toEqual(["- Filter Coffee"]);
    expect(onBill(grocery, "ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಬೇಡ", [line(grocery, "Rice", 2)])).toEqual(["- Rice"]);
    expect(onBill(grocery, "ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಬೇಡ", [line(grocery, "Rice", 5)])).toEqual(["= Rice 3"]);
  });
  it("a general name means the one on the bill", () => {
    const oil = [line(grocery, "Sugar", 1), line(grocery, "Groundnut Oil", 1)];
    expect(onBill(grocery, "ಎಣ್ಣೆ ಇನ್ನೊಂದು ಲೀಟರ್ ಸೇರಿಸಿ", oil)).toEqual(["= Groundnut Oil 2"]);
    expect(onBill(grocery, "ಎಣ್ಣೆ ಇನ್ನೊಂದು ಲೀಟರ್ ಸೇರಿಸಿ", [...oil, line(grocery, "Palm Oil", 1)])).toEqual([]);
    expect(onBill(grocery, "ಎಣ್ಣೆ ಇನ್ನೊಂದು ಲೀಟರ್ ಸೇರಿಸಿ", [line(grocery, "Sugar", 1)])).toEqual([]);
    expect(onBill(meat, "ಬಿರಿಯಾನಿ ಹಾಫ್ ಅಲ್ಲ ಫುಲ್ ಮಾಡಿ", [line(meat, "Mutton Biryani", 1, "half")])).toEqual(["= Mutton Biryani[full] 1?"]);
  });
  it("two more", () => {
    expect(onBill(hotel, "ಮಸಾಲೆ ದೋಸೆ ಇನ್ನೆರಡು ಸೇರಿಸಿ", [line(hotel, "Masala Dosa", 1)])).toEqual(["Masala Dosa 2"]); // adds up on its line
  });
}

describe("sentences that were billed wrongly: rules alone", () => {
  beforeAll(() => setModel(null));
  cases();
});

describe("sentences that were billed wrongly: with the model", () => {
  beforeAll(() => {
    const url = (n: string) => new URL(`../../public/models/${n}`, import.meta.url);
    const bin = readFileSync(url("nlu.bin"));
    setModel(NluModel.fromBuffers(JSON.parse(readFileSync(url("nlu.json"), "utf8")), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer));
  });
  afterAll(() => setModel(null));
  cases();
});

describe("payment, as people say it", () => {
  it.each<[string, unknown]>([
    ["ಎಂಟು ನೂರಾ ಐವತ್ತು ರೂಪಾಯಿ", { method: "cash", amount: 850 }],
    ["ಒಂದು ಸಾವಿರದ ನಾನ್ನೂರಾ ತೊಂಬತ್ತು", { method: "cash", amount: 1490 }],
    ["ಇನ್ನೂರಾ ಮೂವತ್ತು ರೂಪಾಯಿ ಯುಪಿಐ", { method: "upi", amount: 230 }],
    ["ಐನೂರು ಫೋನ್ ಪೇ ಉಳಿದದ್ದು ಸಾಲ", { method: "upi", amount: 500 }],
    ["ಗೂಗಲ್ ಪೇ ಮಾಡ್ತಾರೆ", { method: "upi" }],
    ["Google Pay", { method: "upi" }],
    ["PhonePe", { method: "upi" }],
    ["ಬಾಕಿ ನಾಳೆ ಕೊಡ್ತಾರೆ ಖಾತೆಗೆ ಹಾಕಿ", { method: "credit" }],
    ["ರಮೇಶ್ ಅವರ ಖಾತೆಗೆ ಬರೀರಿ", { method: "credit", name: "rameesh" }],
    ["ಗುರು ಖಾತೆಗೆ ಹಾಕಿ", { method: "credit", name: "guru" }],
    ["ರಮೇಶ್ ಹಳೇ ಬಾಕಿ ಐನೂರು ಕೊಟ್ಟರು", null], // an old balance is not money for this bill
    ["ಐದು ನಿಮಿಷ", null],
    ["ಒಂದು", null],
  ])("%s", (text, want) => {
    if (want) expect(parsePayment(text)).toEqual(want);
    else expect(parsePayment(text)).toBeNull();
  });
  it("knows an old balance, and an amount without a way of paying", () => {
    expect(paysOldBalance("ರಮೇಶ್ ಹಳೇ ಬಾಕಿ ಐನೂರು ಕೊಟ್ಟರು")).toBe(true);
    expect(paysOldBalance("ಸಾವಿರ ಕ್ಯಾಶ್ ಬಾಕಿ ರಮೇಶ್ ಖಾತೆಗೆ")).toBe(false);
    expect([saysPayMethod("ಎಂಟು ನೂರಾ ಐವತ್ತು ರೂಪಾಯಿ"), saysPayMethod("ಐನೂರು ಕ್ಯಾಶ್")]).toEqual([false, true]);
  });
});
