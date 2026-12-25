// Plans on the phone: what is limited, what never is, and buying with Google Play.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@capgo/native-purchases";

const { store, ask, native, bag } = vi.hoisted(() => {
  const bag = new Map<string, string>();
  const storage = { getItem: (k: string) => bag.get(k) ?? null, setItem: (k: string, v: string) => void bag.set(k, v), removeItem: (k: string) => void bag.delete(k) };
  Object.assign(globalThis, { window: globalThis, localStorage: storage });
  return {
    bag,
    store: { purchaseProduct: vi.fn(), getPurchases: vi.fn(), getProducts: vi.fn() },
    ask: vi.fn(),
    native: { on: true },
  };
});
vi.mock("./server", () => ({ askServer: ask, serverReady: true }));
vi.mock("@capacitor/core", async (real) => ({ ...(await real<object>()), Capacitor: { isNativePlatform: () => native.on, getPlatform: () => "web", isPluginAvailable: () => false } }));
vi.mock("@capgo/native-purchases", () => ({ NativePurchases: store, PURCHASE_TYPE: { SUBS: "subs", INAPP: "inapp" } }));

import { getPlan, keepPlan, planNow, refreshPlan, voiceBillsLeft, type Plan } from "./plan";
import { buy, proOffers, settlePurchases, type Offer } from "./purchases";
import { getState, setState, updateSettings } from "./store";
import type { Bill, BillLine } from "./types";
import { handleSpeech, setVoiceContext } from "./voiceController";
import { saveBill, setStatus } from "./billing";

const DAY = 24 * 3600_000;
const now = new Date(2027, 0, 10, 11).getTime();
const plan = (more: Partial<Plan> = {}): Plan => ({ on: true, plan: "free", credits: 0, freeVoiceBills: 2, tag: "tag1", ...more });
const bill = (createdAt: number, spoken = true): Bill => ({ id: String(createdAt), createdAt, total: 1, payments: { cash: 1, upi: 0, credit: 0 }, lines: [{ spoken } as BillLine] });

describe("what a plan allows", () => {
  it("nothing is limited without plans, in the trial or with Pro", () => {
    const many = Array.from({ length: 50 }, (_, i) => bill(now - i));
    for (const p of [null, plan({ on: false }), plan({ plan: "trial", until: now + 1 }), plan({ plan: "pro", until: now + 1 })]) expect(voiceBillsLeft(p, many, now)).toBe(Infinity);
  });
  it("Free counts only today's spoken bills", () => {
    expect(voiceBillsLeft(plan(), [bill(now - DAY), bill(now - 5, false), bill(now - 4)], now)).toBe(1);
    expect(voiceBillsLeft(plan(), [bill(now - 3), bill(now - 2), bill(now - 1)], now)).toBe(0);
  });
  it("Pro survives 3 days without internet at renewal; the trial just ends", () => {
    expect(planNow(plan({ plan: "pro", until: now - 2 * DAY }), now)).toBe("pro");
    expect(planNow(plan({ plan: "pro", until: now - 4 * DAY }), now)).toBe("free");
    expect(planNow(plan({ plan: "trial", until: now - 1 }), now)).toBe("free");
  });
  it("keeps the last answer when the server can't be reached, but never another owner's", async () => {
    keepPlan("me", plan({ plan: "pro", until: now }));
    ask.mockRejectedValue(new Error("offline"));
    await refreshPlan("me");
    expect(getPlan()?.plan).toBe("pro");
    expect(bag.get("opeska-plan")).toContain("pro");
    await refreshPlan("someone else");
    expect(getPlan()).toBeNull();
  });
});

describe("the Free limit while billing", () => {
  beforeAll(() => setVoiceContext("bill"));
  beforeEach(() => {
    updateSettings({ practice: false, beep: false, speakTotal: false });
    setState((s) => ({ ...s, bills: [], session: { ...s.session, status: "idle", lines: [], heard: [] } }));
    keepPlan("me", plan({ freeVoiceBills: 1 }));
  });
  const cash = () => saveBill({ cash: 1, upi: 0, credit: 0 });
  const lines = () => getState().session.lines.length;

  it("the first voice bill is saved and counted, the next spoken one is refused", () => {
    handleSpeech(["eradu kg sakkare"], 1);
    expect(lines()).toBe(1);
    expect(cash().lines[0].spoken).toBe(true);
    handleSpeech(["ondu kg akki"], 2);
    expect(lines()).toBe(0);
    expect(getState().session.heard[0].result).toBe("waiting");
  });
  it("typing always works and isn't counted", () => {
    setState((s) => ({ ...s, bills: [bill(Date.now())] }));
    setStatus("active");
    handleSpeech(["eradu kg sakkare"]);
    expect(lines()).toBe(1);
    expect(cash().lines[0].spoken).toBeUndefined();
  });
  it("a bill already being spoken can always be finished", () => {
    handleSpeech(["eradu kg sakkare"], 1);
    setState((s) => ({ ...s, bills: [bill(Date.now())] }));
    handleSpeech(["ondu kg akki"], 2);
    expect(lines()).toBe(2);
  });
  it("practice mode and Pro have no limit", () => {
    setState((s) => ({ ...s, bills: [bill(Date.now())] }));
    keepPlan("me", plan({ plan: "pro", until: Date.now() + DAY }));
    handleSpeech(["eradu kg sakkare"], 1);
    expect(lines()).toBe(1);
  });
});

describe("buying with Google Play", () => {
  const monthly: Offer = { kind: "pro", product: "opeska_pro", basePlan: "monthly", offerToken: "o", title: "Monthly", price: "₹149" };
  beforeEach(() => {
    vi.clearAllMocks();
    keepPlan("me", plan());
    ask.mockResolvedValue({ pending: false, plan: plan({ plan: "pro", until: Date.now() + 30 * DAY }) });
  });
  it("counts only after the server has checked it", async () => {
    store.purchaseProduct.mockResolvedValue({ purchaseToken: "tok" });
    expect(await buy("me", monthly)).toBe("done");
    expect(store.purchaseProduct.mock.calls[0][0]).toMatchObject({ productIdentifier: "opeska_pro", planIdentifier: "monthly", appAccountToken: "tag1", autoAcknowledgePurchases: false });
    expect(ask).toHaveBeenCalledWith("/purchase", { kind: "pro", token: "tok" });
    expect(getPlan()?.plan).toBe("pro");
  });
  it("a refused or cancelled purchase gives nothing", async () => {
    store.purchaseProduct.mockRejectedValue({ code: "USER_CANCELED", message: "User cancelled" });
    expect(await buy("me", monthly)).toBe("cancelled");
    store.purchaseProduct.mockResolvedValue({ purchaseToken: "fake" });
    ask.mockRejectedValue(new Error("Google Play doesn't know this purchase"));
    await expect(buy("me", monthly)).rejects.toThrow("doesn't know");
    expect(getPlan()?.plan).toBe("free");
  });
  it("finishes a purchase that was interrupted, and leaves finished ones alone", async () => {
    store.getPurchases.mockImplementation(async ({ productType }: { productType: string }) => ({
      purchases: productType === "inapp"
        ? [{ purchaseState: "1", isAcknowledged: false, purchaseToken: "a" }, { purchaseState: "2", isAcknowledged: false, purchaseToken: "unpaid" }]
        : [{ purchaseState: "1", isAcknowledged: true, purchaseToken: "b" }],
    }));
    expect(await settlePurchases("me")).toBe(2);
    expect(ask.mock.calls.map((c) => c[1].token)).toEqual(["b", "a"]);
  });
  it("shows each plan once, with Google's price and its opening offer", () => {
    const p = (o: Partial<Product>) => ({ planIdentifier: "opeska_pro", introductoryPrice: null, ...o }) as Product;
    const offers = proOffers([
      p({ identifier: "yearly", price: 1499, priceString: "₹1,499.00", subscriptionPeriod: { numberOfUnits: 1, unit: 3 } }),
      p({ identifier: "monthly", price: 149, priceString: "₹149.00", subscriptionPeriod: { numberOfUnits: 1, unit: 2 } }),
      p({ identifier: "monthly", price: 149, priceString: "₹149.00", offerToken: "deal", subscriptionPeriod: { numberOfUnits: 1, unit: 2 }, introductoryPrice: { price: 99, priceString: "₹99.00" } as Product["introductoryPrice"] }),
    ]);
    expect(offers.map((o) => `${o.title}: ${o.first ?? ""}${o.price}`)).toEqual(["Monthly: ₹99.00 at first, then ₹149.00 every month", "Yearly: ₹1,499.00 every year"]);
    expect(offers[0].offerToken).toBe("deal");
  });
});
