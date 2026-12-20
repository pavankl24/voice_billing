// Opeska feel kit, part two: how often things are used (calm), the confirmation pulse,
// list FLIP (the gap closes, rows slide), fold-away deletes, rubber-band edges and the
// focus stage. Transform, opacity, clip-path and filter only; every helper is a no-op (or
// instant) under prefers-reduced-motion. Nothing here touches billing, voice or storage logic.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { haptic, reducedMotion } from "./base";

// ───────────────────────── frequency of use ─────────────────────────

const PREFIX = "opeska-motion-";
interface Uses {
  /** all-time uses */
  n: number;
  /** the day `d` counts */
  day: string;
  /** uses today */
  d: number;
}
const today = () => new Date().toDateString();

function readUses(key: string): Uses {
  try {
    const v = JSON.parse(localStorage.getItem(PREFIX + key) || "null") as Uses | null;
    if (v && typeof v.n === "number") return v.day === today() ? v : { n: v.n, day: today(), d: 0 };
  } catch {
    /* private mode or bad JSON: count from zero */
  }
  return { n: 0, day: today(), d: 0 };
}

/** Count one more use of an interaction; returns the counts before this use. */
export function bump(key: string): Uses {
  const u = readUses(key);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ n: u.n + 1, day: u.day, d: u.d + 1 }));
  } catch {
    /* storage full or blocked: motion just stays lively */
  }
  return u;
}

interface CalmOpts {
  /** count uses per day instead of all-time */
  daily?: boolean;
  /** this many uses get the full flourish */
  fresh?: number;
  /** by this many uses it is down to the floor (0.3) */
  settled?: number;
}

/**
 * Frequency of use: 1 for the first few uses, easing down to 0.3 as the interaction
 * becomes routine. The more something is used, the less it should animate.
 */
export function calm(key: string, { daily = false, fresh = 3, settled = 40 }: CalmOpts = {}, uses = readUses(key)): number {
  const n = daily ? uses.d : uses.n;
  if (n < fresh) return 1;
  return Math.max(0.3, 1 - 0.7 * Math.min(1, (n - fresh) / Math.max(1, settled - fresh)));
}

/** `calm()` read once when the component mounts (so it doesn't change mid-animation). */
export function useCalm(key: string, opts?: CalmOpts): number {
  const [v] = useState(() => calm(key, opts));
  return v;
}

// ───────────────────────── pulse to confirm ─────────────────────────

/**
 * Make a confirmation felt: a ring pulses out of the element, the element itself swells a
 * touch, and the phone buzzes. `strength` 0.3‥1 (from calm); at the floor only the buzz remains.
 */
export function pulse(el: Element | null | undefined, strength = 1, tone: "accent" | "ok" | "warn" = "ok") {
  haptic(strength > 0.5 ? [14, 30, 18] : 12);
  if (!el || typeof document === "undefined" || reducedMotion() || strength < 0.35) return;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const radius = getComputedStyle(el).borderRadius || "14px";
  const grow = 8 + 10 * strength; // px each side
  for (let i = 0; i < (strength > 0.7 ? 2 : 1); i++) {
    const ring = document.createElement("span");
    ring.className = `pulse-ring ${tone}`;
    ring.setAttribute("aria-hidden", "true");
    ring.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${radius}`;
    document.body.appendChild(ring);
    const a = ring.animate(
      [
        { transform: "scale(1, 1)", opacity: 0.6 },
        { transform: `scale(${1 + (2 * grow) / r.width}, ${1 + (2 * grow) / r.height})`, opacity: 0 },
      ],
      { duration: 560, delay: i * 120, easing: "cubic-bezier(.2,.7,.3,1)", fill: "backwards" },
    );
    a.onfinish = a.oncancel = () => ring.remove();
  }
  (el as HTMLElement).animate(
    [{ transform: "scale(1)" }, { transform: `scale(${1 + 0.04 * strength})`, offset: 0.35 }, { transform: "scale(1)" }],
    { duration: 380, easing: "cubic-bezier(.3,.7,.4,1)" },
  );
}

// ───────────────────────── lists: FLIP + delete collapse ─────────────────────────

/**
 * Rows that moved since the last render slide from where they were (the list closes a gap
 * or parts for a reorder instead of jumping). Children to track carry `data-flip="<key>"`;
 * the container must be positioned (offsetTop is measured against it).
 */
export function useFlipList(ref: RefObject<HTMLElement | null>, signature: string, enabled = true) {
  const prev = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const kids = [...host.querySelectorAll<HTMLElement>(":scope > [data-flip]")];
    const now = new Map<string, number>();
    for (const el of kids) now.set(el.dataset.flip!, el.offsetTop);
    if (enabled && !reducedMotion() && !host.classList.contains("dragging")) {
      for (const el of kids) {
        const before = prev.current.get(el.dataset.flip!);
        const after = now.get(el.dataset.flip!)!;
        if (before === undefined || Math.abs(before - after) < 1 || Math.abs(before - after) > 1600) continue;
        el.animate([{ translate: `0 ${before - after}px` }, { translate: "0 0" }], {
          duration: 320,
          easing: "cubic-bezier(.25,1.12,.4,1)",
        });
      }
    }
    prev.current = now;
  }, [ref, signature, enabled]);
}

/**
 * Delete collapse: the row folds away (squashes, shrinks, fades), then `commit` removes it
 * for real; with useFlipList on the list, the rows below glide up to close the gap.
 */
export function foldAway(el: Element | null | undefined, commit: () => void, axis: "y" | "x" = "y") {
  if (!el || reducedMotion()) {
    commit();
    return;
  }
  const h = el as HTMLElement;
  h.style.pointerEvents = "none";
  h.style.transformOrigin = axis === "y" ? "50% 0" : "50% 50%";
  const a = h.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: axis === "y" ? "scale(.94, .35)" : "scale(.7)" },
    ],
    { duration: 210, easing: "cubic-bezier(.5,0,.75,.2)", fill: "forwards" },
  );
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    flushSync(commit);
  };
  a.onfinish = finish;
  setTimeout(finish, 400); // hidden tab: animations may not finish
}

// ───────────────────────── rubber band ─────────────────────────

/** iOS-like resistance: the further past the edge, the less it follows. */
export const rubber = (d: number, dim = 320) => Math.sign(d) * (1 - 1 / ((Math.abs(d) * 0.55) / dim + 1)) * dim;

/** Spring a value back to 0 on every frame; returns a cancel function. */
export function springBack(from: number, set: (v: number) => void, done?: () => void): () => void {
  let x = from;
  let v = 0;
  let raf = 0;
  const tick = () => {
    v += -x * 0.13;
    v *= 0.7;
    x += v;
    if (Math.abs(x) < 0.4 && Math.abs(v) < 0.4) {
      set(0);
      done?.();
      return;
    }
    set(x);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

/**
 * Rubber band past the edge of a vertical scroller: pulling down at the top (or up at the
 * bottom) moves its content a little, with growing resistance, and springs back on release.
 * Touch only; writes --rb on the scroller and the class rb-pull while it is pulled.
 */
export function useRubberBand(ref: RefObject<HTMLElement | null>, key?: unknown) {
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let y0 = 0;
    let x0 = 0;
    let pull = 0;
    let tracking = false;
    let decided = false;
    let edge: 0 | 1 | -1 = 0;
    let stop = () => {};
    const set = (v: number) => {
      pull = v;
      el.style.setProperty("--rb", `${v.toFixed(1)}px`);
      el.classList.toggle("rb-pull", Math.abs(v) >= 0.4);
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      stop();
      tracking = true;
      decided = false;
      edge = 0;
      y0 = e.touches[0].clientY;
      x0 = e.touches[0].clientX;
      if (pull) set(0);
    };
    const move = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return;
      if (el.classList.contains("dragging")) return;
      const { clientX: x, clientY: y } = e.touches[0];
      if (!decided) {
        if (Math.abs(x - x0) < 6 && Math.abs(y - y0) < 6) return;
        decided = true;
        if (Math.abs(x - x0) > Math.abs(y - y0)) {
          tracking = false; // a sideways swipe (row actions, carousel): not ours
          return;
        }
      }
      const atTop = el.scrollTop <= 0;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      if (edge === 0) {
        const dy = y - y0;
        if (dy > 0 && atTop) edge = 1;
        else if (dy < 0 && atBottom) edge = -1;
        y0 = y;
        return;
      }
      const d = y - y0;
      if ((edge === 1 && d <= 0) || (edge === -1 && d >= 0)) {
        set(0);
        edge = 0;
        y0 = y;
        return;
      }
      set(rubber(d, Math.max(160, el.clientHeight * 0.45)));
    };
    const end = () => {
      tracking = false;
      if (!pull) return;
      stop = springBack(pull, set);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("touchend", end, { passive: true });
    el.addEventListener("touchcancel", end, { passive: true });
    return () => {
      stop();
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      set(0);
    };
  }, [ref, key]);
}

// ───────────────────────── stage the focus ─────────────────────────

const stages = new Map<string, number>();
function syncStage() {
  if (typeof document === "undefined") return;
  const b = document.body;
  b.classList.toggle("staged", (stages.get("sheet") ?? 0) > 0);
  b.classList.toggle("staged-menu", (stages.get("menu") ?? 0) > 0);
}

/**
 * While `on`, everything behind the open sheet (or menu) dims and recedes a little, so the
 * one thing that matters stands out. Nested sheets count up and down.
 */
export function useStage(on: boolean, kind: "sheet" | "menu" = "sheet") {
  useEffect(() => {
    if (!on) return;
    stages.set(kind, (stages.get(kind) ?? 0) + 1);
    syncStage();
    return () => {
      stages.set(kind, Math.max(0, (stages.get(kind) ?? 1) - 1));
      syncStage();
    };
  }, [on, kind]);
}
