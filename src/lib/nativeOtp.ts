// Login by OTP inside the Android app. The website way (an invisible reCAPTCHA) isn't
// reliable in an app's web view, so Android's own Firebase login sends the code, and the
// code is then checked by the same Firebase login the rest of the app uses.
import { PhoneAuthProvider, type PhoneAuthCredential } from "firebase/auth";

export interface OtpSent {
  confirm(code: string): Promise<unknown>;
}

const GIVE_UP_MS = 75_000;

/** `use` signs in with the checked code (or proves again who the owner is). */
export async function sendNativeOtp(phoneNumber: string, use: (c: PhoneAuthCredential) => Promise<unknown>): Promise<OtpSent> {
  const { FirebaseAuthentication: native } = await import("@capacitor-firebase/authentication");
  await native.removeAllListeners(); // from an earlier try
  return new Promise<OtpSent>((resolve, reject) => {
    let verificationId = "";
    const confirm = (code: string) => use(PhoneAuthProvider.credential(verificationId, code));
    const timer = setTimeout(() => reject(new Error("The OTP is taking too long. Check the signal and try again.")), GIVE_UP_MS);
    const fail = (e: unknown) => {
      clearTimeout(timer);
      reject(e);
    };
    Promise.all([
      native.addListener("phoneCodeSent", (e) => {
        verificationId = e.verificationId;
        clearTimeout(timer);
        resolve({ confirm });
      }),
      // some phones read the SMS by themselves: sign in without typing
      native.addListener("phoneVerificationCompleted", (e) => {
        if (verificationId && e.verificationCode) confirm(e.verificationCode).catch(() => {}); // the code can still be typed
        // checked without an SMS: there is no code to hand to the web login, so ask again
        else if (!verificationId) fail(new Error("No OTP was sent. Please try again."));
      }),
      native.addListener("phoneVerificationFailed", (e) => fail(Object.assign(new Error(e.message), { code: e.code }))),
    ])
      .then(() => native.signInWithPhoneNumber({ phoneNumber, skipNativeAuth: true }))
      .catch(fail);
  });
}

/** What went wrong with signing in, in plain words. */
export function signInError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  const message = (e as Error)?.message ?? String(e);
  const has = (...parts: string[]) => parts.some((p) => code.includes(p) || message.includes(p));
  if (has("user-mismatch")) return "That is a different account. Use the one you are signed in with.";
  if (has("popup-closed", "cancelled-popup", "CANCELED", "canceled", "cancelled")) return "Sign-in was closed.";
  if (has("requires-recent-login")) return "Please confirm it is you once more, then try again.";
  if (has("No credentials available")) return "No Google account was found. Add one in the phone's settings, or use your phone number.";
  if (has("invalid-verification-code")) return "That OTP is not right. Check the SMS and type it again.";
  if (has("code-expired", "session-expired")) return "That OTP is too old. Get a new one.";
  if (has("too-many-requests", "quota-exceeded")) return "Too many tries. Wait a while, then get a new OTP.";
  if (has("invalid-phone-number")) return "That is not a mobile number. Type the 10 digits.";
  if (has("network-request-failed", "network error")) return "No internet. Check the connection and try again.";
  if (has("billing-not-enabled", "BILLING_NOT_ENABLED", "operation-not-allowed", "app-not-authorized", "invalid-app-credential", "API key not valid", "not-set-up", "Developer console is not set up", "28444"))
    return "This login isn't set up for the app yet (docs/MESSAGES.md has the steps).";
  return message;
}
