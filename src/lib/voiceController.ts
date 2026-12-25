// Connects the voice engine to the app: every spoken (or typed) phrase comes here
// and goes to the page that is open: billing, payment, or the Items page.
import { useSyncExternalStore } from "react";
import {
  addHeard, addUsual, applyActions, billTotal, findProduct, learnAlias, lineNeedingSize, markSpoken, money, removeLine, setStatus, startSession, updateLine, variantFromSpeech, type Feedback,
} from "./billing";
import { parseUsual, type UsualSpeech } from "./companion";
import { billKeys, canCommitEarly, reconcile, undoEarly } from "./earlyCommit";
import { parseItemsCommand, type ItemsCommand } from "./itemsVoice";
import { keyWords } from "./kannada";
import { isNumberWord, unitOf } from "./numbers";
import { getPlan, isSpoken, voiceBillsLeft } from "./plan";
import { Dialogue } from "../ml/dialogue";
import { logSentence, saveAudioClip, setAliasLearner, snapshot } from "../ml/learning";
import { understand, type Understood } from "../ml/understand";
import { PARCEL_ID, setParcel } from "./parcel";
import {
  COMMAND_HINTS, findProducts, parsePayment, paysOldBalance, resolveChanges, saysPayMethod, type ParseResult, type PaymentSpeech,
} from "./parser";
import { hangingAmount, PAUSE_MS, startsWithItem } from "./pauses";
import { beep, setSpeakHooks, speak } from "./sound";
import { addPackItemsToShop, loadPool, shopTypesOf, unticked, type PoolItem } from "./shopSetup";
import { getState, setState } from "./store";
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
/** amountOnly: just the money was said ("ಎಂಟು ನೂರಾ ಐವತ್ತು ರೂಪಾಯಿ"), not how it is paid */
const paymentBus = makeBus<PaymentSpeech & { amountOnly?: boolean }>();
const itemsBus = makeBus<ItemsCommand>();
const addBus = makeBus<{ alts: string[]; clip?: Blob }>();
type Payment = PaymentSpeech & { amountOnly?: boolean };
/** "ಕ್ಯಾಶ್" said right after the total, before the payment page is open: it takes it when it opens */
let waitingPayment: Payment | null = null;
export function onVoicePayment(l: (p: Payment) => void) {
  const off = paymentBus.on(l);
  if (waitingPayment) l(waitingPayment);
  waitingPayment = null;
  return off;
}
export const onItemsCommand = itemsBus.on;
/** Run an Items-page command (set or say a price) from anywhere, e.g. the + sheet. */
export const runItemsCommand = itemsBus.emit;
/** The + sheet: every phrase heard, with the recogniser's alternatives (and its sound, see voice.ts). */
export const onAddSpeech = addBus.on;

const dialogue = new Dialogue();

let toastId = 0;
export function toast(f: Feedback) {
  emit({ toast: { ...f, id: ++toastId } });
}

let saidRest = false;
export const engine = new VoiceEngine(
  {
    onFinal: (alts, session, clip) => handleSpeech(alts, session, clip),
    onStable: (text, session) => actEarly(text, session),
    onInterim: (text) => emit({ interim: text }),
    onStatus: (status, error) => {
      // it stopped hearing while the shopkeeper was talking to it: say so with a sound, nobody is looking
      if (status === "error" && vs.status === "listening" && getState().settings.beep) beep("warn");
      emit({ status, error });
    },
    onNotice: (text) => toast({ kind: "info", text }),
    onRest: () => {
      if (!saidRest) toast({ kind: "info", text: "The mic rests when nobody speaks. Tap it to speak" });
      saidRest = true;
    },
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

setSpeakHooks({ pause: () => engine.pause(), resume: () => engine.resume(), notice: (text) => toast({ kind: "info", text }) });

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

/** Free plan: today's voice bills are used up (a bill already being spoken is always finished). */
function voiceUsedUp(): boolean {
  const s = getState();
  return !s.settings.practice && !isSpoken(s.session.lines) && voiceBillsLeft(getPlan(), s.bills) <= 0;
}

function sayUsedUp(text: string) {
  toast({ kind: "warn", text: "Today's free voice bills are used. Type or scan, or get Pro" });
  if (getState().settings.beep) beep("warn");
  addHeard(text, "waiting");
}

/** the ready lists of this shop's trades; `more` = their items the shop hasn't ticked */
let pool: PoolItem[] = [];
let more: { for: Product[]; pool: PoolItem[]; list: ReturnType<typeof unticked> } | null = null;

/**
 * Understand a sentence with the shop's own items. When that leaves a part unexplained, or only a
 * guess ("ಗೋಧಿ" is not Good Day), read it again with the ready lists too: an item said clearly is
 * billed even if it was never ticked.
 */
function readSentence(text: string, products: Product[]): Understood {
  const own = understand(text, products);
  if (!pool.length || !(own.missed?.length || own.actions.some((a) => a.type === "add" && a.item.fuzzy))) return own;
  if (more?.for !== products || more.pool !== pool) more = { for: products, pool, list: unticked(pool, products) };
  const all = understand(text, [...products, ...more.list.map((x) => x.product)]);
  const clear = (u: Understood) => u.actions.filter((a) => a.type === "add" && !a.item.fuzzy).length;
  return clear(all) > clear(own) ? all : own;
}

/** Put the ready-list items used in these actions into the shop (without a price: the bill line asks for it). */
function tickUsed(actions: Understood["actions"]) {
  const used = new Set(actions.flatMap((a) => (a.type === "add" ? [a.item.product.id] : [])));
  const added = addPackItemsToShop((more?.list ?? []).filter((x) => used.has(x.product.id)).map((x) => x.item));
  if (added.length) toast({ kind: "info", text: `New in your items: ${added.map((p) => p.kn || p.name).join(", ")}. Tap “price?” to set the price` });
}

/** Part of the sentence was an item the shop doesn't have: never leave it off the bill silently. */
function sayMissed(missed: string[]) {
  if (missed.length) toast({ kind: "warn", text: `Not on the bill: ${missed.map((m) => `“${m}”`).join(", ")}` });
}

/** "… ಹತ್ತು ಕೆಜಿ" then a breath: kept for the item that comes next. before/after: the bill around that phrase, when it was only the amount */
let hanging: { tail: string; at: number; before?: BillLine[]; after?: BillLine[] } | null = null;

/**
 * Put an order split by a breath together again: "10 kg" + "ಸಕ್ಕರೆ" → "10 kg ಸಕ್ಕರೆ". Returns the
 * alternatives to read, without an amount that hangs at the end (it waits for the next phrase).
 */
function acrossPause(alternatives: string[]): string[] {
  const { products, session } = getState();
  const kept = hanging;
  hanging = null;
  let alts = alternatives;
  if (kept && Date.now() - kept.at < PAUSE_MS && startsWithItem(alts[0], products)) {
    alts = alts.map((a) => `${kept.tail} ${a}`);
    // "2 kg" alone had changed the last line: it was not about that one
    const { before, after } = kept;
    if (before && session.lines === after && before !== after) setState((s) => ({ ...s, session: { ...s.session, lines: before } }));
  }
  const h = hangingAmount(alts[0], products);
  if (!h) return alts;
  const wholeItems = findProducts(keyWords(h.rest), products).length > 0;
  hanging = { tail: h.tail, at: Date.now(), before: wholeItems ? undefined : getState().session.lines };
  return wholeItems ? [h.rest] : alts;
}

/** Interim words stopped changing: put a clear, sure item on the bill now. */
function actEarly(text: string, session: number) {
  const s = getState();
  if (context !== "bill" || vs.asleep || s.session.status !== "active") return;
  if (early && early.session === session) return; // one early commit per phrase; the final reconciles the rest
  if (lineNeedingSize(s) || voiceUsedUp()) return;
  if (hanging) return; // "10 kg" is waiting for this item: the whole phrase first
  if (parseUsual(text, s.customers, s.products)) return; // waits for the final words
  const u = understand(text, s.products);
  if (u.ignored || !canCommitEarly(text, u.actions)) return;
  const before = s.session.lines;
  const snap = snapshot(before);
  const actions = u.actions.filter((a) => a.type !== "start");
  const res = applyActions(actions);
  if (!res.added) return;
  markSpoken(snap);
  early = { session, text, keys: billKeys(actions), before, after: getState().session.lines, snap };
  emit({ interim: "" });
  addHeard(text, "added");
  engine.pulse(0.9);
  res.feedback.forEach(toast);
  // no beep yet: only when the final words say the line stays (handleSpeech)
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
  // the shop's own words for items first (sayItem.ts), also for new items not billed yet
  const names: string[] = products.flatMap((p) => p.said?.slice(-1) ?? []).slice(0, 25);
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
  if (c === "bill" || c === "items") void loadPool(shopTypesOf(getState().settings)).then((p) => (pool = p));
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
  return n - (r.missed?.length ?? 0) / 2; // of two hearings, the one with every item understood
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
  else toast({ kind: "ok", text: res.kind === "usual" ? `${name}, usual, ${n}` : `${name}, same as last time, ${n}` });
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
      const text = u.kind === "noName" ? "Whose usual? Say the name too" : `No customer called ${u.name} yet`;
      toast({ kind: "warn", text });
    }
    if (getState().settings.beep) beep("warn");
    addHeard(text, "waiting");
  }
}

/** Say what the bill comes to (and show it, for a phone on silent). */
function tellTotal() {
  const total = billTotal(getState().session.lines);
  toast({ kind: "ok", text: `Total ${money(total)}` });
  if (getState().settings.speakTotal) speak(`ಒಟ್ಟು ${total} ರೂಪಾಯಿ`, `Total ${total} rupees`);
}
/** The total was just asked for: "cash" / "UPI" next means the bill is done and paid that way. */
let toldTotal = false;

/** Items page: a price, a new item or the scanner. An item on its own, or with an amount, is for the bill. */
function itemsCommand(alternatives: string[]): ItemsCommand | undefined {
  const { products } = getState();
  return alternatives.map((a) => parseItemsCommand(a, products)).find((c) => c && (!("clear" in c) || c.clear)) ?? undefined;
}

/** Handle one finished phrase (from speech, with alternatives, or typed). */
export function handleSpeech(alternatives: string[], session?: number, clip?: Blob) {
  const billing = (context === "bill" || (context === "items" && !itemsCommand(alternatives))) && getState().session.status !== "review" && Boolean(alternatives[0]?.trim());
  handlePhrase(billing && session !== undefined && !lineNeedingSize(getState()) ? acrossPause(alternatives) : alternatives, session, clip);
  if (hanging) hanging.after = getState().session.lines;
}

function handlePhrase(alternatives: string[], session?: number, clip?: Blob) {
  let text = alternatives[0] ?? "";
  const spoken = session !== undefined; // typed words come without a recogniser session
  // an early commit belongs to its own recogniser session: only that session's final reconciles it
  const pre = early && session !== undefined && early.session === session ? early : null;
  early = null;
  emit({ interim: "" });
  if (!text.trim()) return;
  const s = getState();
  engine.pulse(0.9);

  if (context === "add") {
    addBus.emit({ alts: alternatives, clip });
    return;
  }

  if (context === "items") {
    const cmd = itemsCommand(alternatives);
    if (cmd) {
      itemsBus.emit(cmd);
      if (s.settings.beep) beep("ok");
      return;
    }
    // Everything else is billed as on the Bill page: the first item opens a bill.
  }

  if (s.session.status === "active" && toldTotal && s.session.lines.length && alternatives.some(saysPayMethod)) {
    const alt = alternatives.find((a) => saysPayMethod(a) && parsePayment(a));
    if (alt && !understand(alt, s.products).actions.some((a) => a.type !== "undo")) {
      toldTotal = false;
      waitingPayment = { ...parsePayment(alt)!, amountOnly: false };
      setStatus("review");
      if (s.settings.beep) beep("ok");
      addHeard(alt, "command");
      return;
    }
  }

  if (s.session.status === "review") {
    if (alternatives.some((a) => understand(a, s.products).actions.some((x) => x.type === "total"))) {
      tellTotal();
      addHeard(text, "command");
      return;
    }
    for (const alt of alternatives) {
      const p = parsePayment(alt);
      if (p) {
        paymentBus.emit({ ...p, amountOnly: !saysPayMethod(alt) });
        if (s.settings.beep) beep("ok");
        addHeard(alt, "command");
        return;
      }
    }
    // "ರಮೇಶ್ ಹಳೇ ಬಾಕಿ ಐನೂರು ಕೊಟ್ಟರು": not money for this bill
    if (alternatives.some(paysOldBalance)) toast({ kind: "info", text: "Old balance paid? Enter it on the Khata page" });
    addHeard(text, "ignored");
    return;
  }

  // "Ramesh's usual": a customer's regular order (never while words are already on the bill early)
  if (!pre) {
    if (vs.whichUsual) emit({ whichUsual: undefined });
    const heard = alternatives.map((alt) => ({ alt, u: parseUsual(alt, s.customers, s.products) })).filter((x) => x.u);
    const hit = heard.find((x) => x.u!.kind === "customer") ?? heard[0];
    if (hit) {
      if (spoken && voiceUsedUp()) return sayUsedUp(hit.alt);
      const had = snapshot(s.session.lines);
      handleUsual(hit.u!, hit.alt);
      if (spoken) markSpoken(had);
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
        toast({ kind: "ok", text: `${product?.kn || product?.name}, ${v.label}` });
        if (s.settings.beep) beep("ok");
        return;
      }
    }
  }

  // pick the alternative that makes the most sense as billing (trained model, rules as backup)
  let best: Understood = readSentence(text, s.products);
  let bestText = text;
  for (const alt of alternatives.slice(1)) {
    const r = readSentence(alt, s.products);
    // people talking: another hearing of it counts only with something certain in it, not a guess
    if (best.talk && !r.actions.some((a) => a.type !== "add" || a.item.sure)) continue;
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
  const general = best.actions.some((a) => a.type === "changeQty" && a.named);
  const asked = best.actions.length;
  best = { ...best, actions: resolveChanges(best.actions, pre ? pre.before : s.session.lines, s.products) };
  // "ಎಣ್ಣೆ ಇನ್ನೊಂದು ಲೀಟರ್" with no oil on the bill, or two kinds: say so, change nothing
  if (general && !best.actions.length && s.session.status === "active") best = { ...best, missed: [bestText] };
  if (asked && !best.actions.length) best = { ...best, ignored: true };
  dialogue.note(bestText, s.products, best.ignored ? [] : best.actions);
  let before = snapshot(s.session.lines);
  let extended = false; // a line that went on early stays, whatever else the sentence does

  // The early lines of this phrase are already on the bill: reconcile with the final words.
  if (pre) {
    const r = reconcile(pre, bestText, best.ignored ? [] : best.actions);
    before = pre.snap; // the learning record covers the whole phrase
    if (r.kind === "same") {
      if (s.settings.beep) beep("ok"); // the early line stays: now it is really on the bill
      if (best.missed?.length) {
        addHeard(bestText, "added", best.missed[0]);
        sayMissed(best.missed);
      }
      logSentence({
        text: bestText, alts: alternatives, before, after: getState().session.lines, ignored: false, source: best.source,
        modelVersion: best.model?.version, predicted: best.model && { tags: best.model.tagged.tags, talk: best.model.tagged.talk }, tokens: best.model?.tagged.tokens,
      });
      return;
    }
    extended = r.kind === "extend";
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
      predicted: best.model && { tags: best.model.tagged.tags, talk: best.model.tagged.talk }, tokens: best.model?.tagged.tokens,
    });

  // people talking to each other: not shown, not kept anywhere (docs/privacy-policy.md, section 5)
  if (best.talk) return;
  if (best.ignored) {
    sayMissed(best.missed ?? []);
    // no sound without a bill open: it may be people talking near the phone
    if (s.settings.beep && best.missed?.length && s.session.status !== "idle") beep("warn");
    addHeard(bestText, "ignored");
    learn(true);
    return;
  }

  if (spoken && !pre && best.actions.some((a) => a.type === "add") && voiceUsedUp()) return sayUsedUp(bestText);

  // No wake word: the first item said opens the bill by itself (a doubtful one is added in yellow).
  const waiting = s.session.status === "idle" && !best.actions.some((a) => a.type === "start");
  if (waiting && best.actions.some((a) => a.type === "add")) {
    best = { ...best, actions: [{ type: "start" }, ...best.actions] };
  }

  tickUsed(best.actions);
  const had = snapshot(getState().session.lines);
  const res = applyActions(best.actions);
  toldTotal = Boolean(res.askedTotal);
  if (spoken && res.added) markSpoken(had);
  if (context === "items" && res.added) {
    const a = best.actions.find((x) => x.type === "add");
    if (a?.type === "add") {
      const p = a.item.product;
      itemsBus.emit({ type: "ask", product: p, clear: false }); // shown in the list too
      toast({ kind: "ok", text: `${res.added === 1 ? p.kn || p.name : `${res.added} items`} added to the bill` });
    }
  }
  const anyCheck = best.actions.some((a) => a.type === "add" && !a.item.sure);
  addHeard(bestText, res.added ? (anyCheck ? "check" : "added") : "command", best.missed?.[0]);
  res.feedback.forEach(toast);
  sayMissed(best.missed ?? []);
  // Hotels: "… ಪಾರ್ಸೆಲ್" / "ಇಲ್ಲೇ ತಿಂತಾರೆ", after the items (a per-plate charge counts them)
  const parcel = best.actions.find((a) => a.type === "parcel");
  let parcelDone = false;
  if (parcel && getState().session.status === "active") {
    parcelDone = setParcel(parcel.on);
    if (!parcelDone) toast({ kind: "info", text: "No parcel charge set. Add one in Settings." });
    else toast({ kind: "ok", text: parcel.on ? "Parcel" : "Eating here" });
  }
  const sentence = learn(false);
  // the sound of an item sentence, for training: exported only once its bill is saved as heard
  if (clip && res.added && getState().settings.saveAudio) void saveAudioClip(bestText, clip, sentence).catch(() => {});

  const st = getState().settings;
  if (res.priceChange) emit({ pendingPrice: res.priceChange });
  if (best.actions.some((a) => a.type === "start") && !res.added && st.beep) beep("start");
  else if (res.ended) {
    if (st.beep) beep("end");
    const total = billTotal(getState().session.lines);
    if (st.speakTotal) speak(`ಒಟ್ಟು ${total} ರೂಪಾಯಿ`, `Total ${total} rupees`);
  } else if (res.askedTotal) tellTotal();
  else if (st.beep) {
    // heard without looking: a low tone when something needs a look, a falling one when something came off
    if (anyCheck || best.missed?.length) beep("warn");
    else if (res.added || parcelDone || extended) beep("ok");
    else if (getState().session.lines !== s.session.lines) beep("off");
  }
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
