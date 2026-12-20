// The smallest shared motion helpers (no React): reduced motion, haptics, last tap point.
// motion.tsx re-exports these; feel.ts and fx.tsx import them from here to avoid cycles.

const motionQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;

/** true when the phone asks for less motion: no tilt, stretch, particles or liquid. */
export const reducedMotion = () => Boolean(motionQuery?.matches);

/** A light buzz on phones that have it (Android WebView, Chrome). Never throws. */
export function haptic(pattern: number | number[] = 12) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(pattern);
  } catch {
    /* no vibration motor or not allowed */
  }
}

// The last place the screen was touched: sheets and menus grow from there.
let lastPointer = { x: 0, y: 0, at: -1e9 };
if (typeof window !== "undefined") {
  window.addEventListener(
    "pointerdown",
    (e) => {
      lastPointer = { x: e.clientX, y: e.clientY, at: performance.now() };
    },
    { capture: true, passive: true },
  );
}
/** Where the last tap was, if it was recent (a sheet opened by voice has none). */
export function lastTap(maxAgeMs = 1200): { x: number; y: number } | null {
  return performance.now() - lastPointer.at < maxAgeMs ? lastPointer : null;
}
