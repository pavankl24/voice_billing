// Microphone permission: find out whether the phone lets Opeska use the mic, ask
// for it with the phone's real "Allow" pop-up, and explain how to unblock it.
//
// Phones only show the pop-up after the user taps something, and once the mic is
// blocked they never ask again — so the shopkeeper needs a button and clear steps.

import { askNativeMic, isNativeApp, nativeMicState } from "./nativeSpeech";

export type MicState = "granted" | "prompt" | "denied" | "unknown" | "insecure";

const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document);
const isAndroid = /Android/.test(ua);
const isIOSChrome = isIOS && /CriOS/.test(ua);

/** What the phone says right now, without asking the user anything. */
export async function micState(): Promise<MicState> {
  if (isNativeApp) return nativeMicState().catch(() => "unknown" as const);
  if (typeof window !== "undefined" && !window.isSecureContext) return "insecure";
  try {
    const st = await navigator.permissions.query({ name: "microphone" as PermissionName });
    return st.state as MicState;
  } catch {
    return "unknown"; // older Safari: can't tell until we ask
  }
}

/** Call when the answer changes (e.g. the user allowed it in the phone's settings). */
export function onMicStateChange(cb: (s: MicState) => void): () => void {
  if (isNativeApp) {
    // the app: the user may have allowed it in Android Settings and come back
    const check = () => document.visibilityState === "visible" && void micState().then(cb);
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }
  let status: PermissionStatus | undefined;
  let gone = false;
  const handler = () => status && cb(status.state as MicState);
  navigator.permissions
    ?.query({ name: "microphone" as PermissionName })
    .then((s) => {
      if (gone) return;
      status = s;
      s.addEventListener("change", handler);
    })
    .catch(() => {});
  return () => {
    gone = true;
    status?.removeEventListener("change", handler);
  };
}

/**
 * Show the phone's "Allow microphone?" pop-up. Must run from a tap.
 * Opens the mic for a moment and closes it again; speech recognition then works.
 */
export async function askForMic(): Promise<MicState> {
  if (isNativeApp) return askNativeMic().catch(() => "unknown" as const);
  if (!window.isSecureContext) return "insecure";
  if (!navigator.mediaDevices?.getUserMedia) return "unknown";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return "granted";
  } catch (e) {
    const name = (e as { name?: string })?.name;
    return name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unknown";
  }
}

/** Steps to unblock the microphone, for this phone and browser. */
export function unblockSteps(): string[] {
  if (isNativeApp)
    return [
      "Open the phone's Settings → Apps → Opeska → Permissions.",
      "Tap Microphone → Allow (\"Allow only while using the app\" is fine).",
      "Come back to Opeska.",
    ];
  if (isIOSChrome)
    return [
      "Open the iPhone Settings app → scroll to Chrome → turn on Microphone.",
      "Come back here and reload the page.",
      "Voice works best in Safari on iPhone: you can open this same address there.",
    ];
  if (isIOS)
    return [
      "Tap “aA” (or the page icon) at the left of the address bar → Website Settings.",
      "Set Microphone to Allow.",
      "Reload the page. Also check iPhone Settings → Siri → Dictation is on.",
    ];
  if (isAndroid)
    return [
      "Tap the icon at the left of the address bar (ⓘ or the lock / settings icon).",
      "Tap Permissions → Microphone → Allow.",
      "Reload the page.",
    ];
  return [
    "Click the icon at the left of the address bar (lock or settings).",
    "Set Microphone to Allow.",
    "Reload the page.",
  ];
}
