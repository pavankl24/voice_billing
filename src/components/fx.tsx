// Shared pieces: icon change, drawn check mark, message bar, rows that slide and lift, held-bill
// carousel, swipe pager and the "More" disclosure. With reduced motion every change is instant.
import {
  useEffect, useLayoutEffect, useRef, useState,
  type PointerEvent as RPointerEvent, type ReactNode, type RefObject,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { rubber, springBack } from "./feel";
import { haptic, reducedMotion } from "./base";

// ───────────────────────── crossfade icons with a blur ─────────────────────────

interface Layer {
  id: number;
  k: string;
  node: ReactNode;
  out: boolean;
}

/**
 * Icon changes morph: the old one blurs, shrinks and fades while the new one comes into
 * focus in the same spot. `k` names the icon; change it to swap.
 */
export function IconSwap({ k, children, className = "" }: { k: string; children: ReactNode; className?: string }) {
  const [prevK, setPrevK] = useState(k);
  const [layers, setLayers] = useState<Layer[]>([{ id: 0, k, node: children, out: false }]);
  const nextId = useRef(1);
  if (k !== prevK) {
    setPrevK(k);
    setLayers((ls) => [
      ...ls.filter((l) => !l.out).map((l) => ({ ...l, out: true })),
      { id: nextId.current++, k, node: children, out: false },
    ]);
  }
  useEffect(() => {
    if (!layers.some((l) => l.out)) return;
    const t = setTimeout(() => setLayers((ls) => ls.filter((l) => !l.out)), 260);
    return () => clearTimeout(t);
  }, [layers]);
  return (
    <span className={`isw ${className}`} aria-hidden>
      {layers.map((l) => (
        <span key={l.id} className={`isw-l ${l.out ? "out" : l.id > 0 ? "in" : ""}`}>
          {l.out ? l.node : children}
        </span>
      ))}
    </span>
  );
}

// ───────────────────────── checkmark draw ─────────────────────────

/** Success: the circle closes, then the tick draws itself. */
export function CheckDraw({ size = 22, className = "", ring = true }: { size?: number; className?: string; ring?: boolean }) {
  return (
    <svg className={`checkdraw ${className}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      {ring && <circle className="cd-ring" cx="12" cy="12" r="10" pathLength={1} />}
      <path className={`cd-tick ${ring ? "" : "solo"}`} d="M7.4 12.5l3.1 3.1 6.2-6.6" pathLength={1} />
    </svg>
  );
}

// ───────────────────────── message bar ─────────────────────────

export interface ToastIn {
  id: number;
  kind: string;
  text: string;
  /** "Undo" */
  action?: { label: string; run: () => void };
}

/** One message at a time, over whatever is open; a new one replaces it. Read aloud by screen readers. */
export function MessageBar({ toast }: { toast?: ToastIn }) {
  const [gone, setGone] = useState(0);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setGone(toast.id), toast.action ? 6000 : Math.min(6000, 2200 + toast.text.length * 45));
    return () => clearTimeout(t);
  }, [toast]);
  const shown = toast && gone !== toast.id ? toast : undefined;
  return createPortal(
    <div className="message-wrap" role="status" aria-live="polite">
      {shown && (
        <div key={shown.id} className={`message ${shown.kind}`} onClick={() => setGone(shown.id)}>
          <span className="grow">{shown.text}</span>
          {shown.action && (
            <button type="button" className="text-btn strong" onClick={() => { setGone(shown.id); shown.action!.run(); }}>{shown.action.label}</button>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}

// ───────────────────────── slide a row to the right + drag lift ─────────────────────────

export interface SwipeAction {
  label: string;
  icon: ReactNode;
  tone: "danger" | "accent";
  run: (row: HTMLElement) => void;
}

export interface LiftHandlers {
  start: (row: HTMLElement, y: number) => void;
  move: (y: number) => void;
  end: (cancelled?: boolean) => void;
}

/** A row slid this far (px) does its action when let go; less, it goes back. */
const FAR_ENOUGH = 96;

/**
 * A list row that slides to the right, like adding to the queue in a music app: the action shows
 * behind it, turns solid when the row has gone far enough, and happens on letting go. With `lift`, a
 * long press picks the row up to move it. A tap still taps; scrolling up and down never slides.
 */
export function SwipeRow({ flip, swipe, onTap, lift, label, className = "", children }: {
  flip: string;
  swipe: SwipeAction;
  onTap: (el: HTMLElement) => void;
  lift?: LiftHandlers;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const fg = useRef<HTMLDivElement>(null);
  const g = useRef({ id: -1, x0: 0, y0: 0, x: 0, mode: "idle" as "idle" | "pending" | "swipe" | "lift", timer: 0, suppress: false });
  const latest = useRef({ swipe, onTap, lift });
  latest.current = { swipe, onTap, lift };
  useEffect(() => () => clearTimeout(g.current.timer), []);

  // Only a list that can be reordered needs this: it makes every scroll wait for the app.
  const canLift = Boolean(lift);
  // while lifted, stop the page from scrolling (touchmove must be cancelable → non-passive)
  useEffect(() => {
    const h = host.current;
    if (!h || !canLift) return;
    const stop = (e: TouchEvent) => {
      if (g.current.mode === "lift" && e.cancelable) e.preventDefault();
    };
    h.addEventListener("touchmove", stop, { passive: false });
    return () => h.removeEventListener("touchmove", stop);
  }, [canLift]);

  const place = (x: number, ms = 0) => {
    const [h, f] = [host.current, fg.current];
    if (!h || !f) return;
    const far = x >= FAR_ENOUGH;
    if (far && g.current.x < FAR_ENOUGH) haptic(12);
    g.current.x = x;
    f.style.transition = ms && !reducedMotion() ? `transform ${ms}ms ease-out` : "none";
    f.style.transform = x ? `translateX(${x}px)` : "";
    h.classList.toggle("sliding", x > 0);
    h.classList.toggle("far", far);
  };

  const down = (e: RPointerEvent) => {
    if (e.button !== 0 || !e.isPrimary || (e.target as Element).closest("[data-own-tap], a")) return;
    const s = g.current;
    Object.assign(s, { id: e.pointerId, x0: e.clientX, y0: e.clientY, mode: "pending" });
    clearTimeout(s.timer);
    if (!latest.current.lift) return;
    s.timer = window.setTimeout(() => {
      if (s.mode !== "pending" || !host.current) return;
      s.mode = "lift";
      host.current.setPointerCapture?.(s.id);
      latest.current.lift?.start(host.current, s.y0);
    }, 430);
  };
  const move = (e: RPointerEvent) => {
    const s = g.current;
    if (e.pointerId !== s.id) return;
    const dx = e.clientX - s.x0;
    const dy = e.clientY - s.y0;
    if (s.mode === "pending") {
      if (dx > 9 && dx > Math.abs(dy) * 1.2) {
        s.mode = "swipe";
        s.x0 = e.clientX; // start from here: no jump
        host.current?.setPointerCapture?.(e.pointerId);
      } else if (Math.abs(dy) > 9 || dx < -9) s.mode = "idle"; // the page scrolls
      else return;
      clearTimeout(s.timer);
    } else if (s.mode === "swipe") place(Math.max(0, dx));
    else if (s.mode === "lift") latest.current.lift?.move(e.clientY);
  };
  const up = (e: RPointerEvent, cancelled = false) => {
    const s = g.current;
    if (e.pointerId !== s.id) return;
    clearTimeout(s.timer);
    const { mode, x } = s;
    Object.assign(s, { mode: "idle", id: -1 });
    if (mode !== "lift" && mode !== "swipe") return;
    s.suppress = true;
    setTimeout(() => (s.suppress = false), 60); // the click that ends the gesture is not a tap
    if (mode === "lift") return latest.current.lift?.end(cancelled);
    const h = host.current!;
    if (x < FAR_ENOUGH || cancelled) return place(0, 160);
    const act = latest.current.swipe;
    if (act.tone === "accent") {
      place(0, 160);
      act.run(h);
      return;
    }
    place(h.offsetWidth, 160);
    setTimeout(() => act.run(h), reducedMotion() ? 0 : 160);
  };

  return (
    <div
      ref={host}
      className="swipe"
      data-flip={flip}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(e) => up(e)}
      onPointerCancel={(e) => up(e, true)}
      onContextMenu={(e) => lift && e.preventDefault()}
    >
      <div className={`swipe-act ${swipe.tone}`} aria-hidden>{swipe.icon}<b>{swipe.label}</b></div>
      <div
        ref={fg}
        className={`swipe-fg ${className}`}
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={(e) => {
          if (g.current.suppress || (e.target as Element).closest("[data-own-tap]")) return;
          latest.current.onTap(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Delete" && swipe.tone === "danger") latest.current.swipe.run(host.current!);
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            latest.current.onTap(e.currentTarget);
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Drag lift for a list of SwipeRows: the lifted row scales up with a growing shadow, the rows
 * it passes part to make room, and on release it settles into its slot with a spring before
 * the new order is committed (`commit(from, to)`).
 */
export function useDragReorder(list: RefObject<HTMLElement | null>, commit: (from: number, to: number) => void): LiftHandlers {
  const s = useRef<{
    el: HTMLElement; items: HTMLElement[]; from: number; to: number; y0: number; mids: number[]; hs: number[]; d: number;
  } | null>(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const clear = (items: HTMLElement[]) => {
    list.current?.classList.remove("dragging");
    for (const it of items) {
      it.style.transform = "";
      it.classList.remove("lifted");
    }
  };
  return {
    start(el, y) {
      const host = list.current;
      if (!host) return;
      const items = [...host.querySelectorAll<HTMLElement>(":scope > [data-flip]")];
      const from = items.indexOf(el);
      if (from < 0 || items.length < 2) return;
      const rects = items.map((i) => i.getBoundingClientRect());
      s.current = { el, items, from, to: from, y0: y, mids: rects.map((r) => r.top + r.height / 2), hs: rects.map((r) => r.height), d: 0 };
      host.classList.add("dragging");
      el.classList.add("lifted");
      el.style.transform = "scale(1.03)";
      haptic(18);
    },
    move(y) {
      const st = s.current;
      if (!st) return;
      const { items, from, mids, hs } = st;
      const lo = mids[0] - mids[from];
      const hi = mids[mids.length - 1] - mids[from];
      const d = Math.max(lo - hs[from] * 0.3, Math.min(hi + hs[from] * 0.3, y - st.y0));
      st.d = d;
      st.el.style.transform = `translateY(${d}px) scale(1.03)`;
      const c = mids[from] + d;
      let to = from;
      for (let i = from + 1; i < items.length; i++) if (c > mids[i]) to = i;
      for (let i = from - 1; i >= 0; i--) if (c < mids[i]) to = i;
      items.forEach((it, i) => {
        if (i === from) return;
        const shift = from < i && i <= to ? -hs[from] : to <= i && i < from ? hs[from] : 0;
        it.style.transform = shift ? `translateY(${shift}px)` : "";
      });
      if (to !== st.to) haptic(5);
      st.to = to;
    },
    end(cancelled) {
      const st = s.current;
      s.current = null;
      if (!st) return;
      const { el, items, from, hs } = st;
      const to = cancelled ? from : st.to;
      let target = 0;
      if (to > from) for (let i = from + 1; i <= to; i++) target += hs[i];
      else for (let i = to; i < from; i++) target -= hs[i];
      const done = () => {
        if (to !== from) flushSync(() => commitRef.current(from, to));
        clear(items);
      };
      if (reducedMotion()) return done();
      if (cancelled) items.forEach((it) => it !== el && (it.style.transform = ""));
      const a = el.animate(
        [{ transform: `translateY(${st.d}px) scale(1.03)` }, { transform: `translateY(${target}px) scale(1)` }],
        { duration: 280, easing: "cubic-bezier(.3,1.35,.5,1)", fill: "forwards" },
      );
      a.onfinish = () => {
        done();
        a.cancel();
      };
      haptic(8);
    },
  };
}

// ───────────────────────── carousel depth ─────────────────────────

export interface CarouselCard {
  id: string;
  title: ReactNode;
  sub: ReactNode;
  aria: string;
  current?: boolean;
}

/**
 * Held bills side by side: the centre card is sharp, the ones beside it shrink and blur.
 * Tap a side card to bring it to the centre; tap the centre card to open it.
 */
export function Carousel({ cards, onOpen, label }: {
  cards: CarouselCard[];
  onOpen: (id: string, el: HTMLElement) => void;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const centre = useRef(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // scroll events already come once per frame: paint straight away
    const paint = () => {
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = Infinity;
      el.querySelectorAll<HTMLElement>(":scope > .cc").forEach((c, i) => {
        const dist = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
        if (dist < best) {
          best = dist;
          centre.current = i;
        }
        c.style.setProperty("--d", Math.min(1, dist / (c.offsetWidth * 0.9)).toFixed(3));
      });
    };
    paint();
    el.addEventListener("scroll", paint, { passive: true });
    return () => el.removeEventListener("scroll", paint);
  }, [cards.length]);
  return (
    <div ref={box} className="carousel" role="list" aria-label={label}>
      {cards.map((c, i) => (
        <button
          key={c.id}
          type="button"
          role="listitem"
          className={`cc ${c.current ? "now" : ""}`}
          aria-label={c.aria}
          onClick={(e) => {
            const el = e.currentTarget;
            const d = parseFloat(el.style.getPropertyValue("--d") || "0");
            if (d > 0.3 && i !== centre.current) {
              box.current?.scrollTo({
                left: el.offsetLeft + el.offsetWidth / 2 - (box.current?.clientWidth ?? 0) / 2,
                behavior: reducedMotion() ? "auto" : "smooth",
              });
              return;
            }
            onOpen(c.id, el);
          }}
        >
          <span className="cc-title">{c.title}</span>
          <span className="cc-sub">{c.sub}</span>
        </button>
      ))}
    </div>
  );
}

// ───────────────────────── swipe pager (Today's dates) ─────────────────────────

/**
 * Swipe sideways to page (e.g. to the previous day). Where there is no page (tomorrow), the
 * content resists like a rubber band and springs back. Taps inside still work.
 */
export function useSwipePager(ref: RefObject<HTMLElement | null>, opts: { canPrev: boolean; canNext: boolean; onPage: (dir: -1 | 1) => void }) {
  const o = useRef(opts);
  o.current = opts;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let id = -1;
    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    let mode: "idle" | "pending" | "drag" = "idle";
    let x = 0;
    let stop = () => {};
    const set = (v: number) => {
      x = v;
      el.style.transform = v ? `translateX(${v}px)` : "";
    };
    const swallowClick = () => {
      const kill = (e: Event) => {
        e.stopPropagation();
        e.preventDefault();
      };
      el.addEventListener("click", kill, { capture: true, once: true });
      setTimeout(() => el.removeEventListener("click", kill, { capture: true }), 50);
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      stop();
      id = e.pointerId;
      x0 = e.clientX;
      y0 = e.clientY;
      t0 = performance.now();
      mode = "pending";
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id || mode === "idle") return;
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      if (mode === "pending") {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          mode = "drag";
          x0 = e.clientX;
          try {
            el.setPointerCapture(id);
          } catch {
            /* synthetic */
          }
        } else if (Math.abs(dy) > 10) mode = "idle";
        return;
      }
      const d = e.clientX - x0;
      // finger moves right → previous day; left → next day
      const allowed = d > 0 ? o.current.canPrev : o.current.canNext;
      set(allowed ? d * 0.85 : rubber(d, 110));
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const was = mode;
      mode = "idle";
      id = -1;
      if (was !== "drag") return;
      swallowClick();
      const v = x / Math.max(1, performance.now() - t0);
      const dir: -1 | 1 = x > 0 ? -1 : 1;
      const allowed = dir === -1 ? o.current.canPrev : o.current.canNext;
      if (allowed && (Math.abs(x) > 70 || Math.abs(v) > 0.6) && e.type !== "pointercancel") {
        const w = el.offsetWidth;
        if (reducedMotion()) {
          set(0);
          o.current.onPage(dir);
          return;
        }
        const out = el.animate(
          [{ transform: `translateX(${x}px)`, opacity: 1 }, { transform: `translateX(${-dir * w * 0.35}px)`, opacity: 0 }],
          { duration: 160, easing: "ease-in", fill: "forwards" },
        );
        out.onfinish = () => {
          set(0);
          flushSync(() => o.current.onPage(dir));
          out.cancel();
          el.animate(
            [{ transform: `translateX(${dir * w * 0.3}px)`, opacity: 0, clipPath: "inset(0 0 0 0 round 16px)" }, { transform: "none", opacity: 1 }],
            { duration: 320, easing: "cubic-bezier(.2,1.1,.35,1)" },
          );
        };
        haptic(8);
      } else stop = springBack(x, set);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      stop();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [ref]);
}

// ───────────────────────── "More" (progressive disclosure) ─────────────────────────

/** Rare options folded away under one line; they reveal with a short wipe. */
export function More({ label = "More options", children, className = "" }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <details className={`more ${className}`}>
      <summary>
        <span className="grow">{label}</span>
        <svg className="more-chev" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="more-body">{children}</div>
    </details>
  );
}
