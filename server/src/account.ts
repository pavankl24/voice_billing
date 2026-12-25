// What Opeska knows about a shop's plan: when its trial began, its Google Play
// subscription, and its message credits. Google Play is asked for the truth (play.ts);
// the app can't set any of this itself.
import type { Store } from "./limits";

export interface Subscription {
  token: string;
  product: string;
  /** paid until (ms) */
  until: number;
  renews: boolean;
  /** Google refunds a purchase that isn't acknowledged within 3 days */
  acknowledged: boolean;
  /** when Google Play was last asked */
  checkedAt: number;
}

export interface Account {
  /** when the free trial began */
  since: number;
  sub?: Subscription;
  credits: number;
}

export interface PlanView {
  /** false: plans aren't switched on yet, everything is open */
  on: boolean;
  plan: "free" | "trial" | "pro";
  until?: number;
  renews?: boolean;
  credits: number;
  freeVoiceBills: number;
  /** goes with a purchase, so it counts only for this account */
  tag?: string;
  /** Google Play product ids: the Pro plan, and message packs with their size */
  products?: { pro: string; packs: Record<string, number> };
}

const DAY = 24 * 3600_000;
export const TRIAL_MS = 3 * DAY;

export async function openAccount(store: Store, now: number): Promise<Account> {
  const have = await store.get<Account>("account");
  if (have) return have;
  const fresh: Account = { since: now, credits: 0 };
  await store.put("account", fresh);
  return fresh;
}

/** Remember what Google Play said. An older purchase never replaces one that lasts longer. */
export async function setSubscription(store: Store, now: number, token: string, sub: Subscription | null): Promise<Account> {
  const a = await openAccount(store, now);
  const same = a.sub?.token === token;
  if (!sub && !same) return a;
  if (sub && a.sub && !same && a.sub.until > sub.until) return a;
  const next: Account = { since: a.since, credits: a.credits, ...(sub ? { sub } : {}) };
  await store.put("account", next);
  return next;
}

/** Add a bought message pack once. false: this purchase was already counted. */
export async function addPack(store: Store, now: number, purchase: string, messages: number): Promise<boolean> {
  if (await store.get(`pack:${purchase}`)) return false;
  const a = await openAccount(store, now);
  await store.put("account", { ...a, credits: a.credits + messages });
  await store.put(`pack:${purchase}`, now);
  return true;
}

export async function takeCredit(store: Store, now: number): Promise<boolean> {
  const a = await openAccount(store, now);
  if (a.credits < 1) return false;
  await store.put("account", { ...a, credits: a.credits - 1 });
  return true;
}

export async function giveCredit(store: Store, now: number): Promise<void> {
  const a = await openAccount(store, now);
  await store.put("account", { ...a, credits: a.credits + 1 });
}

/** The owner deleted the account. Only the trial's start date stays, so a trial can't be repeated. */
export async function forget(store: Store, now: number): Promise<void> {
  const { since } = await openAccount(store, now);
  for (const key of (await store.list({ prefix: "pack:" })).keys()) await store.delete(key);
  await store.put("account", { since, credits: 0 });
}

/** Time to ask Google Play again: once a day, when the paid time is over, or to finish an acknowledgement. */
export const needsCheck = (a: Account, now: number) =>
  Boolean(a.sub && (now >= a.sub.until || now - a.sub.checkedAt > DAY || !a.sub.acknowledged));

/** `unsure`: Google Play couldn't be reached, so a plan that just ran out gets one more day. */
export function planOf(a: Account, now: number, unsure = false): Pick<PlanView, "plan" | "until" | "renews" | "credits"> {
  if (a.sub && now < a.sub.until + (unsure ? DAY : 0)) return { plan: "pro", until: a.sub.until, renews: a.sub.renews, credits: a.credits };
  if (now < a.since + TRIAL_MS) return { plan: "trial", until: a.since + TRIAL_MS, credits: a.credits };
  return { plan: "free", credits: a.credits };
}
