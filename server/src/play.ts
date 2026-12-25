// Asks Google Play whether a purchase is real (Android Publisher API v3). A purchase
// token from a phone proves nothing until Google confirms it here.
import { importPKCS8, SignJWT } from "jose";

export interface PlaySubscription {
  product: string;
  until: number;
  renews: boolean;
  /** the shop may use the plan now */
  active: boolean;
  /** paid by a slow method; Google hasn't got the money yet */
  pending: boolean;
  acknowledged: boolean;
  /** the account tag the app sent with the purchase */
  owner?: string;
  /** the purchase this one continues (bought again in the Play Store) */
  previous?: string;
}

export interface PlayPack {
  product: string;
  quantity: number;
  paid: boolean;
  pending: boolean;
  consumed: boolean;
  owner?: string;
}

/** null = Google doesn't know this purchase. They throw when Google can't be reached. */
export interface Play {
  subscription(token: string): Promise<PlaySubscription | null>;
  acknowledge(product: string, token: string): Promise<void>;
  pack(token: string): Promise<PlayPack | null>;
  consume(product: string, token: string): Promise<void>;
}

const SCOPE = "https://www.googleapis.com/auth/androidpublisher";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
let access: { value: string; until: number; for: string } | undefined;

async function accessToken(serviceAccount: string, fetcher: typeof fetch): Promise<string> {
  if (access && access.for === serviceAccount && access.until > Date.now()) return access.value;
  const sa = JSON.parse(serviceAccount) as { client_email: string; private_key: string };
  const assertion = await new SignJWT({ scope: SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience(TOKEN_URL)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(await importPKCS8(sa.private_key, "RS256"));
  const res = await fetcher(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google sign-in for the server answered ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  access = { value: j.access_token, until: Date.now() + (j.expires_in - 120) * 1000, for: serviceAccount };
  return access.value;
}

/** Plans in these states are paid for until their expiry time. */
const PAID = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"];

/* eslint-disable @typescript-eslint/no-explicit-any */
export function readSubscription(j: any, now: number): PlaySubscription | null {
  const item = [...(j?.lineItems ?? [])].sort((a: any, b: any) => Date.parse(b.expiryTime ?? 0) - Date.parse(a.expiryTime ?? 0))[0];
  if (!item?.productId) return null;
  const until = Date.parse(item.expiryTime ?? "") || 0;
  return {
    product: item.productId,
    until,
    renews: Boolean(item.autoRenewingPlan?.autoRenewEnabled),
    active: PAID.includes(j.subscriptionState) && until > now,
    pending: j.subscriptionState === "SUBSCRIPTION_STATE_PENDING",
    acknowledged: j.acknowledgementState === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
    owner: j.externalAccountIdentifiers?.obfuscatedExternalAccountId,
    previous: j.linkedPurchaseToken,
  };
}

export function readPack(j: any): PlayPack | null {
  const item = j?.productLineItem?.[0];
  if (!item?.productId) return null;
  const state = j.purchaseStateContext?.purchaseState;
  return {
    product: item.productId,
    quantity: Math.max(1, Number(item.productOfferDetails?.quantity) || 1),
    paid: state === "PURCHASED",
    pending: state === "PENDING",
    consumed: item.productOfferDetails?.consumptionState === "CONSUMPTION_STATE_CONSUMED",
    owner: j.obfuscatedExternalAccountId,
  };
}

export function googlePlay(serviceAccount: string, packageName: string, fetcher: typeof fetch): Play {
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases`;
  const call = async (method: "GET" | "POST", path: string): Promise<any> => {
    const res = await fetcher(base + path, {
      method,
      headers: { authorization: `Bearer ${await accessToken(serviceAccount, fetcher)}`, ...(method === "POST" ? { "content-type": "application/json" } : {}) },
      ...(method === "POST" ? { body: "{}" } : {}),
      signal: AbortSignal.timeout(10_000),
    });
    if ([400, 404, 410].includes(res.status)) return null;
    if (!res.ok) throw new Error(`Google Play answered ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  };
  const e = encodeURIComponent;
  const must = async (path: string) => {
    if ((await call("POST", path)) === null) throw new Error("Google Play refused");
  };
  return {
    subscription: async (token) => readSubscription(await call("GET", `/subscriptionsv2/tokens/${e(token)}`), Date.now()),
    acknowledge: (product, token) => must(`/subscriptions/${e(product)}/tokens/${e(token)}:acknowledge`),
    pack: async (token) => readPack(await call("GET", `/productsv2/tokens/${e(token)}`)),
    consume: (product, token) => must(`/products/${e(product)}/tokens/${e(token)}:consume`),
  };
}
