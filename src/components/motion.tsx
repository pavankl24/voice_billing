// Opeska motion kit: the small interaction pieces every screen shares.
// Only transform and opacity are animated; everything honours prefers-reduced-motion,
// and nothing here touches billing, voice or storage logic.
import {
  useEffect, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent,
  type ReactNode, type RefObject,
} from "react";

// ───────────────────────── basics ─────────────────────────

export { haptic, lastTap, reducedMotion } from "./base";
import { Icon } from "./ui";
import { haptic, lastTap } from "./base";
import { useStage } from "./feel";

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ───────────────────────── origin-aware open ─────────────────────────

/** Sets transform-origin of a just-opened panel to the point that was tapped, so it grows from there. */
export function useOriginAware(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    const tap = lastTap();
    if (!el || !tap) return;
    const r = el.getBoundingClientRect();
    el.style.transformOrigin = `${Math.round(tap.x - r.left)}px ${Math.round(tap.y - r.top)}px`;
    el.classList.add("from-tap");
  }, [ref]);
}

// ───────────────────────── button → progress → check ─────────────────────────

type Phase = "idle" | "busy" | "done";

interface ProgressButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  /** the work; return false when it did not succeed (no check mark then) */
  onRun: () => unknown;
  /** called after the check mark has shown (e.g. move on to the next screen) */
  onDone?: (button: HTMLButtonElement) => void;
  /** called the moment it succeeds, as the check starts drawing (pulse, burst) */
  onSuccess?: (button: HTMLButtonElement) => void;
  doneLabel?: ReactNode;
  busyLabel?: ReactNode;
  /** show the progress at least this long, so a quick job still reads as "working" */
  minBusyMs?: number;
  /** how long the check mark stays */
  doneMs?: number;
}

/** A button that morphs into a progress bar while working, then a check mark. */
export function ProgressButton({
  onRun, onDone, onSuccess, doneLabel = "Done", busyLabel, minBusyMs = 450, doneMs = 900,
  className = "", children, disabled, ...rest
}: ProgressButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const live = useRef(true);
  const latest = useRef({ onRun, onDone, onSuccess });
  latest.current = { onRun, onDone, onSuccess };
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const click = async () => {
    if (phase !== "idle" || disabled) return;
    setPhase("busy");
    const t0 = performance.now();
    let ok: unknown = true;
    try {
      ok = await latest.current.onRun();
    } catch {
      ok = false;
    }
    const left = minBusyMs - (performance.now() - t0);
    if (left > 0) await wait(left);
    if (!live.current) return;
    if (ok === false) return setPhase("idle");
    setPhase("done");
    if (ref.current) latest.current.onSuccess?.(ref.current);
    await wait(Math.min(doneMs, 320));
    if (ref.current) latest.current.onDone?.(ref.current);
    await wait(Math.max(0, doneMs - 320));
    if (live.current) setPhase("idle");
  };

  return (
    <button
      ref={ref}
      type="button"
      className={`pbtn pb-${phase} ${className}`}
      disabled={disabled}
      aria-busy={phase === "busy"}
      aria-disabled={phase !== "idle" || undefined}
      onClick={click}
      {...rest}
    >
      <span className="pb-fill" aria-hidden />
      <span className="pb-layer pbl-label">{children}</span>
      <span className="pb-layer pbl-busy" aria-hidden={phase !== "busy"}>
        <span className="pb-dots" aria-hidden><i /><i /><i /></span>
        {busyLabel && <span>{busyLabel}</span>}
      </span>
      <span className="pb-layer pbl-check" aria-hidden={phase !== "done"}>
        {phase === "done" && (
          // checkmark draw: the circle closes, then the tick draws itself
          <svg className="checkdraw" viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <circle className="cd-ring" cx="12" cy="12" r="10" pathLength={1} />
            <path className="cd-tick" d="M7.4 12.5l3.1 3.1 6.2-6.6" pathLength={1} />
          </svg>
        )}
        <span>{doneLabel}</span>
      </span>
      {phase === "done" && <span className="sr-only" role="status">{typeof doneLabel === "string" ? doneLabel : "Done"}</span>}
    </button>
  );
}

// ───────────────────────── hold to confirm ─────────────────────────

interface HoldButtonProps {
  /** runs once the hold completes */
  onConfirm: () => void;
  /** visible text, e.g. "Hold to erase all data" */
  children: ReactNode;
  /** spoken name for screen readers */
  label?: string;
  holdMs?: number;
  className?: string;
  disabled?: boolean;
}

/** Press and hold (~0.9 s) to confirm; letting go early cancels. Space/Enter can be held too. */
export function HoldButton({ onConfirm, children, label, holdMs = 900, className = "", disabled }: HoldButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const raf = useRef(0);
  const t0 = useRef(0);
  const [phase, setPhase] = useState<"idle" | "holding" | "done" | "tap">("idle");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const confirmRef = useRef(onConfirm);
  confirmRef.current = onConfirm;

  const setP = (p: number) => ref.current?.style.setProperty("--hold", p.toFixed(3));
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const start = () => {
    if (disabled || phaseRef.current === "holding" || phaseRef.current === "done") return;
    setPhase("holding");
    haptic(8);
    t0.current = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0.current) / holdMs);
      setP(p);
      if (p < 1) {
        raf.current = requestAnimationFrame(step);
        return;
      }
      setPhase("done");
      haptic([18, 40, 26]);
      confirmRef.current();
      setTimeout(() => {
        if (!ref.current) return;
        setP(0);
        setPhase("idle");
      }, 700);
    };
    raf.current = requestAnimationFrame(step);
  };
  const cancel = () => {
    if (phaseRef.current !== "holding") return;
    cancelAnimationFrame(raf.current);
    const quick = performance.now() - t0.current < 220;
    setP(0);
    setPhase(quick ? "tap" : "idle");
    if (quick) setTimeout(() => ref.current && phaseRef.current === "tap" && setPhase("idle"), 1400);
  };

  const isKey = (e: ReactKeyboardEvent) => e.key === " " || e.key === "Enter";
  return (
    <button
      ref={ref}
      type="button"
      className={`hold hold-${phase} ${className}`}
      disabled={disabled}
      aria-label={label ? `${label} (press and hold)` : undefined}
      onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* not capturable (synthetic event): leaving the button just cancels */
        }
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={(e) => {
        if (!isKey(e)) return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => {
        if (!isKey(e)) return;
        e.preventDefault();
        cancel();
      }}
      onBlur={cancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="hold-fill" aria-hidden />
      <span className="hold-text">
        <svg className="hold-ring" viewBox="0 0 20 20" width="18" height="18" aria-hidden>
          <circle cx="10" cy="10" r="8" />
        </svg>
        {phase === "holding" ? "Keep holding…" : phase === "done" ? "Done" : phase === "tap" ? "Press and hold" : children}
      </span>
    </button>
  );
}

// ───────────────────────── money ─────────────────────────

/** A number as text: it changes at once, so what is on the screen is always the real amount. */
export function RollingNumber({ value, format, className = "" }: { value: number; format: (n: number) => string; className?: string }) {
  return <span className={`roll ${className}`}>{format(value)}</span>;
}

// ───────────────────────── tap pill glide ─────────────────────────

/** The highlight pill that glides (with a little stretch) to the chosen cell of an equal-width row. -1 hides it. */
export function GlidePill({ index, count, calm = 1 }: { index: number; count: number; calm?: number }) {
  const prev = useRef(index);
  const dir = index >= prev.current ? "r" : "l";
  useEffect(() => {
    prev.current = index;
  }, [index]);
  return (
    <span className={`glide ${index < 0 ? "gone" : ""}`} style={{ "--i": Math.max(0, index), "--n": count, "--calm": calm } as CSSProperties} aria-hidden>
      <span key={index} className={`glide-blob ${dir}`} />
    </span>
  );
}

export interface SegOption<T extends string> {
  value: T;
  label: ReactNode;
  /** accessible name when the label is not plain text */
  aria?: string;
}

/** A segmented choice (radio group) whose highlight glides between options. */
export function Segmented<T extends string>({ options, value, onChange, className = "", label }: {
  options: SegOption<T>[];
  value: T | undefined;
  onChange: (v: T) => void;
  className?: string;
  label?: string;
}) {
  const i = options.findIndex((o) => o.value === value);
  return (
    <div className={`seg ${className}`} role="radiogroup" aria-label={label} data-v={value} style={{ "--n": options.length } as CSSProperties}>
      <GlidePill index={i} count={options.length} />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          aria-label={o.aria}
          className={`seg-opt ${o.value === value ? "on" : ""}`}
          onClick={() => {
            haptic(6);
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ───────────────────────── skeleton ─────────────────────────

export function Skeleton({ w = "100%", h = 14, r = 8, className = "", style }: {
  w?: number | string;
  h?: number | string;
  r?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return <span className={`skel ${className}`} style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden />;
}

/** A list-card shaped placeholder. */
export function SkeletonRow({ lines = 2 }: { lines?: number }) {
  return (
    <div className="skel-row" aria-hidden>
      <Skeleton w={36} h={36} r={12} />
      <div className="grow">
        <Skeleton w="58%" h={15} />
        {lines > 1 && <Skeleton w="36%" h={11} style={{ marginTop: 8 }} />}
      </div>
      <Skeleton w={56} h={18} />
    </div>
  );
}

// ───────────────────────── origin-aware overflow menu ─────────────────────────

export interface MenuItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  /** a switch-like item (Practice mode) */
  checked?: boolean;
  danger?: boolean;
}

/** A small menu that grows out of its button. Escape or a tap outside closes it. */
export function OverflowMenu({ items, label = "Menu" }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  useStage(open, "menu");
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      const all = [...(menu.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];
      const at = all.indexOf(document.activeElement as HTMLElement);
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        btn.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
      } else if (e.key === "Tab") setOpen(false);
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", key, true);
    menu.current?.querySelector<HTMLElement>("[role^=menuitem]")?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <div className="menu-wrap">
      <button
        ref={btn}
        type="button"
        className={`icon-btn ${open ? "on" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="morph" data-on={open ? "b" : "a"} aria-hidden>
          <span className="m-a">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
              <circle cx="12" cy="5.5" r="1.9" />
              <circle cx="12" cy="12" r="1.9" />
              <circle cx="12" cy="18.5" r="1.9" />
            </svg>
          </span>
          <span className="m-b"><Icon.close /></span>
        </span>
      </button>
      {open && (
        <div ref={menu} className="menu" role="menu" aria-label={label}>
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              role={it.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={it.checked}
              className={`menu-item ${it.danger ? "danger" : ""}`}
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
            >
              <span className="menu-ico" aria-hidden>{it.icon}</span>
              <span className="grow">{it.label}</span>
              {it.checked !== undefined && <span className={`mini-sw ${it.checked ? "on" : ""}`} aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
