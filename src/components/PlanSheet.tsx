// The shop's plan: what it has now, and what it can buy (with Google Play, in the Android app).
import { useEffect, useState } from "react";
import { useAuth } from "../lib/auth";
import { keepPlan, planNow, refreshPlan, usePlan, voiceBillsLeft, type Plan } from "../lib/plan";
import { buy, canBuy, loadOffers, manageSubscription, settlePurchases, type Offer } from "../lib/purchases";
import { useStore } from "../lib/store";
import { TEST_OFFERS, TEST_PLANS, testFree, testPro, testTrial } from "../lib/testPlans";
import { ProgressButton, SkeletonRow } from "./motion";
import { Dialog, Sheet } from "./ui";

const day = (at?: number) => (at ? new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

/** "Pro until 5 Feb 2027" for the page and the row in Settings. */
export function planLine(p: Plan, left: number): string {
  const now = planNow(p);
  if (now === "pro") return `Pro, ${p.renews ? "renews" : "until"} ${day(p.until)}`;
  if (now === "trial") return `Free trial of Pro, until ${day(p.until)}`;
  return `Free: ${left} of ${p.freeVoiceBills} voice bills left today`;
}

export default function PlanSheet({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const plan = usePlan();
  const bills = useStore((s) => s.bills);
  const [offers, setOffers] = useState<Offer[] | null>(TEST_PLANS ? TEST_OFFERS : null);
  const [picked, setPicked] = useState<string | undefined>();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState<Offer | "cancel" | null>(null);
  const demo = !TEST_PLANS && (!user || user.via === "demo");
  const uid = user?.uid ?? "";
  const ids = plan?.products;
  const idsKey = JSON.stringify(ids);
  useEffect(() => {
    if (!demo) void refreshPlan(uid);
  }, [uid, demo]);
  useEffect(() => {
    if (!TEST_PLANS && canBuy && !demo && ids) void loadOffers(ids).then(setOffers, () => setOffers([]));
  }, [demo, idsKey]);
  if (!plan?.on) return null;

  const now = planNow(plan);
  const pro = offers?.filter((o) => o.kind === "pro") ?? [];
  const packs = offers?.filter((o) => o.kind === "messages") ?? [];
  const chosen = pro.find((o) => o.basePlan === picked) ?? pro.at(-1);

  /** false keeps the button from showing its check mark */
  const run = async (f: () => Promise<{ ok: boolean; text: string } | null>): Promise<boolean> => {
    setNote(null);
    const r = await f().catch((e: Error) => ({ ok: false, text: e.message }));
    setNote(r);
    return Boolean(r?.ok);
  };
  const order = (o: Offer) =>
    run(async () => {
      if (TEST_PLANS) {
        setTesting(o);
        return null;
      }
      const r = await buy(uid, o);
      if (r === "cancelled") return null;
      if (r === "pending") return { ok: false, text: "Google Play is waiting for your payment. It will be added here by itself once it's paid." };
      return { ok: true, text: o.kind === "pro" ? "Thank you! You have Pro now." : `${o.title} added.` };
    });

  return (
    <Sheet title="Plan and payment" className="full" onClose={onClose}>
      <div className="stack">
        <div className="plan-now">
          <div className="big">{now === "pro" ? "Pro" : now === "trial" ? "Pro, free trial" : "Free"}</div>
          <div className="muted">
            {now === "pro" && `${plan.renews ? "Renews on" : "Ends on"} ${day(plan.until)}`}
            {now === "trial" && `Until ${day(plan.until)}. Nothing is charged after it.`}
            {now === "free" && `${voiceBillsLeft(plan, bills)} of ${plan.freeVoiceBills} voice bills left today`}
          </div>
        </div>
        {note && <div className={`note ${note.ok ? "" : "warn"}`} role="status">{note.text}</div>}

        {demo ? (
          <div className="note">Sign in with your phone number or Google to try Pro free for 3 days.</div>
        ) : !canBuy && !TEST_PLANS ? (
          <div className="note">Pro and message packs are bought in the Opeska Android app. After that they work here too.</div>
        ) : !offers ? (
          <SkeletonRow />
        ) : (
          <>
            <table className="plan-table">
              <thead><tr><th /><th>Free</th><th>Pro</th></tr></thead>
              <tbody>
                <tr><td>Voice bills</td><td>{plan.freeVoiceBills} a day</td><td>No limit</td></tr>
                <tr><td>Typing and scanning</td><td>No limit</td><td>No limit</td></tr>
                <tr><td>Khata and reports</td><td>Yes</td><td>Yes</td></tr>
                <tr><td>Online backup</td><td>Yes</td><td>Yes</td></tr>
              </tbody>
            </table>
            {now !== "pro" && chosen && (
              <>
                <div className="section-title">Choose how to pay</div>
                {pro.map((o) => (
                  <label key={o.basePlan} className="radio-row boxed">
                    <input type="radio" name="offer" checked={o === chosen} onChange={() => setPicked(o.basePlan)} />
                    <span className="grow"><b>{o.title}</b><span className="small muted block">{o.first}{o.price}</span></span>
                  </label>
                ))}
                <ProgressButton className="btn primary block" doneLabel="Done" busyLabel="Google Play" onRun={() => order(chosen)}>Get Pro, {chosen.price}</ProgressButton>
                <div className="small muted">Google Play takes the payment. It renews by itself until you cancel, any time, in Google Play.</div>
              </>
            )}
            {packs.length > 0 && (
              <>
                <div className="section-title">Bills by SMS and WhatsApp: {plan.credits} left</div>
                {packs.map((o) => (
                  <div key={o.product} className="card row">
                    <div className="grow"><b>{o.title}</b><div className="small muted">{o.price}</div></div>
                    <ProgressButton className="btn primary" doneLabel="Done" busyLabel="Google Play" onRun={() => order(o)}>Buy</ProgressButton>
                  </div>
                ))}
                <div className="small muted">One bill by SMS uses 1. By SMS and WhatsApp uses 2.</div>
              </>
            )}
            {!pro.length && !packs.length && <div className="note warn">Google Play didn't show any prices. Check the internet, and that the app came from the Play Store.</div>}
            {now === "pro" && <button className="btn block" onClick={() => (TEST_PLANS ? setTesting("cancel") : void manageSubscription())}>Change or cancel in Google Play</button>}
            {TEST_PLANS ? (
              <div className="note">
                <b>Test app.</b> These are the planned prices and no money is taken.
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="btn sm grow" onClick={() => keepPlan("test", testFree())}>Show Free</button>
                  <button className="btn sm grow" onClick={() => keepPlan("test", testTrial())}>Show trial</button>
                </div>
              </div>
            ) : (
              <ProgressButton
                className="btn block"
                doneLabel="Checked"
                onRun={() =>
                  run(async () => {
                    const n = await settlePurchases(uid);
                    await refreshPlan(uid);
                    return { ok: true, text: n ? "Found your purchase and added it." : "Nothing new to add from Google Play." };
                  })
                }
              >
                I already paid
              </ProgressButton>
            )}
          </>
        )}
      </div>
      {TEST_PLANS && testing && testing !== "cancel" && (
        <Dialog
          title="Google Play (test)"
          ok="Pay (test)"
          onClose={() => setTesting(null)}
          onOk={() => {
            keepPlan("test", testPro(testing));
            setNote({ ok: true, text: "Thank you! You have Pro now." });
          }}
        >
          <b>Opeska Pro, {testing.title}</b>
          <div>{testing.price}</div>
          <div className="small muted">In the Play Store app, Google asks for UPI or a card here. This test takes no money.</div>
        </Dialog>
      )}
      {TEST_PLANS && testing === "cancel" && (
        <Dialog title="Cancel Pro?" ok="Cancel Pro" cancel="Keep Pro" danger onClose={() => setTesting(null)} onOk={() => keepPlan("test", { ...plan, renews: false })}>
          Pro stays on until {day(plan.until)}. After that you are on Free.
        </Dialog>
      )}
    </Sheet>
  );
}
