// Bills by SMS from the shop's own SIM, without opening the SMS app (SmsPlugin.java, test build only).
import { Capacitor, registerPlugin } from "@capacitor/core";

type Asked = { sms: "granted" | "denied" | "prompt" | "prompt-with-rationale" };
const Sms = registerPlugin<{
  available(): Promise<{ available: boolean }>;
  checkPermissions(): Promise<Asked>;
  requestPermissions(): Promise<Asked>;
  send(o: { to: string; text: string }): Promise<void>;
}>("OpeskaSms");

/** Can this build and phone do it at all? */
export const canPhoneSms = (): Promise<boolean> =>
  Capacitor.isNativePlatform() ? Sms.available().then((r) => r.available, () => false) : Promise.resolve(false);

/** Android's own "Allow Opeska to send SMS?" */
export const askPhoneSms = (): Promise<boolean> => Sms.requestPermissions().then((r) => r.sms === "granted", () => false);

/** Resolves when the network has taken it; rejects with plain words. */
export const sendPhoneSms = (to: string, text: string): Promise<void> => Sms.send({ to, text });
