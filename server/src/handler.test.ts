// The message server without the internet: login, limits, never twice, and what goes out.
import { describe, expect, it, vi } from "vitest";
import { indianMobile, plain } from "./bill";
import { handle, type Deps } from "./handler";
import { memoryAccounts, memory } from "./memory.test-helper";
import { indiaDay, release, reserve } from "./limits";

const KEYS = { MSG91_AUTHKEY: "k", MSG91_TEMPLATE_ID: "t", WHATSAPP_TOKEN: "w", WHATSAPP_PHONE_ID: "42", WHATSAPP_TEMPLATE: "opeska_bill" };
const BILL = { billId: "bill1234", to: "98765 43210", shop: "Sri Lakshmi Stores", total: 278, paid: 200, items: "Sugar 2 kg ₹90, Milk 1.5 l ₹80", channels: ["sms", "whatsapp"] };

const ok = (url: string) => Response.json(url.includes("msg91") ? { type: "success", message: "1" } : { messages: [{ id: "wamid.1" }] });

function setup(answer: (url: string) => Response | Promise<Response> = ok, more: Partial<Deps> = {}, limit = 10) {
  const store = memory();
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const deps: Deps = {
    keys: KEYS,
    origins: ["https://localhost"],
    verify: async (t) => (t === "good" ? "shop1" : null),
    reserve: (_s, _t, once) => reserve(store, "2026-12-22", limit, once),
    release: (_s, _t, once) => release(store, "2026-12-22", once),
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
      return answer(url);
    }) as unknown as typeof fetch,
    plans: { on: false, freeVoiceBills: 10, proProduct: "opeska_pro", packs: { messages_500: 500 } },
    accounts: memoryAccounts(() => 0),
    play: null,
    hash: async (x) => `#${x}`,
    now: () => 0,
    realApp: async () => true,
    calm: async () => true,
    mayBuy: async () => true,
    forgetBills: async () => {},
    ...more,
  };
  const post = async (body: unknown, token = "good", origin = "https://localhost") => {
    const res = await handle(
      new Request("https://x.dev/bill", { method: "POST", headers: { authorization: `Bearer ${token}`, origin }, body: typeof body === "string" ? body : JSON.stringify(body) }),
      deps,
    );
    return { status: res.status, cors: res.headers.get("access-control-allow-origin"), json: (await res.json()) as any };
  };
  return { post, calls, deps };
}
vi.spyOn(console, "warn").mockImplementation(() => {});

describe("sending a bill", () => {
  it("goes out by SMS and WhatsApp with the approved wording's blanks filled in", async () => {
    const { post, calls } = setup();
    expect((await post(BILL)).json).toEqual({ results: { sms: "sent", whatsapp: "sent" } });
    const sms = calls.find((c) => c.url.includes("msg91"))!;
    expect(sms.headers.authkey).toBe("k");
    expect(sms.body).toEqual({ flow_id: "t", template_id: "t", recipients: [{ mobiles: "919876543210", shop: "Sri Lakshmi Stores", total: "278", paid: "200" }] });
    const wa = calls.find((c) => c.url.includes("facebook"))!;
    expect(wa.url).toBe("https://graph.facebook.com/v27.0/42/messages");
    expect(wa.body.to).toBe("+919876543210");
    expect(wa.body.template.components[0].parameters.map((p: any) => p.text)).toEqual(["Sri Lakshmi Stores", "Sugar 2 kg ₹90, Milk 1.5 l ₹80", "278", "200"]);
  });
  it("never goes twice, but may go to a corrected number", async () => {
    const { post, calls } = setup();
    await post(BILL);
    expect((await post(BILL)).json.results).toEqual({ sms: "duplicate", whatsapp: "duplicate" });
    expect(calls).toHaveLength(2);
    expect((await post({ ...BILL, to: "9876543211" })).json.results.sms).toBe("sent");
  });
  it("can be tried again after a refusal, not after an unclear answer", async () => {
    let answer: () => Response = () => Response.json({ type: "error", message: "no balance" });
    const { post } = setup(() => answer());
    const sms = { ...BILL, channels: ["sms"] };
    expect((await post(sms)).json.results.sms).toBe("failed");
    answer = () => { throw new Error("timed out"); };
    expect((await post(sms)).json.results.sms).toBe("unknown");
    answer = () => ok("msg91");
    expect((await post(sms)).json.results.sms).toBe("duplicate");
  });
  it("one channel failing doesn't stop the other", async () => {
    const { post } = setup((u) => (u.includes("facebook") ? Response.json({ error: {} }, { status: 400 }) : ok(u)));
    expect((await post(BILL)).json.results).toEqual({ sms: "sent", whatsapp: "failed" });
  });
  it("stops at the daily limit", async () => {
    const { post, calls } = setup(ok, {}, 1);
    await post({ ...BILL, channels: ["sms"] });
    expect((await post({ ...BILL, billId: "bill5678", channels: ["sms"] })).json.results.sms).toBe("limit");
    expect(calls).toHaveLength(1);
  });
  it("says a channel is off until its keys are set", async () => {
    const { post, calls } = setup(ok, { keys: { MSG91_AUTHKEY: "k", MSG91_TEMPLATE_ID: "t" } });
    expect((await post(BILL)).json.results).toEqual({ sms: "sent", whatsapp: "off" });
    expect(calls).toHaveLength(1);
  });
});

describe("who and what is refused", () => {
  it("needs a signed-in shopkeeper", async () => {
    const { post, calls } = setup();
    expect((await post(BILL, "bad")).status).toBe(401);
    expect(calls).toHaveLength(0);
  });
  it.each([
    [{ ...BILL, to: "12345" }], [{ ...BILL, to: "+1 415 555 0100" }], [{ ...BILL, total: "278" }], [{ ...BILL, paid: 300 }], [{ ...BILL, total: 0, paid: 0 }],
    [{ ...BILL, shop: "://" }], [{ ...BILL, billId: "a b" }], [{ ...BILL, channels: ["email"] }], ["not json"], [null],
  ])("refuses %j", async (b) => {
    const { post, calls } = setup();
    expect((await post(b)).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
  it("refuses a huge request", async () => expect((await setup().post({ ...BILL, items: "x".repeat(5000) })).status).toBe(413));
  it("lets only the app's own pages read the answer", async () => {
    expect((await setup().post(BILL, "good", "https://evil.example")).cors).toBeNull();
    expect((await setup().post(BILL)).cors).toBe("https://localhost");
  });
});

describe("details", () => {
  it("numbers", () => {
    expect(["9876543210", "+91 98765 43210", "09876543210", "919876543210"].map(indianMobile)).toEqual(Array(4).fill("919876543210"));
    expect(["5876543210", "98765", "", undefined].map(indianMobile)).toEqual([null, null, null, null]);
  });
  it("links can't be put in a message", () => {
    expect(plain("Win at https://evil.com/x now", 60)).toBe("Win at evil com x now");
    expect(plain("ಶ್ರೀ ಲಕ್ಷ್ಮಿ\nಸ್ಟೋರ್ಸ್ 1.5", 60)).toBe("ಶ್ರೀ ಲಕ್ಷ್ಮಿ ಸ್ಟೋರ್ಸ್ 1.5");
    expect(plain("a".repeat(50), 30)).toHaveLength(30);
  });
  it("the day turns at midnight in India, and old bills are forgotten", async () => {
    expect(indiaDay(Date.parse("2026-12-22T18:29:00Z"))).toBe("2026-12-22");
    expect(indiaDay(Date.parse("2026-12-22T18:31:00Z"))).toBe("2026-12-23");
    const s = memory();
    expect(await reserve(s, "2026-12-20", 1, "a")).toBe("ok");
    expect(await reserve(s, "2026-12-21", 1, "a")).toBe("duplicate");
    expect(await reserve(s, "2026-12-22", 1, "b")).toBe("ok");
    expect((await s.list({ prefix: "once:" })).size).toBe(1);
  });
});
