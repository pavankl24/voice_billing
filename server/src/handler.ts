// POST /bill  sends one bill by SMS and/or WhatsApp for a signed-in shopkeeper.
// GET  /health says which of the two are set up.
import { readBill, type Channel } from "./bill";
import type { Reserved } from "./limits";
import { sendSms, sendWhatsapp, smsReady, whatsappReady, type Keys, type Outcome } from "./providers";

export type Result = Outcome | "duplicate" | "limit" | "off";

export interface Deps {
  keys: Keys;
  origins: string[];
  /** the shopkeeper's Firebase user id, or null when the login token isn't valid */
  verify(token: string): Promise<string | null>;
  reserve(shop: string, to: string, once: string): Promise<Reserved>;
  release(shop: string, to: string, once: string): Promise<void>;
  fetch: typeof fetch;
}

const MAX_BODY = 4000;

export async function handle(req: Request, d: Deps): Promise<Response> {
  const origin = req.headers.get("origin") ?? "";
  const cors: Record<string, string> = d.origins.includes(origin)
    ? { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST", vary: "origin" }
    : {};
  const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { ...cors, "cache-control": "no-store" } });
  const { pathname } = new URL(req.url);

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method === "GET" && pathname === "/health") return reply(200, { sms: smsReady(d.keys), whatsapp: whatsappReady(d.keys) });
  if (req.method !== "POST" || pathname !== "/bill") return reply(404, { error: "Not found" });

  const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  const shop = token ? await d.verify(token) : null;
  if (!shop) return reply(401, { error: "Sign in again" });

  const text = await req.text();
  if (text.length > MAX_BODY) return reply(413, { error: "Too long" });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "Not a bill" });
  }
  const bill = readBill(body);
  if (typeof bill === "string") return reply(400, { error: bill });

  const send = async (channel: Channel): Promise<Result> => {
    const [ready, via] = channel === "sms" ? [smsReady, sendSms] : [whatsappReady, sendWhatsapp];
    if (!ready(d.keys)) return "off";
    const once = `${bill.billId}:${channel}:${bill.to}`;
    const slot = await d.reserve(shop, bill.to, once);
    if (slot !== "ok") return slot;
    const outcome = await via(bill, d.keys, d.fetch);
    if (outcome === "failed") await d.release(shop, bill.to, once);
    return outcome;
  };
  const results = Object.fromEntries(await Promise.all(bill.channels.map(async (c) => [c, await send(c)] as const)));
  return reply(200, { results });
}
