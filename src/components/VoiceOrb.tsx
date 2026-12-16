// Siri-style "water" orb: glowing liquid blobs that swell and ripple with the voice,
// and water inside a glass sphere whose waves rise as the shopkeeper speaks.
import { useEffect, useRef } from "react";

export type OrbMode = "off" | "listening" | "waiting" | "error";

interface Props {
  size: number;
  mode: OrbMode;
  /** 0..1 loudness, read every frame */
  level: () => number;
  onTap?: () => void;
  label?: string;
}

const BLOBS = [
  { color: [34, 211, 238], seed: 0.0, scale: 1.0 },
  { color: [59, 130, 246], seed: 2.1, scale: 0.96 },
  { color: [168, 85, 247], seed: 4.2, scale: 0.92 },
  { color: [45, 212, 191], seed: 5.7, scale: 0.9 },
];

export default function VoiceOrb({ size, mode, level, onTap, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);
  const levelRef = useRef(level);
  modeRef.current = mode;
  levelRef.current = level;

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
      const target = m === "listening" ? levelRef.current() : m === "waiting" ? 0.15 + 0.1 * Math.sin(now / 300) : 0;
      lvl += (target - lvl) * (target > lvl ? 0.35 : 0.08);
      const speed = m === "off" ? 0.5 : 1 + lvl * 3.5;
      t += dt * speed;

      ctx.clearRect(0, 0, size, size);

      // soft glow
      const glow = ctx.createRadialGradient(c, c, R * 0.5, c, c, R * 1.65);
      const gA = m === "off" ? 0.12 : 0.22 + lvl * 0.45;
      const tint = m === "error" ? "239,68,68" : "56,189,248";
      glow.addColorStop(0, `rgba(${tint},${gA})`);
      glow.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);

      // liquid blobs
      ctx.globalCompositeOperation = "lighter";
      const amp = m === "off" ? 0.018 : 0.035 + lvl * 0.32;
      for (const b of BLOBS) {
        const r0 = R * b.scale * (1 + lvl * 0.18);
        const n = 72;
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
        const [r, g, bl] = m === "off" ? [90, 110, 150] : m === "error" ? [239, 68, 68] : b.color;
        const grad = ctx.createRadialGradient(c - R * 0.3, c - R * 0.3, R * 0.1, c, c, r0 * 1.2);
        grad.addColorStop(0, `rgba(${r},${g},${bl},0.55)`);
        grad.addColorStop(1, `rgba(${r},${g},${bl},0.12)`);
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";

      // glass sphere with water inside
      const gr = R * 0.8;
      ctx.save();
      ctx.beginPath();
      ctx.arc(c, c, gr, 0, Math.PI * 2);
      ctx.clip();
      const glass = ctx.createRadialGradient(c, c - gr * 0.4, gr * 0.1, c, c, gr);
      glass.addColorStop(0, "rgba(15,23,42,0.55)");
      glass.addColorStop(1, "rgba(2,6,23,0.85)");
      ctx.fillStyle = glass;
      ctx.fillRect(c - gr, c - gr, gr * 2, gr * 2);

      const waterTop = c + gr * (0.45 - lvl * 0.75);
      const wAmp = gr * (0.03 + lvl * 0.22);
      const drawWave = (phase: number, freq: number, alpha: number, colors: [string, string]) => {
        ctx.beginPath();
        ctx.moveTo(c - gr, c + gr);
        for (let x = -gr; x <= gr; x += 3) {
          const y = waterTop + Math.sin((x / gr) * Math.PI * freq + t * 2.4 + phase) * wAmp
            + Math.sin((x / gr) * Math.PI * freq * 1.7 - t * 1.6 + phase) * wAmp * 0.4;
          ctx.lineTo(c + x, y);
        }
        ctx.lineTo(c + gr, c + gr);
        ctx.closePath();
        const wg = ctx.createLinearGradient(0, waterTop - wAmp, 0, c + gr);
        wg.addColorStop(0, colors[0]);
        wg.addColorStop(1, colors[1]);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = wg;
        ctx.fill();
        ctx.globalAlpha = 1;
      };
      const off = m === "off";
      drawWave(1.8, 1.2, 0.55, off ? ["#475569", "#1e293b"] : ["#a78bfa", "#4c1d95"]);
      drawWave(0, 1.6, 0.85, off ? ["#64748b", "#1e293b"] : ["#67e8f9", "#1d4ed8"]);
      ctx.restore();

      // rim + highlight
      ctx.beginPath();
      ctx.arc(c, c, gr, 0, Math.PI * 2);
      ctx.strokeStyle = off ? "rgba(148,163,184,0.25)" : "rgba(186,230,253,0.45)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(c - gr * 0.35, c - gr * 0.5, gr * 0.32, gr * 0.14, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.13)";
      ctx.fill();

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return (
    <button
      type="button"
      className={`orb orb-${mode}`}
      style={{ width: size, height: size }}
      onClick={onTap}
      aria-label={label ?? (mode === "listening" ? "Stop listening" : "Start listening")}
    >
      <canvas ref={ref} style={{ width: size, height: size }} />
      {mode !== "listening" && (
        <svg className="orb-mic" viewBox="0 0 24 24" width={size * 0.16} height={size * 0.16} aria-hidden>
          <path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
        </svg>
      )}
    </button>
  );
}
