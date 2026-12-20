// Sign-in with Firebase Auth: Google account or phone number + OTP.
// Without Firebase keys in .env the app offers a local demo login instead.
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
  type ConfirmationResult,
} from "firebase/auth";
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
const DEMO_KEY = "lekka-demo-user"; // old name kept so saved data still loads

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const d = localStorage.getItem(DEMO_KEY);
    return d ? (JSON.parse(d) as User) : null;
  });
  const [loading, setLoading] = useState(firebaseReady);
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);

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
      const verifier = new RecaptchaVerifier(auth, buttonId, { size: "invisible" });
      const full = phone.startsWith("+") ? phone : `+91${phone.replace(/\D/g, "")}`;
      setConfirmation(await signInWithPhoneNumber(auth, full, verifier));
    },
    async verifyOtp(code) {
      if (!confirmation) throw new Error("Send the OTP first");
      await confirmation.confirm(code);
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
