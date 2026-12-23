// What the app may ask for, checked before anything is sent. The app can't choose the
// words of a message, only fill in the approved message's blanks.

export type Channel = "sms" | "whatsapp";

export interface BillRequest {
  billId: string;
  /** 91XXXXXXXXXX */
  to: string;
  shop: string;
  total: string;
  paid: string;
  items: string;
  channels: Channel[];
}

/** An Indian mobile number as 91XXXXXXXXXX, or null. */
export function indianMobile(value: unknown): string | null {
  let d = String(value ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `91${d}` : null;
}

/** Letters (any script), numbers and simple marks on one line. No links or addresses can survive this. */
export function plain(value: unknown, max: number): string {
  const s = String(value ?? "")
    .replace(/https?|www/gi, " ")
    .replace(/(?<!\d)\.|\.(?!\d)/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}\s.,&'()₹×-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length <= max ? s : [...s].slice(0, max - 1).join("").trimEnd() + "…";
}

const amount = (v: unknown): string | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1_000_000 ? String(Math.round(v * 100) / 100) : null;

export function readBill(body: unknown): BillRequest | string {
  if (!body || typeof body !== "object") return "Not a bill";
  const b = body as Record<string, unknown>;
  const to = indianMobile(b.to);
  if (!to) return "Not an Indian mobile number";
  if (typeof b.billId !== "string" || !/^[\w-]{4,40}$/.test(b.billId)) return "Bad bill id";
  const total = amount(b.total);
  const paid = amount(b.paid);
  if (total === null || paid === null || !(Number(total) > 0) || Number(paid) > Number(total)) return "Bad amount";
  // an approved SMS allows about 30 letters in a blank
  const shop = plain(b.shop, 30);
  if (!shop) return "The shop needs a name";
  const asked = Array.isArray(b.channels) ? b.channels : [];
  const channels = (["sms", "whatsapp"] as const).filter((c) => asked.includes(c));
  if (!channels.length) return "Choose SMS or WhatsApp";
  return { billId: b.billId, to, shop, total, paid, items: plain(b.items, 600) || "-", channels };
}
