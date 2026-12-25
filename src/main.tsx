import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import CrashScreen from "./components/CrashScreen";
import { watchForProblems } from "./lib/crashLog";
import { ready } from "./lib/store";
import { watchKeyboard } from "./lib/keyboard";
import { watchTextSize } from "./lib/textSize";
import { startTheme } from "./lib/theme";
import "@fontsource-variable/anek-kannada/wght.css";
import "./styles.css";

watchForProblems();

// Load the shop's saved data from the phone first (a few milliseconds), so no screen
// ever shows an empty shop for a moment.
void ready.then(() => {
  // status-bar colour follows the header, in light and night mode
  startTheme();
  watchTextSize();
  watchKeyboard();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <CrashScreen>
        <App />
      </CrashScreen>
    </StrictMode>,
  );
});
