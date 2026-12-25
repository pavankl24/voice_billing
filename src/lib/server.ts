// Talks to Opeska's own server (server/): plans, purchases and automatic bills.
import { appCheckToken } from "./appCheck";
import { idToken } from "./auth";

const SERVER = ((import.meta.env.VITE_SERVER_URL as string | undefined) ?? "").trim().replace(/\/+$/, "");
export const serverReady = Boolean(SERVER);

/** The server's answer; throws in plain words. `body` = a POST. */
export async function askServer<T>(path: string, body?: unknown): Promise<T> {
  const [login, app] = await Promise.all([idToken(), appCheckToken()]);
  if (!login && body !== undefined) throw new Error("Sign in with your phone number or Google first.");
  let res: Response;
  try {
    res = await fetch(`${SERVER}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(login ? { authorization: `Bearer ${login}` } : {}),
        ...(app ? { "x-firebase-appcheck": app } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error("Couldn't reach Opeska's server. Check the internet.");
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json) throw new Error(json?.error ?? "Opeska's server had a problem. Try again.");
  return json;
}
