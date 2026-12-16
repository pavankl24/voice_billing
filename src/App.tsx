import { useEffect, useState, type ReactElement } from "react";
import MicBanner, { useMicState } from "./components/MicBanner";
import { Icon, Sheet } from "./components/ui";
import { askForMic } from "./lib/micPermission";
import { loadModel } from "./ml/nlu";
import { AuthProvider, useAuth } from "./lib/auth";
import { updateSettings, useStore } from "./lib/store";
import type { Bill } from "./lib/types";
import { isValidUpiId } from "./lib/upi";
import { autoListen, setVoiceContext, stopListening, useVoice } from "./lib/voiceController";
import BillScreen from "./screens/BillScreen";
import KhataScreen from "./screens/KhataScreen";
import LoginScreen from "./screens/LoginScreen";
import ProductsScreen from "./screens/ProductsScreen";
import ReviewScreen, { DoneSheet } from "./screens/ReviewScreen";
import SettingsSheet from "./screens/SettingsSheet";
import TodayScreen from "./screens/TodayScreen";

type Tab = "bill" | "today" | "khata" | "items";

const TABS: { id: Tab; en: string; kn: string; icon: () => ReactElement }[] = [
  { id: "bill", en: "Bill", kn: "ಬಿಲ್", icon: Icon.bill },
  { id: "today", en: "Today", kn: "ಇಂದು", icon: Icon.today },
  { id: "khata", en: "Khata", kn: "ಖಾತೆ", icon: Icon.khata },
  { id: "items", en: "Items", kn: "ಸಾಮಾನು", icon: Icon.items },
];

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

function Gate() {
  const { user, loading } = useAuth();
  if (loading) return <div className="login muted">Loading…</div>;
  return <div className="app">{user ? <Main /> : <LoginScreen />}</div>;
}

function Main() {
  const [tab, setTab] = useState<Tab>("bill");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saved, setSaved] = useState<Bill | null>(null);
  const status = useStore((s) => s.session.status);
  const settings = useStore((s) => s.settings);
  const voice = useVoice();
  const [toast, setToast] = useState(voice.toast);

  useEffect(() => {
    if (!voice.toast) return;
    setToast(voice.toast);
    const t = setTimeout(() => setToast(undefined), 2200);
    return () => clearTimeout(t);
  }, [voice.toast]);

  // The microphone follows the open tab: Bill listens all the time for "Hey Lekka",
  // Items listens when its mic is tapped, other tabs switch it off. It starts by
  // itself only once the phone allows the mic; until then a banner asks for it.
  const [mic, setMic] = useMicState();
  // the trained understanding model (cached by the browser; rules work until it loads)
  useEffect(() => {
    void loadModel();
  }, []);
  useEffect(() => {
    if (tab === "bill") {
      setVoiceContext("bill");
      if (settings.setupDone && mic === "granted") autoListen();
    } else setVoiceContext(tab === "items" ? "items" : "off");
    if (tab === "items") stopListening();
  }, [tab, settings.setupDone, mic]);

  const inReview = status === "review" && tab === "bill";

  return (
    <>
      <header className="topbar">
        <h1>
          {settings.shopName || "My Shop"}
          <small>ಲೆಕ್ಕ · Lekka voice billing</small>
        </h1>
        {settings.practice && <span className="badge">PRACTICE</span>}
        {tab === "bill" && (
          <span className={`live ${status === "idle" || voice.asleep ? "idle" : ""}`}>
            {voice.asleep ? "💤 Sleeping" : status === "idle" ? "No bill" : status === "review" ? "Payment" : "Billing ON"}
          </span>
        )}
        <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Settings"><Icon.gear /></button>
      </header>

      {toast && <div key={toast.id} className={`toast ${toast.kind}`}>{toast.text}</div>}

      {tab === "bill" && settings.setupDone && <MicBanner state={mic} setState={setMic} onGranted={autoListen} />}

      <main className={tab === "bill" && !inReview ? "grow" : "screen"} style={{ minHeight: 0 }}>
        {tab === "bill" && (inReview ? <ReviewScreen onSaved={setSaved} /> : <BillScreen />)}
        {tab === "today" && <TodayScreen />}
        {tab === "khata" && <KhataScreen />}
        {tab === "items" && <ProductsScreen />}
      </main>

      <nav className="nav no-print">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            <t.icon />
            <b>{t.en}</b>
          </button>
        ))}
      </nav>

      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
      {saved && <DoneSheet bill={saved} onClose={() => setSaved(null)} />}
      {!settings.setupDone && <Onboarding onDone={() => updateSettings({ setupDone: true })} />}
    </>
  );
}

/** First run: ask the shop's name (printed on every bill) and UPI ID, then show how it works. */
function Onboarding({ onDone }: { onDone: () => void }) {
  const settings = useStore((s) => s.settings);
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(settings.shopName);
  const [upi, setUpi] = useState(settings.upiId);
  const okName = name.trim().length >= 2;
  const okUpi = !upi.trim() || isValidUpiId(upi);

  if (step === 1) {
    return (
      <Sheet title="Set up your shop" onClose={() => {}}>
        <div className="stack">
          <div className="muted small">This name appears on every bill you send.</div>
          <label className="lbl" style={{ margin: 0 }}>Shop name · ಅಂಗಡಿ ಹೆಸರು</label>
          <input className="field" autoFocus placeholder="e.g. Sri Lakshmi Stores" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="lbl" style={{ margin: 0 }}>UPI ID for payments (optional)</label>
          <input className="field" placeholder="yourshop@okaxis" value={upi} onChange={(e) => setUpi(e.target.value.trim())} />
          {!okUpi && <div className="small" style={{ color: "#fca5a5" }}>That doesn't look like a UPI ID (name@bank)</div>}
          <button
            className="btn primary block"
            disabled={!okName || !okUpi}
            onClick={() => {
              updateSettings({ shopName: name.trim(), upiId: upi.trim() });
              setStep(2);
            }}
          >
            Next
          </button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={`Welcome, ${settings.shopName}`} onClose={onDone}>
      <div className="stack">
        <div className="card">
          <b>1. Say “Hey Lekka”</b>
          <div className="small muted">The app is always listening for it — no tapping. Then say the items: “eradu kg sakkare, ondu packet haalu”. Or scan packs with the camera.</div>
        </div>
        <div className="card">
          <b>2. Finish the bill</b>
          <div className="small muted">Say “bill mugisi” or “total”, then “cash”, “UPI”, or “saavira cash, baaki Ramesh khatege” — the unpaid rest goes to khata.</div>
        </div>
        <div className="card">
          <b>3. Stop the mic</b>
          <div className="small muted">Say “Lekka stop” (or tap the orb). Tap the orb again to listen.</div>
        </div>
        <div className="note">🎧 Use <b>earbuds or a Bluetooth headset mic</b> so the app hears you, not the customers.</div>
        <div className="small muted">Next, your phone asks to use the microphone — tap <b>Allow</b>.</div>
        <button
          className="btn primary block"
          onClick={async () => {
            await askForMic(); // the phone's "Allow microphone?" pop-up (needs this tap)
            onDone();
          }}
        >
          🎤 Turn on mic &amp; start billing
        </button>
      </div>
    </Sheet>
  );
}
