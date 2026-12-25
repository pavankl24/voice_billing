// "Say it your way" (sayItem.ts): the shopkeeper says an item as at the counter.
//   1. The recogniser hears it → their word for the item.
//   2. With "Save voice clips" on, it is recorded too. Opeska's own speech server
//      hands over the sound it heard; the phone's recogniser can't share the
//      microphone, so there the shopkeeper says it once more for the recording.
import { useEffect, useRef, useState } from "react";
import { readSaid, type Said } from "../lib/sayItem";
import { recordPhrase } from "../lib/serverSpeech";
import { beep } from "../lib/sound";
import { getState, updateSettings, useStore } from "../lib/store";
import type { Product } from "../lib/types";
import {
  engine, listenNow, onAddSpeech, setVoiceContext, stopListening, toast, toggleListening, useVoice, voiceContext,
} from "../lib/voiceController";
import MicBanner, { useMicState } from "./MicBanner";
import VoiceOrb from "./VoiceOrb";
import { Icon, Sheet, Toggle } from "./ui";

/** Android needs a moment to let go of the microphone after its recogniser stops. */
const MIC_FREE_MS = 400;

/** What to say, as an example: "ondu kg Sugar", "ondu Gold Winner". */
const example = (name: string, unit?: "kg" | "litre") => `ondu ${unit ? `${unit} ` : ""}${name}`;

/** Needs the voice context "add" (the add sheet and SaySheet below set it). */
export default function SayItem({ name, unit, others, onSaid, onSkip, skipLabel }: {
  name: string;
  /** loose items: what they are sold by */
  unit?: "kg" | "litre";
  /** the shop's other items: a word that already names one of them is refused */
  others: readonly Product[];
  onSaid: (s: Said) => void;
  onSkip: () => void;
  skipLabel: string;
}) {
  const voice = useVoice();
  const saveAudio = useStore((s) => s.settings.saveAudio);
  const [phase, setPhase] = useState<"listen" | "wait" | "record">("listen");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState("");
  const recording = useRef<AbortController | null>(null);
  const level = useRef(0);
  useEffect(() => () => recording.current?.abort(), []);

  const record = async (said: Said) => {
    const ctrl = new AbortController();
    recording.current = ctrl;
    setAgain(said.heard);
    setPhase("wait");
    stopListening();
    await new Promise((r) => setTimeout(r, MIC_FREE_MS));
    const clip = await recordPhrase({
      signal: ctrl.signal,
      onReady: () => setPhase("record"),
      onLevel: (v) => (level.current = v),
    }).catch(() => null);
    if (ctrl.signal.aborted) return; // closed or skipped meanwhile
    if (!clip) toast({ kind: "warn", text: "Your word is kept, but the recording didn't work" });
    onSaid(clip ? { ...said, clip } : said);
  };

  const onSpeech = (alts: string[], clip?: Blob) => {
    if (phase !== "listen") return;
    const r = readSaid(alts[0] ?? "", others);
    if (!r.ok) {
      setProblem(
        r.why === "taken"
          ? `“${alts[0]}” is already your word for ${r.by.name}. Say this item another way.`
          : `Heard “${alts[0]}”. Say the item's name too.`,
      );
      if (getState().settings.beep) beep("warn");
      return;
    }
    setProblem("");
    if (getState().settings.beep) beep("ok");
    if (!saveAudio) onSaid(r.said);
    else if (clip) onSaid({ ...r.said, clip });
    else void record(r.said);
  };
  const handler = useRef(onSpeech);
  handler.current = onSpeech;
  useEffect(() => onAddSpeech((h) => handler.current(h.alts, h.clip)), []);

  const busy = phase !== "listen";
  const listening = voice.status === "listening";
  const eg = example(name, unit);
  return (
    <div className="stack say-item">
      <div className="say-item-ask" role="status">
        {phase === "record" ? <>Recording. Say it once more:</> : phase === "wait" ? <>Get ready to say it once more…</> : <>Say it the way you say it in your shop:</>}
        <b>“{busy ? again : eg}”</b>
      </div>
      <VoiceOrb
        size={104}
        mode={busy ? (phase === "record" ? "listening" : "waiting") : voice.status === "error" ? "error" : listening ? "listening" : "off"}
        level={() => (busy ? level.current : engine.level())}
        onTap={busy ? undefined : toggleListening}
      />
      <div className="small muted say-item-heard">
        {busy ? "This recording is for training" : voice.interim || problem || voice.error || (listening ? "Listening… use your own word for it" : "Tap the mic, then say it")}
      </div>
      {!busy && (
        <Toggle
          on={saveAudio}
          onChange={(v) => updateSettings({ saveAudio: v })}
          title="Keep my recordings to train Opeska"
          sub="They stay on this phone until you export them in Settings. Off: Opeska learns only the word."
        />
      )}
      <button type="button" className="btn block" onClick={onSkip}>{skipLabel}</button>
    </div>
  );
}

/** The shop's own words for an item, each with a remove button, and "Say it". */
export function SaidWords({ words, onRemove, onSay }: { words: string[]; onRemove: (word: string) => void; onSay: () => void }) {
  return (
    <div className="said-words">
      <span className="small muted">{words.length ? "In your shop:" : "How do you say it?"}</span>
      {words.map((w) => (
        <button key={w} type="button" className="chip sm" onClick={() => onRemove(w)} aria-label={`Remove “${w}”`}>“{w}” ✕</button>
      ))}
      <button type="button" className="chip sm" onClick={onSay}><Icon.mic /> {words.length ? "Say another" : "Say it"}</button>
    </div>
  );
}

/** Say an item the shop already has (from its edit page). */
export function SaySheet({ name, unit, others, onSaid, onClose }: {
  name: string;
  unit?: "kg" | "litre";
  others: readonly Product[];
  onSaid: (s: Said) => void;
  onClose: () => void;
}) {
  const [mic, setMic] = useMicState();
  useEffect(() => {
    const before = voiceContext();
    const wasOn = engine.listening;
    setVoiceContext("add");
    return () => {
      setVoiceContext(before);
      if (wasOn) listenNow(); // recording switched the mic off: the page behind gets it back
      else stopListening();
    };
  }, []);
  useEffect(() => {
    if (mic === "granted") listenNow();
  }, [mic]);
  return (
    <Sheet title="Say it your way" onClose={onClose}>
      <MicBanner state={mic} setState={setMic} onGranted={listenNow} compact />
      <SayItem name={name} unit={unit} others={others} onSaid={onSaid} onSkip={onClose} skipLabel="Close" />
    </Sheet>
  );
}
