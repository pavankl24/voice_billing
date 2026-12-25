// Opeska's server (a Cloudflare Worker). It keeps what must never be inside the app,
// where anyone could copy or change it: the SMS and WhatsApp keys, and who has paid.
// Setup: docs/MESSAGES.md and docs/PLANS.md
import { DurableObject } from "cloudflare:workers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { addPack, forget, giveCredit, openAccount, setSubscription, takeCredit, type Account, type Subscription } from "./account";
import { handle } from "./handler";
import { indiaDay, release, reserve, type Reserved } from "./limits";
import { googlePlay } from "./play";
import { readPacks } from "./plans";
import type { Keys } from "./providers";

interface Env extends Keys {
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS: string;
  SHOP_DAILY: string;
  CUSTOMER_DAILY: string;
  TOTAL_DAILY: string;
  PLANS: string;
  FREE_VOICE_BILLS: string;
  PRO_PRODUCT: string;
  MESSAGE_PACKS: string;
  ANDROID_PACKAGE: string;
  /** secret: the Google service account's JSON key, allowed to see purchases */
  PLAY_SERVICE_ACCOUNT?: string;
  /** set = only the real app may call (Firebase App Check) */
  APP_CHECK_PROJECT_NUMBER?: string;
  COUNTER: DurableObjectNamespace<Counter>;
  SHOP: DurableObjectNamespace<Shop>;
  LIMITER: RateLimit;
}

/** One counter for each shop, one for each customer number (hashed), one for everything. */
export class Counter extends DurableObject<Env> {
  reserve(day: string, limit: number, once?: string): Promise<Reserved> {
    return this.ctx.blockConcurrencyWhile(() => reserve(this.ctx.storage, day, limit, once));
  }
  release(day: string, once?: string): Promise<void> {
    return this.ctx.blockConcurrencyWhile(() => release(this.ctx.storage, day, once));
  }
  forgetBills(): Promise<void> {
    return this.ctx.blockConcurrencyWhile(async () => {
      for (const key of (await this.ctx.storage.list({ prefix: "once:" })).keys()) await this.ctx.storage.delete(key);
    });
  }
}

/** One shop's plan and message credits. */
export class Shop extends DurableObject<Env> {
  open(): Promise<Account> {
    return this.ctx.blockConcurrencyWhile(() => openAccount(this.ctx.storage, Date.now()));
  }
  setSubscription(token: string, sub: Subscription | null): Promise<Account> {
    return this.ctx.blockConcurrencyWhile(() => setSubscription(this.ctx.storage, Date.now(), token, sub));
  }
  addPack(purchase: string, messages: number): Promise<boolean> {
    return this.ctx.blockConcurrencyWhile(() => addPack(this.ctx.storage, Date.now(), purchase, messages));
  }
  takeCredit(): Promise<boolean> {
    return this.ctx.blockConcurrencyWhile(() => takeCredit(this.ctx.storage, Date.now()));
  }
  giveCredit(): Promise<void> {
    return this.ctx.blockConcurrencyWhile(() => giveCredit(this.ctx.storage, Date.now()));
  }
  forget(): Promise<void> {
    return this.ctx.blockConcurrencyWhile(() => forget(this.ctx.storage, Date.now()));
  }
}

const LOGIN_KEYS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const APP_KEYS = createRemoteJWKSet(new URL("https://firebaseappcheck.googleapis.com/v1/jwks"));

/** Customers' numbers and purchases are kept only as a hash. */
async function hash(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const day = indiaDay(Date.now());
    const counter = (name: string) => env.COUNTER.get(env.COUNTER.idFromName(name));
    const shopOf = (uid: string) => env.SHOP.get(env.SHOP.idFromName(uid));
    const countersFor = async (shop: string, to: string, once: string) => [
      { c: counter(`shop:${shop}`), limit: Number(env.SHOP_DAILY), once: await hash(once) as string | undefined },
      { c: counter(`to:${await hash(to)}`), limit: Number(env.CUSTOMER_DAILY), once: undefined },
      { c: counter("total"), limit: Number(env.TOTAL_DAILY), once: undefined },
    ];
    const fetcher: typeof fetch = (...a) => fetch(...a);
    return handle(req, {
      keys: env,
      origins: env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
      fetch: fetcher,
      hash,
      now: () => Date.now(),
      plans: { on: env.PLANS === "on", freeVoiceBills: Number(env.FREE_VOICE_BILLS), proProduct: env.PRO_PRODUCT, packs: readPacks(env.MESSAGE_PACKS) },
      play: env.PLAY_SERVICE_ACCOUNT ? googlePlay(env.PLAY_SERVICE_ACCOUNT, env.ANDROID_PACKAGE, fetcher) : null,
      accounts: {
        open: (s) => shopOf(s).open(),
        setSubscription: (s, token, sub) => shopOf(s).setSubscription(token, sub),
        addPack: (s, purchase, messages) => shopOf(s).addPack(purchase, messages),
        takeCredit: (s) => shopOf(s).takeCredit(),
        giveCredit: (s) => shopOf(s).giveCredit(),
        forget: (s) => shopOf(s).forget(),
      },
      async verify(token) {
        if (!env.FIREBASE_PROJECT_ID) return null; // not set up: nobody gets in
        try {
          const { payload } = await jwtVerify(token, LOGIN_KEYS, {
            algorithms: ["RS256"],
            issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
            audience: env.FIREBASE_PROJECT_ID,
          });
          return payload.sub || null;
        } catch {
          return null;
        }
      },
      async realApp(token) {
        const n = env.APP_CHECK_PROJECT_NUMBER;
        if (!n) return true;
        if (!token) return false;
        try {
          await jwtVerify(token, APP_KEYS, { algorithms: ["RS256"], typ: "JWT", issuer: `https://firebaseappcheck.googleapis.com/${n}`, audience: `projects/${n}` });
          return true;
        } catch {
          return false;
        }
      },
      calm: async (shop) => (await env.LIMITER.limit({ key: shop })).success,
      mayBuy: async (shop) => (await counter(`buy:${shop}`).reserve(day, 50)) === "ok",
      forgetBills: (shop) => counter(`shop:${shop}`).forgetBills(),
      async reserve(shop, to, once) {
        const taken = [];
        for (const x of await countersFor(shop, to, once)) {
          const r = await x.c.reserve(day, x.limit, x.once);
          if (r !== "ok") {
            for (const t of taken) await t.c.release(day, t.once);
            return r;
          }
          taken.push(x);
        }
        return "ok";
      },
      async release(shop, to, once) {
        for (const x of await countersFor(shop, to, once)) await x.c.release(day, x.once);
      },
    });
  },
} satisfies ExportedHandler<Env>;
