// GET  /health          says what is set up.
// GET  /plan            the shop's plan and message credits.
// POST /purchase        checks a Google Play purchase and gives the shop what it bought.
// POST /bill            sends one bill by SMS and/or WhatsApp.
// POST /account/delete  forgets the shop.
// Every POST needs a signed-in shopkeeper (and the real app, once App Check is on).
import { readBill, type Channel } from "./bill";
import type { Reserved } from "./limits";
import { currentPlan, purchase, type PlanDeps } from "./plans";
import { sendSms, sendWhatsapp, smsReady, whatsappReady, type Keys, type Outcome } from "./providers";

export type Result = Outcome | "duplicate" | "limit" | "credits" | "off";

export interface Deps extends PlanDeps {
  keys: Keys;
  origins: string[];
  /** the shopkeeper's Firebase user id, or null when the login token isn't valid */
  verify(token: string): Promise<string | null>;
  /** is this the real Opeska app? (always true until App Check is set up) */
  realApp(token: string | null): Promise<boolean>;
  /** false when one shop asks far too often */
  calm(shop: string): Promise<boolean>;
  reserve(shop: string, to: string, once: string): Promise<Reserved>;
  release(shop: string, to: string, once: string): Promise<void>;
  /** purchase checks a day, so nobody can use up the Google Play quota */
  mayBuy(shop: string): Promise<boolean>;
  forgetBills(shop: string): Promise<void>;
  fetch: typeof fetch;
}

const MAX_BODY = 4000;

export async function handle(req: Request, d: Deps): Promise<Response> {
  const origin = req.headers.get("origin") ?? "";
  const cors: Record<string, string> = d.origins.includes(origin)
    ? {
        "access-control-allow-origin": origin,
        "access-control-allow-headers": "authorization, content-type, x-firebase-appcheck",
        "access-control-allow-methods": "GET, POST",
        vary: "origin",
      }
    : {};
  const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { ...cors, "cache-control": "no-store" } });
  const { pathname } = new URL(req.url);
  const route = `${req.method} ${pathname}`;

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (route === "GET /health") return reply(200, { sms: smsReady(d.keys), whatsapp: whatsappReady(d.keys), plans: d.plans.on, payments: Boolean(d.play) });
  if (!["GET /plan", "POST /purchase", "POST /bill", "POST /account/delete"].includes(route)) return reply(404, { error: "Not found" });

  const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token && route === "GET /plan") return reply(200, await currentPlan(null, d)); // the demo
  const shop = token ? await d.verify(token) : null;
  if (!shop) return reply(401, { error: "Sign in again" });
  if (!(await d.realApp(req.headers.get("x-firebase-appcheck")))) return reply(403, { error: "Please use the Opeska app from the Play Store" });
  if (!(await d.calm(shop))) return reply(429, { error: "Too many tries. Wait a minute." });

  if (route === "GET /plan") return reply(200, await currentPlan(shop, d));
  if (route === "POST /account/delete") {
    await d.accounts.forget(shop);
    await d.forgetBills(shop);
    return reply(200, { ok: true });
  }

  const text = await req.text();
  if (text.length > MAX_BODY) return reply(413, { error: "Too long" });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "Not understood" });
  }

  if (route === "POST /purchase") {
    if (!(await d.mayBuy(shop))) return reply(429, { error: "Too many tries today" });
    try {
      const r = await purchase(shop, body, d);
      return r.ok ? reply(200, { pending: Boolean(r.pending), plan: await currentPlan(shop, d) }) : reply(r.status, { error: r.error });
    } catch (e) {
      console.warn("Purchase check failed:", (e as Error).message);
      return reply(502, { error: "Google Play didn't answer. Your payment is safe; try again soon." });
    }
  }

  const bill = readBill(body);
  if (typeof bill === "string") return reply(400, { error: bill });
  const send = async (channel: Channel): Promise<Result> => {
    const [ready, via] = channel === "sms" ? [smsReady, sendSms] : [whatsappReady, sendWhatsapp];
    if (!ready(d.keys)) return "off";
    const once = `${bill.billId}:${channel}:${bill.to}`;
    const slot = await d.reserve(shop, bill.to, once);
    if (slot !== "ok") return slot;
    // each message costs Opeska money, so with plans on it uses up a bought credit
    if (d.plans.on && !(await d.accounts.takeCredit(shop))) {
      await d.release(shop, bill.to, once);
      return "credits";
    }
    const outcome = await via(bill, d.keys, d.fetch);
    if (outcome === "failed") {
      await d.release(shop, bill.to, once);
      if (d.plans.on) await d.accounts.giveCredit(shop);
    }
    return outcome;
  };
  const results = Object.fromEntries(await Promise.all(bill.channels.map(async (c) => [c, await send(c)] as const)));
  return reply(200, { results });
}
