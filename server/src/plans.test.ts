// Plans, trial and purchases against a pretend Google Play.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRIAL_MS } from "./account";
import { handle, type Deps } from "./handler";
import { memory, memoryAccounts } from "./memory.test-helper";
import { release, reserve } from "./limits";
import { googlePlay, readPack, readSubscription, type Play, type PlayPack, type PlaySubscription } from "./play";
import { readPacks } from "./plans";

const DAY = 24 * 3600_000;
const T = "token-0000000001";
vi.spyOn(console, "warn").mockImplementation(() => {});

let now: number;
let subs: Record<string, PlaySubscription>;
let packs: Record<string, PlayPack>;
let down: boolean;
let log: string[];
let deps: Deps;
const sub = (more: Partial<PlaySubscription> = {}): PlaySubscription =>
  ({ product: "opeska_pro", until: now + 30 * DAY, renews: true, active: true, pending: false, acknowledged: false, owner: "#shop1", ...more });
const pack = (more: Partial<PlayPack> = {}): PlayPack => ({ product: "messages_500", quantity: 1, paid: true, pending: false, consumed: false, owner: "#shop1", ...more });

beforeEach(() => {
  now = Date.parse("2027-01-10T06:00:00Z");
  subs = {};
  packs = {};
  down = false;
  log = [];
  const answer = <V,>(v: V) => {
    if (down) throw new Error("no answer");
    return v;
  };
  const play: Play = {
    subscription: async (t) => answer(subs[t] ? { ...subs[t], active: subs[t].active && subs[t].until > now } : null),
    acknowledge: async (_p, t) => { answer(0); log.push(`ack ${t}`); subs[t].acknowledged = true; },
    pack: async (t) => answer(packs[t] ?? null),
    consume: async (_p, t) => { answer(0); log.push(`consume ${t}`); packs[t].consumed = true; },
  };
  const bills = memory();
  deps = {
    keys: { MSG91_AUTHKEY: "k", MSG91_TEMPLATE_ID: "t" },
    origins: ["https://localhost"],
    verify: async (t) => (t.startsWith("shop") ? t : null),
    realApp: async () => true,
    calm: async () => true,
    mayBuy: async () => true,
    reserve: (_s, _t, once) => reserve(bills, "2027-01-10", 100, once),
    release: (_s, _t, once) => release(bills, "2027-01-10", once),
    forgetBills: async () => {},
    fetch: (async () => Response.json({ type: "success" })) as unknown as typeof fetch,
    plans: { on: true, freeVoiceBills: 10, proProduct: "opeska_pro", packs: { messages_500: 500 } },
    accounts: memoryAccounts(() => now),
    play,
    hash: async (x) => `#${x}`,
    now: () => now,
  };
});

const call = async (method: string, path: string, body?: unknown, shop: string | null = "shop1") => {
  const res = await handle(new Request(`https://x.dev${path}`, { method, headers: shop ? { authorization: `Bearer ${shop}` } : {}, body: body ? JSON.stringify(body) : undefined }), deps);
  return { status: res.status, json: (await res.json()) as any };
};
const plan = async (shop?: string | null) => (await call("GET", "/plan", undefined, shop)).json;
const buy = (kind: string, token = T, shop = "shop1") => call("POST", "/purchase", { kind, token }, shop);
let n = 0;
const bill = async () => (await call("POST", "/bill", { billId: `bill-${n++}`, to: "9876543210", shop: "Shop", total: 10, paid: 10, items: "x", channels: ["sms"] })).json.results.sms;

describe("trial and plan", () => {
  it("starts with 3 days of everything, then Free, never locked out", async () => {
    expect(await plan()).toMatchObject({ on: true, plan: "trial", until: now + TRIAL_MS, freeVoiceBills: 10, tag: "#shop1" });
    now += TRIAL_MS - 1;
    expect((await plan()).plan).toBe("trial");
    now += 1;
    expect(await plan()).toMatchObject({ plan: "free", freeVoiceBills: 10 });
  });
  it("starts no trial while plans are off, nor for the demo", async () => {
    deps.plans.on = false;
    expect(await plan()).toMatchObject({ on: false });
    now += 90 * DAY;
    deps.plans.on = true;
    expect((await plan(null)).plan).toBe("free");
    expect((await plan()).plan).toBe("trial");
  });
  it("a bought plan counts once Google confirms it, and is acknowledged", async () => {
    subs[T] = sub();
    expect((await buy("pro")).json).toMatchObject({ pending: false, plan: { plan: "pro", until: now + 30 * DAY, renews: true } });
    expect(log).toEqual([`ack ${T}`]);
  });
  it("renews by asking Google again, and ends when Google says so", async () => {
    subs[T] = sub();
    await buy("pro");
    now += 31 * DAY;
    subs[T].until = now + 29 * DAY;
    expect((await plan()).plan).toBe("pro");
    now += 30 * DAY;
    expect((await plan()).plan).toBe("free");
  });
  it("a refund ends the plan within a day", async () => {
    subs[T] = sub();
    await buy("pro");
    now += 4 * DAY;
    subs[T].active = false;
    expect((await plan()).plan).toBe("free");
  });
  it("Google being down for a day doesn't cut off a paying shop", async () => {
    subs[T] = sub();
    await buy("pro");
    now += 30 * DAY + 3600_000;
    down = true;
    expect((await plan()).plan).toBe("pro");
    now += DAY;
    expect((await plan()).plan).toBe("free");
  });
  it("tries the acknowledgement again if it failed", async () => {
    subs[T] = sub();
    const ack = deps.play!.acknowledge;
    deps.play!.acknowledge = async () => { throw new Error("no"); };
    expect((await buy("pro")).json.plan.plan).toBe("pro");
    deps.play!.acknowledge = ack;
    await plan();
    expect(log).toEqual([`ack ${T}`]);
  });
});

describe("cheating", () => {
  it("a made-up or another shop's purchase gives nothing", async () => {
    expect((await buy("pro")).status).toBe(400);
    subs[T] = sub();
    packs[T] = pack();
    expect((await buy("pro", T, "shop2")).status).toBe(403);
    expect((await buy("messages", T, "shop2")).status).toBe(403);
    subs[T] = sub({ owner: undefined });
    packs[T] = pack({ owner: undefined });
    expect((await buy("pro")).status).toBe(403);
    expect((await buy("messages")).status).toBe(403);
    expect((await plan("shop2")).plan).toBe("trial");
  });
  it("another product, an ended plan or a strange token is refused", async () => {
    subs[T] = sub({ product: "something_else" });
    expect((await buy("pro")).status).toBe(400);
    subs[T] = sub({ active: false });
    expect((await buy("pro")).status).toBe(400);
    packs[T] = pack({ product: "constructor" });
    expect((await buy("messages")).status).toBe(400);
    expect((await buy("pro", "../../x?y=1")).status).toBe(400);
    expect((await buy("gold")).status).toBe(400);
  });
  it("needs a login, the real app, and patience", async () => {
    expect((await call("POST", "/purchase", { kind: "pro", token: T }, null)).status).toBe(401);
    deps.mayBuy = async () => false;
    expect((await buy("pro")).status).toBe(429);
    deps.calm = async () => false;
    expect((await call("GET", "/plan")).status).toBe(429);
    deps.realApp = async (t) => t === "real";
    expect((await call("GET", "/plan")).status).toBe(403);
  });
  it("buying again from the Play Store continues the shop's own plan", async () => {
    subs[T] = sub();
    await buy("pro");
    subs["token-0000000002"] = sub({ owner: undefined, previous: T, until: now + 60 * DAY });
    expect((await buy("pro", "token-0000000002")).json.plan.until).toBe(now + 60 * DAY);
  });
});

describe("message packs", () => {
  it("are counted once, then used one by one", async () => {
    expect(await bill()).toBe("credits");
    packs[T] = pack();
    expect((await buy("messages")).json.plan.credits).toBe(500);
    expect((await buy("messages")).status).toBe(400); // already used
    expect(await bill()).toBe("sent");
    expect((await plan()).credits).toBe(499);
  });
  it("a pack whose last step failed can be sent again without counting twice", async () => {
    packs[T] = pack();
    const consume = deps.play!.consume;
    deps.play!.consume = async () => { throw new Error("no"); };
    expect((await buy("messages")).status).toBe(502);
    deps.play!.consume = consume;
    expect((await buy("messages")).json.plan.credits).toBe(500);
  });
  it("waits for a slow payment", async () => {
    packs[T] = pack({ paid: false, pending: true });
    expect((await buy("messages")).json).toMatchObject({ pending: true, plan: { credits: 0 } });
  });
  it("a message that didn't go costs nothing", async () => {
    packs[T] = pack();
    await buy("messages");
    deps.fetch = (async () => Response.json({ type: "error" })) as unknown as typeof fetch;
    expect(await bill()).toBe("failed");
    expect((await plan()).credits).toBe(500);
  });
});

it("deleting the account forgets the plan and credits but not that the trial was used", async () => {
  await plan();
  packs[T] = pack();
  await buy("messages");
  now += 4 * DAY;
  expect((await call("POST", "/account/delete")).status).toBe(200);
  expect(await plan()).toMatchObject({ plan: "free", credits: 0 });
});

describe("Google Play's own format", () => {
  it("reads a subscription", () => {
    const j = {
      subscriptionState: "SUBSCRIPTION_STATE_CANCELED",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
      lineItems: [{ productId: "opeska_pro", expiryTime: "2027-02-01T00:00:00Z", autoRenewingPlan: { autoRenewEnabled: false } }],
      externalAccountIdentifiers: { obfuscatedExternalAccountId: "abc" },
    };
    const at = Date.parse("2027-01-01T00:00:00Z");
    expect(readSubscription(j, at)).toMatchObject({ active: true, renews: false, acknowledged: false, owner: "abc", product: "opeska_pro" });
    expect(readSubscription(j, at + 60 * DAY)!.active).toBe(false);
    expect(readSubscription({ ...j, subscriptionState: "SUBSCRIPTION_STATE_ON_HOLD" }, at)!.active).toBe(false);
    expect(readSubscription(null, at)).toBeNull();
  });
  it("reads a message pack and the pack list", () => {
    expect(readPack({ purchaseStateContext: { purchaseState: "PURCHASED" }, obfuscatedExternalAccountId: "abc", productLineItem: [{ productId: "messages_500", productOfferDetails: { quantity: 2, consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED" } }] }))
      .toEqual({ product: "messages_500", quantity: 2, paid: true, pending: false, consumed: false, owner: "abc" });
    expect(readPacks("messages_500:500, big:2000,bad")).toEqual({ messages_500: 500, big: 2000 });
  });
  it("signs in to Google with the service account and asks the right address", async () => {
    const { privateKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", privateKey) as ArrayBuffer).toString("base64");
    const pem = `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g)!.join("\n")}\n-----END PRIVATE KEY-----\n`;
    const urls: string[] = [];
    const fetcher = (async (url: string) => {
      urls.push(url);
      return url.includes("oauth2") ? Response.json({ access_token: "a", expires_in: 3600 }) : new Response("", { status: 404 });
    }) as unknown as typeof fetch;
    expect(await googlePlay(JSON.stringify({ client_email: "x@y", private_key: pem }), "in.lekka.app", fetcher).subscription("abc:1")).toBeNull();
    expect(urls).toEqual(["https://oauth2.googleapis.com/token", "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/in.lekka.app/purchases/subscriptionsv2/tokens/abc%3A1"]);
  });
});
