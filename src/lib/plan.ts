// The shop's plan: a 3-day trial of everything, then Free (a number of voice bills a day;
// typing and scanning are never limited) or Pro. The server decides (server/src/account.ts);
// the phone remembers the last answer, so billing never waits for the internet.
// Without a server, or while plans are off there, everything is open.
import { useSyncExternalStore } from "react";
import { askServer, serverReady } from "./server";
import { TEST_PLANS, testTrial } from "./testPlans";
import type { Bill, BillLine } from "./types";

export interface Plan {
  on: boolean;
  plan: "free" | "trial" | "pro";
  until?: number;
  renews?: boolean;
  /** bills Opeska can still send by SMS or WhatsApp; one per message */
  credits: number;
  freeVoiceBills: number;
  /** goes with a purchase, so it counts only for this account */
  tag?: string;
  /** Google Play product ids: the Pro plan, and message packs with their size */
  products?: { pro: string; packs: Record<string, number> };
}

const KEY = "opeska-plan";
/** a paid plan keeps working this long without internet to confirm its renewal */
const OFFLINE_MS = 3 * 24 * 3600_000;

interface Kept {
  uid: string;
  plan: Plan;
}
let kept: Kept | null = read();
const listeners = new Set<() => void>();
if (TEST_PLANS && kept?.uid !== "test") keepPlan("test", testTrial()); // the 3 days count from the first start

function read(): Kept | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
  } catch {
    return null;
  }
}

export function keepPlan(uid: string, plan: Plan | null) {
  kept = plan && { uid, plan };
  if (kept) localStorage.setItem(KEY, JSON.stringify(kept));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export const getPlan = (): Plan | null => kept?.plan ?? null;
export const usePlan = (): Plan | null =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getPlan);

/** Ask the server; without an answer the last one stays. */
export async function refreshPlan(uid: string): Promise<void> {
  if (!serverReady || TEST_PLANS) return;
  if (kept && kept.uid !== uid) keepPlan(uid, null); // another owner signed in on this phone
  const plan = await askServer<Plan>("/plan").catch(() => null);
  if (plan) keepPlan(uid, plan);
}

/** What the shop has right now. "open" = no plans, nothing is limited. */
export function planNow(p: Plan | null, now = Date.now()): "open" | Plan["plan"] {
  if (!p?.on) return "open";
  if (p.plan === "pro" && now < (p.until ?? 0) + OFFLINE_MS) return "pro";
  if (p.plan === "trial" && now < (p.until ?? 0)) return "trial";
  return "free";
}

export const isSpoken = (lines: BillLine[]) => lines.some((l) => l.spoken);

/** Bills with spoken items saved today. */
export function voiceBillsToday(bills: Bill[], now = Date.now()): number {
  const start = new Date(now).setHours(0, 0, 0, 0);
  return bills.filter((b) => b.createdAt >= start && isSpoken(b.lines)).length;
}

export function voiceBillsLeft(p: Plan | null, bills: Bill[], now = Date.now()): number {
  return planNow(p, now) === "free" ? Math.max(0, p!.freeVoiceBills - voiceBillsToday(bills, now)) : Infinity;
}

/** Can Opeska send messages itself? With plans on, that needs message credits. */
export const canSendMessages = (p: Plan | null) => !p?.on || p.credits > 0;
