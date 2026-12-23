import { useEffect, useState } from "react";
import { pulse } from "../components/feel";
import { CheckDraw, IconSwap, More } from "../components/fx";
import { HoldButton, ProgressButton, Segmented, Skeleton } from "../components/motion";
import SetPricesSheet from "../components/SetPricesSheet";
import ShopTypePicker from "../components/ShopTypePicker";
import StarterPackSheet from "../components/StarterPackSheet";
import { Icon, Sheet, Toggle } from "../components/ui";
import { firebaseReady, useAuth } from "../lib/auth";
import { isFoodShop, shopTypesOf } from "../lib/shopSetup";
import { resetAll, updateSettings, useStore } from "../lib/store";
import { messagesReady } from "../lib/sendBill";
import type { ParcelSetting } from "../lib/types";
import { useSyncStatus } from "../lib/syncStatus";
import { setThemeMode, useThemeMode, type ThemeMode } from "../lib/theme";
import { isValidUpiId } from "../lib/upi";
import { noSpeechMessage, speechSupported } from "../lib/voice";
import { engine, stopListening, toggleListening, useVoice } from "../lib/voiceController";
import { clearLearning, exportAudioClips, exportTrainingData, learningStats, type LearningStats } from "../ml/learning";
import { getModel } from "../ml/nlu";

function download(name: string, text: string, type = "application/x-ndjson") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Learning loop: how much Opeska has learned from this shop, and exporting it for retraining. */
function Learning() {
  const products = useStore((st) => st.products);
  const saveAudio = useStore((st) => st.settings.saveAudio);
  const [stats, setStats] = useState<LearningStats | null>(null);
  const model = getModel()?.manifest;
  useEffect(() => {
    void learningStats(products).then(setStats);
  }, [products]);
  const day = new Date().toISOString().slice(0, 10);
  return (
    <>
      <div className="section-title">Learning · ಕಲಿಕೆ</div>
      <div className="card stack">
        <div className="small">
          Understanding model: <b>{model ? `v${model.version}` : "not loaded (rules only)"}</b>
          {model && <span className="muted"> · trained {model.created}</span>}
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
            onRun={async () => download(`opeska-training-${day}.jsonl`, await exportTrainingData(products))}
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
            }}
          >
            Hold to clear
          </HoldButton>
        </div>
      </div>
      <Toggle
        on={saveAudio}
        onChange={(v) => updateSettings({ saveAudio: v })}
        title="Save voice clips (improves speech recognition)"
        sub="Off by default. Keeps short clips of billing sentences on this phone only, to retrain speech recognition for your shop. No customer names or phone numbers."
      />
      {saveAudio && (
        <ProgressButton
          className="btn sm"
          busyLabel="Exporting"
          doneLabel="Exported"
          onRun={async () => download(`opeska-voice-${day}.jsonl`, await exportAudioClips())}
        >
          Export voice clips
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
        {voice.error && <span style={{ color: "var(--bad)" }}> · {voice.error}</span>}
      </div>
      <div className="small">Hearing now: <b>{voice.interim || "—"}</b></div>
      {events.length > 0 && (
        <div className="mic-log">
          {events.map((e, i) => (
            <div key={i}><span className="muted">{ago(e.at)} ago</span> {e.text}</div>
          ))}
        </div>
      )}
      <div className="small muted">Speak and watch: “speech started” then “heard: …” should appear. If nothing changes, reload the page.</div>
    </div>
  );
}

/** Online backup: switch and how it is going. */
function CloudBackup({ demo, on }: { demo: boolean; on: boolean }) {
  const sync = useSyncStatus();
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
              ? `Backed up${when ? ` · ${when}` : ""}. Sign in on a new phone to get everything back.`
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
        onChange={(v) => updateSettings({ cloudBackup: v })}
        title="Cloud backup · ಆನ್‌ಲೈನ್ ಬ್ಯಾಕಪ್"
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
        <b>Parcel charge · ಪಾರ್ಸೆಲ್ ಶುಲ್ಕ</b>
        <div className="small muted">Extra for take-away. Say “parcel” / “ಕಟ್ಟಿ ಕೊಡಿ” while billing, or tap Parcel on the bill.</div>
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

function Appearance() {
  const mode = useThemeMode();
  return (
    <Segmented<ThemeMode>
      label="Appearance"
      value={mode}
      onChange={(m) => setThemeMode(m, document.activeElement)}
      options={[
        { value: "auto", label: "Follow phone" },
        { value: "light", label: "Light" },
        { value: "dark", label: "Night" },
      ]}
    />
  );
}

export default function SettingsSheet({ onClose, focus }: { onClose: () => void; focus?: "parcel" }) {
  const s = useStore((st) => st.settings);
  const { user, signOut } = useAuth();
  const [pin, setPin] = useState(s.ownerPin);
  const [fromList, setFromList] = useState(false);
  const [pricing, setPricing] = useState<string[] | null>(null);
  const types = shopTypesOf(s);
  // opened from the bill's Parcel button: bring the parcel row into view
  useEffect(() => {
    if (focus !== "parcel") return;
    const t = setTimeout(() => {
      const el = document.getElementById("parcel-setting");
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      pulse(el, 0.8, "accent");
    }, 480);
    return () => clearTimeout(t);
  }, [focus]);

  return (
    <Sheet title="Settings · ಸೆಟ್ಟಿಂಗ್ಸ್" onClose={onClose}>
      <div className="stack">
        <div className="note">
          🎧 <b>Best results:</b> speak into <b>earbuds or a Bluetooth headset mic</b>. Customers talking in the shop are then much quieter
          than your voice, so the app hears only you.
        </div>
        {!speechSupported && (
          <div className="note warn">{noSpeechMessage}</div>
        )}

        <label className="lbl">Appearance · ಬಣ್ಣ</label>
        <Appearance />

        <label className="lbl">Shop name · ಅಂಗಡಿ ಹೆಸರು</label>
        <input className="field" value={s.shopName} onChange={(e) => updateSettings({ shopName: e.target.value })} />

        <label className="lbl">Shop UPI ID (for the payment QR)</label>
        <input className="field" value={s.upiId} placeholder="yourshop@okaxis" onChange={(e) => updateSettings({ upiId: e.target.value.trim() })} />
        {s.upiId && !isValidUpiId(s.upiId) && <div className="small" style={{ color: "var(--bad)" }}>That doesn't look like a UPI ID (name@bank)</div>}

        <label className="lbl">What you sell · ನಿಮ್ಮ ಅಂಗಡಿ</label>
        <ShopTypePicker
          value={types}
          onChange={(v) => {
            if (v.length) updateSettings({ shopTypes: v });
          }}
        />
        <button type="button" className="btn sm block" onClick={() => setFromList(true)}>
          <Icon.items /> Add items from the list
        </button>
        {isFoodShop(types) && <ParcelCharge />}

        <label className="lbl">Owner PIN (protects day's money, prices and items)</label>
        <div className="row">
          <input className="field" inputMode="numeric" maxLength={6} value={pin} placeholder="4–6 digits, empty = no PIN" onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          <button
            className="btn sm primary"
            disabled={pin.length > 0 && pin.length < 4}
            onClick={(e) => {
              updateSettings({ ownerPin: pin });
              pulse(e.currentTarget, 0.7, "accent");
            }}
          >
            Save
          </button>
        </div>

        <div className="section-title">Voice · ಧ್ವನಿ</div>
        <Toggle
          on={s.wakeWord}
          onChange={(v) => updateSettings({ wakeWord: v })}
          title="Hands-free listening"
          sub='The mic listens on the Bill and Items screens, and on every screen while a bill is open. Saying an item like "eradu kg sakkare" opens a bill by itself. Tap the orb to pause. Off = tap the orb each time to listen.'
        />
        <Toggle on={s.beep} onChange={(v) => updateSettings({ beep: v })} title="Beep when an item is added" />
        <Toggle on={s.speakTotal} onChange={(v) => updateSettings({ speakTotal: v })} title="Say the total out loud" />
        <Toggle
          on={s.suggest}
          onChange={(v) => updateSettings({ suggest: v })}
          title="Suggest the next item · ಮುಂದಿನ ಸಾಮಾನು"
          sub="While billing, shows what your customers often buy together with the items on the bill. Learned from your own bills, on this phone. Nothing is added unless you tap it."
        />
        <Toggle
          on={s.practice}
          onChange={(v) => updateSettings({ practice: v })}
          title="Practice mode · ಅಭ್ಯಾಸ"
          sub="Try billing by voice without saving bills"
        />
        <More label="More voice settings · mic check, learning">
        <label className="lbl" style={{ margin: "4px 2px 0" }}>Recognition language</label>
        <select
          className="field"
          value={s.lang}
          onChange={(e) => {
            stopListening();
            updateSettings({ lang: e.target.value });
            engine.setLang(e.target.value);
          }}
        >
          <option value="kn-IN">Kannada (ಕನ್ನಡ)</option>
          <option value="en-IN">English (India) – for mixed speech</option>
        </select>
        <MicCheck />

        <Learning />
        </More>

        {messagesReady && (
          <>
            <div className="section-title">Bills to customers · ಬಿಲ್ ಕಳುಹಿಸಿ</div>
            <Toggle on={s.sendSms} onChange={(v) => updateSettings({ sendSms: v })} title="Send by SMS" sub="Opeska sends the shop name, total and amount paid. Your phone's SMS app doesn't open." />
            <Toggle on={s.sendWhatsapp} onChange={(v) => updateSettings({ sendWhatsapp: v })} title="Send by WhatsApp" sub="The same, with the list of items. WhatsApp doesn't open on your phone." />
          </>
        )}

        <div className="note small">
          🔒 Privacy: no recordings unless “Save voice clips” is on. Bills are kept on this phone and, with cloud backup on, in your own
          Opeska account online (only you can open it). Speech recognition sends the audio to Google to turn it into text.
        </div>

        <div className="section-title">Account</div>
        <div className="small muted">Signed in as {user?.name} ({user?.via})</div>
        <CloudBackup demo={user?.via === "demo"} on={s.cloudBackup} />
        <button className="btn block" onClick={() => { stopListening(); signOut(); }}>Sign out</button>
        <HoldButton
          className="danger block"
          label="Hold to erase all bills, khata, customers and items on this phone. This cannot be undone"
          onConfirm={() => {
            stopListening();
            resetAll();
            onClose();
          }}
        >
          Hold to erase all data on this phone
        </HoldButton>
        <div className="small muted center">Erasing deletes all bills, khata, customers and items on this phone. It cannot be undone.</div>
      </div>
      {fromList && (
        <StarterPackSheet
          types={types}
          onClose={() => setFromList(false)}
          onDone={(added) => {
            setFromList(false);
            if (added.length) setTimeout(() => setPricing(added.map((p) => p.id)), 360);
          }}
        />
      )}
      {pricing && <SetPricesSheet ids={pricing} onClose={() => setPricing(null)} />}
    </Sheet>
  );
}
