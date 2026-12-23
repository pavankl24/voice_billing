// Opeska's message server (a Cloudflare Worker). It exists so the SMS and WhatsApp keys
// never ship inside the app, where anyone could copy them. Setup: docs/MESSAGES.md
import { DurableObject } from "cloudflare:workers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { handle } from "./handler";
import { indiaDay, release, reserve, type Reserved } from "./limits";
import type { Keys } from "./providers";

interface Env extends Keys {
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS: string;
  SHOP_DAILY: string;
  CUSTOMER_DAILY: string;
  TOTAL_DAILY: string;
  COUNTER: DurableObjectNamespace<Counter>;
}

/** One counter for each shop, one for each customer number (hashed), one for everything. */
export class Counter extends DurableObject<Env> {
  reserve(day: string, limit: number, once?: string): Promise<Reserved> {
    return this.ctx.blockConcurrencyWhile(() => reserve(this.ctx.storage, day, limit, once));
  }
  release(day: string, once?: string): Promise<void> {
    return this.ctx.blockConcurrencyWhile(() => release(this.ctx.storage, day, once));
  }
}

const GOOGLE_KEYS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

/** Customers' numbers are kept only as a hash. */
async function hash(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const day = indiaDay(Date.now());
    const counter = (name: string) => env.COUNTER.get(env.COUNTER.idFromName(name));
    const countersFor = async (shop: string, to: string, once: string) => [
      { c: counter(`shop:${shop}`), limit: Number(env.SHOP_DAILY), once: await hash(once) as string | undefined },
      { c: counter(`to:${await hash(to)}`), limit: Number(env.CUSTOMER_DAILY), once: undefined },
      { c: counter("total"), limit: Number(env.TOTAL_DAILY), once: undefined },
    ];
    return handle(req, {
      keys: env,
      origins: env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
      fetch: (...a) => fetch(...a),
      async verify(token) {
        if (!env.FIREBASE_PROJECT_ID) return null; // not set up: nobody gets in
        try {
          const { payload } = await jwtVerify(token, GOOGLE_KEYS, {
            algorithms: ["RS256"],
            issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
            audience: env.FIREBASE_PROJECT_ID,
          });
          return payload.sub || null;
        } catch {
          return null;
        }
      },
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
