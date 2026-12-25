// Opeska has one look with a night version. By default night mode follows the phone's own
// dark mode (prefers-color-scheme); the sun/moon button in the top bar (and Settings ›
// Appearance) can force Light or Night instead. The choice is kept in localStorage.
//
// The look in use is pinned on <html data-theme="day|night"> (styles.css keys the night
// colours on it; data-mode="light|dark" is also set while a mode is forced). Because it is
// pinned, a switch can be animated: the old look is snapshotted and the new one spreads out
// like ink (View Transitions API) — from the toggle button when the owner taps it, from the
// top-right corner when the phone switches by itself. Without the API, or with reduced
// motion, the switch is instant. This module also keeps the status-bar colour
// (<meta name="theme-color">) in step with the header, and tells canvas drawings (the voice
// orb) to re-read their colours.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { useSyncExternalStore } from "react";

/** Fired on window whenever the look switches between day and night. */
export const THEME_EVENT = "opeska-theme";

export type ThemeMode = "auto" | "light" | "dark";
const MODE_KEY = "opeska-theme-mode";

const darkQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : undefined;

function readMode(): ThemeMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}
let mode: ThemeMode = typeof window !== "undefined" ? readMode() : "auto";
const listeners = new Set<() => void>();

/** true while the night look is showing (forced, or following the phone) */
export const isNight = () => (mode === "auto" ? Boolean(darkQuery?.matches) : mode === "dark");

export const getThemeMode = () => mode;

/** The chosen mode, as React state. */
export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mode,
    () => "auto" as ThemeMode,
  );
}

/** the dark header is behind the phone's clock (every screen but the login) */
let headerOnTop = true;
export function setHeaderOnTop(v: boolean) {
  headerOnTop = v;
  phoneBars();
}

const Bars = registerPlugin<{ set(o: { top: string; bottom: string }): Promise<void> }>("OpeskaBars");
/** The strips behind the clock and the Back / Home buttons (BarsPlugin.java also picks readable icons). */
function phoneBars() {
  if (!Capacitor.isNativePlatform()) return;
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();
  void Bars.set({ top: color(headerOnTop ? "--head-bg" : "--bg"), bottom: color(headerOnTop ? "--tab-bg" : "--bg") }).catch(() => {});
}

function syncStatusBar() {
  phoneBars();
  const color = getComputedStyle(document.documentElement).getPropertyValue("--head-bg").trim();
  if (!color) return;
  // one live tag (the static light/dark pair in index.html is only for before this runs)
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"][media]').forEach((m) => m.remove());
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = color;
}

function apply() {
  const root = document.documentElement;
  root.setAttribute("data-theme", isNight() ? "night" : "day");
  if (mode === "auto") root.removeAttribute("data-mode");
  else root.setAttribute("data-mode", mode);
  root.style.colorScheme = isNight() ? "dark" : "light";
  syncStatusBar();
  window.dispatchEvent(new Event(THEME_EVENT));
}

type VTDocument = Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
const reduced = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Switch the look; when it really changes, the new one spreads like ink from (x, y). */
function wipe(change: () => void, at?: { x: number; y: number }) {
  // what is on screen now (the phone may already have flipped the media query)
  const before = document.documentElement.getAttribute("data-theme") === "night";
  const doc = document as VTDocument;
  const run = () => {
    change();
    apply();
    listeners.forEach((l) => l()); // after the change (inside the transition it runs later)
  };
  // compare after the change, without applying it yet
  const peek = () => {
    const saved = mode;
    change();
    const after = isNight();
    mode = saved;
    return after;
  };
  if (peek() === before || !doc.startViewTransition || reduced() || document.hidden) return run();
  const root = document.documentElement;
  const x = at?.x ?? window.innerWidth - 28;
  const y = at?.y ?? 28;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.style.setProperty("--wipe-x", `${x}px`);
  root.style.setProperty("--wipe-y", `${y}px`);
  root.style.setProperty("--wipe-r", `${Math.ceil(r)}px`);
  root.classList.add("theme-wipe");
  try {
    void doc.startViewTransition(run).finished.finally(() => root.classList.remove("theme-wipe"));
  } catch {
    root.classList.remove("theme-wipe");
    run();
  }
}

/** Choose Follow phone / Light / Night. `from` is the button that was tapped (the ink starts there). */
export function setThemeMode(next: ThemeMode, from?: Element | null) {
  if (next === mode) return;
  let at: { x: number; y: number } | undefined;
  if (from) {
    const r = from.getBoundingClientRect();
    at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  try {
    if (next === "auto") localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, next);
  } catch {
    /* not kept, but still applied for now */
  }
  wipe(() => {
    mode = next;
  }, at);
}

let started = false;
/** Pin the look now, and follow the phone's light/dark switch (while in Follow phone). */
export function startTheme() {
  if (started || typeof document === "undefined") return;
  started = true;
  apply();
  darkQuery?.addEventListener?.("change", () => {
    if (mode !== "auto") return;
    // the phone switched by itself: ink from the top-right corner
    wipe(() => {});
  });
}
