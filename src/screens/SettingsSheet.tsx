import { useEffect, useState, type ReactNode } from "react";
import { CheckDraw, IconSwap } from "../components/fx";
import { HoldButton, ProgressButton, Segmented, Skeleton } from "../components/motion";
import DeleteAccountSheet from "../components/DeleteAccountSheet";
import PlanSheet, { planLine } from "../components/PlanSheet";
import PrivacySheet from "../components/PrivacySheet";
import ReportForm from "../components/ReportForm";
import SetPricesSheet from "../components/SetPricesSheet";
import ShopTypePicker from "../components/ShopTypePicker";
import StarterPackSheet from "../components/StarterPackSheet";
import { allowPhoneSms } from "../components/SmsAsk";
import ThemeDialog, { THEME_NAMES } from "../components/ThemeDialog";
import { Dialog, Icon, NavRow, Sheet, Toggle } from "../components/ui";
import { firebaseReady, useAuth } from "../lib/auth";
import { APP_VERSION } from "../lib/crashLog";
import { saveFile } from "../lib/saveFile";
import { isFoodShop, shopTypesOf } from "../lib/shopSetup";
import { resetAll, updateSettings, useStore } from "../lib/store";
import { usePlan, voiceBillsLeft } from "../lib/plan";
import { serverReady } from "../lib/server";
import type { ParcelSetting } from "../lib/types";
import { useSyncStatus } from "../lib/syncStatus";
import { nativeSpeechInfo } from "../lib/nativeSpeech";
import { canPhoneSms } from "../lib/phoneSms";
import { SHOP_TYPES } from "../data/packs";
import { useThemeMode } from "../lib/theme";
import { isValidUpiId } from "../lib/upi";
import { noSpeechMessage, speechEngine, speechSupported } from "../lib/voice";
import { engine, stopListening, toast, toggleListening, useVoice } from "../lib/voiceController";
import { audioClipCount, clearLearning, exportAudioClips, exportTrainingData, learningStats, type LearningStats } from "../ml/learning";
import { getModel } from "../ml/nlu";

type SwitchKey = "wakeWord" | "beep" | "speakTotal" | "suggest" | "practice" | "saveAudio" | "sendSms" | "sendWhatsapp";

/** A setting that is on or off; a message says what it is now. */
function Switch({ k, title, sub }: { k: SwitchKey; title: string; sub?: ReactNode }) {
  const on = useStore((s) => s.settings[k]);
  return (
    <Toggle
      on={on}
      onChange={(v) => {
        updateSettings({ [k]: v });
        toast({ kind: "info", text: `${title}: ${v ? "on" : "off"}` });
      }}
      title={title}
      sub={sub}
    />
  );
}

/** Learning loop: how much Opeska has learned from this shop, and exporting it for retraining. */
function Learning() {
  const products = useStore((st) => st.products);
  const [stats, setStats] = useState<LearningStats | null>(null);
  const [clips, setClips] = useState(0);
  const model = getModel()?.manifest;
  useEffect(() => {
    void learningStats(products).then(setStats);
    void audioClipCount().then(setClips).catch(() => {});
  }, [products]);
  const day = new Date().toISOString().slice(0, 10);
  return (
    <>
      <div className="section-title">Learning</div>
      <div className="card stack">
        <div className="small">
          Understanding model: <b>{model ? `v${model.version}` : "not loaded (rules only)"}</b>
          {model && <span className="muted">, trained {model.created}</span>}
        </div>
        {stats ? (
          <div className="learn-stats">
            <div><b>{stats.sentences}</b><span>sentences kept</span></div>
            <div><b>{stats.confirmed}</b><span>confirmed by bills</span></div>
            <div><b>{stats.corrected}</b><span>corrected by you</span></div>
            <div><b>{stats.usable}</b><span>ready for training</span></div>
          </div>
        ) : (
          <div className="learn-stats" aria-busy="true">
            <span className="sr-only" role="status">Loading learning stats…</span>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} aria-hidden>
                <Skeleton w={38} h={20} />
                <Skeleton w="80%" h={10} style={{ marginTop: 6 }} />
              </div>
            ))}
          </div>
        )}
        <div className="small muted">
          Every bill you save or line you fix teaches Opeska. Export the file and put it in <code>ml/data/real/</code> to retrain the model.
        </div>
        <div className="row">
          <ProgressButton
            className="btn sm grow"
            disabled={!stats?.usable}
            busyLabel="Exporting"
            doneLabel="Exported"
            onRun={async () => saveFile(`opeska-training-${day}.jsonl`, await exportTrainingData(products))}
          >
            Export training data
          </ProgressButton>
          <HoldButton
            className="sm danger grow"
            label="Hold to clear everything Opeska learned on this phone (sentences and voice clips); bills stay"
            onConfirm={async () => {
              setStats(null);
              await clearLearning();
              setStats(await learningStats(products));
              setClips(0);
            }}
          >
            Hold to clear
          </HoldButton>
        </div>
      </div>
      <Switch
        k="saveAudio"
        title="Save voice clips"
        sub={
          "Off by default. Keeps your voice on this phone only, to train speech recognition on the way you talk: item names you say when adding or editing an item" +
          (speechEngine() === "server" ? ", and items you say while billing." : ". This phone's own speech service can't share the mic, so billing itself isn't recorded.") +
          " No customer names or phone numbers."
        }
      />
      {clips > 0 && (
        <ProgressButton
          className="btn sm"
          busyLabel="Exporting"
          doneLabel="Exported"
          onRun={async () => saveFile(`opeska-voice-${day}.jsonl`, await exportAudioClips())}
        >
          Export {clips} voice clip{clips === 1 ? "" : "s"}
        </ProgressButton>
      )}
    </>
  );
}

/** Shows what the microphone is doing right now: on/off, words heard, errors. */
function MicCheck() {
  const voice = useVoice();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const [about, setAbout] = useState<string>();
  useEffect(() => void nativeSpeechInfo().then((i) => setAbout(i.about)), [voice.status]);
  const events = engine.recentEvents().slice(0, 8);
  const ago = (at: number) => {
    const s = Math.round((Date.now() - at) / 1000);
    return s < 60 ? `${s}s` : `${Math.round(s / 60)}m`;
  };
  return (
    <div className="card mic-check">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <b>Mic check</b>
        <button className="btn sm" onClick={toggleListening}>{engine.listening ? "Turn mic off" : "Turn mic on"}</button>
      </div>
      <div className="small">
        Mic: <b>{voice.status === "error" ? "problem" : engine.listening ? (voice.asleep ? "sleeping" : "on") : "off"}</b>
        {voice.error && <span style={{ color: "var(--bad)" }}>, {voice.error}</span>}
      </div>
      <div className="small">Hearing now: <b>{voice.interim || "nothing yet"}</b></div>
      {events.length > 0 && (
        <div className="mic-log">
          {events.map((e, i) => (
            <div key={i}><span className="muted">{ago(e.at)} ago</span> {e.text}</div>
          ))}
        </div>
      )}
      <div className="small muted">Speak and watch: “speech started” then “heard: …” should appear.</div>
      {about && <div className="small muted">{about}</div>}
    </div>
  );
}

/** Online backup: switch and how it is going. */
function CloudBackup({ demo, on }: { demo: boolean; on: boolean }) {
  const sync = useSyncStatus();
  const [asking, setAsking] = useState(false);
  const turnOn = () => {
    updateSettings({ cloudBackup: true });
    toast({ kind: "ok", text: "Cloud backup is on" });
  };
  const when = sync.lastSynced ? new Date(sync.lastSynced).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  const line = demo
    ? "Sign in with Google or your phone number to back up online. The demo keeps everything on this phone only."
    : !firebaseReady
      ? "Not set up yet: the app needs its Firebase keys."
      : !on
        ? "Off: bills are kept on this phone only. If the phone is lost or the app is removed, they are gone."
        : sync.state === "error"
          ? `${sync.error}`
          : sync.state === "pending"
            ? `${sync.waiting} change${sync.waiting === 1 ? "" : "s"} waiting for internet; they go up by themselves.`
            : sync.state === "synced"
              ? `Backed up${when ? `, ${when}` : ""}. Sign in on a new phone to get everything back.`
              : "Connecting…";
  const live = !demo && firebaseReady && on;
  // the sync icon morphs between states; "synced" draws its check mark
  const icon = !live ? null : (
    <IconSwap k={sync.state}>
      {sync.state === "synced" ? <CheckDraw size={18} /> : sync.state === "error" ? <Icon.warn /> : sync.state === "pending" ? <Icon.cloudUp /> : <Icon.cloud />}
    </IconSwap>
  );
  const withIcon = (
    <span className="sync-line">
      {icon}
      <span>{line}</span>
    </span>
  );
  return (
    <>
      <Toggle
        on={on && !demo && firebaseReady}
        onChange={(v) => (v ? turnOn() : setAsking(true))}
        title="Cloud backup"
        sub={
          !demo && firebaseReady && on && sync.state !== "error" && sync.state !== "pending" && sync.state !== "synced" ? (
            <span className="sync-wait" aria-busy="true">
              {withIcon}
              <Skeleton w="70%" h={9} style={{ display: "block", marginTop: 7 }} />
            </span>
          ) : (
            withIcon
          )
        }
      />
      {asking && (
        <Dialog
          title="Turn off cloud backup?"
          ok="Turn off"
          danger
          onClose={() => setAsking(false)}
          onOk={() => {
            updateSettings({ cloudBackup: false });
            toast({ kind: "info", text: "Cloud backup is off" });
          }}
        >
          New bills will be on this phone only. If the phone is lost, they are gone.
        </Dialog>
      )}
    </>
  );
}

/** Hotels: what a parcel (take-away) costs extra. Default: nothing. */
export function ParcelCharge() {
  const parcel = useStore((st) => st.settings.parcel) ?? { mode: "off", charge: 0 };
  const [amount, setAmount] = useState(parcel.charge ? String(parcel.charge) : "");
  const set = (patch: Partial<ParcelSetting>) => updateSettings({ parcel: { ...parcel, ...patch } });
  return (
    <div className="card stack parcel-set" id="parcel-setting">
      <div>
        <b>Parcel charge</b>
        <div className="small muted">Extra for take-away. Say “parcel” / “katti kodi” while billing, or tap Parcel on the bill.</div>
      </div>
      <Segmented<ParcelSetting["mode"]>
        label="Parcel charge"
        value={parcel.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "off", label: "No charge" },
          { value: "bill", label: "Per bill" },
          { value: "plate", label: "Per plate" },
        ]}
      />
      {parcel.mode !== "off" && (
        <label className="pr-input">
          <span aria-hidden>₹</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            aria-label={parcel.mode === "plate" ? "Parcel charge per plate or cup, in rupees" : "Parcel charge per bill, in rupees"}
            placeholder={parcel.mode === "plate" ? "per plate / cup" : "per bill"}
            value={amount}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d.]/g, "");
              setAmount(v);
              set({ charge: Math.max(0, Math.round((parseFloat(v) || 0) * 100) / 100) });
            }}
          />
        </label>
      )}
      {parcel.mode !== "off" && !(parcel.charge > 0) && <div className="small err-text">Type the amount, or choose No charge.</div>}
    </div>
  );
}

/** Shop name and UPI ID: typed, then saved with the button. */
function ShopDetails({ onClose }: { onClose: () => void }) {
  const s = useStore((st) => st.settings);
  const [name, setName] = useState(s.shopName);
  const [upi, setUpi] = useState(s.upiId);
  const okUpi = !upi || isValidUpiId(upi);
  const changed = name.trim() !== s.shopName || upi !== s.upiId;
  return (
    <Sheet title="Shop details" className="full" onClose={onClose}>
      <div className="stack">
        <label className="lbl" htmlFor="shop-name">Shop name, as printed on bills</label>
        <input id="shop-name" className="field" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="lbl" htmlFor="shop-upi">UPI ID, for the payment QR</label>
        <input id="shop-upi" className="field" value={upi} placeholder="yourshop@okaxis" autoCapitalize="off" onChange={(e) => setUpi(e.target.value.trim())} />
        {!okUpi && <div className="small err-text">That doesn't look like a UPI ID (name@bank).</div>}
        <button
          className="btn primary block"
          disabled={!changed || name.trim().length < 2 || !okUpi}
          onClick={() => {
            updateSettings({ shopName: name.trim(), upiId: upi });
            toast({ kind: "ok", text: "Shop details saved" });
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  );
}

function WhatYouSell({ onClose }: { onClose: () => void }) {
  const s = useStore((st) => st.settings);
  const [types, setTypes] = useState(() => shopTypesOf(s));
  const [fromList, setFromList] = useState(false);
  const [pricing, setPricing] = useState<string[] | null>(null);
  const changed = [...types].sort().join() !== [...shopTypesOf(s)].sort().join();
  return (
    <Sheet title="What you sell" className="full" onClose={onClose}>
      <div className="stack">
        <ShopTypePicker value={types} onChange={setTypes} />
        <button
          className="btn primary block"
          disabled={!changed || !types.length}
          onClick={() => {
            updateSettings({ shopTypes: types });
            toast({ kind: "ok", text: "Saved what you sell" });
          }}
        >
          Save
        </button>
        <button type="button" className="btn block" disabled={changed} onClick={() => setFromList(true)}>Add items from the list</button>
        {isFoodShop(shopTypesOf(s)) && <ParcelCharge />}
      </div>
      {fromList && (
        <StarterPackSheet
          types={types}
          onClose={() => setFromList(false)}
          onDone={(added) => {
            setFromList(false);
            if (added.length) setPricing(added.map((p) => p.id));
          }}
        />
      )}
      {pricing && <SetPricesSheet ids={pricing} onClose={() => setPricing(null)} />}
    </Sheet>
  );
}

function OwnerPin({ onClose }: { onClose: () => void }) {
  const now = useStore((st) => st.settings.ownerPin);
  const [pin, setPin] = useState("");
  const save = (ownerPin: string, text: string) => {
    updateSettings({ ownerPin });
    toast({ kind: "ok", text });
    onClose();
  };
  return (
    <Sheet title="Owner PIN" className="full" onClose={onClose}>
      <div className="stack">
        <div className="muted">Asked before the day's money, khata, prices and items are shown.</div>
        <label className="lbl" htmlFor="owner-pin">{now ? "New PIN" : "PIN"}, 4 to 6 numbers</label>
        <input id="owner-pin" className="field" type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        <button className="btn primary block" disabled={pin.length < 4} onClick={() => save(pin, now ? "PIN changed" : "PIN is on")}>Save</button>
        {now && <button className="btn block" onClick={() => save("", "PIN removed")}>Remove PIN</button>}
      </div>
    </Sheet>
  );
}

function VoiceSettings({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Voice and sounds" className="full" onClose={onClose}>
      <div className="stack rows">
        {!speechSupported && <div className="note warn">{noSpeechMessage}</div>}
        <Switch k="wakeWord" title="Listen all the time" sub="Off: tap the microphone each time you want to speak." />
        <Switch k="beep" title="Sounds" sub="A tone when an item is added, taken off or needs a look." />
        <Switch k="speakTotal" title="Say the total aloud" />
        <Switch k="suggest" title="Suggest the next item" sub="Shows what your customers often buy together." />
        <Switch k="practice" title="Practice mode" sub="Try billing without saving bills." />
      </div>
      <p className="muted small">For the best hearing, use earbuds or a Bluetooth headset microphone.</p>
    </Sheet>
  );
}

function Sending({ onClose }: { onClose: () => void }) {
  const phoneSms = useStore((st) => st.settings.phoneSms);
  const [can, setCan] = useState(false);
  useEffect(() => void canPhoneSms().then(setCan), []);
  return (
    <Sheet title="Sending bills" className="full" onClose={onClose}>
      <div className="stack rows">
        {can && (
          <Toggle
            on={Boolean(phoneSms)}
            onChange={(v) => {
              if (v) return void allowPhoneSms();
              updateSettings({ phoneSms: false });
              toast({ kind: "info", text: "SMS by itself: off" });
            }}
            title="SMS by itself, from this phone"
            sub="When a bill is saved, it goes to the customer's number. The SMS app doesn't open. Your SIM's SMS charges apply."
          />
        )}
        {serverReady && <Switch k="sendSms" title="SMS from Opeska's number" sub="The shop name, total and amount paid." />}
        {serverReady && <Switch k="sendWhatsapp" title="WhatsApp from Opeska's number" sub="The same, with the list of items." />}
      </div>
      {!serverReady && (
        <p className="muted small">
          {phoneSms ? "WhatsApp opens" : "SMS and WhatsApp open"} with the bill ready and you press send. Sending without a tap starts when Opeska's own message service is set up.
        </p>
      )}
    </Sheet>
  );
}

function Advanced({ onClose }: { onClose: () => void }) {
  const lang = useStore((st) => st.settings.lang);
  return (
    <Sheet title="Microphone and learning" className="full" onClose={onClose}>
      <div className="stack">
        <label className="lbl" htmlFor="speech-lang">Language you speak</label>
        <select
          id="speech-lang"
          className="field"
          value={lang}
          onChange={(e) => {
            stopListening();
            updateSettings({ lang: e.target.value });
            engine.setLang(e.target.value);
            toast({ kind: "ok", text: `Listening for ${e.target.value === "kn-IN" ? "Kannada" : "English (India)"}` });
          }}
        >
          <option value="kn-IN">Kannada</option>
          <option value="en-IN">English (India), for mixed speech</option>
        </select>
        <MicCheck />
        <Learning />
      </div>
    </Sheet>
  );
}

function Account({ onClose, onErased }: { onClose: () => void; onErased: () => void }) {
  const cloudBackup = useStore((st) => st.settings.cloudBackup);
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState<"out" | "delete" | null>(null);
  return (
    <Sheet title="Account and backup" className="full" onClose={onClose}>
      <div className="stack">
        <div><b>{user?.name}</b><div className="small muted">Signed in {user?.via === "demo" ? "to the demo" : `with ${user?.via === "google" ? "Google" : "your phone number"}`}</div></div>
        <CloudBackup demo={user?.via === "demo"} on={cloudBackup} />
        <button className="btn block" onClick={() => setOpen("out")}>Sign out</button>
        <div className="section-title">Erase</div>
        <div className="small muted">This removes all bills, khata, customers and items from this phone. It can't be undone.</div>
        <HoldButton
          className="danger block"
          label="Hold to erase all bills, khata, customers and items on this phone. This cannot be undone"
          onConfirm={() => {
            stopListening();
            resetAll();
            onErased();
          }}
        >
          Hold to erase this phone's data
        </HoldButton>
        {user && user.via !== "demo" && (
          <button type="button" className="link-btn" onClick={() => setOpen("delete")}>Delete my account and online backup</button>
        )}
      </div>
      {open === "out" && (
        <Dialog title="Sign out?" ok="Sign out" onClose={() => setOpen(null)} onOk={() => { stopListening(); signOut(); }}>
          Your bills stay on this phone. Sign in again to go on.
        </Dialog>
      )}
      {open === "delete" && <DeleteAccountSheet onClose={() => setOpen(null)} />}
    </Sheet>
  );
}

type Page = "shop" | "sell" | "theme" | "voice" | "sending" | "pin" | "plan" | "account" | "advanced" | "report" | "terms" | "privacy";

/** Settings: a list; every row opens its own page, and Back returns here. */
export default function SettingsSheet({ onClose, focus }: { onClose: () => void; focus?: "parcel" }) {
  const s = useStore((st) => st.settings);
  const { user } = useAuth();
  const plan = usePlan();
  const bills = useStore((st) => st.bills);
  const theme = useThemeMode();
  const [open, setOpen] = useState<Page | null>(focus === "parcel" ? "sell" : null);
  const back = () => setOpen(null);
  const sells = shopTypesOf(s).map((t) => SHOP_TYPES.find((x) => x.id === t)?.en).join(", ");
  return (
    <Sheet title="Settings" className="full" onClose={onClose}>
      <div className="nav-group">
        <NavRow icon={<Icon.shop />} title="Shop details" value={s.shopName || "Add your shop's name"} onClick={() => setOpen("shop")} />
        <NavRow icon={<Icon.items />} title="What you sell" value={sells} onClick={() => setOpen("sell")} />
        <NavRow icon={<Icon.lock />} title="Owner PIN" value={s.ownerPin ? "On" : "Off"} onClick={() => setOpen("pin")} />
      </div>
      <div className="nav-group">
        <NavRow icon={<Icon.speaker />} title="Voice and sounds" value={s.wakeWord ? "Listens all the time" : "Tap to speak"} onClick={() => setOpen("voice")} />
        <NavRow icon={<Icon.send />} title="Sending bills" value={s.phoneSms ? "SMS by itself" : serverReady ? "From Opeska's number" : "You press send"} onClick={() => setOpen("sending")} />
        <NavRow icon={<Icon.sun />} title="Theme" value={THEME_NAMES[theme]} onClick={() => setOpen("theme")} />
      </div>
      <div className="nav-group">
        {plan?.on && <NavRow icon={<Icon.wallet />} title="Plan and payment" value={planLine(plan, voiceBillsLeft(plan, bills))} onClick={() => setOpen("plan")} />}
        <NavRow icon={<Icon.cloud />} title="Account and backup" value={user?.name} onClick={() => setOpen("account")} />
      </div>
      <div className="nav-group">
        <NavRow icon={<Icon.help />} title="Report a problem" onClick={() => setOpen("report")} />
        <NavRow icon={<Icon.tune />} title="Microphone and learning" onClick={() => setOpen("advanced")} />
        <NavRow icon={<Icon.bill />} title="Terms of Use" onClick={() => setOpen("terms")} />
        <NavRow icon={<Icon.lock />} title="Privacy Policy" onClick={() => setOpen("privacy")} />
      </div>
      <div className="small muted center">Opeska {APP_VERSION}</div>

      {open === "shop" && <ShopDetails onClose={back} />}
      {open === "sell" && <WhatYouSell onClose={back} />}
      {open === "pin" && <OwnerPin onClose={back} />}
      {open === "voice" && <VoiceSettings onClose={back} />}
      {open === "sending" && <Sending onClose={back} />}
      {open === "theme" && <ThemeDialog onClose={back} />}
      {open === "plan" && <PlanSheet onClose={back} />}
      {open === "account" && <Account onClose={back} onErased={onClose} />}
      {open === "advanced" && <Advanced onClose={back} />}
      {(open === "terms" || open === "privacy") && <PrivacySheet page={open} onClose={back} />}
      {open === "report" && (
        <Sheet title="Report a problem" className="full" onClose={back}>
          <ReportForm />
        </Sheet>
      )}
    </Sheet>
  );
}
