import type { CapacitorConfig } from "@capacitor/cli";

// The Android app (APK / Play Store) wraps the same web app that runs in Chrome.
// appId is the Play Store package name: it can't change after the first upload.
const config: CapacitorConfig = {
  appId: "in.lekka.app",
  appName: "Opeska",
  webDir: "dist",
  android: {
    // keep the shop's data when the app is updated; no mixed http content
    allowMixedContent: false,
  },
  plugins: {
    // OTP and Google login: Android does the asking, the web Firebase login checks it (src/lib/auth.tsx)
    FirebaseAuthentication: { skipNativeAuth: true, providers: ["phone", "google.com"] },
  },
};

export default config;
