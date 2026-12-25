// Firebase App Check: proof that a request comes from the real Opeska app, so nobody can
// use the shop's online backup or Opeska's server with a home-made copy. Android proves it
// with Play Integrity, the website with an invisible reCAPTCHA. Off until
// VITE_APP_CHECK=on (setup: docs/PLANS.md).
import { Capacitor } from "@capacitor/core";
import type { FirebaseApp } from "firebase/app";
import { CustomProvider, getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from "firebase/app-check";

let check: AppCheck | undefined;

/** Before anything else in Firebase is used. */
export function startAppCheck(app: FirebaseApp) {
  if (import.meta.env.VITE_APP_CHECK !== "on") return;
  const key = import.meta.env.VITE_RECAPTCHA_KEY as string | undefined;
  if (Capacitor.isNativePlatform()) check = initializeAppCheck(app, { provider: new CustomProvider({ getToken: nativeToken }), isTokenAutoRefreshEnabled: true });
  else if (key) check = initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(key), isTokenAutoRefreshEnabled: true });
}

let ready: Promise<void> | undefined;
async function nativeToken() {
  const { FirebaseAppCheck } = await import("@capacitor-firebase/app-check");
  await (ready ??= FirebaseAppCheck.initialize({ isTokenAutoRefreshEnabled: true }));
  const { token, expireTimeMillis } = await FirebaseAppCheck.getToken();
  return { token, expireTimeMillis: expireTimeMillis ?? Date.now() + 30 * 60_000 };
}

/** For Opeska's own server; undefined while App Check is off or can't answer. */
export async function appCheckToken(): Promise<string | undefined> {
  return check && getToken(check).then((t) => t.token, () => undefined);
}
