// Opeska motion pieces, part two: icon morph, text scramble, drawn check mark, toast pile,
// avatar fan, swipe rows with drag-to-reorder, held-bill carousel, swipe pager and the
// "More" disclosure. Transform, opacity, clip-path and filter only; reduced motion makes
// every one of them instant (gestures still work).
import {
  useEffect, useLayoutEffect, useRef, useState,
  type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode, type RefObject,
} from "react";
import { flushSync } from "react-dom";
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

// ───────────────────────── text scramble ─────────────────────────

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghkmnpqrstuvwxyz0123456789";
const LATIN = /[A-Za-z0-9]/;
const SEEN_KEY = "opeska-motion-seen";

function seenBefore(id: string): boolean {
  try {
    return (JSON.parse(sessionStorage.getItem(SEEN_KEY) || "[]") as string[]).includes(id);
  } catch {
    return false;
  }
}
function markSeen(id: string) {
  try {
    const all = JSON.parse(sessionStorage.getItem(SEEN_KEY) || "[]") as string[];
    if (!all.includes(id)) sessionStorage.setItem(SEEN_KEY, JSON.stringify([...all, id].slice(-80)));
  } catch {
    /* no session storage: scramble every time */
  }
}

/**
 * A headline that resolves from scrambled letters into its text. Only Latin letters and
 * digits scramble; Kannada (and every other character) stays still. With `once`, it only
 * scrambles the first time that id appears in this session.
 */
export function Scramble({ text, once, ms = 560, off = false, className = "" }: {
  text: string;
  once?: string;
  ms?: number;
  /** show the text plainly (e.g. when the interaction has become routine) */
  off?: boolean;
  className?: string;
}) {
  const live = useRef<HTMLSpanElement>(null);
  const [skip] = useState(() => off || reducedMotion() || (once !== undefined && seenBefore(once)));
  useLayoutEffect(() => {
    const el = live.current;
    if (!el) return;
    el.textContent = text;
    if (skip) return;
    if (once !== undefined) markSeen(once);
    const chars = [...text];
    const latin = chars.map((c) => LATIN.test(c));
    if (!latin.some(Boolean)) return;
    const at = chars.map((_, i) => (i / chars.length) * ms * 0.65 + Math.random() * ms * 0.35);
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = now - t0;
      let out = "";
      let pending = false;
      chars.forEach((c, i) => {
        if (!latin[i] || t >= at[i]) out += c;
        else {
          pending = true;
          out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }
      });
      el.textContent = out;
      if (pending) raf = requestAnimationFrame(frame);
    };
    frame(t0);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = text;
    };
  }, [text, skip, once, ms]);
  return (
    <span className={`scr ${className}`}>
      <span className="scr-ghost" aria-hidden>{text}</span>
      <span ref={live} className="scr-live" aria-hidden />
      <span className="sr-only">{text}</span>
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

// ───────────────────────── toast stack ─────────────────────────

export interface ToastIn {
  id: number;
  kind: string;
  text: string;
}
interface ToastItem extends ToastIn {
  at: number;
  leaving?: boolean;
}

const TOAST_MS = 2600;

/**
 * Toasts pile up (newest in front, the rest tucked behind, smaller); tap the pile to spread
 * it into a list, tap again (or wait) to fold it back. Each toast folds away when it expires.
 * A live region reads the newest one aloud.
 */
export function ToastStack({ toast }: { toast?: ToastIn }) {
  const [list, setList] = useState<ToastItem[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    setList((l) => [{ ...toast, at: Date.now() }, ...l.filter((t) => t.id !== toast.id)].slice(0, 5));
  }, [toast]);

  // expire the oldest first; nothing expires while the pile is spread open
  useEffect(() => {
    if (open) return;
    const live = list.filter((t) => !t.leaving);
    if (!live.length) return;
    const oldest = live[live.length - 1];
    const t = setTimeout(
      () => setList((l) => l.map((x) => (x.id === oldest.id ? { ...x, leaving: true } : x))),
      Math.max(0, oldest.at + TOAST_MS - Date.now()),
    );
    return () => clearTimeout(t);
  }, [list, open]);
  useEffect(() => {
    if (!list.some((t) => t.leaving)) return;
    const t = setTimeout(() => setList((l) => l.filter((x) => !x.leaving)), 240);
    return () => clearTimeout(t);
  }, [list]);

  const shown = list.filter((t) => !t.leaving);
  // spread open: fold back after a while, or on a tap elsewhere
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => collapse(), 5000);
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && collapse();
    window.addEventListener("pointerdown", outside);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", outside);
    };
  }, [open]);
  useEffect(() => {
    if (open && shown.length < 2) setOpen(false);
  }, [open, shown.length]);
  const collapse = () => {
    setOpen(false);
    setList((l) => l.map((x, i) => ({ ...x, at: Date.now() + i * 400 })));
  };

  // place every toast: a pile (offset, smaller, faded) or a list (stacked by height)
  useLayoutEffect(() => {
    const host = box.current;
    if (!host) return;
    let y = 0;
    let i = 0;
    host.querySelectorAll<HTMLElement>(":scope > .toast").forEach((el) => {
      if (el.classList.contains("leaving")) return;
      el.style.zIndex = String(10 - i);
      if (open) {
        el.style.transform = `translateY(${y}px)`;
        el.style.opacity = "1";
        y += el.offsetHeight + 8;
      } else {
        el.style.transform = `translateY(${i * 9}px) scale(${1 - i * 0.06})`;
        el.style.opacity = i < 3 ? String(1 - i * 0.3) : "0";
      }
      el.classList.toggle("behind", !open && i > 0);
      i++;
    });
  }, [list, open]);

  const n = shown.length;
  const act = () => {
    if (n > 1) {
      if (open) collapse();
      else setOpen(true);
      haptic(6);
    } else if (n === 1) setList((l) => l.map((x) => ({ ...x, leaving: true })));
  };
  return (
    <>
      <div className="sr-only" role="status" aria-live="polite">{shown[0]?.text ?? ""}</div>
      {list.length > 0 && (
        <div
          ref={box}
          className={`toasts ${open ? "open" : ""}`}
          role="button"
          tabIndex={0}
          aria-expanded={n > 1 ? open : undefined}
          aria-label={n > 1 ? `${n} messages. ${open ? "Tap to fold them" : "Tap to see all"}` : "Message. Tap to dismiss"}
          onClick={act}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              act();
            } else if (e.key === "Escape" && open) collapse();
          }}
        >
          {list.map((t) => (
            <div key={t.id} className={`toast ${t.kind} ${t.leaving ? "leaving" : ""}`} aria-hidden>
              <span className="toast-text">{t.text}</span>
            </div>
          ))}
          {n > 1 && !open && <span className="toast-count" aria-hidden>{n}</span>}
        </div>
      )}
    </>
  );
}

// ───────────────────────── avatar fan-out ─────────────────────────

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => [...w][0] ?? "")
    .join("")
    .toUpperCase() || "?";

/**
 * Faces stacked in a little pile; pressing (or hovering) fans them apart with names.
 * Tapping a face while fanned opens that person.
 */
export function AvatarFan({ people, label, onPick }: {
  people: { id: string; name: string }[];
  label: string;
  onPick?: (id: string, el: HTMLElement) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const shown = people.slice(0, 5);
  const more = people.length - shown.length;
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [open]);
  if (!people.length) return null;
  return (
    <div
      ref={box}
      className={`fan ${open ? "open" : ""}`}
      style={{ "--n": shown.length + (more > 0 ? 1 : 0) } as CSSProperties}
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      {!open && (
        <button
          type="button"
          className="fan-toggle"
          aria-expanded={false}
          aria-label={`${label}: show names`}
          onClick={() => {
            haptic(6);
            setOpen(true);
          }}
        />
      )}
      {shown.map((p, i) => (
        <button
          key={p.id}
          type="button"
          className="fan-av"
          style={{ "--i": i } as CSSProperties}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          aria-label={`Open ${p.name}`}
          onClick={(e) => open && onPick?.(p.id, e.currentTarget)}
        >
          <span className="avatar">{initials(p.name)}</span>
          <span className="fan-name">{p.name}</span>
        </button>
      ))}
      {more > 0 && (
        <span className="fan-av fan-more" style={{ "--i": shown.length } as CSSProperties} aria-hidden>
          <span className="avatar">+{more}</span>
        </span>
      )}
    </div>
  );
}

// ───────────────────────── swipe rows + drag lift ─────────────────────────

export interface SwipeAction {
  id: string;
  label: ReactNode;
  /** spoken name */
  aria: string;
  icon?: ReactNode;
  tone: "danger" | "accent" | "ok";
  /** run the action; `row` is the swiped row (for a fold-away) */
  run: (row: HTMLElement) => void;
}

export interface LiftHandlers {
  start: (row: HTMLElement, y: number) => void;
  move: (y: number) => void;
  end: (cancelled?: boolean) => void;
}

const ACT_W = 84;
let closeOpenRow: (() => void) | null = null;

/**
 * A list row that slides left to reveal its actions (they stretch out behind it). Release
 * past the threshold runs the last (rightmost) action. With `lift`, a long press lifts the
 * row to drag it into a new place. A plain tap still taps; vertical scrolling never swipes.
 */
export function SwipeRow({ flip, actions, onTap, lift, label, className = "", children }: {
  flip: string;
  actions: SwipeAction[];
  onTap: (el: HTMLElement) => void;
  lift?: LiftHandlers;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const fg = useRef<HTMLDivElement>(null);
  const acts = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);
  const g = useRef({
    id: -1, x0: 0, y0: 0, base: 0, x: 0, mode: "idle" as "idle" | "pending" | "swipe" | "lift" | "none",
    timer: 0, armed: false, suppress: false,
  });
  const latest = useRef({ actions, onTap, lift });
  latest.current = { actions, onTap, lift };
  const W = actions.length * ACT_W;

  const place = (x: number) => {
    const f = fg.current;
    if (!f) return;
    g.current.x = x;
    f.style.transform = x ? `translateX(${x}px)` : "";
    const sx = Math.max(0, -x);
    const n = actions.length;
    const width = host.current?.offsetWidth ?? 360;
    const armed = sx > Math.max(W + 40, width * 0.58);
    acts.current.forEach((b, i) => {
      if (!b) return;
      const last = i === n - 1;
      const s = armed ? (last ? sx : 0) : sx / n; // slot width
      const o = armed ? 0 : (n - 1 - i) * s; // distance of the slot's right edge from the row's right edge
      b.style.transform = `translateX(${-o}px) scaleX(${Math.max(0.001, s / ACT_W)})`;
      const inner = b.firstElementChild as HTMLElement | null;
      if (inner) {
        inner.style.transform = `scaleX(${s > 4 ? Math.min(4, ACT_W / s) : 1})`;
        inner.style.opacity = String(Math.max(0, Math.min(1, (s - 34) / 30)));
      }
    });
    if (armed !== g.current.armed) {
      g.current.armed = armed;
      host.current?.classList.toggle("armed", armed);
      if (armed) haptic(10);
    }
  };
  const settle = (x: number, after?: () => void) => {
    const h = host.current;
    if (!h) return;
    h.classList.add("settling");
    place(x);
    setTimeout(() => {
      h.classList.remove("settling");
      after?.();
    }, reducedMotion() ? 0 : 340);
  };
  const closeNow = () => {
    settle(0);
    setOpen(false);
    if (closeOpenRow === close) closeOpenRow = null;
  };
  const closeRef = useRef(closeNow);
  closeRef.current = closeNow;
  // one stable function per row, so "close the other open row" can compare rows
  const [close] = useState(() => () => closeRef.current());
  useEffect(
    () => () => {
      if (closeOpenRow === close) closeOpenRow = null;
      clearTimeout(g.current.timer);
    },
    [close],
  );

  // while lifted, stop the page from scrolling (touchmove must be cancelable → non-passive)
  useEffect(() => {
    const h = host.current;
    if (!h) return;
    const stop = (e: TouchEvent) => {
      if (g.current.mode === "lift" && e.cancelable) e.preventDefault();
    };
    h.addEventListener("touchmove", stop, { passive: false });
    return () => h.removeEventListener("touchmove", stop);
  }, []);

  const down = (e: RPointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    if ((e.target as Element).closest(".sa, .variant-pick, [data-own-tap], a")) return;
    const s = g.current;
    s.id = e.pointerId;
    s.x0 = e.clientX;
    s.y0 = e.clientY;
    s.base = open ? -W : 0;
    s.mode = "pending";
    s.armed = false;
    host.current?.classList.remove("settling");
    clearTimeout(s.timer);
    if (latest.current.lift && !open) {
      s.timer = window.setTimeout(() => {
        if (s.mode !== "pending" || !host.current) return;
        s.mode = "lift";
        try {
          host.current.setPointerCapture(s.id);
        } catch {
          /* synthetic pointer */
        }
        latest.current.lift?.start(host.current, s.y0);
      }, 430);
    }
  };
  const move = (e: RPointerEvent) => {
    const s = g.current;
    if (e.pointerId !== s.id) return;
    const dx = e.clientX - s.x0;
    const dy = e.clientY - s.y0;
    if (s.mode === "pending") {
      if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        s.mode = "swipe";
        clearTimeout(s.timer);
        if (closeOpenRow && closeOpenRow !== close) closeOpenRow();
        try {
          host.current?.setPointerCapture(e.pointerId);
        } catch {
          /* synthetic pointer */
        }
        s.x0 = e.clientX; // start from here: no jump
      } else if (Math.abs(dy) > 9) {
        s.mode = "none"; // the page scrolls
        clearTimeout(s.timer);
      }
      return;
    }
    if (s.mode === "swipe") {
      let x = s.base + (e.clientX - s.x0);
      if (x > 0) x = rubber(x, 90); // nothing to the left: resist
      place(x);
    } else if (s.mode === "lift") latest.current.lift?.move(e.clientY);
  };
  const up = (e: RPointerEvent, cancelled = false) => {
    const s = g.current;
    if (e.pointerId !== s.id) return;
    clearTimeout(s.timer);
    const mode = s.mode;
    s.mode = "idle";
    s.id = -1;
    if (mode === "lift") {
      s.suppress = true;
      latest.current.lift?.end(cancelled);
      return;
    }
    if (mode !== "swipe") return;
    s.suppress = true;
    const h = host.current!;
    if (s.armed && !cancelled) {
      const act = latest.current.actions[latest.current.actions.length - 1];
      settle(-(h.offsetWidth || 360), () => {
        host.current?.classList.remove("armed");
        act?.run(h);
      });
      setOpen(false);
      return;
    }
    if (s.x < -W / 2 && !cancelled) {
      settle(-W);
      setOpen(true);
      closeOpenRow = close;
      haptic(6);
    } else close();
  };

  return (
    <div
      ref={host}
      className={`swipe ${open ? "open" : ""}`}
      data-flip={flip}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(e) => up(e)}
      onPointerCancel={(e) => up(e, true)}
      onContextMenu={(e) => lift && e.preventDefault()}
    >
      <div className="swipe-acts">
        {actions.map((a, i) => (
          <button
            key={a.id}
            ref={(el) => {
              acts.current[i] = el;
            }}
            type="button"
            className={`sa ${a.tone}`}
            tabIndex={open ? 0 : -1}
            aria-hidden={!open}
            aria-label={a.aria}
            onClick={() => {
              const h = host.current;
              close();
              if (h) a.run(h);
            }}
          >
            <span className="sa-in">
              {a.icon}
              <b>{a.label}</b>
            </span>
          </button>
        ))}
      </div>
      <div
        ref={fg}
        className={`swipe-fg ${className}`}
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={(e) => {
          if (g.current.suppress) {
            g.current.suppress = false;
            return;
          }
          if ((e.target as Element).closest(".variant-pick, [data-own-tap]")) return;
          if (open) return close();
          latest.current.onTap(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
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
