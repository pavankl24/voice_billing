// The shop's plan and purchases: GET /plan and POST /purchase.
import type { Account, PlanView, Subscription } from "./account";
import { needsCheck, planOf } from "./account";
import type { Play } from "./play";

/** One shop's account, kept on the server (a Durable Object; memory in the tests). */
export interface Accounts {
  open(shop: string): Promise<Account>;
  setSubscription(shop: string, token: string, sub: Subscription | null): Promise<Account>;
  addPack(shop: string, purchase: string, messages: number): Promise<boolean>;
  takeCredit(shop: string): Promise<boolean>;
  giveCredit(shop: string): Promise<void>;
  forget(shop: string): Promise<void>;
}

export interface PlanSettings {
  on: boolean;
  freeVoiceBills: number;
  /** Google Play's product id of the Pro subscription */
  proProduct: string;
  /** message packs: product id → messages */
  packs: Record<string, number>;
}

export interface PlanDeps {
  plans: PlanSettings;
  accounts: Accounts;
  play: Play | null;
  hash(s: string): Promise<string>;
  now(): number;
}

/** "messages_500:500,messages_2000:2000" */
export const readPacks = (s: string): Record<string, number> =>
  Object.fromEntries(s.split(",").map((x) => x.trim().split(":")).filter(([id, n]) => id && Number(n) > 0).map(([id, n]) => [id, Number(n)]));

export async function currentPlan(shop: string | null, d: PlanDeps): Promise<PlanView> {
  const base = { on: d.plans.on, freeVoiceBills: d.plans.freeVoiceBills };
  // while plans are off no trial starts, so shops testing now get theirs later
  if (!d.plans.on || !shop) return { ...base, plan: "free", credits: 0 };
  let a = await d.accounts.open(shop);
  let unsure = false;
  if (a.sub && needsCheck(a, d.now())) {
    try {
      a = await checkSubscription(shop, a.sub.token, d);
    } catch (e) {
      console.warn("Could not check a plan:", (e as Error).message);
      unsure = true;
    }
  }
  return { ...base, ...planOf(a, d.now(), unsure), tag: await d.hash(shop), products: { pro: d.plans.proProduct, packs: d.plans.packs } };
}

/** Ask Google Play about a subscription already known to be this shop's, and keep the answer. */
async function checkSubscription(shop: string, token: string, d: PlanDeps): Promise<Account> {
  if (!d.play) throw new Error("Google Play isn't set up on the server");
  const s = await d.play.subscription(token);
  if (!s?.active) return d.accounts.setSubscription(shop, token, null);
  let acknowledged = s.acknowledged;
  if (!acknowledged) {
    acknowledged = await d.play.acknowledge(s.product, token).then(
      () => true,
      () => false, // tried again on the next check
    );
  }
  return d.accounts.setSubscription(shop, token, { token, product: s.product, until: s.until, renews: s.renews, acknowledged, checkedAt: d.now() });
}

export type Bought = { ok: true; pending?: boolean } | { ok: false; status: number; error: string };
const no = (status: number, error: string): Bought => ({ ok: false, status, error });

export async function purchase(shop: string, body: unknown, d: PlanDeps): Promise<Bought> {
  const { kind, token } = (body ?? {}) as { kind?: unknown; token?: unknown };
  if (typeof token !== "string" || !/^[\w.:-]{10,1500}$/.test(token)) return no(400, "Not a purchase");
  if (!d.plans.on || !d.play) return no(503, "Plans aren't open yet");
  const tag = await d.hash(shop);

  if (kind === "pro") {
    const s = await d.play.subscription(token);
    if (!s || s.product !== d.plans.proProduct) return no(400, "Google Play doesn't know this purchase");
    const known = (await d.accounts.open(shop)).sub?.token;
    // bought again from the Play Store itself: no tag, but it continues this shop's old purchase
    const mine = s.owner ? s.owner === tag : Boolean(known) && (known === token || known === s.previous);
    if (!mine) return no(403, "This plan was bought with another Opeska account. Sign in to that one.");
    if (s.pending) return { ok: true, pending: true };
    if (!s.active) return no(400, "This plan has ended");
    await checkSubscription(shop, token, d);
    return { ok: true };
  }

  if (kind === "messages") {
    const p = await d.play.pack(token);
    const messages = p && Object.hasOwn(d.plans.packs, p.product) ? d.plans.packs[p.product] * p.quantity : 0;
    if (!p || !messages) return no(400, "Google Play doesn't know this purchase");
    if (p.owner !== tag) return no(403, "These messages were bought with another Opeska account. Sign in to that one.");
    if (p.pending) return { ok: true, pending: true };
    if (!p.paid || p.consumed) return no(400, "This purchase was already used or was cancelled");
    await d.accounts.addPack(shop, await d.hash(token), messages);
    // Google can sell the pack again only after this; if it fails the app sends the purchase
    // again, and addPack doesn't count it twice
    await d.play.consume(p.product, token);
    return { ok: true };
  }
  return no(400, "Not a purchase");
}
