// Sign-in with Firebase Auth: Google account or phone number + OTP.
// Without Firebase keys in .env the app offers a local demo login instead.
import { Capacitor } from "@capacitor/core";
import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  getAuth,
  onAuthStateChanged,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as fbSignOut,
  type Auth,
} from "firebase/auth";
import { otpError, sendNativeOtp, type OtpSent } from "./nativeOtp";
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

export interface User {
  uid: string;
  name: string;
  via: "google" | "phone" | "demo";
}

interface AuthCtx {
  user: User | null;
  loading: boolean;
  signInGoogle: () => Promise<void>;
  sendOtp: (phone: string, buttonId: string) => Promise<void>;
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
        });
      } else if (!localStorage.getItem(DEMO_KEY)) setUser(null);
      setLoading(false);
    });
  }, []);

  const value: AuthCtx = {
    user,
    loading,
    async signInGoogle() {
      if (!auth) throw new Error("Firebase is not set up yet");
      await signInWithPopup(auth, new GoogleAuthProvider());
    },
    async sendOtp(phone, buttonId) {
      if (!auth) throw new Error("Firebase is not set up yet");
      const full = phone.trim().startsWith("+") && !phone.trim().startsWith("+91") ? phone.replace(/[^\d+]/g, "") : indianMobile(phone);
      if (!full) throw new Error("That is not a mobile number. Type the 10 digits.");
      try {
        if (Capacitor.isNativePlatform()) {
          setConfirmation(await sendNativeOtp(auth, full));
          return;
        }
        verifier?.clear();
        // reCAPTCHA can only be drawn once in an element, so each try gets its own
        const holder = document.createElement("div");
        document.getElementById(buttonId)?.after(holder);
        verifier = new RecaptchaVerifier(auth, holder, { size: "invisible" });
        setConfirmation(await signInWithPhoneNumber(auth, full, verifier));
      } catch (e) {
        throw new Error(otpError(e));
      }
    },
    async verifyOtp(code) {
      if (!confirmation) throw new Error("Send the OTP first");
      try {
        await confirmation.confirm(code);
      } catch (e) {
        throw new Error(otpError(e));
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
