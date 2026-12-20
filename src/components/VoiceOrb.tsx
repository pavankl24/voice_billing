// Opeska's liquid orb: a solid teal drop on a soft ring. Teal and coral liquid swells around
// it and the water inside rises with the voice. Colours come from the theme's CSS tokens
// (--orb, --orb-ring, --orb-ink, --coral, --danger, --on-danger) and are read again when
// the phone switches between light and night mode.
import { useEffect, useRef } from "react";
import { THEME_EVENT } from "../lib/theme";
import { IconSwap } from "./fx";

export type OrbMode = "off" | "listening" | "waiting" | "error";

interface Props {
  size: number;
  mode: OrbMode;
  /** 0..1 loudness, read every frame */
  level: () => number;
  onTap?: () => void;
  label?: string;
  /** paused (shows a moon); no longer set by voice since the wake and stop words were removed */
  asleep?: boolean;
}

type RGB = [number, number, number];
interface OrbColors {
  orb: RGB;
  ring: RGB;
  ink: RGB;
  coral: RGB;
  danger: RGB;
  onDanger: RGB;
}

const FALLBACK: OrbColors = {
  orb: [10, 127, 146],
  ring: [216, 240, 243],
  ink: [255, 255, 255],
  coral: [255, 107, 79],
  danger: [181, 68, 42],
  onDanger: [255, 255, 255],
};

/** Any CSS colour → [r, g, b], using a canvas to normalise it (hex, rgb(), names). */
function toRgb(ctx: CanvasRenderingContext2D, css: string, fallback: RGB): RGB {
  if (!css) return fallback;
  ctx.fillStyle = "#000000";
  ctx.fillStyle = css;
  const v = String(ctx.fillStyle);
  if (v.startsWith("#") && v.length === 7) return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (!m) return fallback;
  const [r, g, b] = m[1].split(",").map((x) => parseFloat(x));
  return [r, g, b];
}

function readColors(): OrbColors {
  if (typeof document === "undefined") return FALLBACK;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return FALLBACK;
  const cs = getComputedStyle(document.documentElement);
  const get = (name: string, fb: RGB) => toRgb(ctx, cs.getPropertyValue(name).trim(), fb);
  return {
    orb: get("--orb", FALLBACK.orb),
    ring: get("--orb-ring", FALLBACK.ring),
    ink: get("--orb-ink", FALLBACK.ink),
    coral: get("--coral", FALLBACK.coral),
    danger: get("--danger", FALLBACK.danger),
    onDanger: get("--on-danger", FALLBACK.onDanger),
  };
}

const rgba = ([r, g, b]: RGB, a: number) => `rgba(${r},${g},${b},${a})`;

// liquid around the drop: two teal layers and the coral "voice"
const BLOBS = [
  { tone: "orb" as const, alpha: 0.2, seed: 0.0, scale: 1.0 },
  { tone: "orb" as const, alpha: 0.14, seed: 2.1, scale: 0.96 },
  { tone: "coral" as const, alpha: 0.16, seed: 4.6, scale: 0.9 },
];

export default function VoiceOrb({ size, mode, level, onTap, label, asleep = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const modeRef = useRef(mode);
  const levelRef = useRef(level);
  const colors = useRef<OrbColors>(FALLBACK);
  modeRef.current = mode;
  levelRef.current = level;

  // theme colours: now, and again when the phone switches light/night
  useEffect(() => {
    const read = () => {
      colors.current = readColors();
    };
    read();
    const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : undefined;
    window.addEventListener(THEME_EVENT, read);
    mq?.addEventListener?.("change", read);
    return () => {
      window.removeEventListener(THEME_EVENT, read);
      mq?.removeEventListener?.("change", read);
    };
  }, []);

  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);

    let raf = 0;
    let t = 0;
    let lvl = 0;
    let last = performance.now();
    const c = size / 2;
    const R = size * 0.3;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const m = modeRef.current;
      const col = colors.current;
      const off = m === "off";
      const drop = m === "error" ? col.danger : col.orb;
      const ink = m === "error" ? col.onDanger : col.ink;
      const target = m === "listening" ? levelRef.current() : m === "waiting" ? 0.15 + 0.1 * Math.sin(now / 300) : 0;
      lvl += (target - lvl) * (target > lvl ? 0.35 : 0.08);
      const speed = off ? 0.4 : 1 + lvl * 3;
      t += dt * speed;

      ctx.clearRect(0, 0, size, size);

      // soft ring the drop sits on (breathes a little with the voice)
      ctx.beginPath();
      ctx.arc(c, c, R * (1.02 + lvl * 0.1), 0, Math.PI * 2);
      ctx.fillStyle = m === "error" ? rgba(col.danger, 0.18) : rgba(col.ring, off ? 0.85 : 1);
      ctx.fill();

      // liquid around the drop, only while the mic is on
      if (!off) {
        const amp = 0.04 + lvl * 0.3;
        for (const b of BLOBS) {
          const r0 = R * b.scale * (1.04 + lvl * 0.22);
          const n = 64;
          const pts: [number, number][] = [];
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const d =
              0.5 * Math.sin(3 * a + t * 1.3 + b.seed) +
              0.3 * Math.sin(5 * a - t * 1.7 + b.seed * 2) +
              0.2 * Math.sin(7 * a + t * 2.3 + b.seed * 3);
            const rr = r0 * (1 + amp * d);
            pts.push([c + Math.cos(a) * rr, c + Math.sin(a) * rr]);
          }
          ctx.beginPath();
          for (let i = 0; i <= n; i++) {
            const p = pts[i % n];
            const q = pts[(i + 1) % n];
            const mx = (p[0] + q[0]) / 2;
            const my = (p[1] + q[1]) / 2;
            if (i === 0) ctx.moveTo(mx, my);
            else ctx.quadraticCurveTo(p[0], p[1], mx, my);
          }
          const tone = m === "error" ? col.danger : b.tone === "coral" ? col.coral : col.orb;
          ctx.fillStyle = rgba(tone, b.alpha * (0.7 + lvl));
          ctx.fill();
        }
      }

      // the drop, with water inside that rises as the shopkeeper speaks
      const gr = R * 0.8;
      ctx.save();
      ctx.beginPath();
      ctx.arc(c, c, gr, 0, Math.PI * 2);
      ctx.fillStyle = rgba(drop, 1);
      ctx.fill();
      ctx.clip();

      const waterTop = c + gr * (0.5 - lvl * 0.8);
      const wAmp = gr * (off ? 0.025 : 0.035 + lvl * 0.2);
      const drawWave = (phase: number, freq: number, fill: string) => {
        ctx.beginPath();
        ctx.moveTo(c - gr, c + gr);
        for (let x = -gr; x <= gr; x += 3) {
          const y = waterTop + Math.sin((x / gr) * Math.PI * freq + t * 2.4 + phase) * wAmp
            + Math.sin((x / gr) * Math.PI * freq * 1.7 - t * 1.6 + phase) * wAmp * 0.4;
          ctx.lineTo(c + x, y);
        }
        ctx.lineTo(c + gr, c + gr);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      if (!off && m !== "error") drawWave(1.8, 1.2, rgba(col.coral, 0.42));
      drawWave(0, 1.6, rgba(ink, off ? 0.12 : 0.2));
      ctx.restore();

      // a small highlight so it reads as liquid, not a flat dot
      ctx.beginPath();
      ctx.ellipse(c - gr * 0.36, c - gr * 0.5, gr * 0.28, gr * 0.12, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fill();

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return (
    <button
      ref={button}
      type="button"
      className={`orb orb-${mode}`}
      style={{ width: size, height: size }}
      onClick={onTap}
      aria-label={label ?? (mode === "listening" ? "Stop listening" : "Start listening")}
    >
      <span className="orb-halo" aria-hidden />
      <canvas ref={ref} style={{ width: size, height: size }} />
      {/* the icon morphs (blur crossfade): mic ↔ nothing while listening (the water speaks) ↔ moon when asleep */}
      <IconSwap k={asleep ? "sleep" : mode === "listening" ? "live" : "mic"} className="orb-mic">
        {asleep ? (
          <svg viewBox="0 0 24 24" width={size * 0.16} height={size * 0.16}>
            <path fill="currentColor" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
          </svg>
        ) : mode === "listening" ? null : (
          <svg viewBox="0 0 24 24" width={size * 0.16} height={size * 0.16}>
            <path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
          </svg>
        )}
      </IconSwap>
    </button>
  );
}
