// The microphone button. Off: a microphone. Listening: five bars that move with the real
// loudness, so a glance tells whether the phone hears. (The name stays from the first design.)
import { useEffect, useRef } from "react";
import { reducedMotion } from "./base";
import { Icon } from "./ui";

export type OrbMode = "off" | "listening" | "waiting" | "error";

interface Props {
  size: number;
  mode: OrbMode;
  /** 0..1 loudness, read every frame */
  level: () => number;
  onTap?: () => void;
  label?: string;
}

/** The middle bars react most, like a mouth opening */
const REACH = [0.45, 0.8, 1, 0.75, 0.4];

export default function VoiceOrb({ size, mode, level, onTap, label }: Props) {
  const bars = useRef<HTMLSpanElement>(null);
  const levelRef = useRef(level);
  levelRef.current = level;
  const live = mode === "listening" || mode === "waiting";

  useEffect(() => {
    if (!live) return;
    let raf = 0;
    let shown = 0;
    const still = reducedMotion();
    const frame = () => {
      const now = levelRef.current();
      shown += (now - shown) * (now > shown ? 0.5 : 0.15);
      [...(bars.current?.children ?? [])].forEach((el, i) => {
        (el as HTMLElement).style.transform = `scaleY(${still ? 0.5 : Math.min(1, 0.16 + shown * REACH[i] * 1.1)})`;
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [live]);

  return (
    <button
      type="button"
      className={`orb orb-${mode}`}
      style={{ width: size, height: size }}
      onClick={onTap}
      aria-label={label ?? (live ? "Stop listening" : "Start listening")}
      aria-pressed={live}
    >
      {live ? (
        <span className="orb-bars" ref={bars} aria-hidden><i /><i /><i /><i /><i /></span>
      ) : (
        <Icon.mic size={Math.round(size * 0.44)} />
      )}
    </button>
  );
}
