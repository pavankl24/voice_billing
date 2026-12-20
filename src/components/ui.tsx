import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { haptic, lastTap, reducedMotion } from "./base";
import { useRubberBand, useStage } from "./feel";
import { Scramble } from "./fx";

const EASE_MASS = "cubic-bezier(.2,.95,.25,1)";

/**
 * A bottom sheet. How it arrives depends on where it came from:
 *  · `from` (the row or tile that was tapped): that element grows into the sheet — the
 *    eye never loses it — and the sheet shrinks back into it on close;
 *  · a tap anywhere else: a circular wipe spreading from the finger;
 *  · nothing (opened by voice): a wipe up from the bottom with a little weight.
 * Everything behind it dims and recedes (stage the focus); its edges rubber-band.
 * It is rendered at the top of the page (portal), so a transformed screen can't shift it.
 */
export function Sheet({ onClose, children, title, from, className = "" }: {
  onClose: () => void;
  children: ReactNode;
  title?: string;
  /** the element that was tapped to open this sheet (it grows into the sheet) */
  from?: HTMLElement | null;
  /** extra class on the sheet, e.g. "full" for a full-screen list */
  className?: string;
}) {
  const bg = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const source = useRef(from);
  useStage(true);
  useRubberBand(ref);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  useLayoutEffect(() => {
    const sheet = ref.current;
    const scrim = bg.current;
    if (!sheet || !scrim) return;
    const src = source.current?.isConnected ? source.current : null;
    if (!reducedMotion()) {
      const r = sheet.getBoundingClientRect();
      if (src) {
        // expand the same element: a window the size of the tapped row, sitting on it, grows into the sheet
        const s = src.getBoundingClientRect();
        src.classList.add("expand-src");
        sheet.classList.add("expanding");
        const l = Math.max(0, s.left - r.left);
        const rt = Math.max(0, r.right - s.right);
        const b = Math.max(0, r.height - s.height);
        sheet.animate(
          [
            { transform: `translateY(${s.top - r.top}px)`, clipPath: `inset(0px ${rt}px ${b}px ${l}px round 14px)` },
            { transform: "translateY(0px)", clipPath: "inset(0px 0px 0px 0px round 22px 22px 0px 0px)" },
          ],
          { duration: 420, easing: EASE_MASS },
        ).onfinish = () => sheet.classList.remove("expanding");
      } else {
        const tap = lastTap();
        if (tap && tap.y >= r.top - 40) {
          // reveal with mass: a circle wipe from the finger, with a small weighted drop
          const x = tap.x - r.left;
          const y = Math.max(0, tap.y - r.top);
          const R = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)) + 8;
          sheet.animate(
            [
              { clipPath: `circle(24px at ${x}px ${y}px)`, transform: "translateY(18px)" },
              { clipPath: `circle(${R}px at ${x}px ${y}px)`, transform: "translateY(-2px)", offset: 0.8 },
              { clipPath: `circle(${R}px at ${x}px ${y}px)`, transform: "translateY(0px)" },
            ],
            { duration: 440, easing: EASE_MASS },
          );
        } else {
          sheet.animate(
            [
              { clipPath: "inset(100% 0px 0px 0px round 22px 22px 0px 0px)", transform: "translateY(36px)" },
              { clipPath: "inset(0% 0px 0px 0px round 22px 22px 0px 0px)", transform: "translateY(-3px)", offset: 0.75 },
              { clipPath: "inset(0% 0px 0px 0px round 22px 22px 0px 0px)", transform: "translateY(0px)" },
            ],
            { duration: 420, easing: EASE_MASS },
          );
        }
      }
    } else src?.classList.add("expand-src");

    // the way out: a copy of the sheet shrinks back into its row (or wipes down), then goes
    return () => {
      const rect = sheet.getBoundingClientRect();
      const top = sheet.scrollTop;
      const ghost = reducedMotion() ? null : (scrim.cloneNode(true) as HTMLElement);
      queueMicrotask(() => {
        if (scrim.isConnected) return; // not really closing (React dev double-run)
        const back = source.current?.isConnected ? source.current : null;
        if (!ghost) return back?.classList.remove("expand-src");
        ghost.classList.add("ghost");
        ghost.setAttribute("aria-hidden", "true");
        ghost.setAttribute("inert", "");
        document.body.appendChild(ghost);
        const gs = ghost.querySelector<HTMLElement>(".sheet");
        if (!gs) {
          ghost.remove();
          return back?.classList.remove("expand-src");
        }
        gs.scrollTop = top;
        ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: "ease-out", fill: "forwards" });
        let a: Animation;
        if (back) {
          const s = back.getBoundingClientRect();
          const l = Math.max(0, s.left - rect.left);
          const rt = Math.max(0, rect.right - s.right);
          const b = Math.max(0, rect.height - s.height);
          gs.scrollTop = 0;
          a = gs.animate(
            [
              { transform: "translateY(0px)", clipPath: "inset(0px 0px 0px 0px round 22px 22px 0px 0px)", opacity: 1 },
              { transform: `translateY(${s.top - rect.top}px)`, clipPath: `inset(0px ${rt}px ${b}px ${l}px round 14px)`, opacity: 1, offset: 0.85 },
              { transform: `translateY(${s.top - rect.top}px)`, clipPath: `inset(0px ${rt}px ${b}px ${l}px round 14px)`, opacity: 0 },
            ],
            { duration: 320, easing: "cubic-bezier(.3,.8,.3,1)", fill: "forwards" },
          );
        } else {
          a = gs.animate(
            [
              { transform: "translateY(0px)", clipPath: "inset(0% 0px 0px 0px round 22px 22px 0px 0px)" },
              { transform: "translateY(40px)", clipPath: "inset(100% 0px 0px 0px round 22px 22px 0px 0px)" },
            ],
            { duration: 240, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" },
          );
        }
        let gone = false;
        const end = () => {
          if (gone) return;
          gone = true;
          ghost.remove();
          back?.classList.remove("expand-src");
        };
        a.onfinish = end;
        setTimeout(end, 500);
      });
    };
  }, []);

  return createPortal(
    <div ref={bg} className="sheet-bg" onClick={onClose}>
      <div ref={ref} className={`sheet ${className}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" aria-hidden />
        {title && (
          <h2>
            <Scramble text={title} once={`sheet:${title}`} />
          </h2>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** A switch whose knob squashes while pressed and springs across. */
export function Toggle({ on, onChange, title, sub }: { on: boolean; onChange: (v: boolean) => void; title: string; sub?: ReactNode }) {
  return (
    <button
      type="button"
      className={`toggle ${on ? "on" : ""}`}
      onClick={() => {
        haptic(8);
        onChange(!on);
      }}
      role="switch"
      aria-checked={on}
    >
      <div className="grow">
        <div className="toggle-title">{title}</div>
        {sub && <div className="small muted">{sub}</div>}
      </div>
      <span className="sw" aria-hidden>
        <span className="knob" />
      </span>
    </button>
  );
}

/** Owner PIN keypad. Shows children only after the right PIN (or when no PIN is set). */
export function PinGate({ pin, children, what }: { pin: string; children: ReactNode; what: string }) {
  const [ok, setOk] = useState(!pin);
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState(false);
  useEffect(() => {
    if (typed.length === pin.length && pin) {
      if (typed === pin) setOk(true);
      else {
        setWrong(true);
        setTimeout(() => {
          setTyped("");
          setWrong(false);
        }, 500);
      }
    }
  }, [typed, pin]);
  if (ok) return <>{children}</>;
  return (
    <div className="pin-gate">
      <div className="pin-lock" aria-hidden>
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="10.5" width="14" height="10" rx="3" />
          <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
          <circle cx="12" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
        </svg>
      </div>
      <h2>Owner PIN · ಮಾಲೀಕರ ಪಿನ್</h2>
      <div className="muted small">{what}</div>
      <div className={`pin-dots ${wrong ? "wrong" : ""}`}>
        {Array.from({ length: pin.length }, (_, i) => (
          <i key={i} className={i < typed.length ? "f" : ""} />
        ))}
      </div>
      <div className="keypad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((k) =>
          k ? (
            <button
              key={k}
              aria-label={k === "⌫" ? "Delete digit" : undefined}
              onClick={() => {
                haptic(6);
                setTyped((t) => (k === "⌫" ? t.slice(0, -1) : (t + k).slice(0, pin.length)));
              }}
            >
              {k}
            </button>
          ) : (
            <span key="blank" />
          ),
        )}
      </div>
    </div>
  );
}

const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
export const Icon = {
  bill: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>
  ),
  today: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
  ),
  khata: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z" /><path d="M8 9h8M8 13h5" /></svg>
  ),
  items: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M3 7l9-4 9 4-9 4z" /><path d="M3 7v10l9 4 9-4V7M12 11v10" /></svg>
  ),
  gear: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
  ),
  keyboard: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></svg>
  ),
  hold: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
  ),
  back: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M15 18l-6-6 6-6" /></svg>
  ),
  plus: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M12 5v14M5 12h14" /></svg>
  ),
  search: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
  ),
  scan: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 9v6M11 9v6M14 9v6M17 9v6" /></svg>
  ),
  check: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P} strokeWidth={2.6}><path d="M5 12.5l4.2 4.2L19 7" /></svg>
  ),
  practice: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M4 19.5V6a2 2 0 0 1 2-2h9l5 5v10.5a.5.5 0 0 1-.5.5H6a2 2 0 0 1-2-2z" /><path d="M14 4v5h5M8 13h8M8 16.5h5" /></svg>
  ),
  logout: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" /></svg>
  ),
  speaker: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></svg>
  ),
  chevL: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M14.5 6l-6 6 6 6" /></svg>
  ),
  chevR: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M9.5 6l6 6-6 6" /></svg>
  ),
  sun: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" /></svg>
  ),
  moon: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
  ),
  /** follow the phone: half sun, half moon */
  autoTheme: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" /></svg>
  ),
  play: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><path d="M7 5.5v13l11-6.5z" /></svg>
  ),
  edit: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
  ),
  trash: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
  ),
  phone: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>
  ),
  wallet: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /><path d="M4 7l11-3v3M16 13.5h.01" /></svg>
  ),
  up: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M6 14l6-6 6 6" /></svg>
  ),
  down: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M6 10l6 6 6-6" /></svg>
  ),
  copy: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
  ),
  cloud: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.6 4.2 4.2 0 0 0 7 18z" /></svg>
  ),
  cloudUp: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.6 4.2 4.2 0 0 0 7 18z" /><path d="M12 15v-5M9.5 12.5L12 10l2.5 2.5" /></svg>
  ),
  warn: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17h.01" /></svg>
  ),
  mic: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
  ),
};
