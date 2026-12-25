// Runs `wrangler dev` or `wrangler deploy` with the Firebase project from the app's own .env,
// so the app and the server can't point at different projects.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
try {
  process.loadEnvFile(new URL("../.env", import.meta.url));
} catch {
  // no .env: the check below explains it
}
const project = process.env.VITE_FIREBASE_PROJECT_ID?.trim();
if (!project || !/^[a-z0-9-]+$/.test(project)) {
  console.error("Set VITE_FIREBASE_PROJECT_ID in the .env file next to the app's package.json first.");
  process.exit(1);
}
const wrangler = fileURLToPath(new URL("node_modules/wrangler/bin/wrangler.js", import.meta.url));
const run = spawnSync(process.execPath, [wrangler, ...process.argv.slice(2), "--var", `FIREBASE_PROJECT_ID:${project}`], { cwd: here, stdio: "inherit" });
process.exit(run.status ?? 1);
