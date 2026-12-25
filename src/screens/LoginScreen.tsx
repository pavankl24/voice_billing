import { useState } from "react";
import { EarMark } from "../components/Logo";
import { ProgressButton } from "../components/motion";
import PrivacySheet, { type LegalPage } from "../components/PrivacySheet";
import { firebaseReady, useAuth } from "../lib/auth";

/** when the terms were agreed to on this phone (old key style, kept on sign-out) */
const AGREED = "opeska-agreed";

export default function LoginScreen() {
  const { signInGoogle, sendOtp, verifyOtp, signInDemo } = useAuth();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [page, setPage] = useState<LegalPage | null>(null);
  const [agreed, setAgreed] = useState(() => localStorage.getItem(AGREED) !== null);
  const [askTick, setAskTick] = useState(false);

  /** runs a sign-in step; false when it failed (the error is shown below) */
  const run = async (f: () => Promise<void> | void): Promise<boolean> => {
    setErr("");
    if (!agreed) {
      setAskTick(true);
      return false;
    }
    setBusy(true);
    try {
      await f();
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-hero">
        <div className="login-mark" aria-hidden>
          <EarMark size={92} mono="var(--accent)" />
        </div>
        <h1 className="wordmark big-word">Opeska</h1>
        <p>Bill by voice, in Kannada</p>
      </div>
      <div className="login-card stack">
        {!firebaseReady && (
          <div className="note warn">
            Google and phone sign-in need Firebase keys in a <code>.env</code> file (see <code>.env.example</code>). Until then, use the demo.
          </div>
        )}
        <ProgressButton
          className="btn block google"
          disabled={!firebaseReady || busy}
          busyLabel="Opening Google…"
          doneLabel="Signed in"
          onRun={() => run(signInGoogle)}
        >
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          Continue with Google
        </ProgressButton>

        <div className="or" aria-hidden><span>or</span></div>

        {!sent ? (
          <div className="row">
            <input className="field" inputMode="tel" aria-label="Mobile number" placeholder="Mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={!firebaseReady} />
            <ProgressButton
              id="otp-btn"
              className="btn"
              doneLabel="Sent"
              disabled={!firebaseReady || busy || phone.replace(/\D/g, "").length < 10}
              onRun={() => run(async () => { await sendOtp(phone, "otp-btn"); })}
              onDone={() => setSent(true)}
            >
              Get OTP
            </ProgressButton>
          </div>
        ) : (
          <>
          <div className="small muted">
            OTP sent to {phone}.{" "}
            <button type="button" className="link-btn" onClick={() => { setSent(false); setOtp(""); setErr(""); }}>Change number or get a new OTP</button>
          </div>
          <div className="row">
            <input className="field" inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="6-digit OTP" placeholder="6-digit OTP" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} autoFocus />
            <ProgressButton className="btn primary" doneLabel="Verified" disabled={busy || otp.length < 6} onRun={() => run(() => verifyOtp(otp))}>
              Verify
            </ProgressButton>
          </div>
          </>
        )}

        <button className="btn primary block" onClick={() => void run(signInDemo)}>Try the demo</button>
        {err && <div className="note warn" role="alert">{err}</div>}
        <label className={`agree ${askTick && !agreed ? "missing" : ""}`}>
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => {
              setAgreed(e.target.checked);
              if (e.target.checked) localStorage.setItem(AGREED, new Date().toISOString());
              else localStorage.removeItem(AGREED);
            }}
          />
          <span>
            I agree to the <button type="button" className="link-btn" onClick={() => setPage("terms")}>Terms of Use</button> and{" "}
            <button type="button" className="link-btn" onClick={() => setPage("privacy")}>Privacy Policy</button>
          </span>
        </label>
        {askTick && !agreed && <div className="err-text small" role="alert">Please tick the box to continue.</div>}
      </div>
      {page && <PrivacySheet page={page} onClose={() => setPage(null)} />}
    </div>
  );
}
