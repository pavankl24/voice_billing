// Turns one spoken utterance into billing actions.
//   "eradu kg sakkare ondu packet haalu"  → add Sugar 2 kg, add Milk 1 × 500 ml
//   "hattu rupayi kothambari"             → add Coriander worth ₹10
//   "ondu cothas coffee"                  → add Coffee, ask 250 g or 500 g
//   "sakkare tegi" / "cancel"             → remove sugar / remove last line
//   "sakkare bele nalavattaidu maadi"     → set sugar price to ₹45
//   "Lekka, bill shuru" / "bill mugisi"   → start / end the billing session
// Anything that is not about billing (talk with customers) is ignored.
import { clean, keyWords, similarity } from "./kannada";
import { isNumberWord, readNumber, unitOf, type UnitWord } from "./numbers";
import type { Product, Variant } from "./types";

export interface ParsedItem {
  product: Product;
  variant?: Variant;
  /** kg/litre for loose items, packets for packed items */
  qty: number;
  byAmount: boolean;
  /** false when the match was uncertain or a pack size must still be chosen */
  sure: boolean;
  needsVariant: boolean;
  /** sound-key text of the words that matched the product (for learning) */
  heard: string;
}

export type Action =
  | { type: "start" }
  | { type: "end" }
  | { type: "hold" }
  | { type: "undo" }
  | { type: "clear" }
  | { type: "add"; item: ParsedItem }
  | { type: "remove"; product: Product }
  | { type: "setQty"; item: ParsedItem }
  | { type: "setPrice"; product: Product; variant?: Variant; price: number };

export interface ParseResult {
  actions: Action[];
  /** true when nothing in the utterance was about billing */
  ignored: boolean;
  words: string[];
}

const k = (w: string) => keyWords(w).join("");
const set = (...ws: string[]) => new Set(ws.map(k));

// "Hey Lekka" — the recogniser may spell it several ways
export const WAKE = set("lekka", "ಲೆಕ್ಕ", "leka", "lekha", "ಲೇಖ", "ಲೆಕ", "lakka", "ಲಕ್ಕ", "ಲೆಕ್ಕಾ", "ಲೇಖಾ", "lekke", "ಲೆಕ್ಕೆ");
// The Kannada recogniser often glues "Hey Lekka" into one word ("ಹೇಲೆಕ್ಕ", "ಹೈಲೆಕ್ಕ")
// or bends the vowels ("ಏ ಲಕ್ಕ"). Accept those shapes, but only at the start of a
// sentence, so ordinary talk that happens to contain them doesn't open a bill.
// Heard on a real phone: "ಯಲಕ್ಕ" (yalaka), "ಏಲಕ್ಕಿ" (elaki). Pattern = optional
// "hey"-like start (he / hai / hi / e / ya / ye) + l + a|e + k + a|e|i.
const WAKE_SHAPE = /^(h?e[iy]?|h?ai|hi|a[iy]|y[aei][iy]?)?l[ae]k[aei]?$/;

/** Positions of words that sound like "Hey Lekka" near the start of the sentence. */
export function wakeSpots(words: string[]): number[] {
  const spots = words.flatMap((w, i) => (WAKE.has(w) ? [i] : []));
  words.slice(0, 3).forEach((w, i) => {
    if (WAKE_SHAPE.test(w) && !spots.includes(i)) spots.push(i);
  });
  if (words.length >= 2 && WAKE_SHAPE.test(words[0] + words[1])) spots.push(0, 1);
  return spots;
}
export function hasWake(words: string[]): boolean {
  return wakeSpots(words).length > 0;
}
const BILL = set("bill", "ಬಿಲ್", "bil", "billing", "ಬಿಲ್ಲಿಂಗ್", "billu", "ಬಿಲ್ಲು");
const START = set("shuru", "ಶುರು", "start", "ಸ್ಟಾರ್ಟ್", "hosa", "ಹೊಸ", "open", "suru", "aarambha", "ಆರಂಭ");
const END = set("mugisi", "ಮುಗಿಸಿ", "mugitu", "ಮುಗಿತು", "mugsi", "mugiyitu", "finish", "done", "close", "end");
const TOTAL = set("total", "ಟೋಟಲ್", "totalu");
const HOLD = set("hold", "ಹೋಲ್ಡ್");
const CANCEL = set("cancel", "ಕ್ಯಾನ್ಸಲ್", "kyansal", "undo");
const REMOVE = set("tegi", "ತೆಗಿ", "tegiri", "tegeyiri", "ತೆಗೆಯಿರಿ", "tegdu", "tegedu", "ತೆಗೆದು", "beda", "ಬೇಡ", "remove", "delete");
export const MAADI = set("maadi", "ಮಾಡಿ", "madi", "maadu", "ಮಾಡು", "make");
export const PRICE = set("bele", "ಬೆಲೆ", "rate", "ರೇಟ್", "price", "dara", "ದರ");

export const COMMAND_WORDS = new Set([...WAKE, ...BILL, ...START, ...END, ...TOTAL, ...HOLD, ...CANCEL, ...REMOVE, ...MAADI, ...PRICE]);

export interface Match {
  product: Product;
  start: number;
  len: number;
  score: number;
}

const aliasCache = new WeakMap<Product, string[][]>();
function aliasKeys(p: Product): string[][] {
  let a = aliasCache.get(p);
  if (!a) {
    a = [...p.aliases, p.name].map(keyWords).filter((x) => x.length > 0);
    aliasCache.set(p, a);
  }
  return a;
}

/** Call after a product's aliases change so the new alias is used. */
export function forgetAliases(p: Product) {
  aliasCache.delete(p);
}

export function findProducts(words: string[], catalog: Product[]): Match[] {
  const candidates: Match[] = [];
  for (const product of catalog) {
    for (const alias of aliasKeys(product)) {
      const aliasJoined = alias.join("");
      const aliasSet = new Set(alias);
      // try windows of the alias length and ±1 (speech may split or join words)
      for (const len of new Set([alias.length, alias.length + 1, Math.max(1, alias.length - 1)])) {
        for (let i = 0; i + len <= words.length; i++) {
          const win = words.slice(i, i + len);
          if (win.some((w) => (isNumberWord(w) || COMMAND_WORDS.has(w) || unitOf(w)) && !aliasSet.has(w))) continue;
          const joined = win.join("");
          let score: number;
          // short names must match exactly ("maga" in chat must not become "maggi")
          if (aliasJoined.length <= 4 || joined.length <= 4) score = joined === aliasJoined ? 1 : 0;
          else score = similarity(joined, aliasJoined);
          if (len !== alias.length) score -= 0.04; // prefer exact word counts
          if (score >= 0.75) candidates.push({ product, start: i, len, score });
        }
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score || b.len - a.len);
  const taken = new Array(words.length).fill(false);
  const picked: Match[] = [];
  for (const c of candidates) {
    let free = true;
    for (let j = c.start; j < c.start + c.len; j++) if (taken[j]) free = false;
    if (!free) continue;
    for (let j = c.start; j < c.start + c.len; j++) taken[j] = true;
    picked.push(c);
  }
  return picked.sort((a, b) => a.start - b.start);
}

export interface Atom {
  value: number;
  unit?: UnitWord;
}

export function readAtoms(words: string[]): Atom[] {
  const atoms: Atom[] = [];
  for (let i = 0; i < words.length; ) {
    const n = readNumber(words, i);
    if (n) {
      const u = words[i + n.len] !== undefined ? unitOf(words[i + n.len]) : undefined;
      atoms.push({ value: n.value, unit: u });
      i += n.len + (u ? 1 : 0);
      continue;
    }
    const u = unitOf(words[i]);
    if (u) atoms.push({ value: 1, unit: u }); // "kg sakkare" = 1 kg
    i++;
  }
  return atoms;
}

const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

export function buildItem(product: Product, atoms: Atom[], heard: string, score: number): ParsedItem {
  const sure = score >= 0.88;
  if (product.type === "loose") {
    const price = product.price ?? 0;
    const money = atoms.find((a) => a.unit === "rs");
    if (money && price > 0) {
      return { product, qty: round(money.value / price), byAmount: true, sure, needsVariant: false, heard };
    }
    const measured = atoms.find((a) => a.unit && a.unit !== "rs");
    let qty = 1;
    if (measured) qty = measured.unit === "g" || measured.unit === "ml" ? measured.value / 1000 : measured.value;
    else if (atoms[0]) qty = atoms[0].value;
    return { product, qty: round(qty), byAmount: false, sure, needsVariant: false, heard };
  }

  const variants = product.variants ?? [];
  let variant: Variant | undefined;
  let qty = 1;
  let packsFromSize: number | undefined;

  const sizeAtom = atoms.find((a) => a.unit === "g" || a.unit === "ml" || a.unit === "kg" || a.unit === "l");
  if (sizeAtom) {
    const size = sizeAtom.unit === "kg" || sizeAtom.unit === "l" ? sizeAtom.value * 1000 : sizeAtom.value;
    variant = variants.find((v) => v.size === size);
    if (!variant) {
      // "eradu kg uppu" with only a 1 kg pack → 2 packets of 1 kg
      const fits = variants.filter((v) => v.size > 0 && size % v.size === 0);
      if (fits.length === 1) {
        variant = fits[0];
        packsFromSize = size / fits[0].size;
      }
    }
  }
  const money = atoms.find((a) => a.unit === "rs");
  if (!variant && money) {
    variant = variants.find((v) => v.price === money.value);
    if (!variant && variants.length === 1 && variants[0].price > 0) {
      packsFromSize = Math.max(1, Math.round(money.value / variants[0].price));
    }
  }
  const count = atoms.find((a) => a !== sizeAtom && a !== money && (!a.unit || a.unit === "packet" || a.unit === "piece" || a.unit === "dozen"));
  if (count) qty = count.unit === "dozen" ? count.value * 12 : count.value;
  else if (packsFromSize) qty = packsFromSize;

  let needsVariant = false;
  if (!variant) {
    if (variants.length === 1) variant = variants[0];
    else if (product.defaultVariantId && !sizeAtom) variant = variants.find((v) => v.id === product.defaultVariantId);
    else needsVariant = true;
  }
  return { product, variant, qty: round(qty, 2), byAmount: false, sure: sure && !needsVariant, needsVariant, heard };
}

export function parseUtterance(text: string, catalog: Product[]): ParseResult {
  const words = keyWords(text);
  const has = (s: Set<string>) => words.some((w) => s.has(w));
  const actions: Action[] = [];

  let matches = findProducts(words, catalog);
  // "ಏಲಕ್ಕಿ" is both cardamom and how the phone hears "Hey Lekka". Said alone
  // (no quantity anywhere) it is the wake word; "ನೂರು ಗ್ರಾಂ ಏಲಕ್ಕಿ" stays cardamom.
  const spots = wakeSpots(words);
  const hasQty = words.some((w) => isNumberWord(w) || unitOf(w));
  if (spots.length && !hasQty) {
    matches = matches.filter((m) => !spots.some((i) => i >= m.start && i < m.start + m.len));
  }
  const used = new Array(words.length).fill(false);
  for (const m of matches) for (let j = m.start; j < m.start + m.len; j++) used[j] = true;
  const free = words.filter((_, i) => !used[i]);
  const freeHas = (s: Set<string>) => free.some((w) => s.has(w));

  const wantsStart = spots.length > 0 || (has(BILL) && has(START));
  const wantsEnd = (has(BILL) && has(END)) || has(TOTAL);
  if (wantsStart) actions.push({ type: "start" });

  if (matches.length === 0) {
    if (has(HOLD)) actions.push({ type: "hold" });
    else if (has(CANCEL)) actions.push({ type: has(BILL) ? "clear" : "undo" });
    if (wantsEnd) actions.push({ type: "end" });
    return { actions, ignored: actions.length === 0, words };
  }

  // Remove: "sakkare tegi", "haalu beda"
  if (freeHas(REMOVE) || freeHas(CANCEL)) {
    for (const m of matches) actions.push({ type: "remove", product: m.product });
    if (wantsEnd) actions.push({ type: "end" });
    return { actions, ignored: false, words };
  }

  // Change price or quantity: "sakkare bele nalavattaidu maadi", "haalu mooru maadi"
  if (matches.length === 1 && freeHas(MAADI)) {
    const m = matches[0];
    const atoms = readAtoms(free);
    const heard = words.slice(m.start, m.start + m.len).join(" ");
    if (freeHas(PRICE)) {
      const num = atoms.find((a) => !a.unit || a.unit === "rs");
      const sized = buildItem(m.product, atoms.filter((a) => a !== num), heard, m.score);
      if (num) actions.push({ type: "setPrice", product: m.product, variant: sized.variant, price: num.value });
    } else if (atoms.length) {
      actions.push({ type: "setQty", item: buildItem(m.product, atoms, heard, m.score) });
    }
    if (actions.length) return { actions, ignored: false, words };
  }

  // Add items. Kannada usually puts quantity first ("eradu kg sakkare");
  // if the sentence starts with a product name, quantity comes after it.
  const itemFirst = matches[0].start === 0;
  matches.forEach((m, idx) => {
    let from: number, to: number;
    if (itemFirst) {
      from = m.start + m.len;
      to = idx + 1 < matches.length ? matches[idx + 1].start : words.length;
    } else {
      from = idx === 0 ? 0 : matches[idx - 1].start + matches[idx - 1].len;
      to = m.start;
    }
    let atoms = readAtoms(words.slice(from, to));
    if (!itemFirst && idx === matches.length - 1 && atoms.length === 0) {
      atoms = readAtoms(words.slice(m.start + m.len)); // "sakkare eradu kg" at the end
    }
    const heard = words.slice(m.start, m.start + m.len).join(" ");
    actions.push({ type: "add", item: buildItem(m.product, atoms, heard, m.score) });
  });
  if (has(HOLD)) actions.push({ type: "hold" });
  if (wantsEnd) actions.push({ type: "end" });
  return { actions, ignored: false, words };
}

const STOP = set("stop", "ಸ್ಟಾಪ್", "nillisu", "ನಿಲ್ಲಿಸು", "nillisi", "ನಿಲ್ಲಿಸಿ", "off", "ಆಫ್", "band", "ಬಂದ್", "sako", "ಸಾಕು", "saaku");
const MIC = set("mic", "ಮೈಕ್", "maik", "listening", "kelu", "ಕೇಳು");
// Said entirely on its own, these also pause the mic: the phone often misses
// "Lekka" and hears only "stop". ("saaku" alone is left out on purpose:
// customers say "saaku" — "that's enough" — all day.)
const BARE_STOP = set("stop", "ಸ್ಟಾಪ್", "nillisu", "ನಿಲ್ಲಿಸು", "nillisi", "ನಿಲ್ಲಿಸಿ");

/**
 * Stop word: "Lekka stop" · "Lekka nillisu" · "mic off" · "Hey Lekka saaku",
 * or just "stop" / "nillisu" as the whole phrase. In a longer sentence a stop
 * word needs the wake word (or "mic"), so "bus stop alli" doesn't pause it.
 */
export function isStopCommand(text: string): boolean {
  const words = keyWords(text);
  if (!words.length) return false;
  if (words.length <= 2 && words.every((w) => BARE_STOP.has(w))) return true;
  const has = (s: Set<string>) => words.some((w) => s.has(w));
  return has(STOP) && (hasWake(words) || has(MIC));
}

export type PayMethod = "cash" | "upi" | "credit";

const CASH = set("cash", "ಕ್ಯಾಶ್", "kyash", "nagadu", "ನಗದು", "duddu");
const UPI = set("upi", "ಯುಪಿಐ", "yupiai", "phonepe", "gpay", "paytm", "scan", "ಸ್ಕ್ಯಾನ್", "online", "qr");
const CREDIT = set("khata", "ಖಾತೆ", "khatege", "ಖಾತೆಗೆ", "saala", "ಸಾಲ", "saaladalli", "udhaar", "udhari", "credit", "lekkakke", "loan");
const GAVE = set("kottru", "kottaru", "kotru", "ಕೊಟ್ರು", "ಕೊಟ್ಟರು", "ಕೊಟ್ಟರೆ", "kottare", "paid", "received", "bantu", "ಬಂತು");
const NOT_NAME = new Set([...set("baaki", "ಬಾಕಿ", "ulidaddu", "ಉಳಿದದ್ದು", "rest", "balance", "ella", "full", "haaku", "haaki"), ...CASH, ...UPI, ...GAVE]);

export interface PaymentSpeech {
  /** how the paid part was paid; "credit" = whole bill on khata */
  method: PayMethod;
  /** amount actually received now; the rest of the bill goes to khata */
  amount?: number;
  /** customer for the khata part */
  name?: string;
}

/**
 * In the payment step:
 *   "cash" · "UPI" · "Ramesh khatege haaku"
 *   "saavira cash, baaki Ramesh khatege"  → ₹1000 cash, rest on Ramesh's khata
 *   "aidu nooru UPI kottru"               → ₹500 by UPI, rest on khata
 */
export function parsePayment(text: string): PaymentSpeech | null {
  const words = keyWords(text);
  const plain = clean(text).split(" "); // same positions as words, original spelling
  const has = (s: Set<string>) => words.some((w) => s.has(w));
  const ci = words.findIndex((w) => CREDIT.has(w));
  let name: string | undefined;
  for (let j = ci - 1; ci > 0 && j >= 0; j--) {
    if (NOT_NAME.has(words[j]) || isNumberWord(words[j]) || unitOf(words[j])) continue;
    name = plain[j];
    break;
  }

  let amount: number | undefined;
  for (let j = 0; j < words.length; j++) {
    const n = readNumber(words, j);
    if (n) {
      amount = n.value;
      break;
    }
  }
  const saysMoney = has(CASH) || has(UPI) || has(GAVE) || words.some((w) => unitOf(w) === "rs");
  if (amount !== undefined && amount > 0 && saysMoney) {
    return { method: has(UPI) ? "upi" : "cash", amount, name };
  }
  if (ci >= 0) return { method: "credit", name };
  if (has(UPI)) return { method: "upi" };
  if (has(CASH)) return { method: "cash" };
  return null;
}
