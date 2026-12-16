import { useEffect, useState, type ReactNode } from "react";

export function Sheet({ onClose, children, title }: { onClose: () => void; children: ReactNode; title?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="grab" />
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </div>
  );
}

export function Toggle({ on, onChange, title, sub }: { on: boolean; onChange: (v: boolean) => void; title: string; sub?: string }) {
  return (
    <button type="button" className={`toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)} role="switch" aria-checked={on}>
      <div className="grow">
        <div style={{ fontWeight: 700 }}>{title}</div>
        {sub && <div className="small muted">{sub}</div>}
      </div>
      <div className="sw" />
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
    <div style={{ paddingTop: 30, textAlign: "center" }}>
      <div style={{ fontSize: 40 }}>🔒</div>
      <h2 style={{ margin: "8px 0 4px" }}>Owner PIN · ಮಾಲೀಕರ ಪಿನ್</h2>
      <div className="muted small">{what}</div>
      <div className="pin-dots">
        {Array.from({ length: pin.length }, (_, i) => (
          <i key={i} className={i < typed.length ? "f" : ""} style={wrong ? { borderColor: "var(--bad)" } : undefined} />
        ))}
      </div>
      <div className="keypad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((k) =>
          k ? (
            <button key={k} onClick={() => setTyped((t) => (k === "⌫" ? t.slice(0, -1) : (t + k).slice(0, pin.length)))}>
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
  mic: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" {...P}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
  ),
};
