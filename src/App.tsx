import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { EarMark } from "./components/Logo";
import MicBanner, { useMicState } from "./components/MicBanner";
import { bump, calm } from "./components/feel";
import SmsAsk from "./components/SmsAsk";
import ThemeDialog, { THEME_NAMES } from "./components/ThemeDialog";
import { IconSwap, MessageBar } from "./components/fx";
import { GlidePill, haptic, OverflowMenu, Skeleton, SkeletonRow } from "./components/motion";
import PlanSheet from "./components/PlanSheet";
import SetPricesSheet from "./components/SetPricesSheet";
import ShopTypePicker from "./components/ShopTypePicker";
import StarterPackSheet from "./components/StarterPackSheet";
import { Icon, Sheet } from "./components/ui";
import { askForMic, type MicState } from "./lib/micPermission";
import { loadModel } from "./ml/nlu";
import { AuthProvider, useAuth } from "./lib/auth";
import { closeTop, useBackButton } from "./lib/backButton";
import { setStatus } from "./lib/billing";
import "./lib/parcel"; // keeps a per-plate parcel charge in step with the bill
import { dueReminders } from "./lib/khata";
import { refreshPlan, usePlan, voiceBillsLeft } from "./lib/plan";
import { settlePurchases } from "./lib/purchases";
import { isUntouchedStarter, shopTypesOf } from "./lib/shopSetup";
import { getState, updateSettings, useStore } from "./lib/store";
import type { Bill } from "./lib/types";
import type { ShopType } from "./data/packs";
import { setHeaderOnTop, useThemeMode } from "./lib/theme";
import { isValidUpiId } from "./lib/upi";
import { autoListen, setVoiceContext, toast, useVoice, voiceContext } from "./lib/voiceController";
import BillScreen from "./screens/BillScreen";
import KhataScreen from "./screens/KhataScreen";
import LoginScreen from "./screens/LoginScreen";
import ProductsScreen from "./screens/ProductsScreen";
import ReviewScreen, { DoneSheet } from "./screens/ReviewScreen";
import SettingsSheet from "./screens/SettingsSheet";
import TodayScreen from "./screens/TodayScreen";

type Tab = "bill" | "today" | "khata" | "items";

const TABS: { id: Tab; en: string; icon: () => ReactElement }[] = [
  { id: "bill", en: "Bill", icon: Icon.bill },
  { id: "today", en: "Today", icon: Icon.today },
  { id: "khata", en: "Khata", icon: Icon.khata },
  { id: "items", en: "Items", icon: Icon.items },
];

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

/** What Back does on the main screens (set by Main). */
const backStep = { current: () => false };

function Gate() {
  const { user, loading } = useAuth();
  useEffect(() => setHeaderOnTop(loading || Boolean(user)), [loading, user]);
  // before the main screens are up (login): Back closes a sheet or leaves the app
  useBackButton(() => (!user ? closeTop() : backStep.current()));
  return (
    <>
      <div className="app">{loading ? <BootSkeleton /> : user ? <Main /> : <LoginScreen />}</div>
    </>
  );
}

/** While sign-in is being checked: the shape of the app, shimmering. */
function BootSkeleton() {
  return (
    <div className="boot" aria-busy="true">
      <span className="sr-only" role="status">Loading…</span>
      <div className="topbar">
        <span className="brand-mark pulse" aria-hidden><EarMark size={30} mono="var(--ear)" /></span>
        <div className="grow">
          <Skeleton w={96} h={16} />
          <Skeleton w={140} h={11} style={{ marginTop: 7 }} />
        </div>
        <Skeleton w={44} h={44} r={14} />
      </div>
      <div className="boot-body">
        <Skeleton h={118} r={24} />
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow lines={1} />
      </div>
      <div className="boot-orb" aria-hidden><Skeleton w={132} h={132} r={66} /></div>
    </div>
  );
}

function Main() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("bill");
  const [settingsOpen, setSettingsOpen] = useState<false | true | "parcel">(false);
  const [saved, setSaved] = useState<Bill | null>(null);
  const status = useStore((s) => s.session.status);
  const settings = useStore((s) => s.settings);
  const voice = useVoice();
  // frequency of use: the tab glide and screen wipe shorten as switching becomes routine
  const [tabCalm, setTabCalm] = useState(() => calm("tab", { fresh: 6, settled: 120 }));
  const [tabDir, setTabDir] = useState<"r" | "l">("r");
  const mainRef = useRef<HTMLElement>(null);
  // each tab comes back where it was left
  const scrolls = useRef<Partial<Record<Tab, number>>>({});
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = scrolls.current[tab] ?? 0;
  }, [tab]);

  // The microphone follows the open tab: Bill and Items listen all the time (Bill for
  // items, Items for prices and new items). While a bill is open, the
  // mic keeps listening on every tab, so switching tabs never loses an item; talk that
  // isn't billing is ignored. It starts by itself only once the phone allows the mic;
  // until then a banner asks for it.
  const [mic, setMic] = useMicState();
  const billing = status !== "idle";
  // Online backup for owners signed in with Google or phone (Firestore is loaded only then).
  useEffect(() => {
    if (!user || user.via === "demo" || !settings.cloudBackup) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    void import("./lib/cloudSync").then((m) => {
      if (!cancelled) stop = m.startCloudSync(user.uid);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [user?.uid, user?.via, settings.cloudBackup]);
  // Free, trial or Pro: asked at the start and when the app comes back after a while
  const plan = usePlan();
  const bills = useStore((s) => s.bills);
  const [planOpen, setPlanOpen] = useState(false);
  useEffect(() => {
    if (!user) return;
    let asked = 0;
    const ask = () => {
      if (document.visibilityState === "hidden" || Date.now() - asked < 3600_000) return;
      asked = Date.now();
      void refreshPlan(user.uid).then(() => (user.via === "demo" ? 0 : settlePurchases(user.uid))).catch(() => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => document.removeEventListener("visibilitychange", ask);
  }, [user?.uid, user?.via]);
  // the trained understanding model (cached by the browser; rules work until it loads)
  useEffect(() => {
    void loadModel();
  }, []);
  useEffect(() => {
    const listens = tab === "bill" || tab === "items" || billing;
    // an open add / say-it sheet keeps the mic (it hands it back when it closes)
    if (voiceContext() !== "add") setVoiceContext(tab === "items" ? "items" : listens ? "bill" : "off");
    if (listens && settings.setupDone && mic === "granted") autoListen();
  }, [tab, settings.setupDone, mic, billing]);

  // khata dues to remind about: a small count on the Khata tab (looked at again on every tab change)
  const khata = useStore((s) => s.khata);
  const customers = useStore((s) => s.customers);
  const dueCount = useMemo(() => dueReminders(khata, customers).length, [khata, customers, tab]);
  const inReview = status === "review" && tab === "bill";
  // while the mic is listening to an open bill, the rest of the app quietens a little
  const focusDock = tab === "bill" && status === "active" && voice.status === "listening" && !voice.asleep;
  useEffect(() => {
    document.body.classList.toggle("listening", focusDock);
    return () => document.body.classList.remove("listening");
  }, [focusDock]);
  const tabIndex = TABS.findIndex((t) => t.id === tab);
  const leaving = useRef(0);
  // Android's Back: sheet or menu → payment back to the bill → Bill screen → pressed twice, out of the app
  useEffect(() => {
    backStep.current = () => {
      if (!settings.setupDone) return false; // setup keeps its place
      if (closeTop()) return true;
      if (inReview) setStatus("active");
      else if (tab !== "bill") {
        setTabDir("l");
        setTab("bill");
      } else if (Date.now() - leaving.current > 2500) {
        leaving.current = Date.now();
        toast({ kind: "info", text: "Press Back again to leave Opeska" });
      } else return false;
      return true;
    };
    return () => void (backStep.current = () => false);
  });

  return (
    <>
      <header className="topbar">
        <span className="brand-mark" aria-hidden><EarMark size={26} mono="var(--ear)" /></span>
        <h1><span className="wordmark">{settings.shopName || "My shop"}</span></h1>
        {settings.practice && <span className="badge">Practice</span>}
        <ThemeButton />
        <OverflowMenu
          label="Menu and settings"
          items={[
            { id: "settings", label: "Settings", icon: <Icon.gear />, onSelect: () => setSettingsOpen(true) },
            {
              id: "practice",
              label: "Practice mode",
              icon: <Icon.practice />,
              checked: settings.practice,
              onSelect: () => updateSettings({ practice: !settings.practice }),
            },
          ]}
        />
      </header>

      <MessageBar toast={voice.toast} />

      {tab === "bill" && settings.setupDone && <MicBanner state={mic} setState={setMic} onGranted={autoListen} compact={status !== "idle"} />}
      {tab === "bill" && status === "idle" && !settings.practice && voiceBillsLeft(plan, bills) === 0 && (
        <div className="mic-banner">
          <div>
            <b>Today's {plan?.freeVoiceBills} free voice bills are used</b>
            <div className="small muted">Typing and scanning still work. Voice is back tomorrow.</div>
          </div>
          <button className="btn primary" onClick={() => setPlanOpen(true)}>See Pro</button>
        </div>
      )}

      <main
        key={tab}
        ref={mainRef}
        onScroll={(e) => e.target === e.currentTarget && (scrolls.current[tab] = e.currentTarget.scrollTop)}
        className={`tab-in from-${tabDir} ${tab === "bill" && !inReview ? "grow" : "screen"}`}
        style={{ minHeight: 0, "--calm": tabCalm } as CSSProperties}
      >
        {tab === "bill" && (inReview ? <ReviewScreen onSaved={setSaved} /> : <BillScreen onOpenSettings={(f) => setSettingsOpen(f ?? true)} />)}
        {tab === "today" && <TodayScreen />}
        {tab === "khata" && <KhataScreen />}
        {tab === "items" && <ProductsScreen />}
      </main>

      <nav className="nav no-print" aria-label="Screens">
        <div className="nav-track">
          <GlidePill index={tabIndex} count={TABS.length} calm={tabCalm} />
          {TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? "on" : ""}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => {
                if (t.id !== tab) {
                  haptic(6);
                  setTabCalm(calm("tab", { fresh: 6, settled: 120 }, bump("tab")));
                  setTabDir(TABS.findIndex((x) => x.id === t.id) > tabIndex ? "r" : "l");
                }
                setTab(t.id);
              }}
            >
              <t.icon />
              {t.id === "khata" && dueCount > 0 && <span className="nav-count" aria-label={`${dueCount} khata reminders due`}>{dueCount > 9 ? "9+" : dueCount}</span>}
              <b>{t.en}</b>
            </button>
          ))}
        </div>
      </nav>

      {settingsOpen && <SettingsSheet focus={settingsOpen === "parcel" ? "parcel" : undefined} onClose={() => setSettingsOpen(false)} />}
      {planOpen && <PlanSheet onClose={() => setPlanOpen(false)} />}
      {saved && <DoneSheet bill={saved} onClose={() => setSaved(null)} />}
      {settings.setupDone && <SmsAsk />}
      {!settings.setupDone && <Onboarding onMic={setMic} onDone={() => updateSettings({ setupDone: true })} />}
    </>
  );
}

/** Shows the look in use; asks before changing it. */
function ThemeButton() {
  const mode = useThemeMode();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className="icon-btn theme-btn" aria-label={`Theme: ${THEME_NAMES[mode]}. Change`} onClick={() => setAsking(true)}>
        <IconSwap k={mode}>{mode === "light" ? <Icon.sun /> : mode === "dark" ? <Icon.moon /> : <Icon.autoTheme />}</IconSwap>
      </button>
      {asking && <ThemeDialog onClose={() => setAsking(false)} />}
    </>
  );
}

/**
 * First run: the shop's name (printed on every bill) and UPI ID; what it sells (shop
 * types); its items, ticked from the ready list; their prices (skippable); then how
 * billing works.
 */
function Onboarding({ onDone, onMic }: { onDone: () => void; onMic: (s: MicState) => void }) {
  const settings = useStore((s) => s.settings);
  const [step, setStep] = useState<"shop" | "types" | "items" | "prices" | "hello">("shop");
  const [name, setName] = useState(settings.shopName);
  const [upi, setUpi] = useState(settings.upiId);
  const [types, setTypes] = useState<ShopType[]>(() => shopTypesOf(settings));
  const [picked, setPicked] = useState<string[]>([]);
  // a new install starts with sample items at sample prices: picking replaces them
  const [replace] = useState(() => getState().bills.length === 0 && isUntouchedStarter(getState().products));
  const okName = name.trim().length >= 2;
  const okUpi = !upi.trim() || isValidUpiId(upi);

  if (step === "shop") {
    return (
      <Sheet title="Set up your shop" onClose={() => {}}>
        <div className="stack">
          <div className="muted small">This name appears on every bill you send.</div>
          <label className="lbl" style={{ margin: 0 }}>Shop name</label>
          <input className="field" autoFocus placeholder="e.g. Sri Lakshmi Stores" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="lbl" style={{ margin: 0 }}>UPI ID for payments (optional)</label>
          <input className="field" placeholder="yourshop@okaxis" value={upi} onChange={(e) => setUpi(e.target.value.trim())} />
          {!okUpi && <div className="small err-text">That doesn't look like a UPI ID (name@bank)</div>}
          <button
            className="btn primary block"
            disabled={!okName || !okUpi}
            onClick={() => {
              updateSettings({ shopName: name.trim(), upiId: upi.trim() });
              setStep("types");
            }}
          >
            Next
          </button>
        </div>
      </Sheet>
    );
  }
  if (step === "types") {
    return (
      <Sheet title="What do you sell?" onClose={() => {}}>
        <div className="stack">
          <div className="muted small">Choose one or more. You then tick your items from a ready list instead of adding them one by one.</div>
          <ShopTypePicker value={types} onChange={setTypes} />
          <div className="row">
            <button className="btn grow" onClick={() => setStep("shop")}>Back</button>
            <button
              className="btn primary grow"
              disabled={!types.length}
              onClick={() => {
                updateSettings({ shopTypes: types });
                setStep("items");
              }}
            >
              Next: pick items
            </button>
          </div>
        </div>
      </Sheet>
    );
  }
  if (step === "items") {
    return (
      <StarterPackSheet
        types={types}
        replaceStarter={replace}
        skipLabel="Skip"
        onClose={() => setStep("hello")}
        onDone={(added) => {
          setPicked(added.map((p) => p.id));
          setStep(added.length ? "prices" : "hello");
        }}
      />
    );
  }
  if (step === "prices") {
    return <SetPricesSheet ids={picked} title="Your prices" onClose={() => setStep("hello")} />;
  }
  return (
    <Sheet title={`Welcome, ${settings.shopName}`} onClose={onDone}>
      <div className="stack">
        <div className="card step-card">
          <span className="step-n" aria-hidden>1</span>
          <b><span className="sr-only">1. </span>Just say the items</b>
          <div className="small muted">Opeska keeps listening. Say “eradu kg sakkare, ondu packet haalu” and the bill opens by itself. To take something off, say “sakkare tegi”. You can also scan packs.</div>
        </div>
        <div className="card step-card">
          <span className="step-n" aria-hidden>2</span>
          <b><span className="sr-only">2. </span>Finish the bill</b>
          <div className="small muted">Say “total” to hear the amount and “bill mugisi” to finish. Then “cash”, “UPI” or “saavira cash, baaki Ramesh khatege”. What isn't paid goes to khata.</div>
        </div>
        <div className="card step-card">
          <span className="step-n" aria-hidden>3</span>
          <b><span className="sr-only">3. </span>Pause the mic</b>
          <div className="small muted">Tap the round button to stop listening. Tap it again to start.</div>
        </div>
        <div className="note">Use <b>earbuds or a Bluetooth headset mic</b> so the app hears you, not the customers.</div>
        <div className="small muted">Your phone will ask to use the microphone. Tap <b>Allow</b>.</div>
        <button
          className="btn primary block"
          onClick={async () => {
            onMic(await askForMic()); // the phone's "Allow microphone?" pop-up (needs this tap)
            onDone();
          }}
        >
          Turn on the microphone
        </button>
      </div>
    </Sheet>
  );
}
