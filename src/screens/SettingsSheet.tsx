import { useEffect, useState } from "react";
import { Sheet, Toggle } from "../components/ui";
import { useAuth } from "../lib/auth";
import { resetAll, updateSettings, useStore } from "../lib/store";
import { isValidUpiId } from "../lib/upi";
import { speechSupported } from "../lib/voice";
import { engine, stopListening, toggleListening, useVoice } from "../lib/voiceController";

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
        {voice.error && <span style={{ color: "#fca5a5" }}> · {voice.error}</span>}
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

export default function SettingsSheet({ onClose }: { onClose: () => void }) {
  const s = useStore((st) => st.settings);
  const { user, signOut } = useAuth();
  const [pin, setPin] = useState(s.ownerPin);

  return (
    <Sheet title="Settings · ಸೆಟ್ಟಿಂಗ್ಸ್" onClose={onClose}>
      <div className="stack">
        <div className="note">
          🎧 <b>Best results:</b> speak into <b>earbuds or a Bluetooth headset mic</b>. Customers talking in the shop are then much quieter
          than your voice, so the app hears only you.
        </div>
        {!speechSupported && (
          <div className="note warn">This browser has no speech recognition. Open the app in <b>Chrome on Android</b>. You can still type.</div>
        )}

        <label className="lbl">Shop name · ಅಂಗಡಿ ಹೆಸರು</label>
        <input className="field" value={s.shopName} onChange={(e) => updateSettings({ shopName: e.target.value })} />

        <label className="lbl">Shop UPI ID (for the payment QR)</label>
        <input className="field" value={s.upiId} placeholder="yourshop@okaxis" onChange={(e) => updateSettings({ upiId: e.target.value.trim() })} />
        {s.upiId && !isValidUpiId(s.upiId) && <div className="small" style={{ color: "#fca5a5" }}>That doesn't look like a UPI ID (name@bank)</div>}

        <label className="lbl">Owner PIN (protects day's money, prices and items)</label>
        <div className="row">
          <input className="field" inputMode="numeric" maxLength={6} value={pin} placeholder="4–6 digits, empty = no PIN" onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          <button className="btn sm primary" disabled={pin.length > 0 && pin.length < 4} onClick={() => updateSettings({ ownerPin: pin })}>Save</button>
        </div>

        <div className="section-title">Voice · ಧ್ವನಿ</div>
        <Toggle
          on={s.wakeWord}
          onChange={(v) => updateSettings({ wakeWord: v })}
          title='"Hey Lekka" hands-free'
          sub='Always listening on the Bill screen; "Hey Lekka" starts a bill, "Lekka stop" turns the mic off. Off = tap the orb to start.'
        />
        <Toggle
          on={s.autoStart}
          onChange={(v) => updateSettings({ autoStart: v })}
          title="Start the bill on the first item"
          sub='Saying an item like "eradu kg sakkare" opens a bill by itself. Turn off to require "Hey Lekka" first.'
        />
        <Toggle on={s.beep} onChange={(v) => updateSettings({ beep: v })} title="Beep when an item is added" />
        <Toggle on={s.speakTotal} onChange={(v) => updateSettings({ speakTotal: v })} title="Say the total out loud" />
        <Toggle
          on={s.practice}
          onChange={(v) => updateSettings({ practice: v })}
          title="Practice mode · ಅಭ್ಯಾಸ"
          sub="Try billing by voice without saving bills"
        />
        <label className="lbl">Recognition language</label>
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

        <div className="note small">
          🔒 Privacy: the app keeps no recordings. Bills stay on this phone. Chrome's speech recognition sends the audio to Google to
          turn it into text.
        </div>

        <div className="section-title">Account</div>
        <div className="small muted">Signed in as {user?.name} ({user?.via})</div>
        <button className="btn block" onClick={() => { stopListening(); signOut(); }}>Sign out</button>
        <button
          className="btn danger block"
          onClick={() => {
            if (confirm("Delete all bills, khata, customers and items on this phone? This cannot be undone.")) {
              stopListening();
              resetAll();
              onClose();
            }
          }}
        >
          Erase all data on this phone
        </button>
      </div>
    </Sheet>
  );
}
