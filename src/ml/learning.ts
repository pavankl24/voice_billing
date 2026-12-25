// Learning loop. Every sentence heard on the Bill screen is kept on the phone with
// what happened to the lines it made: confirmed when the bill is saved, corrected
// when the shopkeeper edits a line, removed when they delete it. Exporting turns
// these into training examples for ml/train_nlu.py; the word labels are worked
// out from the FINAL bill (what the shopkeeper accepted), not from the model's
// guess, and a sentence whose labels aren't certain is left out.
//
// Kept: the words heard, item ids and quantities. Not kept: customer names,
// phone numbers, khata or payment talk (only Bill-screen sentences are logged).
import { buildItem, findProducts, readAtoms } from "../lib/parser";
import { isNumberWord, unitOf } from "../lib/numbers";
import { PARCEL_ID } from "../lib/parcel";
import type { BillLine, Product } from "../lib/types";
import { tokenize, type Tag } from "./features";

export interface LineRef {
  lineId: string;
  productId: string;
  qty: number;
  byAmount?: boolean;
  amount?: number;
}

export interface LearnRecord {
  id: string;
  at: number;
  text: string;
  alts: string[];
  tokens: string[];
  source: "model" | "rules";
  modelVersion?: number;
  /** what the model said (for measuring it later) */
  predicted?: { tags: Tag[]; talk: number };
  /** lines this sentence added or changed */
  lines: LineRef[];
  ignored: boolean;
  outcome: "pending" | "confirmed" | "corrected";
  /** the lines as the shopkeeper finally accepted them (removed = deleted by hand) */
  final: (LineRef & { removed?: boolean })[];
}

// ── storage: IndexedDB on the phone, memory in tests ──
const DB = "lekka-learning"; // old name kept so saved data still loads
const MAX_RECORDS = 5000;
let mem: Map<string, LearnRecord> | null = null;

function idb(): Promise<IDBDatabase> | null {
  if (typeof indexedDB === "undefined") return null;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("records", { keyPath: "id" });
      req.result.createObjectStore("audio", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function put(store: "records" | "audio", value: unknown) {
  const db = await idb();
  if (!db) {
    if (store === "records") (mem ??= new Map()).set((value as LearnRecord).id, value as LearnRecord);
    return;
  }
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

async function all<T>(store: "records" | "audio"): Promise<T[]> {
  const db = await idb();
  if (!db) return store === "records" ? ([...(mem ?? new Map()).values()] as T[]) : [];
  return new Promise((res, rej) => {
    const req = db.transaction(store).objectStore(store).getAll();
    req.onsuccess = () => res(req.result as T[]);
    req.onerror = () => rej(req.error);
  });
}

async function clearStore(store: "records" | "audio") {
  const db = await idb();
  if (!db) {
    if (store === "records") mem = new Map();
    return;
  }
  await new Promise<void>((res) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).clear();
    tx.oncomplete = () => res();
  });
}

// In-memory index of recent records so events can find their sentence quickly.
const recent = new Map<string, LearnRecord>();
const byLine = new Map<string, string>(); // lineId → record id

const ref = (l: BillLine): LineRef => ({ lineId: l.id, productId: l.productId, qty: l.qty, byAmount: l.byAmount, amount: l.amount });

/** What the bill looked like before a sentence, to see which lines it made. */
export function snapshot(lines: BillLine[]): Map<string, string> {
  return new Map(lines.map((l) => [l.id, `${l.productId}|${l.qty}|${l.variantId}`]));
}

/** Log one sentence heard on the Bill screen and the lines it added or changed. Returns the record's id. */
export function logSentence(args: {
  text: string;
  alts: string[];
  before: Map<string, string>;
  after: BillLine[];
  ignored: boolean;
  source: "model" | "rules";
  modelVersion?: number;
  predicted?: { tags: Tag[]; talk: number };
  /** the words as the model read them (a joined word is two: "ಒಂದೊಳ್ಳೆ") */
  tokens?: string[];
}): string {
  // the parcel charge line is not something the sentence said: never learned from
  const lines = args.after
    .filter((l) => l.productId !== PARCEL_ID && args.before.get(l.id) !== `${l.productId}|${l.qty}|${l.variantId}`)
    .map(ref);
  const rec: LearnRecord = {
    id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    at: Date.now(),
    text: args.text,
    alts: args.alts.slice(0, 3),
    tokens: args.tokens ?? tokenize(args.text),
    source: args.source,
    modelVersion: args.modelVersion,
    predicted: args.predicted,
    lines,
    ignored: args.ignored,
    outcome: "pending",
    final: lines.map((l) => ({ ...l })),
  };
  recent.set(rec.id, rec);
  for (const l of lines) byLine.set(l.lineId, rec.id);
  if (recent.size > 300) recent.delete(recent.keys().next().value!);
  void put("records", rec).catch(() => {});
  return rec.id;
}

/** The shopkeeper changed a line by hand (item or quantity): that's a correction. */
export function lineCorrected(line: BillLine): void {
  const rec = recent.get(byLine.get(line.id) ?? "");
  if (!rec) return;
  rec.outcome = "corrected";
  rec.final = rec.final.map((f) => (f.lineId === line.id ? { ...ref(line) } : f));
  void put("records", rec).catch(() => {});
}

/** The shopkeeper deleted a line by hand. */
export function lineRemoved(lineId: string): void {
  const rec = recent.get(byLine.get(lineId) ?? "");
  if (!rec) return;
  rec.outcome = "corrected";
  rec.final = rec.final.map((f) => (f.lineId === lineId ? { ...f, removed: true } : f));
  void put("records", rec).catch(() => {});
}

// ── learning the shop's own words ──
let aliasLearner: ((productId: string, heard: string) => void) | null = null;
let productsNow: (() => Product[]) | null = null;

/** voiceController hands in billing.learnAlias and the product list (this file can't import billing). */
export function setAliasLearner(learn: (productId: string, heard: string) => void, products: () => Product[]): void {
  aliasLearner = learn;
  productsNow = products;
}

/**
 * Lines whose name was only a near-miss guess (yellow, e.g. "ಮೊಟ್ಟಿ" → egg) that the
 * shopkeeper confirmed (tapped OK, so no longer yellow) and billed: the heard word is
 * that item's name in this shop. Lines still yellow at saving teach nothing.
 */
export function confirmedNearMisses(lines: BillLine[], catalog: Product[]): { productId: string; heard: string }[] {
  const out: { productId: string; heard: string }[] = [];
  for (const l of lines) {
    if (l.check || !l.heard.trim()) continue;
    const product = catalog.find((p) => p.id === l.productId);
    if (!product) continue;
    const words = tokenize(l.heard);
    const exact = findProducts(words, [product]).some((m) => m.score >= 0.88 && m.len === words.length);
    if (!exact && !out.some((o) => o.productId === l.productId && o.heard === l.heard)) out.push({ productId: l.productId, heard: l.heard });
  }
  return out;
}

/** The bill was saved: every sentence behind its lines is confirmed (unless corrected). */
export function billSaved(lines: BillLine[]): void {
  if (aliasLearner && productsNow) {
    for (const { productId, heard } of confirmedNearMisses(lines, productsNow())) aliasLearner(productId, heard);
  }
  const seen = new Set<string>();
  for (const l of lines) {
    const rec = recent.get(byLine.get(l.id) ?? "");
    if (!rec || seen.has(rec.id)) continue;
    seen.add(rec.id);
    if (rec.outcome === "pending") rec.outcome = "confirmed";
    rec.final = rec.final.map((f) => {
      const now = lines.find((x) => x.id === f.lineId);
      return now ? { ...ref(now) } : f;
    });
    void put("records", rec).catch(() => {});
  }
}

// ── turning records into training examples ──
const NOT = new Set(["beda", "ಬೇಡ", "alla", "ಅಲ್ಲ", "illa", "ಇಲ್ಲ", "byaada", "ಬ್ಯಾಡ", "nahi"].flatMap(tokenize));
const isAmountWord = (w: string) => isNumberWord(w) || Boolean(unitOf(w));

/** Runs of amount words (numbers, fractions, units) as [start, end). */
function amountRuns(tokens: string[]): [number, number][] {
  const runs: [number, number][] = [];
  tokens.forEach((w, i) => {
    if (!isAmountWord(w)) return;
    const last = runs[runs.length - 1];
    if (last && last[1] === i) last[1] = i + 1;
    else runs.push([i, i + 1]);
  });
  return runs;
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/**
 * Word tags for a sentence, from the lines the shopkeeper finally accepted.
 * Returns null when the labels can't be worked out with certainty.
 */
export function autoLabel(rec: LearnRecord, catalog: Product[]): { tokens: string[]; tags: Tag[]; talk: 0 | 1 } | null {
  const tokens = rec.tokens;
  if (!tokens.length || rec.outcome === "pending") return null;
  const finals = rec.final.filter((f) => !f.removed);
  if (!finals.length) return null; // everything deleted: wrong item or talk — not sure which
  const tags: Tag[] = tokens.map(() => "O");
  const runs = amountRuns(tokens);
  const usedRuns = new Set<number>();

  for (const f of finals) {
    const product = catalog.find((p) => p.id === f.productId);
    if (!product) return null;
    const m = findProducts(tokens, [product]).sort((a, b) => b.score - a.score)[0];
    if (!m || tags.slice(m.start, m.start + m.len).some((t) => t !== "O")) return null;
    for (let i = m.start; i < m.start + m.len; i++) tags[i] = i === m.start ? "IB" : "II";

    const value = (r: [number, number]) => {
      const it = buildItem(product, readAtoms(tokens.slice(r[0], r[1])), "", 1);
      return f.byAmount ? it.qty * (product.price ?? 0) : it.qty;
    };
    const want = f.byAmount ? f.amount ?? 0 : f.qty;
    // the amount right after the item (item first) or right before it (amount first),
    // allowing one filler/correction word in between
    const after = runs.map((r, k) => [r, k] as const).filter(([r]) => r[0] >= m.start + m.len && r[0] <= m.start + m.len + 4);
    const before = runs.map((r, k) => [r, k] as const).filter(([r]) => r[1] <= m.start && r[1] >= m.start - 2);
    const hit = [...after].reverse().find(([r, k]) => !usedRuns.has(k) && same(value(r), want)) ?? before.find(([r, k]) => !usedRuns.has(k) && same(value(r), want));
    if (hit) {
      const [r, k] = hit;
      usedRuns.add(k);
      const tag: Tag = r[0] > m.start ? "QP" : "QN";
      for (let i = r[0]; i < r[1]; i++) tags[i] = tag;
      // "akki eradu kg beda, mooru kg maadi": an earlier amount followed by "beda" is the OLD amount
      if (tag === "QP") {
        for (const [r2, k2] of after) {
          if (k2 === k || usedRuns.has(k2) || r2[0] > r[0]) continue;
          if (tokens.slice(r2[1], r[0]).some((w) => NOT.has(w))) {
            usedRuns.add(k2);
            for (let i = r2[0]; i < r2[1]; i++) tags[i] = "OP";
          }
        }
      }
    } else if (!(same(want, 1) && !after.length && !before.length)) {
      return null; // an amount was said but none gives the accepted quantity
    }
  }
  // any amount words not explained by the final bill → labels uncertain
  if (runs.some((_, k) => !usedRuns.has(k))) return null;
  return { tokens, tags, talk: 0 };
}

export interface LearningStats { sentences: number; confirmed: number; corrected: number; usable: number }

export async function learningStats(catalog: Product[]): Promise<LearningStats> {
  const recs = await all<LearnRecord>("records");
  return {
    sentences: recs.length,
    confirmed: recs.filter((r) => r.outcome === "confirmed").length,
    corrected: recs.filter((r) => r.outcome === "corrected").length,
    usable: recs.filter((r) => autoLabel(r, catalog)).length,
  };
}

/** Training file for ml/train_nlu.py --real (one JSON per line). */
export async function exportTrainingData(catalog: Product[]): Promise<string> {
  const recs = (await all<LearnRecord>("records")).sort((a, b) => a.at - b.at);
  const out: string[] = [];
  for (const r of recs) {
    const ex = autoLabel(r, catalog);
    if (!ex) continue;
    out.push(JSON.stringify({ ...ex, src: "shop", outcome: r.outcome, at: r.at, text: r.text, model: r.modelVersion ?? null, predicted: r.predicted?.tags ?? null }));
  }
  return out.join("\n") + (out.length ? "\n" : "");
}

export async function clearLearning(): Promise<void> {
  recent.clear();
  byLine.clear();
  await clearStore("records");
  await clearStore("audio");
}

// ── voice clips (opt-in, for retraining speech recognition) ──
export interface AudioClip {
  id: string;
  at: number;
  text: string;
  mime: string;
  data: Blob;
  /** a billing sentence: its LearnRecord. Missing for an item name said while adding it (its words are certain). */
  rec?: string;
}

/** About 60 MB of recordings; the oldest go first (ids start with the time, so they sort by age). */
const MAX_CLIPS = 600;

/** Keep a voice clip with what was said (only when the shop turned "Save voice clips" on). */
export async function saveAudioClip(text: string, data: Blob, rec?: string): Promise<void> {
  await put("audio", { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), text, mime: data.type, data, ...(rec && { rec }) });
  const db = await idb();
  if (!db) return;
  const store = db.transaction("audio", "readwrite").objectStore("audio");
  const keys = store.getAllKeys();
  keys.onsuccess = () => keys.result.slice(0, -MAX_CLIPS).forEach((k) => store.delete(k));
}

/** Billing sentences count only once their bill was saved without fixing what was heard. */
export function clipsForTraining(clips: AudioClip[], records: LearnRecord[]): AudioClip[] {
  const confirmed = new Set(records.filter((r) => r.outcome === "confirmed").map((r) => r.id));
  return clips.filter((c) => !c.rec || confirmed.has(c.rec));
}

const trainingClips = async () => clipsForTraining(await all<AudioClip>("audio"), await all<LearnRecord>("records"));

/** How many voice clips an export would hold. */
export const audioClipCount = async () => (await trainingClips()).length;

/** Voice clips as JSON lines with base64 audio, for the speech-recognition fine-tuning script. */
export async function exportAudioClips(): Promise<string> {
  const clips = await trainingClips();
  const rows = await Promise.all(
    clips.map(async (c) => {
      const buf = new Uint8Array(await c.data.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return JSON.stringify({ id: c.id, at: c.at, text: c.text, mime: c.mime, audio_base64: btoa(bin) });
    }),
  );
  return rows.join("\n") + (rows.length ? "\n" : "");
}

export async function trimOld(): Promise<void> {
  const recs = await all<LearnRecord>("records");
  if (recs.length <= MAX_RECORDS) return;
  const keep = recs.sort((a, b) => b.at - a.at).slice(0, MAX_RECORDS);
  await clearStore("records");
  for (const r of keep) await put("records", r);
}
