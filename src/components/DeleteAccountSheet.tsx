// Delete the Opeska account and its online backup (Google Play requires this in the app).
import { useState } from "react";
import { useAuth } from "../lib/auth";
import { deleteAccount } from "../lib/deleteAccount";
import { planNow, usePlan } from "../lib/plan";
import { canBuy, manageSubscription } from "../lib/purchases";
import { stopListening } from "../lib/voiceController";
import { HoldButton, ProgressButton } from "./motion";
import { Sheet, Toggle } from "./ui";

export default function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const { user, signInGoogle, sendOtp, verifyOtp } = useAuth();
  const plan = usePlan();
  const [erase, setErase] = useState(false);
  const [step, setStep] = useState<"who" | "code" | "delete" | "busy">("who");
  const [otp, setOtp] = useState("");
  const [err, setErr] = useState("");
  const paying = planNow(plan) === "pro" && plan?.renews;

  const run = async (f: () => Promise<void>, next: typeof step): Promise<boolean> => {
    setErr("");
    try {
      await f();
      setStep(next);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  };

  return (
    <Sheet title="Delete account" onClose={() => step !== "busy" && onClose()}>
      <div className="stack">
        <div className="note warn">
          This deletes your Opeska login and the online backup: all bills, khata, customers and items kept online, and any messages left. It cannot be undone.
        </div>
        {paying && (
          <div className="note warn">
            <b>Cancel your Pro plan first.</b> Deleting the account doesn't stop Google Play from charging you.
            {canBuy
              ? <button className="btn sm block" onClick={() => void manageSubscription()}>Cancel in Google Play</button>
              : " Open Google Play on your phone → Payments and subscriptions."}
          </div>
        )}
        <Toggle on={erase} onChange={setErase} title="Also erase this phone" sub="Off: the bills stay on this phone, without an account." />

        {step === "who" && (
          <>
            <div className="small muted">For safety, confirm it is you: {user?.phone ?? user?.name}</div>
            {user?.via === "phone" ? (
              <ProgressButton id="delete-otp-btn" className="btn block" doneLabel="Sent" onRun={() => run(() => sendOtp(user.phone ?? "", "delete-otp-btn", true), "code")}>
                Send me an OTP
              </ProgressButton>
            ) : (
              <ProgressButton className="btn block" busyLabel="Opening Google…" doneLabel="Confirmed" onRun={() => run(() => signInGoogle(true), "delete")}>
                Confirm with Google
              </ProgressButton>
            )}
          </>
        )}
        {step === "code" && (
          <div className="row">
            <input className="field" inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="6-digit OTP" placeholder="6-digit OTP" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} autoFocus />
            <ProgressButton className="btn primary" doneLabel="Confirmed" disabled={otp.length < 6} onRun={() => run(() => verifyOtp(otp), "delete")}>Confirm</ProgressButton>
          </div>
        )}
        {step === "code" && <button type="button" className="link-btn" onClick={() => { setOtp(""); setErr(""); setStep("who"); }}>Get a new OTP</button>}
        {(step === "delete" || step === "busy") && (
          <HoldButton
            className="danger block"
            label="Hold to delete your Opeska account and its online backup. This cannot be undone"
            disabled={step === "busy"}
            onConfirm={() => {
              setStep("busy");
              stopListening();
              // done = signed out: the login screen replaces this one
              void deleteAccount(user!.uid, erase).catch((e: Error) => {
                setErr(e.message);
                setStep("who");
              });
            }}
          >
            {step === "busy" ? "Deleting…" : "Hold to delete my account"}
          </HoldButton>
        )}
        {err && <div className="note warn" role="alert">{err}</div>}
      </div>
    </Sheet>
  );
}
