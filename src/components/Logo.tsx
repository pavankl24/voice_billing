// Opeska's mark: an ear (two cyan arcs) listening to a coral dot (the voice).
// EarMark is the symbol alone (header, login, splash); AppIcon adds the navy tile.
// The same drawing is in assets/icon-src/*.svg for the launcher and store icons.
import { useId } from "react";

const OUTER = "M376 404 C 404 282, 496 216, 598 216 C 742 216, 836 330, 830 478 C 824 628, 724 776, 626 846 C 548 902, 446 896, 398 846 C 362 808, 358 762, 370 722";
const INNER = "M506 440 C 556 392, 636 388, 688 436 C 752 496, 744 626, 630 700";

/**
 * The ear symbol on a transparent background; viewBox is cropped to the drawing.
 * `mono` draws the two arcs in one flat colour (any CSS colour, e.g. "var(--ear)"),
 * so the mark follows the theme: white on a teal header, teal on paper. The coral dot stays.
 */
export function EarMark({ size = 32, title = "Opeska", className, mono }: { size?: number; title?: string; className?: string; mono?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={className} width={size} height={size} viewBox="230 170 640 760" role="img" aria-label={title}>
      <defs>
        <linearGradient id={`ink${id}`} x1="0.3" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#2ef5f5" />
          <stop offset=".55" stopColor="#00d4e6" />
          <stop offset="1" stopColor="#00a3c4" />
        </linearGradient>
        <radialGradient id={`dot${id}`} cx="35%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffa489" />
          <stop offset="1" stopColor="#ff6b4f" />
        </radialGradient>
      </defs>
      <g fill="none" stroke={mono ? undefined : `url(#ink${id})`} style={mono ? { stroke: mono } : undefined} strokeLinecap="round">
        <path strokeWidth="72" d={OUTER} />
        <path strokeWidth="62" d={INNER} />
      </g>
      <circle cx="284" cy="575" r="34" fill={`url(#dot${id})`} />
    </svg>
  );
}

/** The full app icon: the ear on its navy rounded tile. */
export function AppIcon({ size = 64 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" role="img" aria-label="Opeska">
      <defs>
        <linearGradient id={`bg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#14305a" />
          <stop offset="1" stopColor="#07172e" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="230" fill={`url(#bg${id})`} />
      <svg x="0" y="0" width="1024" height="1024" viewBox="0 0 1024 1024">
        <EarPaths id={id} />
      </svg>
    </svg>
  );
}

function EarPaths({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`ink2${id}`} x1="0.3" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#2ef5f5" />
          <stop offset=".55" stopColor="#00d4e6" />
          <stop offset="1" stopColor="#00a3c4" />
        </linearGradient>
        <radialGradient id={`dot2${id}`} cx="35%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffa489" />
          <stop offset="1" stopColor="#ff6b4f" />
        </radialGradient>
      </defs>
      <g fill="none" stroke={`url(#ink2${id})`} strokeLinecap="round">
        <path strokeWidth="72" d={OUTER} />
        <path strokeWidth="62" d={INNER} />
      </g>
      <circle cx="284" cy="575" r="34" fill={`url(#dot2${id})`} />
    </>
  );
}
