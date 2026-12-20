import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ready } from "./lib/store";
import { startTheme } from "./lib/theme";
import "./styles.css";

// Load the shop's saved data from the phone first (a few milliseconds), so no screen
// ever shows an empty shop for a moment.
void ready.then(() => {
  // status-bar colour follows the header, in light and night mode
  startTheme();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
