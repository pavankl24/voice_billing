// Connects the voice engine to the app: every spoken (or typed) phrase comes here
// and goes to the page that is open: billing, payment, or the Items page.
import { useSyncExternalStore } from "react";
import {
  addHeard, addUsual, applyActions, billTotal, findProduct, learnAlias, lineNeedingSize, removeLine, startSession, updateLine, variantFromSpeech, type Feedback,
} from "./billing";
import { parseUsual, type UsualSpeech } from "./companion";
import { billKeys, canCommitEarly, reconcile, undoEarly } from "./earlyCommit";
import { parseItemsCommand, type ItemsCommand } from "./itemsVoice";
import { keyWords } from "./kannada";
import { isNumberWord, unitOf } from "./numbers";
import { Dialogue } from "../ml/dialogue";
import { logSentence, setAliasLearner, snapshot } from "../ml/learning";
import { understand, type Understood } from "../ml/understand";
import { PARCEL_ID, setParcel } from "./parcel";
import {
  COMMAND_HINTS, findProducts, parsePayment, resolveChanges, type ParseResult, type PaymentSpeech,
} from "./parser";
import { beep, speak } from "./sound";
import { getState } from "./store";
import type { BillLine, Product, Variant } from "./types";
import { VoiceEngine, type VoiceStatus } from "./voice";

/** bill: billing and payment · items: Items page · add: the + (add item) sheet · off: no mic */
export type VoiceContext = "bill" | "items" | "add" | "off";

export interface VoiceState {
  status: VoiceStatus;
  interim: string;
  error?: string;
  toast?: Feedback & { id: number };
  pendingPrice?: { product: Product; variant?: Variant; price: number };
  /** "Ramesh's usual", but several customers have that name: the Bill screen asks which */
  whichUsual?: string[];
  /** unused since the wake and stop words were removed; kept so the UI type stays stable */
  asleep: boolean;
}

let vs: VoiceState = { status: "off", interim: "", asleep: false };
let context: VoiceContext = "off";
const listeners = new Set<() => void>();
const emit = (patch: Partial<VoiceState>) => {
  vs = { ...vs, ...patch };
  listeners.forEach((l) => l());
};

export function useVoice(): VoiceState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => vs,
  );
}

function makeBus<T>() {
  const ls = new Set<(v: T) => void>();
  return {
    on(l: (v: T) => void) {
      ls.add(l);
      return () => {
        ls.delete(l);
      };
    },
    emit: (v: T) => ls.forEach((l) => l(v)),
  };
}
const paymentBus = makeBus<PaymentSpeech>();
const itemsBus = makeBus<ItemsCommand>();
const addBus = makeBus<string[]>();
export const onVoicePayment = paymentBus.on;
export const onItemsCommand = itemsBus.on;
/** Run an Items-page command (set or say a price) from anywhere, e.g. the + sheet. */
export const runItemsCommand = itemsBus.emit;
/** The + sheet: every phrase heard, with the recogniser's alternatives. */
export const onAddSpeech = addBus.on;

const dialogue = new Dialogue();

let toastId = 0;
export function toast(f: Feedback) {
  emit({ toast: { ...f, id: ++toastId } });
}

export const engine = new VoiceEngine(
  {
    onFinal: (alts, session) => handleSpeech(alts, session),
    onStable: (text, session) => actEarly(text, session),
    onInterim: (text) => emit({ interim: text }),
    onStatus: (status, error) => emit({ status, error }),
    onNotice: (text) => toast({ kind: "info", text }),
    // Use words early unless the phrase is clearly unfinished ("eradu kg …", "ondu …").
    canSettle: (text) => {
      if (context === "add") return true;
      const words = keyWords(text);
      const last = words[words.length - 1];
      return Boolean(last) && !isNumberWord(last) && !unitOf(last);
    },
  },
  getState().settings.lang,
);

// A near-miss item name ("ಮೊಟ್ಟಿ" → egg) that the shopkeeper confirmed and billed is
// remembered as that item's name in this shop (learning.ts calls this on saving).
setAliasLearner(learnAlias, () => getState().products);

// ── acting before Google confirms the words (earlyCommit.ts) ──
interface Early {
  session: number;
  text: string;
  keys: string[];
  /** the bill before and right after the early lines went on */
  before: BillLine[];
  after: BillLine[];
  snap: Map<string, string>;
}
let early: Early | null = null;

/** Interim words stopped changing: put a clear, sure item on the bill now. */
function actEarly(text: string, session: number) {
  const s = getState();
  if (context !== "bill" || vs.asleep || s.session.status !== "active") return;
  if (early && early.session === session) return; // one early commit per phrase; the final reconciles the rest
  if (lineNeedingSize(s)) return;
  if (parseUsual(text, s.customers, s.products)) return; // waits for the final words
  const u = understand(text, s.products);
  if (u.ignored || !canCommitEarly(text, u.actions)) return;
  const before = s.session.lines;
  const snap = snapshot(before);
  const actions = u.actions.filter((a) => a.type !== "start");
  const res = applyActions(actions);
  if (!res.added) return;
  early = { session, text, keys: billKeys(actions), before, after: getState().session.lines, snap };
  emit({ interim: "" });
  addHeard(text, "added");
  engine.pulse(0.9);
  res.feedback.forEach(toast);
  if (s.settings.beep) beep("ok");
}

/** Take back an early commit (the final words said something else). */
function undoEarlyCommit(e: Early) {
  for (const step of undoEarly(e.before, e.after, getState().session.lines)) {
    if ("remove" in step) removeLine(step.remove);
    else updateLine(step.id, { qty: step.qty });
  }
}

// ── words that help the recogniser (Android 13+) ──
/** The shop's most-billed items first (from saved bills), then the rest, plus command words. */
export function recogniserHints(): string[] {
  const s = getState();
  const count = new Map<string, number>();
  for (const b of s.bills.slice(-300)) for (const l of b.lines) count.set(l.productId, (count.get(l.productId) ?? 0) + 1);
  const products = s.products.filter((p) => p.id !== PARCEL_ID).sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0));
  const names: string[] = [];
  for (const p of products.slice(0, 30)) {
    if (p.kn) names.push(p.kn);
    const latin = p.aliases.find((a) => /^[a-z ]+$/i.test(a));
    if (latin && names.length < 50) names.push(latin);
  }
  return [...COMMAND_HINTS, ...names];
}

function refreshHints() {
  try {
    engine.setHints(recogniserHints());
  } catch {
    /* store not ready: no hints */
  }
}

// When the code is updated while the app is open (development), switch the old
// engine off so it can't fight the new one for the microphone.
if (import.meta.hot) import.meta.hot.dispose(() => engine.stop());

/** Which page the mic is working for right now (a sheet can put it back when it closes). */
export function voiceContext(): VoiceContext {
  return context;
}

/** Called by each page when it opens. Pages without voice stop the microphone. */
export function setVoiceContext(c: VoiceContext) {
  context = c;
  emit({ interim: "" });
  if (c === "off") stopListening();
}

/** Bill page: with the wake word on, listen all the time without any tap. */
export function autoListen() {
  const s = getState().settings;
  if (s.wakeWord && !engine.listening && vs.status !== "error") {
    engine.setLang(s.lang);
    refreshHints();
    engine.start();
  }
}

function score(r: ParseResult): number {
  let n = 0;
  for (const a of r.actions) n += a.type === "add" ? (a.item.sure ? 3 : 1) : 2;
  return n;
}

/** Add a customer's usual order to the bill and say what happened. */
export function billUsual(customerId: string): number {
  emit({ whichUsual: undefined });
  const res = addUsual(customerId);
  const s = getState();
  const name = s.customers.find((c) => c.id === customerId)?.name ?? "";
  const n = `${res.added} item${res.added === 1 ? "" : "s"}`;
  if (!res.kind) toast({ kind: "info", text: `${name}: no earlier bill to repeat yet` });
  else if (!res.added) toast({ kind: "info", text: `${name}: the usual items are already on the bill` });
  else toast({ kind: "ok", text: res.kind === "usual" ? `${name} · usual, ${n} · ಮಾಮೂಲಿ` : `${name} · same as last time, ${n}` });
  if (s.settings.beep) beep(res.added ? "ok" : "warn");
  return res.added;
}

export function clearWhichUsual() {
  emit({ whichUsual: undefined });
}

/** "ರಮೇಶ್ ಮಾಮೂಲಿ ಹಾಕು" was said. */
function handleUsual(u: UsualSpeech, text: string) {
  const onBill = getState().session.customerId;
  if (u.kind === "customer") addHeard(text, billUsual(u.customerId) ? "added" : "command");
  else if (u.kind === "noName" && onBill) addHeard(text, billUsual(onBill) ? "added" : "command");
  else {
    if (u.kind === "which") emit({ whichUsual: u.customerIds });
    else {
      const text = u.kind === "noName" ? "Whose usual? Say the name too · ಯಾರದು?" : `No customer called ${u.name} yet`;
      toast({ kind: "warn", text });
    }
    if (getState().settings.beep) beep("warn");
    addHeard(text, "waiting");
  }
}

/** Handle one finished phrase (from speech, with alternatives, or typed). */
export function handleSpeech(alternatives: string[], session?: number) {
  let text = alternatives[0] ?? "";
  // an early commit belongs to its own recogniser session: only that session's final reconciles it
  const pre = early && session !== undefined && early.session === session ? early : null;
  early = null;
  emit({ interim: "" });
  if (!text.trim()) return;
  const s = getState();
  engine.pulse(0.9);

  if (context === "add") {
    addBus.emit(alternatives);
    return;
  }

  if (context === "items") {
    for (const alt of alternatives) {
      const cmd = parseItemsCommand(alt, s.products);
      if (cmd) {
        itemsBus.emit(cmd);
        if (s.settings.beep) beep("ok");
        return;
      }
    }
    // Not a price question or a new item: an item said with an amount goes on the
    // bill (opening one if needed) from here too; anything else with no bill open is talk.
    const saysAmount = alternatives.some((a) => understand(a, s.products).actions.some((x) => x.type === "add" && x.item.qty > 0));
    if (s.session.status === "idle" && !saysAmount) return;
  }

  if (s.session.status === "review") {
    for (const alt of alternatives) {
      const p = parsePayment(alt);
      if (p) {
        paymentBus.emit(p);
        if (s.settings.beep) beep("ok");
        addHeard(alt, "command");
        return;
      }
    }
    addHeard(text, "ignored");
    return;
  }

  // "Ramesh's usual": a customer's regular order (never while words are already on the bill early)
  if (!pre) {
    if (vs.whichUsual) emit({ whichUsual: undefined });
    const heard = alternatives.map((alt) => ({ alt, u: parseUsual(alt, s.customers, s.products) })).filter((x) => x.u);
    const hit = heard.find((x) => x.u!.kind === "customer") ?? heard[0];
    if (hit) {
      handleUsual(hit.u!, hit.alt);
      return;
    }
  }

  // A pack waiting for its size ("Surf Excel — which size?"): a reply like
  // "ondu kg", "ainooru gram", "70 rupayi" or "chikkadu" picks it.
  const sizeLine = s.session.status === "active" ? lineNeedingSize(s) : undefined;
  if (sizeLine) {
    const product = findProduct(s, sizeLine.productId);
    for (const alt of alternatives) {
      if (findProducts(keyWords(alt), s.products).length) break; // names an item: normal billing below
      const v = variantFromSpeech(product, alt);
      if (v) {
        updateLine(sizeLine.id, { variantId: v.id, check: false });
        addHeard(alt, "command");
        toast({ kind: "ok", text: `${product?.kn || product?.name} · ${v.label}` });
        if (s.settings.beep) beep("ok");
        return;
      }
    }
  }

  // pick the alternative that makes the most sense as billing (trained model, rules as backup)
  let best: Understood = understand(text, s.products);
  let bestText = text;
  for (const alt of alternatives.slice(1)) {
    const r = understand(alt, s.products);
    if (score(r) > score(best)) {
      best = r;
      bestText = alt;
    }
  }
  // conversation memory: "ಈರುಳ್ಳಿ ಇದೆಯಾ?" … "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" → the onion
  if (best.actions.some((a) => a.type === "start")) dialogue.reset();
  best = { ...best, actions: dialogue.resolve(best.actions, s.session.lines.map((l) => l.productId)) };
  // "ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ": more / less of what is on the bill → the new quantity.
  // (Against the bill before an early commit: if the words differ, that commit is taken back.)
  best = { ...best, actions: resolveChanges(best.actions, pre ? pre.before : s.session.lines, s.products) };
  dialogue.note(bestText, s.products, best.ignored ? [] : best.actions);
  let before = snapshot(s.session.lines);

  // The early lines of this phrase are already on the bill: reconcile with the final words.
  if (pre) {
    const r = reconcile(pre, bestText, best.ignored ? [] : best.actions);
    before = pre.snap; // the learning record covers the whole phrase
    if (r.kind === "same") {
      logSentence({
        text: bestText, alts: alternatives, before, after: getState().session.lines, ignored: false, source: best.source,
        modelVersion: best.model?.version, predicted: best.model && { tags: best.model.tagged.tags, talk: best.model.tagged.talk },
      });
      return;
    }
    if (r.kind === "extend") best = { ...best, actions: r.rest };
    else undoEarlyCommit(pre); // different words: the final ones count
  }
  const learn = (ignored: boolean) =>
    logSentence({
      text: bestText,
      alts: alternatives,
      before,
      after: getState().session.lines,
      ignored,
      source: best.source,
      modelVersion: best.model?.version,
      predicted: best.model && { tags: best.model.tagged.tags, talk: best.model.tagged.talk },
    });

  if (best.ignored) {
    addHeard(bestText, "ignored");
    learn(true);
    return;
  }

  // No wake word: the first item said opens the bill by itself (a doubtful one is added in yellow).
  const waiting = s.session.status === "idle" && !best.actions.some((a) => a.type === "start");
  if (waiting && best.actions.some((a) => a.type === "add")) {
    best = { ...best, actions: [{ type: "start" }, ...best.actions] };
  }

  const res = applyActions(best.actions);
  const anyCheck = best.actions.some((a) => a.type === "add" && !a.item.sure);
  addHeard(bestText, res.added ? (anyCheck ? "check" : "added") : "command");
  res.feedback.forEach(toast);
  // Hotels: "… ಪಾರ್ಸೆಲ್" / "ಇಲ್ಲೇ ತಿಂತಾರೆ", after the items (a per-plate charge counts them)
  const parcel = best.actions.find((a) => a.type === "parcel");
  let parcelDone = false;
  if (parcel && getState().session.status === "active") {
    parcelDone = setParcel(parcel.on);
    if (!parcelDone) toast({ kind: "info", text: "No parcel charge set · add one in Settings" });
    else toast({ kind: "ok", text: parcel.on ? "Parcel · ಪಾರ್ಸೆಲ್" : "Eating here · ಇಲ್ಲೇ ತಿಂತಾರೆ" });
  }
  learn(false);

  const st = getState().settings;
  if (res.priceChange) emit({ pendingPrice: res.priceChange });
  if (best.actions.some((a) => a.type === "start") && !res.added && st.beep) beep("start");
  else if (res.ended) {
    if (st.beep) beep("end");
    const total = billTotal(getState().session.lines);
    if (st.speakTotal) speak(`ಒಟ್ಟು ${total} ರೂಪಾಯಿ`, `Total ${total} rupees`);
  } else if ((res.added || parcelDone) && st.beep) beep(anyCheck ? "warn" : "ok");
}

export function clearPendingPrice() {
  emit({ pendingPrice: undefined });
}

/** Orb button: start or stop listening. Without the wake word, a tap also opens a bill. */
export function toggleListening() {
  if (vs.asleep && engine.listening) {
    emit({ asleep: false }); // tapping a sleeping orb wakes it
    return;
  }
  if (engine.listening) {
    engine.stop();
    return;
  }
  const s = getState();
  emit({ error: undefined, asleep: false });
  engine.setLang(s.settings.lang);
  refreshHints();
  if (context === "bill" && !s.settings.wakeWord && s.session.status === "idle") startSession();
  engine.start();
}

/** Start the mic now if it is off (the + sheet listens as soon as it opens). */
export function listenNow() {
  if (engine.listening) return;
  emit({ error: undefined, asleep: false });
  engine.setLang(getState().settings.lang);
  refreshHints();
  engine.start();
}

export function stopListening() {
  if (engine.listening) engine.stop();
  if (vs.asleep) emit({ asleep: false });
}
