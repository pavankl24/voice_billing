// Camera barcode scanner for packed items (EAN-13 / EAN-8 / UPC / Code-128).
// Uses the phone's built-in BarcodeDetector (Chrome on Android); other browsers
// fall back to the ZXing library. The code can also be typed.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Skeleton } from "./motion";
import { Sheet } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const NativeDetector: any = typeof window !== "undefined" ? (window as any).BarcodeDetector : undefined;
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];

interface Props {
  title: string;
  /** Called for each new code. Return a short message to show (e.g. "Added Maggi"). */
  onCode: (code: string) => string | void;
  onClose: () => void;
  /** keep scanning after a code (billing) or stop after the first (linking) */
  continuous?: boolean;
  children?: ReactNode;
}

export default function Scanner({ title, onCode, onClose, continuous = false, children }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  // Doherty threshold: the camera can take a second to wake; show it is coming, not a black box
  const [live, setLive] = useState(false);
  const [typed, setTyped] = useState("");
  const [last, setLast] = useState<string[]>([]);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let zxingControls: { stop: () => void } | undefined;
    const seen = new Map<string, number>();

    const found = (code: string) => {
      const now = Date.now();
      if ((seen.get(code) ?? 0) > now - 1800) return; // same pack still in front of the camera
      seen.set(code, now);
      if (navigator.vibrate) navigator.vibrate(60);
      const msg = onCodeRef.current(code);
      setLast((l) => [msg || code, ...l].slice(0, 4));
      if (!continuous) stopped = true;
    };

    (async () => {
      try {
        if (NativeDetector) {
          const supported: string[] = (await NativeDetector.getSupportedFormats?.()) ?? FORMATS;
          const detector = new NativeDetector({ formats: FORMATS.filter((f) => supported.includes(f)) });
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
          if (stopped || !video.current) return;
          video.current.srcObject = stream;
          await video.current.play();
          const tick = async () => {
            if (stopped || !video.current) return;
            try {
              const codes = await detector.detect(video.current);
              if (codes[0]?.rawValue) found(codes[0].rawValue);
            } catch {
              /* frame not ready */
            }
            timer = window.setTimeout(tick, 180);
          };
          tick();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          if (stopped || !video.current) return;
          const reader = new BrowserMultiFormatReader();
          zxingControls = await reader.decodeFromConstraints(
            { video: { facingMode: "environment" } },
            video.current,
            (result) => {
              if (result && !stopped) found(result.getText());
            },
          );
        }
      } catch (e) {
        const name = e instanceof Error ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Camera is blocked. Allow the camera for this site, or type the barcode below."
            : "No camera found. Type the barcode number below.",
        );
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      zxingControls?.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [continuous]);

  const submit = () => {
    const code = typed.replace(/\s/g, "");
    if (!code) return;
    const msg = onCodeRef.current(code);
    setLast((l) => [msg || code, ...l].slice(0, 4));
    setTyped("");
  };

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="scan-box">
        <video ref={video} playsInline muted onPlaying={() => setLive(true)} />
        {!live && !error && (
          <div className="scan-wait" role="status">
            <Skeleton w="100%" h="100%" r={0} />
            <span>Starting camera…</span>
          </div>
        )}
        <div className="scan-line" />
        {error && <div className="scan-error">{error}</div>}
      </div>
      {last.length > 0 && (
        <div className="stack" style={{ margin: "10px 0" }}>
          {last.map((m, i) => (
            <div key={i} className={`scan-msg ${i === 0 ? "new" : ""}`}>{m}</div>
          ))}
        </div>
      )}
      {children}
      <form className="row" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input className="field" inputMode="numeric" placeholder="Or type barcode number" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <button className="btn primary" type="submit">Add</button>
      </form>
      <button className="btn block" style={{ marginTop: 10 }} onClick={onClose}>Done</button>
    </Sheet>
  );
}
