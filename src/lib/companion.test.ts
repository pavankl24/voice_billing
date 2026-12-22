// "Ramesh's usual", next-item suggestions, and khata reminders.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { STARTER_CATALOG } from "./catalog";
import { nextItems, parseUsual, usualOrder } from "./companion";
import { dueOf, dueReminders } from "./khata";
import { PARCEL_PRODUCT_ID } from "./parser";
import type { Bill, BillLine, Customer, KhataEntry, Product } from "./types";

beforeAll(() => {
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
});

const products: Product[] = [
  { id: "sugar", name: "Sugar", kn: "ಸಕ್ಕರೆ", aliases: ["sakkare"], type: "loose", unit: "kg", price: 50 },
  { id: "rice", name: "Rice", kn: "ಅಕ್ಕಿ", aliases: ["akki"], type: "loose", unit: "kg", price: 60 },
  { id: "coriander", name: "Coriander", kn: "ಕೊತ್ತಂಬರಿ", aliases: ["kothambari"], type: "loose", unit: "kg", price: 100 },
  { id: "milk", name: "Milk", kn: "ಹಾಲು", aliases: ["haalu"], type: "packed", variants: [{ id: "m5", label: "500 ml", size: 500, price: 27 }, { id: "m1", label: "1 l", size: 1000, price: 52 }] },
  { id: "tea", name: "Tea", kn: "ಚಹಾ", aliases: ["chaha"], type: "packed", variants: [{ id: "t", label: "250 g", size: 250, price: 120 }] },
];
let n = 0;
const line = (productId: string, qty = 1, variantId?: string, more: Partial<BillLine> = {}): BillLine =>
  ({ id: `l${n++}`, productId, variantId, qty, rate: 10, amount: qty * 10, heard: "", check: false, ...more });
const bill = (lines: BillLine[], customerId?: string): Bill =>
  ({ id: `b${n++}`, createdAt: n, lines, total: 0, payments: { cash: 0, upi: 0, credit: 0 }, customerId });
const brief = (items?: { product: Product; variant?: { id: string }; qty: number }[]) => items?.map((i) => `${i.product.id} ${i.variant?.id ?? "-"} ${i.qty}`);

describe("usual order", () => {
  it("is what they take on at least half their bills, in the usual amount", () => {
    const bills = [
      bill([line("sugar", 2), line("milk", 1, "m5")], "r"),
      bill([line("sugar", 1), line("milk", 2, "m5"), line("tea", 1, "t")], "r"),
      bill([line("rice", 25)], "someone else"),
      bill([line("milk", 2, "m5"), line("sugar", 1)], "r"),
      bill([line("milk", 2, "m5"), line("rice", 5)], "r"),
    ];
    const u = usualOrder(bills, products, "r");
    expect(u?.kind).toBe("usual");
    expect(brief(u?.items)).toEqual(["milk m5 2", "sugar - 1"]);
  });
  it("is the last order when there are too few bills to tell", () => {
    const u = usualOrder([bill([line("sugar", 2), line("tea", 1, "t")], "r")], products, "r");
    expect([u?.kind, brief(u?.items)]).toEqual(["last", ["sugar - 2", "tea t 1"]]);
  });
  it("keeps rupees as rupees at today's price", () => {
    const l = line("coriander", 0.2, undefined, { byAmount: true, rate: 50, amount: 10 });
    const u = usualOrder([bill([l], "r")], products, "r");
    expect(u?.items[0]).toMatchObject({ qty: 0.1, byAmount: true }); // ₹10 of ₹100/kg now
  });
  it("leaves out items the shop dropped, and the parcel charge", () => {
    const u = usualOrder([bill([line("gone"), line(PARCEL_PRODUCT_ID), line("rice", 5)], "r")], products, "r");
    expect(brief(u?.items)).toEqual(["rice - 5"]);
  });
  it("is nothing for a new customer", () => {
    expect(usualOrder([bill([line("rice")], "x")], products, "r")).toBeUndefined();
  });
});

describe("next items", () => {
  const teaMilk = () => bill([line("tea", 1, "t"), line("milk", 2, "m5")]);
  it("suggests what is often bought together", () => {
    const bills = [teaMilk(), teaMilk(), teaMilk(), bill([line("rice")]), bill([line("rice")]), bill([line("rice"), line("sugar")])];
    expect(brief(nextItems(bills, products, [line("tea", 1, "t")]))).toEqual(["milk m5 2"]);
  });
  it("needs it to have happened three times", () => {
    expect(nextItems([teaMilk(), teaMilk()], products, [line("tea", 1, "t")])).toEqual([]);
  });
  it("suggests nothing on an empty bill or for what is on it", () => {
    const bills = [teaMilk(), teaMilk(), teaMilk()];
    expect(nextItems(bills, products, [])).toEqual([]);
    expect(nextItems(bills, products, [line("tea", 1, "t"), line("milk", 1, "m1")])).toEqual([]);
  });
  it("puts the customer's own habit first", () => {
    const bills = [teaMilk(), teaMilk(), teaMilk(), bill([line("tea", 1, "t"), line("rice", 5)], "r"), bill([line("tea", 1, "t"), line("rice", 5)], "r")];
    expect(brief(nextItems(bills, products, [line("tea", 1, "t")], "r"))).toEqual(["rice - 5", "milk m5 2"]);
  });
  it("stays fast with a full history", () => {
    const bills = Array.from({ length: 5000 }, () => bill([line("tea", 1, "t"), line("milk", 2, "m5"), line("rice"), line("sugar")]));
    const t = performance.now();
    nextItems(bills, products, [line("tea", 1, "t")], "r");
    expect(performance.now() - t).toBeLessThan(200);
  });
});

describe("usual by voice", () => {
  const customers: Customer[] = [
    { id: "ramesh", name: "Ramesh" }, { id: "lak", name: "ಲಕ್ಷ್ಮಮ್ಮ" }, { id: "ravi", name: "Ravi" },
    { id: "s1", name: "Suresh Gowda" }, { id: "s2", name: "Suresh Shetty" },
  ];
  const p = (t: string) => parseUsual(t, customers, STARTER_CATALOG);
  it.each([
    ["Ramesh usual", "ramesh"], ["Ramesh's usual", "ramesh"], ["ರಮೇಶ್ ಮಾಮೂಲಿ ಹಾಕು", "ramesh"], ["ರಮೇಶ್‌ಗೆ ಮಾಮೂಲಿ ಕೊಡಿ", "ramesh"],
    ["ರಮೇಶ್ ಅವರಿಗೆ ಯಾವಾಗಲೂ ತಗೊಳೋದು ಹಾಕಿ", "ramesh"], ["ರಮೇಶ್ ಯೂಶುವಲ್ ಆರ್ಡರ್", "ramesh"], ["mamuli haaki Rameshge", "ramesh"],
    ["ಲಕ್ಷ್ಮಮ್ಮ ಮಾಮೂಲಿ", "lak"], ["ravige mamuli kodi", "ravi"], ["Suresh Gowda usual", "s1"], ["ಸುರೇಶ್ ಶೆಟ್ಟಿ ಮಾಮೂಲಿ ಹಾಕಿ", "s2"],
  ])("%s", (said, id) => expect(p(said)).toEqual({ kind: "customer", customerId: id }));
  it("asks when two customers share the name", () => {
    expect(p("Suresh mamuli haaku")).toEqual({ kind: "which", customerIds: ["s1", "s2"] });
  });
  it("needs a name, or a customer on the bill", () => expect(p("mamuli haaku")).toEqual({ kind: "noName" }));
  it("says when the customer isn't known", () => expect(p("Mahesha mamuli haaku")?.kind).toBe("unknown"));
  it.each(["Ramesh khatege haaku", "eradu kg sakkare", "mamuli akki eradu kg kodi", "ರಮೇಶ್ ಯಾವಾಗಲೂ ಲೇಟಾಗಿ ಬರ್ತಾನೆ", "yavagalu male ide", "Ramesh"])(
    "leaves alone: %s", (said) => expect(p(said)).toBeNull());
});

describe("khata reminders", () => {
  const DAY = 86400000;
  const now = 100 * DAY;
  const c: Customer = { id: "r", name: "Ramesh" };
  const e = (amount: number, daysAgo: number): KhataEntry => ({ id: `k${n++}`, customerId: "r", amount, createdAt: now - daysAgo * DAY });
  it("payments clear the oldest credit first", () => {
    expect(dueOf([e(500, 40), e(300, 10), e(-500, 5)], c, now)).toMatchObject({ balance: 300, days: 10 });
    expect(dueOf([e(500, 40), e(300, 10), e(-200, 5)], c, now)).toMatchObject({ balance: 600, days: 40 });
    expect(dueOf([e(500, 40), e(-500, 5)], c, now)).toMatchObject({ balance: 0, days: 0 });
  });
  it("reminds after 15 days, then not again for a week", () => {
    expect(dueReminders([e(500, 14)], [c], now)).toHaveLength(0);
    expect(dueReminders([e(500, 15)], [c], now)).toHaveLength(1);
    expect(dueReminders([e(500, 30)], [{ ...c, remindedAt: now - 6 * DAY }], now)).toHaveLength(0);
    expect(dueReminders([e(500, 30)], [{ ...c, remindedAt: now - 7 * DAY }], now)).toHaveLength(1);
  });
});

describe("on the bill", async () => {
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const { getState, setState } = await import("./store");
  const b = await import("./billing");
  const { handleSpeech, setVoiceContext } = await import("./voiceController");
  const session = () => getState().session;
  beforeEach(() => {
    setVoiceContext("bill");
    setState((s) => ({
      ...s, products, khata: [], customers: [{ id: "r", name: "Ramesh" }], bills: [bill([line("sugar", 2), line("rice", 5)], "r")],
      settings: { ...s.settings, beep: false }, session: { status: "idle", lines: [], parked: [], heard: [] },
    }));
  });
  it("saying it opens a bill for them, at today's prices", () => {
    handleSpeech(["ರಮೇಶ್ ಮಾಮೂಲಿ ಹಾಕು"]);
    expect([session().status, session().customerId]).toEqual(["active", "r"]);
    expect(session().lines.map((l) => [l.productId, l.amount])).toEqual([["sugar", 100], ["rice", 300]]);
  });
  it("adds only what isn't on the bill yet", () => {
    handleSpeech(["ondu kg sakkare"]);
    handleSpeech(["Ramesh usual"]);
    handleSpeech(["Ramesh usual"]);
    expect(session().lines.map((l) => [l.productId, l.qty])).toEqual([["sugar", 1], ["rice", 5]]);
  });
  it("a cash bill remembers the customer, with no khata entry, and the next bill starts fresh", () => {
    handleSpeech(["Ramesh usual"]);
    b.saveBill({ cash: 400, upi: 0, credit: 0 }, session().customerId);
    expect(getState().bills.at(-1)?.customerId).toBe("r");
    expect(getState().khata).toEqual([]);
    expect(session().customerId).toBeUndefined();
  });
  it("a bill on hold keeps its customer", () => {
    handleSpeech(["Ramesh usual"]);
    b.parkCurrent();
    expect([session().customerId, session().parked[0].label]).toEqual([undefined, "Ramesh"]);
    b.resumeParked(session().parked[0].id);
    expect(session().customerId).toBe("r");
  });
  it("clearing the bill drops the customer", () => {
    handleSpeech(["Ramesh usual"]);
    handleSpeech(["bill cancel"]);
    expect([session().lines.length, session().customerId]).toEqual([0, undefined]);
  });
});
