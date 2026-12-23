// Sends a bill to the customer by itself, through Opeska's message server (server/):
// nothing opens on the shopkeeper's phone. Without the server (or signal, or a login)
// the bill can still be sent the old way, from the phone's own SMS or WhatsApp.
import { idToken } from "./auth";
import { findProduct, money, qtyText } from "./billing";
import { indianMobile } from "./phone";
import type { State } from "./store";
import type { Bill, Customer } from "./types";

export type Channel = "sms" | "whatsapp";
/** The server's answer for each channel. "sent" = the SMS or WhatsApp service took it. */
export type SendResult = "sent" | "failed" | "unknown" | "duplicate" | "limit" | "off";
export type Results = Partial<Record<Channel, SendResult>>;

const SERVER = ((import.meta.env.VITE_MESSAGE_URL as string | undefined) ?? "").trim().replace(/\/+$/, "");
export const messagesReady = Boolean(SERVER);

export const channelsOf = (s: State): Channel[] => [...(s.settings.sendSms ? ["sms" as const] : []), ...(s.settings.sendWhatsapp ? ["whatsapp" as const] : [])];

/** Send by itself after saving? Only to a customer who agreed to it (WhatsApp requires that). */
export const sendsItself = (bill: Bill, customer: Customer | undefined): boolean =>
  Boolean(!bill.practice && customer?.autoBill && customer.phone && indianMobile(customer.phone));

/** What the server needs to fill in the approved message. */
export function billMessage(bill: Bill, s: State, phone: string, channels: Channel[]) {
  const items = bill.lines.map((l) => {
    const p = findProduct(s, l.productId);
    return `${p?.name || p?.kn || "Item"} ${qtyText(l, p)} ${money(l.amount)}`;
  });
  return {
    billId: bill.id,
    to: indianMobile(phone),
    shop: s.settings.shopName,
    total: bill.total,
    paid: Math.min(bill.total, Math.round((bill.payments.cash + bill.payments.upi) * 100) / 100),
    items: items.join(", ").slice(0, 900),
    channels,
  };
}

export async function sendBill(bill: Bill, s: State, phone: string, channels = channelsOf(s)): Promise<Results> {
  const token = await idToken();
  if (!token) throw new Error("Sign in with your phone number or Google to send bills from Opeska.");
  let res: Response;
  try {
    res = await fetch(`${SERVER}/bill`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(billMessage(bill, s, phone, channels)),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error("Couldn't reach Opeska's message server. Check the internet.");
  }
  const json = (await res.json().catch(() => ({}))) as { results?: Results; error?: string };
  if (!res.ok || !json.results) throw new Error(json.error ?? "The bill could not be sent.");
  return json.results;
}

/** What is still worth sending after `r`: never a message that went, or may have gone. */
export const stillToSend = (channels: Channel[], r: Results): Channel[] =>
  channels.filter((c) => !r[c] || r[c] === "failed" || r[c] === "limit" || r[c] === "off");

const NAMES: Record<Channel, string> = { sms: "SMS", whatsapp: "WhatsApp" };
const SAYS: Record<SendResult, string> = {
  sent: "sent",
  duplicate: "already sent or tried",
  failed: "not sent",
  unknown: "no answer; it may have been sent",
  limit: "today's limit is reached",
  off: "not set up yet",
};

/** "SMS sent · WhatsApp sent". A channel that isn't set up is left out when the other one worked. */
export function resultText(r: Results): { ok: boolean; text: string } {
  const all = Object.entries(r) as [Channel, SendResult][];
  const good = (x: SendResult) => x === "sent" || x === "duplicate";
  const worked = all.some(([, x]) => good(x));
  const shown = worked ? all.filter(([, x]) => x !== "off") : all;
  return { ok: shown.length > 0 && shown.every(([, x]) => good(x)), text: shown.map(([c, x]) => `${NAMES[c]} ${SAYS[x]}`).join(" · ") };
}
