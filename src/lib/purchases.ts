// Buying Pro and message packs with Google Play, in the Android app. Google takes the
// payment; the shop gets what it bought only after Opeska's server has checked it with
// Google (server/src/plans.ts). Prices come from Google Play, never from this code.
import { Capacitor } from "@capacitor/core";
import type { Product, Transaction } from "@capgo/native-purchases";
import { getPlan, keepPlan, planNow, type Plan } from "./plan";
import { askServer } from "./server";

export const canBuy = Capacitor.isNativePlatform();

export interface Offer {
  kind: "pro" | "messages";
  product: string;
  /** Pro: Google Play's base plan (monthly, yearly) */
  basePlan?: string;
  offerToken?: string;
  title: string;
  /** "₹149.00 every month" */
  price: string;
  /** a special price at the start: "₹99.00 at first, then " */
  first?: string;
}

const store = () => import("@capgo/native-purchases");
const EVERY = ["day", "week", "month", "year"];

/** One entry for each base plan: with a special offer if Google gives this shop one. */
export function proOffers(products: Product[]): Offer[] {
  const best = new Map<string, Product>();
  for (const p of products) {
    const had = best.get(p.identifier);
    if (!had || (p.introductoryPrice && !had.introductoryPrice)) best.set(p.identifier, p);
  }
  return [...best.values()]
    .sort((a, b) => a.price - b.price)
    .map((p) => {
      const { numberOfUnits: n = 1, unit = 2 } = p.subscriptionPeriod ?? {};
      const every = EVERY[unit] ?? "month";
      const intro = p.introductoryPrice;
      return {
        kind: "pro",
        product: p.planIdentifier ?? "",
        basePlan: p.identifier,
        offerToken: p.offerToken,
        title: n === 1 ? { day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" }[every]! : `${n} ${every}s`,
        price: `${p.priceString} every ${n === 1 ? every : `${n} ${every}s`}`,
        first: intro ? `${intro.price ? intro.priceString : "Free"} at first, then ` : undefined,
      };
    });
}

export async function loadOffers(products: NonNullable<Plan["products"]>): Promise<Offer[]> {
  const { NativePurchases, PURCHASE_TYPE } = await store();
  const ask = (productIdentifiers: string[], productType: typeof PURCHASE_TYPE.SUBS | typeof PURCHASE_TYPE.INAPP) =>
    NativePurchases.getProducts({ productIdentifiers, productType }).then((r) => r.products, () => [] as Product[]);
  const [pro, packs] = await Promise.all([ask([products.pro], PURCHASE_TYPE.SUBS), ask(Object.keys(products.packs), PURCHASE_TYPE.INAPP)]);
  return [
    ...proOffers(pro.map((p) => ({ ...p, planIdentifier: products.pro }))),
    ...packs.map((p): Offer => ({ kind: "messages", product: p.identifier, title: `${products.packs[p.identifier]} messages`, price: p.priceString })),
  ];
}

/** Hand a purchase to the server. true = paid and given; false = Google is still waiting for the money. */
async function deliver(uid: string, kind: Offer["kind"], token: string): Promise<boolean> {
  const r = await askServer<{ pending: boolean; plan: Plan }>("/purchase", { kind, token });
  keepPlan(uid, r.plan);
  return !r.pending;
}

export type Bought = "done" | "pending" | "cancelled";

export async function buy(uid: string, o: Offer): Promise<Bought> {
  const tag = getPlan()?.tag;
  if (!tag) throw new Error("Sign in with your phone number or Google first.");
  const { NativePurchases, PURCHASE_TYPE } = await store();
  let t: Transaction;
  try {
    t = await NativePurchases.purchaseProduct({
      productIdentifier: o.product,
      planIdentifier: o.basePlan,
      offerToken: o.offerToken,
      productType: o.kind === "pro" ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP,
      appAccountToken: tag,
      autoAcknowledgePurchases: false, // the server does it, after checking
    });
  } catch (e) {
    const { code = "", message = "" } = e as { code?: string; message?: string };
    const says = `${code} ${message}`;
    if (/cancel/i.test(says)) return "cancelled";
    if (/pending/i.test(says)) return "pending";
    throw new Error(message || "Google Play couldn't finish the purchase.");
  }
  if (!t.purchaseToken) throw new Error("Google Play didn't confirm the purchase. Tap “I already paid” in a minute.");
  return (await deliver(uid, o.kind, t.purchaseToken)) ? "done" : "pending";
}

/**
 * Purchases Google knows but the server may not: the app closed too early, a slow payment
 * came through, a new phone. Returns how many were given now.
 */
export async function settlePurchases(uid: string): Promise<number> {
  if (!canBuy || !getPlan()?.on) return 0;
  const { NativePurchases, PURCHASE_TYPE } = await store();
  let given = 0;
  for (const [kind, productType] of [["pro", PURCHASE_TYPE.SUBS], ["messages", PURCHASE_TYPE.INAPP]] as const) {
    const { purchases } = await NativePurchases.getPurchases({ productType });
    for (const t of purchases) {
      const paid = t.purchaseState === "1";
      const needed = !t.isAcknowledged || (kind === "pro" && planNow(getPlan()) !== "pro");
      if (!paid || !needed || !t.purchaseToken) continue;
      if (await deliver(uid, kind, t.purchaseToken).catch(() => false)) given++;
    }
  }
  return given;
}

export async function manageSubscription() {
  const { NativePurchases } = await store();
  await NativePurchases.manageSubscriptions();
}
