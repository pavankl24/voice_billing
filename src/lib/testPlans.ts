// The test APK (npm run build:test) shows the plan and payment screens before Google Play is set up:
// planned prices, and a payment that takes no money. The Play Store build never contains this mode.
import type { Offer } from "./purchases";
import type { Plan } from "./plan";

export const TEST_PLANS = import.meta.env.MODE === "testapk";

const DAY = 24 * 3600_000;
export const testTrial = (): Plan => ({ on: true, plan: "trial", until: Date.now() + 3 * DAY, credits: 0, freeVoiceBills: 10, tag: "test" });
export const testFree = (): Plan => ({ ...testTrial(), plan: "free", until: undefined });
export const testPro = (o: Offer): Plan => ({ ...testTrial(), plan: "pro", until: Date.now() + (o.basePlan === "yearly" ? 365 : 30) * DAY, renews: true });
export const TEST_OFFERS: Offer[] = [
  { kind: "pro", product: "test", basePlan: "monthly", title: "Monthly", price: "₹299 every month" },
  { kind: "pro", product: "test", basePlan: "yearly", title: "Yearly", price: "₹3,229 every year" },
];
