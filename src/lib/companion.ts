// The companion: what a helper who has stood at this counter for months would know.
//   usualOrder  "Ramesh's usual": what a regular customer takes nearly every time
//   nextItems   what is often bought together with the items on the open bill
//   parseUsual  "ರಮೇಶ್ ಮಾಮೂಲಿ ಹಾಕು" / "Ramesh usual"
// It only counts the shop's own saved bills, on the phone: no internet, no training,
// no voice recordings. It never changes a bill by itself: the shopkeeper asks or taps.
import { keyWords, similarity } from "./kannada";
import { FILLER, findProducts, MAADI, PARCEL_PRODUCT_ID, type ParsedItem } from "./parser";
import type { Bill, BillLine, Customer, Product } from "./types";

/** A customer's habits are read from this many of their latest bills. */
const USUAL_BILLS = 8;
/** What goes together is read from this many of the shop's latest bills. */
const PAIR_BILLS = 600;
/** Two items must have been on this many bills together before one suggests the other. */
const MIN_TOGETHER = 3;

const realLines = (b: Bill) => b.lines.filter((l) => l.productId !== PARCEL_PRODUCT_ID);

/** The same item again, at today's price. Undefined when the shop no longer sells it. */
function itemLike(line: BillLine, products: Map<string, Product>): ParsedItem | undefined {
  const product = products.get(line.productId);
  if (!product) return undefined;
  const base = { product, sure: true, heard: "" };
  if (product.type === "loose") {
    if (!line.byAmount) return { ...base, qty: line.qty, byAmount: false, needsVariant: false };
    // "₹10 worth" stays ₹10 worth. (An item with no price yet keeps the rupees in qty.)
    const rupees = line.rate > 0 ? line.amount : line.qty;
    const price = product.price ?? 0;
    return { ...base, qty: price > 0 ? Math.round((rupees / price) * 1000) / 1000 : rupees, byAmount: true, needsVariant: false };
  }
  const vs = product.variants ?? [];
  const variant = vs.find((v) => v.id === line.variantId) ?? vs.find((v) => v.id === product.defaultVariantId) ?? (vs.length === 1 ? vs[0] : undefined);
  return { ...base, variant, qty: line.qty, byAmount: false, needsVariant: !variant };
}

/** The amount taken most often; on a tie, the latest one. `lines` newest first. */
function typicalLine(lines: BillLine[]): BillLine {
  const seen = new Map<string, { line: BillLine; n: number }>();
  for (const line of lines) {
    const key = line.byAmount ? `rs ${line.rate > 0 ? line.amount : line.qty}` : `${line.variantId ?? "-"} ${line.qty}`;
    const s = seen.get(key);
    if (s) s.n++;
    else seen.set(key, { line, n: 1 });
  }
  let best: { line: BillLine; n: number } | undefined;
  for (const s of seen.values()) if (!best || s.n > best.n) best = s;
  return best!.line;
}

export interface Usual {
  items: ParsedItem[];
  /** usual: bought on at least half of their bills · last: too few bills to tell, so what they took last time */
  kind: "usual" | "last";
}

/** What this customer usually takes, or undefined when they have no earlier bill. */
export function usualOrder(bills: Bill[], products: Product[], customerId: string): Usual | undefined {
  const theirs: Bill[] = [];
  for (let i = bills.length - 1; i >= 0 && theirs.length < USUAL_BILLS; i--) {
    if (bills[i].customerId === customerId && realLines(bills[i]).length) theirs.push(bills[i]);
  }
  if (!theirs.length) return undefined;
  const byId = new Map(products.map((p) => [p.id, p]));

  const lines = new Map<string, BillLine[]>();
  const onBills = new Map<string, number>();
  for (const b of theirs) {
    for (const l of realLines(b)) lines.set(l.productId, [...(lines.get(l.productId) ?? []), l]);
    for (const id of new Set(realLines(b).map((l) => l.productId))) onBills.set(id, (onBills.get(id) ?? 0) + 1);
  }
  const need = Math.max(2, Math.ceil(theirs.length / 2));
  const items = [...onBills]
    .filter(([, n]) => n >= need)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => itemLike(typicalLine(lines.get(id)!), byId))
    .filter((x) => x !== undefined);
  if (items.length) return { items, kind: "usual" };

  const last = realLines(theirs[0]).map((l) => itemLike(l, byId)).filter((x) => x !== undefined);
  return last.length ? { items: last, kind: "last" } : undefined;
}

/**
 * Up to `max` items likely to come next: first what this customer usually takes and
 * hasn't yet, then what the shop's customers often buy with the items on the bill.
 */
export function nextItems(bills: Bill[], products: Product[], lines: BillLine[], customerId?: string, max = 3): ParsedItem[] {
  const have = new Set(lines.map((l) => l.productId).filter((id) => id !== PARCEL_PRODUCT_ID));
  if (!have.size) return [];
  const out: ParsedItem[] = [];
  const usual = customerId ? usualOrder(bills, products, customerId) : undefined;
  if (usual?.kind === "usual") out.push(...usual.items.filter((i) => !have.has(i.product.id)));

  const recent = bills.slice(-PAIR_BILLS);
  const on = new Map<string, number>();
  const together = new Map<string, Map<string, number>>(); // on the bill now → other item → bills with both
  for (const b of recent) {
    const ids = new Set(realLines(b).map((l) => l.productId));
    for (const id of ids) on.set(id, (on.get(id) ?? 0) + 1);
    for (const a of ids) {
      if (!have.has(a)) continue;
      const row = together.get(a) ?? new Map<string, number>();
      for (const o of ids) if (!have.has(o)) row.set(o, (row.get(o) ?? 0) + 1);
      together.set(a, row);
    }
  }
  const score = new Map<string, number>();
  for (const [a, row] of together) {
    for (const [o, n] of row) {
      if (n < MIN_TOGETHER) continue;
      const share = n / on.get(a)!; // of the bills with a, how many also had o
      const lift = share / (on.get(o)! / recent.length); // against how often o sells anyway
      if (share >= 0.5 || (share >= 0.25 && lift >= 1.2)) score.set(o, Math.max(score.get(o) ?? 0, share));
    }
  }
  const byId = new Map(products.map((p) => [p.id, p]));
  const taken = new Set(out.map((i) => i.product.id));
  for (const [id] of [...score].sort((a, b) => b[1] - a[1])) {
    if (out.length >= max) break;
    if (taken.has(id) || !byId.has(id)) continue;
    const sold = recent.flatMap((b) => b.lines.filter((l) => l.productId === id)).reverse();
    const item = itemLike(typicalLine(sold), byId);
    if (item) out.push(item);
  }
  return out.slice(0, max);
}

// ── "Ramesh's usual" by voice ──

const set = (...ws: string[]) => new Set(ws.flatMap(keyWords));
const USUAL = set(
  "usual", "ಯೂಶುವಲ್", "ಯುಶುವಲ್", "ಯೂಶ್ವಲ್", "mamuli", "maamooli", "ಮಾಮೂಲಿ", "mamulu", "ಮಾಮೂಲು", "mamool", "ಮಾಮೂಲ್",
  "yavagalu", "yaavaagaloo", "ಯಾವಾಗಲೂ", "yavaglu", "ಯಾವಾಗ್ಲೂ", "yavagina", "ಯಾವಾಗಿನ", "ಯಾವಾಗಿನಂತೆ", "regular", "ರೆಗ್ಯುಲರ್", "hamesha", "ಹಮೇಶಾ",
);
/** Words that may stand around it: "Ramesh avarige yavagalu tagolodu haaku" */
const AROUND = set(
  "order", "ಆರ್ಡರ್", "list", "ಲಿಸ್ಟ್", "bill", "ಬಿಲ್", "items", "ಐಟಂ", "samanu", "ಸಾಮಾನು", "tagolodu", "ತಗೊಳೋದು", "tagolo", "ತಗೊಳೋ", "tagoluvudu", "ತಗೊಳ್ಳುವುದು",
  "tara", "ತರ", "avara", "ಅವರ", "avarige", "ಅವರಿಗೆ", "avrige", "ಅವ್ರಿಗೆ", "avrdu", "ಅವ್ರದು", "s", "ka", "ki", "wala",
);

/** "rameshge", "rameshana", "rameshanige": the name with a Kannada case ending */
const bareName = (w: string) => w.replace(/(avarige|avrige|avara|anige|inige|nige|ige|ge|ina|ana|na)$/, "").replace(/[aeiou]$/, "");

function sameName(word: string, name: string): boolean {
  if (word === name) return true;
  const n = name.replace(/[aeiou]$/, "");
  const w = word.replace(/[aeiou]$/, "");
  const b = bareName(word);
  if (n.length < 2) return false;
  if (w === n || b === n) return true;
  return n.length >= 5 && Math.max(similarity(w, n), similarity(b, n)) >= 0.8;
}

export type UsualSpeech =
  | { kind: "customer"; customerId: string }
  /** two or more customers have that name */
  | { kind: "which"; customerIds: string[] }
  /** "mamuli haaku" with no name: the customer already on the bill, if any */
  | { kind: "noName" }
  | { kind: "unknown"; name: string };

/** "Ramesh's usual", or null when the sentence is something else (an item, or talk). */
export function parseUsual(text: string, customers: Customer[], products: Product[]): UsualSpeech | null {
  const words = keyWords(text);
  if (!words.some((w) => USUAL.has(w))) return null;
  const free = (w: string) => USUAL.has(w) || AROUND.has(w) || FILLER.has(w) || MAADI.has(w);
  const restOf = (from: number, len: number) => words.filter((w, i) => (i < from || i >= from + len) && !free(w));

  const full: string[] = [];
  const first: string[] = [];
  for (const c of customers) {
    const name = keyWords(c.name);
    if (!name.length) continue;
    const said = (len: number, target: string) => {
      for (let i = 0; i + len <= words.length; i++) {
        if (words.slice(i, i + len).some((w) => USUAL.has(w))) continue;
        if (sameName(words.slice(i, i + len).join(""), target) && !restOf(i, len).length) return true;
      }
      return false;
    };
    if (said(name.length, name.join(""))) full.push(c.id);
    else if (name.length > 1 && !FILLER.has(name[0]) && said(1, name[0])) first.push(c.id);
  }
  const hits = full.length ? full : first;
  if (hits.length === 1) return { kind: "customer", customerId: hits[0] };
  if (hits.length > 1) return { kind: "which", customerIds: hits };

  const rest = restOf(0, 0);
  if (!rest.length) return { kind: "noName" };
  // "mamuli akki kodi" is an item; a longer sentence is talk
  const asks = words.some((w) => (FILLER.has(w) || MAADI.has(w)) && !rest.includes(w));
  if (rest.length > 2 || !asks || rest.some((w) => /\d/.test(w)) || findProducts(words, products).length) return null;
  return { kind: "unknown", name: rest.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") };
}
