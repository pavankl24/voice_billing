// Bills by SMS from the shop's own SIM, without opening the SMS app (SmsPlugin.java, only in a build made with -PphoneSms).
import { Capacitor, registerPlugin } from "@capacitor/core";

type Asked = { sms: "granted" | "denied" | "prompt" | "prompt-with-rationale" };
const Sms = registerPlugin<{
  available(): Promise<{ available: boolean }>;
  checkPermissions(): Promise<Asked>;
  requestPermissions(): Promise<Asked>;
  openSettings(): Promise<void>;
  send(o: { to: string; text: string }): Promise<void>;
}>("OpeskaSms");

/** Can this build and phone do it at all? */
export const canPhoneSms = (): Promise<boolean> =>
  Capacitor.isNativePlatform() ? Sms.available().then((r) => r.available, () => false) : Promise.resolve(false);

/** Android's own "Allow Opeska to send SMS?" */
export const askPhoneSms = (): Promise<boolean> => Sms.requestPermissions().then((r) => r.sms === "granted", () => false);

/** Allowed already? (It can be taken back in the phone's settings.) */
export const phoneSmsAllowed = (): Promise<boolean> => Sms.checkPermissions().then((r) => r.sms === "granted", () => false);

export const openAppSettings = (): void => void Sms.openSettings().catch(() => {});

/** Resolves when the network has taken it; rejects with plain words. */
export const sendPhoneSms = (to: string, text: string): Promise<void> => Sms.send({ to, text });
