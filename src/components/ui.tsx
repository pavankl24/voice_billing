import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent as RTouchEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { useBackCloses } from "../lib/backButton";
import { haptic, reducedMotion } from "./base";
import { useStage } from "./feel";


/** A panel from the bottom for one job. Tapping outside, or Back, closes it. Drawn at the top of the page (portal). */
export function Sheet({ onClose, children, title, from, className = "" }: {
  onClose: () => void;
  children: ReactNode;
  title?: string;
  /** the element that was tapped to open this sheet */
  from?: HTMLElement | null;
  /** "full": a page of its own, with a back arrow (settings, long lists) */
  className?: string;
}) {
  const full = /\bfull\b/.test(className);
  const ref = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const [far, near] = full ? ["translateX(100%)", "translateX(0)"] : ["translateY(100%)", "translateY(0)"];
  /** Slides out the way it came, then closes. (A sheet that can't be closed comes back.) */
  const leave = (fromY = 0) => {
    const el = ref.current;
    if (leaving.current) return;
    if (!el || reducedMotion()) return onClose();
    leaving.current = true;
    const opts = { duration: 180, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" as const };
    const out = [el.animate([{ transform: fromY ? `translateY(${fromY}px)` : near }, { transform: far }], opts)];
    if (bg.current) out.push(bg.current.animate([{ backgroundColor: getComputedStyle(bg.current).backgroundColor }, { backgroundColor: "transparent" }], opts));
    setTimeout(() => {
      flushSync(onClose);
      leaving.current = false;
      out.forEach((a) => a.cancel());
      if (el.isConnected) el.style.transform = "";
    }, 180);
  };
  useStage(true);
  useBackCloses(leave);

  // what was tapped gets the focus back when the sheet closes
  useLayoutEffect(() => {
    const opener = from;
    if (!reducedMotion()) ref.current?.animate([{ transform: far }, { transform: near }], { duration: 240, easing: "cubic-bezier(0,0,.2,1)" });
    return () => opener?.isConnected ? opener.focus({ preventScroll: true }) : undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // a sheet follows the finger down, from its handle or when its content is at the top
  const drag = useRef({ y: 0, x: 0, at: 0, d: 0, on: false, dead: true });
  const onTouchStart = (e: RTouchEvent) => {
    const t = e.touches[0];
    const field = (e.target as Element).closest("input, textarea, select, .swipe, .hold, [data-no-drag]");
    drag.current = { y: t.clientY, x: t.clientX, at: e.timeStamp, d: 0, on: false, dead: e.touches.length > 1 || Boolean(field) || (ref.current?.scrollTop ?? 0) > 0 };
  };
  const onTouchMove = (e: RTouchEvent) => {
    const g = drag.current;
    if (g.dead || !ref.current) return;
    const dy = e.touches[0].clientY - g.y;
    if (!g.on) {
      if (Math.abs(dy) < 8 && Math.abs(e.touches[0].clientX - g.x) < 8) return;
      if (dy < Math.abs(e.touches[0].clientX - g.x)) return void (g.dead = true); // up or sideways: not ours
      g.on = true;
      g.y = e.touches[0].clientY;
      return;
    }
    g.d = Math.max(0, dy);
    ref.current.style.transform = `translateY(${g.d}px)`;
  };
  const onTouchEnd = (e: RTouchEvent) => {
    const g = drag.current;
    const el = ref.current;
    if (!g.on || !el) return;
    g.on = false;
    g.dead = true;
    if (g.d > el.offsetHeight * 0.3 || (g.d > 40 && g.d / (e.timeStamp - g.at) > 0.6)) return leave(g.d);
    el.animate([{ transform: `translateY(${g.d}px)` }, { transform: near }], { duration: 160, easing: "ease-out" });
    el.style.transform = "";
  };

  if (full) {
    return createPortal(
      <div
        ref={ref}
        className={`sheet ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="page-head">
          <button type="button" className="icon-btn" onClick={() => leave()} aria-label="Back"><Icon.back /></button>
          <h2>{title}</h2>
        </header>
        <div className="page-body">{children}</div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div ref={bg} className="sheet-bg" onClick={() => leave()}>
      <div ref={ref} className={`sheet ${className}`} onClick={(e) => e.stopPropagation()} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd} role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" aria-hidden />
        {title && (
          <h2>
            {title}
          </h2>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** A question that needs an answer before anything changes. */
export function Dialog({ title, children, ok = "OK", cancel = "Cancel", danger, onOk, onClose }: {
  title: string;
  children?: ReactNode;
  ok?: string;
  cancel?: string;
  danger?: boolean;
  onOk: () => void;
  onClose: () => void;
}) {
  useBackCloses(onClose);
  return createPortal(
    <div className="dialog-bg" onClick={onClose}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <div className="dialog-body">{children}</div>
        <div className="dialog-acts">
          <button type="button" className="text-btn" onClick={onClose}>{cancel}</button>
          <button type="button" className={`text-btn strong ${danger ? "danger" : ""}`} autoFocus onClick={() => { onClose(); onOk(); }}>{ok}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The one search bar of the app: magnifier, words, ✕ to clear, and a scan button inside it where packs can be scanned. */
export function SearchField({ value, onChange, placeholder, onScan }: { value: string; onChange: (v: string) => void; placeholder: string; onScan?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="search-field">
      <Icon.search />
      <input ref={input} type="search" enterKeyHint="search" autoComplete="off" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      {value ? (
        <button type="button" aria-label="Clear" onClick={() => { onChange(""); input.current?.focus(); }}><Icon.close /></button>
      ) : onScan ? (
        <button type="button" aria-label="Scan barcode" onClick={onScan}><Icon.scan /></button>
      ) : null}
    </div>
  );
}

/** A row that opens a page: what it is, and what it is set to now. */
export function NavRow({ icon, title, value, onClick, danger }: { icon?: ReactNode; title: string; value?: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" className={`nav-row ${danger ? "danger" : ""}`} onClick={onClick}>
      {icon && <span className="nr-ico" aria-hidden>{icon}</span>}
      <span className="grow">
        <span className="nr-title">{title}</span>
        {value && <span className="nr-value">{value}</span>}
      </span>
      {!danger && <Icon.chevR />}
    </button>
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
      <h2>Owner PIN</h2>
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
    <svg viewBox="0 0 24 24" width="24" height="24" {...P}><path d="M20 12H5M11 18l-6-6 6-6" /></svg>
  ),
  close: () => (
    <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M6 6l12 12M18 6L6 18" /></svg>
  ),
  shop: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5" /></svg>
  ),
  send: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></svg>
  ),
  lock: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
  ),
  help: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 17h.01" /></svg>
  ),
  tune: () => (
    <svg viewBox="0 0 24 24" width="22" height="22" {...P}><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>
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
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden><path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2zm4 3v7h1.5v-7zm2.5 0v7H14v-7z" /></svg>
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
  mic: ({ size = 20 }: { size?: number }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} {...P}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
  ),
};
