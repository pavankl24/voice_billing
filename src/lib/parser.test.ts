import { describe, expect, it } from "vitest";
import { STARTER_CATALOG } from "./catalog";
import { keyWords, transliterate } from "./kannada";
import { readNumber } from "./numbers";
import { isStopCommand, parsePayment, parseUtterance, type Action } from "./parser";

const parse = (t: string) => parseUtterance(t, STARTER_CATALOG);
const adds = (t: string) =>
  parse(t).actions.flatMap((a: Action) => (a.type === "add" ? [a.item] : []));
const num = (t: string) => readNumber(keyWords(t), 0)?.value;

describe("transliteration", () => {
  it("reads Kannada script", () => {
    expect(transliterate("ಸಕ್ಕರೆ")).toBe("sakkare");
    expect(transliterate("ಎರಡು")).toBe("eradu");
    expect(transliterate("ಹಾಲು")).toBe("haalu");
    expect(transliterate("೧೨")).toBe("12");
  });
});

describe("numbers", () => {
  it.each([
    ["ondu", 1], ["eradu", 2], ["ಮೂರು", 3], ["hattu", 10], ["ಹದಿನೈದು", 15],
    ["nalavattaidu", 45], ["ಇಪ್ಪತ್ತೈದು", 25], ["ippattmooru", 23],
    ["nooru aravattu", 160], ["ainooru", 500], ["ardha", 0.5], ["kaalu", 0.25],
    ["mukkaalu", 0.75], ["ondu vare", 1.5], ["2", 2], ["1.5", 1.5],
    ["aidu nooru", 500], ["eradu saavira", 2000], ["aivattu entu", 58], ["saavira ainooru", 1500],
    ["ondu saavira eradu nooru aivattu", 1250], ["ondu kaalu", 1.25],
  ])("%s → %d", (t, n) => expect(num(t)).toBe(n));
});

describe("adding items", () => {
  it("eradu kg sakkare ondu packet haalu", () => {
    const items = adds("eradu kg sakkare ondu packet haalu");
    expect(items.map((i) => [i.product.id, i.qty])).toEqual([["sugar", 2], ["milk", 1]]);
    expect(items[1].variant?.label).toBe("500 ml");
  });

  it("works in Kannada script", () => {
    const items = adds("ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು");
    expect(items.map((i) => [i.product.id, i.qty])).toEqual([["sugar", 2], ["milk", 1]]);
  });

  it("works with digits from the recogniser", () => {
    expect(adds("2 ಕೆಜಿ ಸಕ್ಕರೆ").map((i) => [i.product.id, i.qty])).toEqual([["sugar", 2]]);
  });

  it("ardha kg togari bele", () => {
    const [i] = adds("ardha kg togari bele");
    expect([i.product.id, i.qty]).toEqual(["toor-dal", 0.5]);
  });

  it("250 gram for a loose item", () => {
    const [i] = adds("innooru aivattu gram ragi");
    expect([i.product.id, i.qty]).toEqual(["ragi", 0.25]);
  });

  it("hattu rupayi kothambari (by amount)", () => {
    const [i] = adds("hattu rupayi kothambari");
    expect(i.product.id).toBe("coriander");
    expect(i.byAmount).toBe(true);
    expect(i.qty).toBeCloseTo(10 / 80);
  });

  it("asks the pack size for coffee when no size is said", () => {
    const [i] = adds("ondu cothas coffee");
    expect(i.product.id).toBe("cothas");
    expect(i.needsVariant).toBe(true);
    expect(i.sure).toBe(false);
  });

  it("picks the pack from the spoken size", () => {
    const [i] = adds("eradu ainooru gram cothas coffee");
    expect([i.product.id, i.variant?.label, i.qty]).toEqual(["cothas", "500 g", 2]);
  });

  it("picks a biscuit pack by price", () => {
    const [i] = adds("muvattu rupayi good day");
    expect([i.product.id, i.variant?.label, i.qty]).toEqual(["goodday", "₹30", 1]);
  });

  it("eradu kg uppu → 2 packets of 1 kg", () => {
    const [i] = adds("eradu kg uppu");
    expect([i.product.id, i.variant?.label, i.qty]).toEqual(["salt", "1 kg", 2]);
  });

  it("ondu dozen motte → 12 eggs", () => {
    const [i] = adds("ondu dozen motte");
    expect([i.product.id, i.qty]).toEqual(["egg", 12]);
  });

  it("item first, quantity after", () => {
    const items = adds("sakkare eradu kg haalu mooru packet");
    expect(items.map((i) => [i.product.id, i.qty])).toEqual([["sugar", 2], ["milk", 3]]);
  });

  it("forgives small spelling differences", () => {
    const [i] = adds("eradu kg sakare");
    expect(i.product.id).toBe("sugar");
  });
});

describe("ignores talk that is not billing", () => {
  it.each([
    "hegiddira chennagiddira",
    "nale banni",
    "mane hatra maadu",
    "ninna maga yelli",
  ])("%s", (t) => expect(parse(t).ignored).toBe(true));
});

describe("commands", () => {
  const types = (t: string) => parse(t).actions.map((a) => a.type);
  it("start / end", () => {
    expect(types("hey nova bill shuru maadi")).toEqual(["start"]);
    expect(types("ಬಿಲ್ ಶುರು")).toEqual(["start"]);
    expect(types("bill mugisi")).toEqual(["end"]);
    expect(types("total heli")).toEqual(["end"]);
  });
  it("start and items in one breath", () => {
    expect(types("hey nova bill shuru eradu kg sakkare")).toEqual(["start", "add"]);
  });
  it("undo, clear, hold", () => {
    expect(types("kone item cancel")).toEqual(["undo"]);
    expect(types("bill cancel")).toEqual(["clear"]);
    expect(types("ee bill hold maadi")).toEqual(["hold"]);
  });
  it("remove an item", () => {
    const [a] = parse("sakkare tegi").actions;
    expect(a.type === "remove" && a.product.id).toBe("sugar");
  });
  it("change quantity", () => {
    const [a] = parse("haalu mooru maadi").actions;
    expect(a.type === "setQty" && [a.item.product.id, a.item.qty]).toEqual(["milk", 3]);
  });
  it("change price (bele = price here, not dal)", () => {
    const [a] = parse("sakkare bele nalavattaidu maadi").actions;
    expect(a.type === "setPrice" && [a.product.id, a.price]).toEqual(["sugar", 45]);
  });
});

describe("payment", () => {
  it.each([
    ["cash", "cash"], ["UPI", "upi"], ["phonepe", "upi"], ["ramesh khatege haaku", "credit"],
  ])("%s", (t, m) => expect(parsePayment(t)?.method).toBe(m));
  it("finds the customer name", () => {
    expect(parsePayment("Ramesh khatege haaku")?.name).toBe("ramesh");
  });
  it("part paid, rest on khata", () => {
    expect(parsePayment("saavira cash baaki Ramesh khatege")).toEqual({ method: "cash", amount: 1000, name: "ramesh" });
    expect(parsePayment("aidu nooru UPI kottru")).toEqual({ method: "upi", amount: 500, name: undefined });
    expect(parsePayment("1000 rupayi kottru baaki khatege")).toEqual({ method: "cash", amount: 1000, name: undefined });
  });
  it("ignores numbers in chatter", () => {
    expect(parsePayment("nale aidu gante ge banni")).toBeNull();
  });
});

describe("rice phrases from the shop test", () => {
  it.each([
    ["akki ardha kg", 0.5],
    ["akki arda kg", 0.5],
    ["akki arda kilo", 0.5],
    ["ardha kg akki", 0.5],
    ["akki 1 kg", 1],
    ["akki ondu kg", 1],
    ["ondu kg akki", 1],
    ["ಅಕ್ಕಿ ಅರ್ಧ ಕೆಜಿ", 0.5],
    ["ಅಕ್ಕಿ 1 ಕೆಜಿ", 1],
    ["ಅಕ್ಕಿ ಒಂದು ಕೆಜಿ", 1],
    ["ಅರ್ಧ ಕೆಜಿ ಅಕ್ಕಿ", 0.5],
    ["Akki 1kg", 1],
    ["akki", 1],
  ])("%s → rice %s kg", (t, kg) => {
    const items = adds(t);
    expect(items).toHaveLength(1);
    expect(items[0].product.name).toMatch(/Rice/);
    expect(items[0].qty).toBe(kg);
    expect(items[0].sure).toBe(true);
  });
});

describe("stop word", () => {
  it.each(["Nova stop", "ನೋವಾ ನಿಲ್ಲಿಸು", "hey nova saaku", "ಹೇ ನೋವಾ ಸ್ಟಾಪ್", "mic off"])("%s stops listening", (t) => {
    expect(isStopCommand(t)).toBe(true);
  });
  // the phone often drops "Nova" and hears only "stop": said alone, it pauses too
  it.each(["stop", "Stop", "ಸ್ಟಾಪ್", "ನಿಲ್ಲಿಸು", "stop stop"])("%s alone stops listening", (t) => {
    expect(isStopCommand(t)).toBe(true);
  });
  it.each(["bus stop hatra", "eradu kg sakkare", "saaku", "ಸಾಕು", "illi stop maadi saaku", ""])("%s does not", (t) => {
    expect(isStopCommand(t)).toBe(false);
  });
});

describe("wake word", () => {
  it.each([
    "hey nova", "Hey Nova", "heynova", "ನೋವಾ", "ಹೇ ನೋವಾ", "ಹೇ ನೋವ", "ಹೇನೋವಾ", "ಹೈ ನೋವಾ", "ನೊವಾ", "ಹೇ ನೋವು", "hey noah", "hello nova",
    "billing start", "start billing", "ಬಿಲ್ಲಿಂಗ್ ಶುರು", "ಹೊಸ ಬಿಲ್", "bill start maadi",
  ])("%s starts a bill", (t) => {
    expect(parse(t).actions.map((a) => a.type)).toEqual(["start"]);
  });
  it("Hey Nova followed by items starts and adds", () => {
    expect(parse("ಹೇ ನೋವಾ ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ").actions.map((a) => a.type)).toEqual(["start", "add"]);
  });
  it.each(["ಏಲಕ್ಕಿ", "elakki", "ಲೆಕ್ಕ", "ನೋವು ಇದೆ", "ಇನ್ನೋವಾ ಕಾರು", "ನೋಡು ಅಣ್ಣ"])("%s does not wake it", (t) => {
    expect(parse(t).actions.map((a) => a.type)).not.toContain("start");
  });
  it("ಏಲಕ್ಕಿ with a quantity is cardamom", () => {
    const items = adds("ನೂರು ಗ್ರಾಂ ಏಲಕ್ಕಿ");
    expect(items.map((i) => [i.product.id, i.qty])).toEqual([["cardamom", 0.1]]);
  });
  it("ordinary talk with a similar word later in the sentence does not", () => {
    expect(parse("naanu ninge eega helake aagalla").ignored).toBe(true);
  });
});
