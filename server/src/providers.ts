// The two services that carry the messages. Both only send wording approved in advance:
//   SMS       MSG91, with a message registered on DLT (India's SMS register)
//   WhatsApp  Meta's WhatsApp Cloud API, with an approved "utility" template
import type { BillRequest } from "./bill";

export interface Keys {
  MSG91_AUTHKEY?: string;
  MSG91_TEMPLATE_ID?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_ID?: string;
  WHATSAPP_TEMPLATE?: string;
  WHATSAPP_LANG?: string;
  WHATSAPP_API?: string;
}

/**
 * sent: the service accepted it · failed: it certainly didn't go ·
 * unknown: no clear answer (it may have gone, so it must not be tried again by itself)
 */
export type Outcome = "sent" | "failed" | "unknown";

export const smsReady = (k: Keys) => Boolean(k.MSG91_AUTHKEY && k.MSG91_TEMPLATE_ID);
export const whatsappReady = (k: Keys) => Boolean(k.WHATSAPP_TOKEN && k.WHATSAPP_PHONE_ID && k.WHATSAPP_TEMPLATE);

async function post(fetcher: typeof fetch, url: string, headers: Record<string, string>, body: unknown, accepted: (json: any) => boolean): Promise<Outcome> {
  let res: Response;
  try {
    res = await fetcher(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    return "unknown";
  }
  const text = await res.text().catch(() => "");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  if (res.ok && accepted(json)) return "sent";
  // the reason goes to the server's log, never the customer's number or the keys
  console.warn(`${new URL(url).host} answered ${res.status}: ${text.slice(0, 300).replace(/\d{8,}/g, "#")}`);
  return res.status >= 500 || (res.ok && json === undefined) ? "unknown" : "failed";
}

/** "Bill from {shop}: total Rs {total}, paid Rs {paid}. Thank you for your visit. - Opeska" */
export function sendSms(b: BillRequest, k: Keys, fetcher: typeof fetch): Promise<Outcome> {
  return post(
    fetcher,
    "https://control.msg91.com/api/v5/flow/",
    { authkey: k.MSG91_AUTHKEY! },
    // MSG91 names the message's id flow_id in one place and template_id in another
    { flow_id: k.MSG91_TEMPLATE_ID, template_id: k.MSG91_TEMPLATE_ID, recipients: [{ mobiles: b.to, shop: b.shop, total: b.total, paid: b.paid }] },
    (j) => j?.type === "success",
  );
}

/** The same message with the items: {{1}} shop, {{2}} items, {{3}} total, {{4}} paid */
export function sendWhatsapp(b: BillRequest, k: Keys, fetcher: typeof fetch): Promise<Outcome> {
  return post(
    fetcher,
    `https://graph.facebook.com/${k.WHATSAPP_API || "v27.0"}/${k.WHATSAPP_PHONE_ID}/messages`,
    { authorization: `Bearer ${k.WHATSAPP_TOKEN}` },
    {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: `+${b.to}`,
      type: "template",
      template: {
        name: k.WHATSAPP_TEMPLATE,
        language: { code: k.WHATSAPP_LANG || "en" },
        components: [{ type: "body", parameters: [b.shop, b.items, b.total, b.paid].map((text) => ({ type: "text", text })) }],
      },
    },
    (j) => Boolean(j?.messages?.[0]?.id),
  );
}
