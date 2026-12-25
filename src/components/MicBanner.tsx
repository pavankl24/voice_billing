// "Turn on microphone" banner: shown until the phone allows the mic.
//   not asked yet → a big button that brings up the phone's "Allow" pop-up
//   blocked       → step-by-step help to unblock it, for this phone
import { useEffect, useState } from "react";
import { askForMic, micState, onMicStateChange, unblockSteps, type MicState } from "../lib/micPermission";
import { MIC_BLOCKED_MESSAGE, speechSupported } from "../lib/voice";
import { useVoice } from "../lib/voiceController";

const OK_KEY = "lekka-mic-ok"; // old name kept so saved data still loads

/** The phone's mic permission, kept up to date. "granted" also when an older phone can't tell but it worked before. */
export function useMicState(): [MicState | "checking", (s: MicState) => void] {
  const [state, setState] = useState<MicState | "checking">("checking");
  const voice = useVoice();
  useEffect(() => {
    let live = true;
    micState().then((s) => live && setState(s === "unknown" && localStorage.getItem(OK_KEY) ? "granted" : s));
    const off = onMicStateChange((s) => live && setState(s));
    return () => {
      live = false;
      off();
    };
  }, []);
  // the recogniser was refused the mic: it is blocked, whatever the browser said
  useEffect(() => {
    if (voice.error === MIC_BLOCKED_MESSAGE) setState("denied");
  }, [voice.error]);
  const set = (s: MicState) => {
    if (s === "granted") localStorage.setItem(OK_KEY, "1");
    setState(s);
  };
  return [state, set];
}

export default function MicBanner({ state, setState, onGranted, compact = false }: {
  state: MicState | "checking";
  setState: (s: MicState) => void;
  /** start listening once allowed */
  onGranted: () => void;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  if (!speechSupported || state === "checking" || state === "granted") return null;

  const ask = async () => {
    setBusy(true);
    const s = await askForMic();
    setBusy(false);
    setState(s);
    if (s === "granted") onGranted();
  };

  if (state === "insecure") {
    return <div className={`mic-banner warn ${compact ? "compact" : ""}`}>Voice needs Opeska's secure address (https://…). Open Opeska from its https link.</div>;
  }

  if (state === "denied") {
    const steps = (
      <>
        <div className="small">Opeska can't hear you until you allow it:</div>
        <ol>
          {unblockSteps().map((s) => <li key={s}>{s}</li>)}
        </ol>
        <div className="row">
          <button className="btn sm" onClick={ask} disabled={busy}>Try again</button>
          <button className="btn sm primary" onClick={() => location.reload()}>Reload</button>
        </div>
      </>
    );
    return compact ? (
      <details className="mic-banner warn compact">
        <summary>The microphone is blocked. Tap to see how to allow it.</summary>
        {steps}
      </details>
    ) : (
      <div className="mic-banner warn">
        <b>The microphone is blocked for Opeska</b>
        {steps}
      </div>
    );
  }

  // "prompt" or "unknown": not asked yet
  return (
    <div className={`mic-banner ${compact ? "compact" : ""}`}>
      <div>
        <b>Turn on the microphone</b>
        {!compact && <div className="small muted">Opeska listens to your bill. Tap the button, then tap <b>Allow</b>.</div>}
      </div>
      <button className="btn primary" onClick={ask} disabled={busy}>{busy ? "Waiting…" : "Turn on mic"}</button>
    </div>
  );
}
