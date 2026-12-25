import { readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { legalPages } from "./legal-pages";

// `npm run phone` serves over HTTPS on your Wi-Fi (port 5181) so Chrome on a phone
// allows the microphone and camera. It uses a self-signed certificate, so the phone
// shows a warning once: tap Advanced → Proceed.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
  define: { __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync("package.json", "utf8")).version) },
  plugins: [react(), legalPages({ email: env.VITE_SUPPORT_EMAIL ?? "", developer: env.VITE_DEVELOPER_NAME ?? "" }), ...(mode === "phone" ? [basicSsl()] : [])],
  server: {
    port: mode === "phone" ? 5181 : 5180,
    strictPort: true,
    // the Python environments, models and the Android copy of the app are not part of the web app
    watch: { ignored: ["**/asr/**", "**/ml/.venv/**", "**/ml/data/**", "**/android/**", "**/dist/**"] },
  },
  // only the app's own page: otherwise Vite scans every .html under asr/ and android/ and stalls
  optimizeDeps: { entries: ["index.html"] },
  };
});
