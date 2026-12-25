// Sign-in with Firebase Auth: Google account or phone number + OTP.
// Without Firebase keys in .env the app offers a local demo login instead.
import { Capacitor } from "@capacitor/core";
import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPhoneNumber,
  reauthenticateWithPopup,
  signInWithCredential,
  getAuth,
  onAuthStateChanged,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as fbSignOut,
  type Auth,
} from "firebase/auth";
import { startAppCheck } from "./appCheck";
import { sendNativeOtp, signInError, type OtpSent } from "./nativeOtp";
import { indianMobile } from "./phone";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const firebaseReady = Boolean(config.apiKey && config.authDomain && config.projectId);

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
if (firebaseReady) {
  app = initializeApp(config);
  startAppCheck(app);
  auth = getAuth(app);
  auth.languageCode = "kn";
}

/** The Firebase app (sign-in and the online backup), or undefined without keys. */
export function firebaseApp(): FirebaseApp | undefined {
  return app;
}

/** Proof of who is signed in, for Opeska's own servers; null in the demo or signed out. */
export async function idToken(): Promise<string | null> {
  await auth?.authStateReady();
  return (await auth?.currentUser?.getIdToken()) ?? null;
}

/** Deletes the login itself. Firebase wants the owner to have signed in moments ago. */
export async function deleteLogin(): Promise<void> {
  if (!auth?.currentUser) throw new Error("Sign in first");
  await deleteUser(auth.currentUser).catch((e) => {
    throw new Error(signInError(e));
  });
}

/** Google sign-in on Android: Google's own account sheet (its web page refuses to open inside apps). */
async function nativeGoogle() {
  const { FirebaseAuthentication } = await import("@capacitor-firebase/authentication");
  const { credential } = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
  if (!credential?.idToken) throw new Error("Google didn't confirm the account. Try again.");
  return GoogleAuthProvider.credential(credential.idToken);
}

export interface User {
  uid: string;
  name: string;
  via: "google" | "phone" | "demo";
  phone?: string;
}

interface AuthCtx {
  user: User | null;
  loading: boolean;
  /** `again`: the owner, already signed in, proves who they are (before deleting the account) */
  signInGoogle: (again?: boolean) => Promise<void>;
  sendOtp: (phone: string, buttonId: string, again?: boolean) => Promise<void>;
  verifyOtp: (code: string) => Promise<void>;
  signInDemo: () => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);
/** the website's invisible reCAPTCHA; a second OTP needs a fresh one */
let verifier: RecaptchaVerifier | undefined;
const DEMO_KEY = "lekka-demo-user"; // old name kept so saved data still loads

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const d = localStorage.getItem(DEMO_KEY);
    return d ? (JSON.parse(d) as User) : null;
  });
  const [loading, setLoading] = useState(firebaseReady);
  const [confirmation, setConfirmation] = useState<OtpSent | null>(null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      if (u) {
        setUser({
          uid: u.uid,
          name: u.displayName || u.phoneNumber || "Owner",
          via: u.phoneNumber ? "phone" : "google",
          phone: u.phoneNumber ?? undefined,
        });
      } else if (!localStorage.getItem(DEMO_KEY)) setUser(null);
      setLoading(false);
    });
  }, []);

  const value: AuthCtx = {
    user,
    loading,
    async signInGoogle(again) {
      if (!auth) throw new Error("Firebase is not set up yet");
      const owner = again ? auth.currentUser : null;
      try {
        if (Capacitor.isNativePlatform()) {
          const c = await nativeGoogle();
          await (owner ? reauthenticateWithCredential(owner, c) : signInWithCredential(auth, c));
        } else await (owner ? reauthenticateWithPopup(owner, new GoogleAuthProvider()) : signInWithPopup(auth, new GoogleAuthProvider()));
      } catch (e) {
        throw new Error(signInError(e));
      }
    },
    async sendOtp(phone, buttonId, again) {
      const a = auth;
      if (!a) throw new Error("Firebase is not set up yet");
      const owner = again ? a.currentUser : null;
      const full = phone.trim().startsWith("+") && !phone.trim().startsWith("+91") ? phone.replace(/[^\d+]/g, "") : indianMobile(phone);
      if (!full) throw new Error("That is not a mobile number. Type the 10 digits.");
      try {
        if (Capacitor.isNativePlatform()) {
          setConfirmation(await sendNativeOtp(full, (c) => (owner ? reauthenticateWithCredential(owner, c) : signInWithCredential(a, c))));
          return;
        }
        verifier?.clear();
        // reCAPTCHA can only be drawn once in an element, so each try gets its own
        const holder = document.createElement("div");
        document.getElementById(buttonId)?.after(holder);
        verifier = new RecaptchaVerifier(a, holder, { size: "invisible" });
        setConfirmation(await (owner ? reauthenticateWithPhoneNumber(owner, full, verifier) : signInWithPhoneNumber(a, full, verifier)));
      } catch (e) {
        throw new Error(signInError(e));
      }
    },
    async verifyOtp(code) {
      if (!confirmation) throw new Error("Send the OTP first");
      try {
        await confirmation.confirm(code);
      } catch (e) {
        throw new Error(signInError(e));
      }
    },
    signInDemo() {
      const u: User = { uid: "demo", name: "Demo shop", via: "demo" };
      localStorage.setItem(DEMO_KEY, JSON.stringify(u));
      setUser(u);
    },
    async signOut() {
      localStorage.removeItem(DEMO_KEY);
      if (auth) await fbSignOut(auth);
      setUser(null);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
