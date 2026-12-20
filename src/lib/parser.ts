// Turns one spoken utterance into billing actions.
//   "eradu kg sakkare ondu packet haalu"  → add Sugar 2 kg, add Milk 1 × 500 ml
//   "hattu rupayi kothambari"             → add Coriander worth ₹10
//   "ondu cothas coffee"                  → add Coffee, ask 250 g or 500 g
//   "sakkare tegi" / "cancel"             → remove sugar / remove last line
//   "sakkare bele nalavattaidu maadi"     → set sugar price to ₹45
//   "bill shuru" / "bill mugisi" → start / end the billing session (the first item said also opens a bill)
//   "ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ ಪಾರ್ಸೆಲ್"   → add both, parcel on (hotels)
//   "ಹಾಫ್ ಮೀಲ್ಸ್" / "ಎರಡು ಫುಲ್ ಮೀಲ್ಸ್"       → the half / full plate
//   "ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ"     → rice one kg MORE (a change, not a new amount)
// Anything that is not about billing (talk with customers) is ignored.
import { clean, keyWords, looseForm, looseKey, similarity } from "./kannada";
import { countKind, isFullWord, isHalfWord, isNumberWord, isSquareWord, readNumber, SIZE_UNITS, unitOf, type CountKind, type UnitWord } from "./numbers";
import { hasSize, pickVariant } from "./measures";
import type { BillLine, Product, Variant } from "./types";

/** The bill line a hotel's parcel charge is kept on (PARCEL_ID in parcel.ts): never an item to match or change. */
export const PARCEL_PRODUCT_ID = "parcel-charge";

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
  /** the name was a near miss ("ಮೊಟ್ಟಿ" for ಮೊಟ್ಟೆ): a guess for the shopkeeper to confirm */
  fuzzy?: boolean;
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
  /** "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" — a new amount for the last line, no item named */
  | { type: "setLastQty"; atoms: Atom[] }
  | { type: "setPrice"; product: Product; variant?: Variant; price: number }
  /**
   * "ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ" (+1 kg) · "ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ" (−½ kg):
   * a change by an amount. No product: the last line ("ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ").
   * resolveChanges() turns it into add / setQty / remove against the open bill.
   */
  | { type: "changeQty"; product?: Product; atoms: Atom[]; sign: 1 | -1; heard: string; sure: boolean }
  /** Hotels: "ಪಾರ್ಸೆಲ್" / "ಕಟ್ಟಿ ಕೊಡಿ" (on) · "ಇಲ್ಲೇ ತಿಂತಾರೆ" / "parcel beda" (off). See parcel.ts */
  | { type: "parcel"; on: boolean };

export interface ParseResult {
  actions: Action[];
  /** true when nothing in the utterance was about billing */
  ignored: boolean;
  words: string[];
}

const k = (w: string) => keyWords(w).join("");
const set = (...ws: string[]) => new Set(ws.map(k));

const BILL = set("bill", "ಬಿಲ್", "bil", "billing", "ಬಿಲ್ಲಿಂಗ್", "billu", "ಬಿಲ್ಲು");
const START = set("shuru", "ಶುರು", "start", "ಸ್ಟಾರ್ಟ್", "hosa", "ಹೊಸ", "open", "suru", "aarambha", "ಆರಂಭ");
const END = set("mugisi", "ಮುಗಿಸಿ", "mugitu", "ಮುಗಿತು", "mugsi", "mugiyitu", "finish", "done", "close", "end");
const TOTAL = set("total", "ಟೋಟಲ್", "totalu");
const HOLD = set("hold", "ಹೋಲ್ಡ್");
const CANCEL = set("cancel", "ಕ್ಯಾನ್ಸಲ್", "kyansal", "undo");
// "don't want / remove" — standard, North Karnataka (byaada, olle), Hindi/Dakhni (nako, hatao)
const REMOVE = set(
  "tegi", "ತೆಗಿ", "tegiri", "tegeyiri", "ತೆಗೆಯಿರಿ", "tegdu", "tegedu", "ತೆಗೆದು", "beda", "ಬೇಡ", "bedi", "ಬೇಡಿ", "remove", "delete",
  "byaada", "byada", "ಬ್ಯಾಡ", "ಬ್ಯಾಡಾ", "bekagilla", "ಬೇಕಾಗಿಲ್ಲ", "olle", "ಒಲ್ಲೆ", "nako", "nakko", "ನಕೋ", "hatao", "ಹಟಾವೋ",
  // said in one breath: "ತೆಗೆದುಬಿಡು", "ತೆಗಿಬಿಡು", "ತೆಗೆದುಹಾಕಿ"
  "tegedubidu", "ತೆಗೆದುಬಿಡು", "tegdubidu", "ತೆಗ್ದುಬಿಡು", "tegibidu", "ತೆಗಿಬಿಡು", "tegeduhaaki", "ತೆಗೆದುಹಾಕಿ", "tegedbidi", "ತೆಗೆದ್ಬಿಡಿ",
);
/** "not that": "mooru kg alla, eradu kg" — the amount after "alla" counts */
const ALLA = set("alla", "ಅಲ್ಲ", "illa", "ಇಲ್ಲ", "nahi", "ನಹೀ");
/**
 * Words that carry no meaning for the bill ("give", "please", "brother"…). A
 * sentence that names an item but has no amount is billing only if every other
 * word is one of these ("uppu kodi"); otherwise it is talk ("haalu innu bandilla").
 */
export const FILLER = set(
  "kodi", "kodu", "kodri", "kodla", "kodappa", "kodamma", "korle", "ಕೊಡಿ", "ಕೊಡು", "ಕೊಡ್ರಿ", "ಕೊಡ್ಲಾ", "ಕೊಡ್ಲಿ",
  "haaki", "haku", "haakri", "haakappa", "ಹಾಕಿ", "ಹಾಕ್ರಿ", "beku", "bekri", "ಬೇಕು", "ಬೇಕ್ರಿ",
  "swalpa", "solpa", "ಸ್ವಲ್ಪ", "please", "pls", "anna", "ಅಣ್ಣ", "amma", "ಅಮ್ಮ", "appa", "ಅಪ್ಪ", "akka", "ಅಕ್ಕ",
  "sir", "ಸರ್", "madam", "ಮೇಡಂ", "guru", "ಗುರು", "bhai", "boss", "dena", "dedo", "chahiye",
  "matte", "ಮತ್ತೆ", "mattu", "ಮತ್ತು", "and", "aur", "also", "kooda", "ಕೂಡ", "inn", "innond", "ಇನ್ನೊಂದು",
  "ashte", "ಅಷ್ಟೇ", "saaku", "ಸಾಕು", "sari", "ಸರಿ", "ok", "okay", "hey", "ಹೇ", "nanna", "ನನ್ನ", "nange", "ನಂಗೆ", "nanage", "ನನಗೆ",
  // casual "give / put" the way people talk at the counter: "ಕೊಡಪ್ಪ", "ಹಾಕ್ಬಿಡು", "ಕೊಡೋ", "ತಗೊಂಡು ಬಾ"
  "ಕೊಡಪ್ಪ", "ಕೊಡಮ್ಮ", "kodo", "ಕೊಡೋ", "kodbidu", "ಕೊಡ್ಬಿಡು", "kodbidi", "ಕೊಡ್ಬಿಡಿ", "kodsi", "ಕೊಡ್ಸಿ", "haaku", "ಹಾಕು", "haako", "ಹಾಕೋ",
  "haakbidu", "ಹಾಕ್ಬಿಡು", "haakbidi", "ಹಾಕ್ಬಿಡಿ", "ಹಾಕಪ್ಪ", "tagondu", "ತಗೊಂಡು", "tagond", "ತಗೊಂಡ್", "tandu", "ತಂದು", "kodtira", "ಕೊಡ್ತೀರಾ",
  // "the same" / "that" ("ಅದೇ ಅಕ್ಕಿ"), "like this" ("ಹಿಂಗೆ ಮಾಡಿ"), "they say" ("ಬೇಡ ಅಂತೆ"), "leave it"
  "ade", "ಅದೇ", "adhe", "adu", "ಅದು", "adanne", "ಅದನ್ನೇ", "adanna", "ಅದನ್ನ", "adannu", "ಅದನ್ನು", "same", "vahi",
  "hinge", "ಹಿಂಗೆ", "hige", "ಹೀಗೆ", "heege", "ante", "ಅಂತೆ", "anta", "ಅಂತ", "bidu", "ಬಿಡು", "bidi", "ಬಿಡಿ",
  // "ಎಲ್ಲಾ ಪಾರ್ಸೆಲ್" (all of it), "ಬೇಗ" (quickly)
  "ella", "ಎಲ್ಲಾ", "ಎಲ್ಲ", "all", "bega", "ಬೇಗ",
);
/** "more": ಜಾಸ್ತಿ / ಇನ್ನೊಂದು / ಇನ್ನು / more / extra — the amount said is added to what is on the bill */
export const MORE = set(
  "jaasti", "jasti", "ಜಾಸ್ತಿ", "jyaasti", "ಜ್ಯಾಸ್ತಿ", "hechchu", "ಹೆಚ್ಚು", "hecchu", "innondu", "ಇನ್ನೊಂದು", "innond", "ಇನ್ನೊಂದ್",
  "innu", "ಇನ್ನು", "ಇನ್ನೂ", "inn", "mattondu", "ಮತ್ತೊಂದು", "more", "extra", "ಎಕ್ಸ್ಟ್ರಾ", "zyada", "jyada", "ಜ್ಯಾದಾ", "serisi", "ಸೇರಿಸಿ",
);
/** "one more" said without an amount: ಇನ್ನೊಂದು = +1 */
const ONE_MORE = set("innondu", "ಇನ್ನೊಂದು", "innond", "ಇನ್ನೊಂದ್", "mattondu", "ಮತ್ತೊಂದು");
/** "less": ಕಮ್ಮಿ / ಕಡಿಮೆ / less — the amount said is taken off */
export const LESS = set("kammi", "ಕಮ್ಮಿ", "kadime", "ಕಡಿಮೆ", "kadme", "ಕಡ್ಮೆ", "less", "kam", "ಕಮ್");
export const MAADI = set(
  "maadi", "ಮಾಡಿ", "madi", "maadu", "ಮಾಡು", "make", "maado", "ಮಾಡೋ", "maadri", "ಮಾಡ್ರಿ", "maadbidu", "ಮಾಡ್ಬಿಡು", "maadbidi", "ಮಾಡ್ಬಿಡಿ",
);
export const PRICE = set("bele", "ಬೆಲೆ", "rate", "ರೇಟ್", "price", "dara", "ದರ");

/** Command and amount words for the recogniser's biasing list (Android 13+), as people say them. */
export const COMMAND_HINTS = [
  "ಬಿಲ್ ಮುಗಿಸಿ", "ಟೋಟಲ್", "ಕ್ಯಾನ್ಸಲ್", "ಹೋಲ್ಡ್", "ಬೇಡ", "ತೆಗಿ", "ಮಾಡಿ",
  "ಬೆಲೆ", "ಕೆಜಿ", "ಅರ್ಧ", "ಕಾಲು", "ಮುಕ್ಕಾಲು", "ಒಂದೂವರೆ", "ಗ್ರಾಂ", "ಲೀಟರ್", "ಪ್ಯಾಕೆಟ್", "ರೂಪಾಯಿ", "ಕ್ಯಾಶ್", "ಯುಪಿಐ", "ಖಾತೆಗೆ",
  "ಜಾಸ್ತಿ", "ಕಮ್ಮಿ", "ಇನ್ನೊಂದು", "ಪ್ಲೇಟ್", "ಹಾಫ್", "ಫುಲ್", "ಪಾರ್ಸೆಲ್",
];

// ── parcel (hotels) ──
// "ಪಾರ್ಸೆಲ್" · "parcel maadi" · "ಕಟ್ಟಿ ಕೊಡಿ" · "take away" · "packing" → parcel on;
// "ಇಲ್ಲೇ ತಿಂತಾರೆ" · "eat here" · "dine in" · "parcel beda" → off.
const PARCEL = set(
  "parcel", "parsel", "parsal", "ಪಾರ್ಸೆಲ್", "ಪಾರ್ಸಲ್", "ಪಾರ್ಸೆಲ್ಲು", "ಪಾರ್ಸಲ್ಲು", "parcelu", "parsalu", "ಪಾರ್ಸೆಲ", "takeaway", "ಟೇಕ್ಅವೇ",
  "packing", "ಪ್ಯಾಕಿಂಗ್", "kattikodi", "ಕಟ್ಟಿಕೊಡಿ", "kattkodi", "ಕಟ್ಕೊಡಿ", "ಕಟ್ಟ್ಕೊಡಿ", "kattbidi", "ಕಟ್ಬಿಡಿ",
);
/** "ಕಟ್ಟಿ" / "ಕಟ್ಟು" (wrap) mean parcel only before a give word: "ಕಟ್ಟಿ ಕೊಡಿ". ("ಒಂದು ಕಟ್ಟು ಕೊತ್ತಂಬರಿ" is a bunch.) */
const WRAP = set("katti", "ಕಟ್ಟಿ", "kattu", "ಕಟ್ಟು", "kattri", "ಕಟ್ರಿ");
const HERE = set("ille", "ಇಲ್ಲೇ", "illi", "ಇಲ್ಲಿ", "illey", "here", "ಇಲ್ಲೆ");
const EAT = /^(tin|tinn|tint|tinu|eat|kaa|khaa)/;
const DINE = set("dine", "ಡೈನ್", "dining", "ಡೈನಿಂಗ್", "dinein");

/**
 * Parcel words in a sentence: on / off and which words they are (so they are not read
 * as items, amounts or "remove": "parcel beda" turns parcel off, it removes nothing).
 */
export function parcelCommand(words: string[]): { on?: boolean; taken: boolean[] } {
  const taken = words.map(() => false);
  let on: boolean | undefined;
  const give = (w: string | undefined) => w !== undefined && (FILLER.has(w) || MAADI.has(w));
  words.forEach((w, i) => {
    let hit = PARCEL.has(w) || (w === k("take") && words[i + 1] === k("away"));
    // "ಕೊತ್ತಂಬರಿ ಒಂದು ಕಟ್ಟು ಕೊಡಿ" = one bunch, not "wrap it": a number before it makes it a bunch
    const bunch = i > 0 && isNumberWord(words[i - 1]);
    if (WRAP.has(w) && !bunch && (give(words[i + 1]) || words.length === 1)) hit = true;
    if (!hit) return;
    taken[i] = true;
    if (w === k("take")) taken[i + 1] = true;
    on = on ?? true;
    // "parcel beda" / "parcel alla" / "ಪಾರ್ಸೆಲ್ ಅಣ್ಣ ಬೇಡ": off (the "no" goes with the parcel, not an item)
    const no = (x: string | undefined) => x !== undefined && (REMOVE.has(x) || ALLA.has(x) || CANCEL.has(x));
    const j = no(words[i + 1]) ? i + 1 : words[i + 1] !== undefined && FILLER.has(words[i + 1]) && no(words[i + 2]) ? i + 2 : -1;
    if (j > 0) {
      for (let x = i + 1; x <= j; x++) taken[x] = true;
      on = false;
    }
    // "parcel maadi" / "ಕಟ್ಟಿ ಕೊಡಿ": the give word goes with the parcel
    if (give(words[i + 1]) && !taken[i + 1]) taken[i + 1] = true;
  });
  // "ಇಲ್ಲೇ ತಿಂತಾರೆ" (they eat here) · "eat here" · "dine in"
  words.forEach((w, i) => {
    const next = words[i + 1];
    if (HERE.has(w) && next !== undefined && EAT.test(next)) {
      taken[i] = taken[i + 1] = true;
      on = false;
    } else if ((w === k("eat") && next !== undefined && HERE.has(next)) || DINE.has(w)) {
      taken[i] = true;
      if (next !== undefined && (HERE.has(next) || next === "in")) taken[i + 1] = true;
      on = false;
    }
  });
  return { on, taken };
}

export const COMMAND_WORDS = new Set([...BILL, ...START, ...END, ...TOTAL, ...HOLD, ...CANCEL, ...REMOVE, ...MAADI, ...PRICE]);

/** Words that are never (part of) an item name unless the name itself has them */
const notName = (w: string) =>
  isNumberWord(w) || COMMAND_WORDS.has(w) || Boolean(unitOf(w)) || FILLER.has(w) || MORE.has(w) || LESS.has(w) || isFullWord(w) || PARCEL.has(w);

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

/** "akinu" is "aki" + -nu; "halanu" is "halu" + -annu (sound keys) */
function withEnding(word: string, name: string): boolean {
  const stem = word.replace(/(anu|ana|nu|na|du)$/, "");
  if (stem === word || stem.length < 2) return false;
  const bare = (s: string) => s.replace(/[aeiou]$/, "");
  return stem === name || bare(stem) === bare(name);
}

interface AliasInfo { words: string[]; joined: string; set: Set<string> }
const aliasInfoCache = new WeakMap<Product, AliasInfo[]>();
function aliasInfo(p: Product): AliasInfo[] {
  let a = aliasInfoCache.get(p);
  if (!a || a.length !== aliasKeys(p).length) {
    a = aliasKeys(p).map((w) => ({ words: w, joined: w.join(""), set: new Set(w) }));
    aliasInfoCache.set(p, a);
  }
  return a;
}

export function findProducts(words: string[], catalog: Product[]): Match[] {
  const candidates: Match[] = [];
  // per sentence, once: which words can't be in a name, and every window's joined text
  const bad = words.map(notName);
  const joinedBy = new Map<number, string[]>();
  const joinedAt = (len: number) => {
    let j = joinedBy.get(len);
    if (!j) {
      j = [];
      for (let i = 0; i + len <= words.length; i++) j.push(words.slice(i, i + len).join(""));
      joinedBy.set(len, j);
    }
    return j;
  };
  for (const product of catalog) {
    if (product.id === PARCEL_PRODUCT_ID) continue;
    for (const { words: alias, joined: aliasJoined, set: aliasSet } of aliasInfo(product)) {
      // try windows of the alias length and ±1 (speech may split or join words)
      for (const len of new Set([alias.length, alias.length + 1, Math.max(1, alias.length - 1)])) {
        const joins = joinedAt(len);
        for (let i = 0; i + len <= words.length; i++) {
          let blocked = false;
          for (let j = i; j < i + len; j++) if (bad[j] && !aliasSet.has(words[j])) blocked = true;
          if (blocked) continue;
          const joined = joins[i];
          let score: number;
          // short names must match exactly ("maga" in chat must not become "maggi")
          if (aliasJoined.length <= 4 || joined.length <= 4) score = joined === aliasJoined ? 1 : 0;
          else {
            // too different in length to reach 0.75 (and not the name with a case ending): skip the edit distance
            const extra = joined.length - aliasJoined.length;
            if (Math.abs(extra) / Math.max(joined.length, aliasJoined.length) > 0.25 && !(extra >= 1 && extra <= 4)) continue;
            score = similarity(joined, aliasJoined);
          }
          // the name with a case ending: "akkinu", "ಅಕ್ಕಿನ", "ಹಾಲನ್ನು", "sakkarenu"
          if (score < 0.9 && withEnding(joined, aliasJoined)) score = 0.92;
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

/** A product name the recogniser half-missed, matched by looseKey (always unsure). */
export const FUZZY_SCORE = 0.84;
/** the best guess must beat the next product by this much, or it isn't used */
const FUZZY_MARGIN = 0.1;

const looseCache = new WeakMap<Product, [string, string][]>();
/** [looseKey, looseForm] of each name of up to 3 words */
function looseAliases(p: Product): [string, string][] {
  let a = looseCache.get(p);
  if (!a) {
    a = aliasKeys(p)
      .filter((x) => x.length <= 3)
      .map((x) => [looseKey(x.join("")), looseForm(x.join(""))] as [string, string])
      .filter(([k]) => k.length >= 3);
    looseCache.set(p, a);
  }
  return a;
}

/**
 * Near-miss item names: "ಮೊಟ್ಟಿ ಆರು" → egg (the recogniser wrote ಮೊಟ್ಟಿ for ಮೊಟ್ಟೆ).
 * Only for words right next to an amount (so chat isn't turned into items), only
 * when one product is clearly the closest, and never sure: the line is yellow for
 * the shopkeeper to confirm. Once confirmed or corrected, the heard word becomes
 * an alias (billing.learnAlias), so next time it is an exact match.
 */
export function fuzzyProducts(words: string[], catalog: Product[], taken: boolean[]): Match[] {
  const isAmount = (w: string | undefined) => w !== undefined && (isNumberWord(w) || Boolean(unitOf(w)));
  const blocked = (w: string, i: number) => taken[i] || notName(w) || ALLA.has(w);
  const out: Match[] = [];
  for (let i = 0; i < words.length; i++) {
    for (const len of [2, 1]) {
      if (i + len > words.length) continue;
      const win = words.slice(i, i + len);
      if (win.some((w, j) => blocked(w, i + j))) continue;
      if (!isAmount(words[i - 1]) && !isAmount(words[i + len])) continue;
      const joined = win.join("");
      const k = looseKey(joined);
      const f = looseForm(joined);
      if (k.length < 3) continue;
      // per product: s = how close the stem is, t = how close with the last vowel (tie-break)
      const best: { p: Product; s: number; t: number }[] = [];
      for (const p of catalog) {
        if (p.id === PARCEL_PRODUCT_ID) continue;
        let s = 0;
        let t = 0;
        for (const [ak, af] of looseAliases(p)) {
          // (a stem this different in length is too far to be a guess, or to tie with one)
          const close = k.length >= 5 && ak.length >= 5 && Math.abs(ak.length - k.length) / Math.max(ak.length, k.length) <= 0.26;
          const v = ak === k ? FUZZY_SCORE : close ? similarity(ak, k) * FUZZY_SCORE : 0;
          if (v === 0 || v < s) continue;
          const tv = similarity(af, f);
          if (v > s || tv > t) {
            s = v;
            t = tv;
          }
        }
        if (s > 0) best.push({ p, s, t });
      }
      best.sort((a, b) => b.s - a.s || b.t - a.t);
      const [top, next] = best;
      if (!top || top.s < 0.72) continue;
      if (next && top.s - next.s < FUZZY_MARGIN && top.t - next.t < 0.2) continue; // two items equally close: don't guess
      out.push({ product: top.p, start: i, len, score: top.s });
      for (let j = i; j < i + len; j++) taken[j] = true;
      break;
    }
  }
  return out;
}

export interface Atom {
  value: number;
  unit?: UnitWord;
  /** a unit heard without its number ("… gram ragi"): the amount is unknown */
  guess?: boolean;
  /** a hotel portion: "ಹಾಫ್" / "ಅರ್ಧ" (half) or "ಫುಲ್" (full) was said with this amount */
  portion?: "half" | "full";
  /** which counter: "ಎರಡು ಪೀಸ್" (piece), "ಒಂದು ಪ್ಲೇಟ್" (plate), "ಒಂದು ಬಾಕ್ಸ್" (box), "ಕಟ್ಟು" (bunch)… */
  kind?: CountKind;
  /** "ಎರಡು ಅರ್ಧ ಇಂಚು": also 2 of the ½ inch (2½ inch is said "ಎರಡೂವರೆ"); the item decides */
  alt?: { count: number; size: number };
}

export function readAtoms(words: string[]): Atom[] {
  const atoms: Atom[] = [];
  let end = -1; // where the last atom ended
  for (let i = 0; i < words.length; ) {
    const n = readNumber(words, i);
    if (n) {
      // "1.5 sq mm" (wire): "sq" between the number and "mm"
      const sq = isSquareWord(words[i + n.len] ?? "") && unitOf(words[i + n.len + 1] ?? "") === "mm";
      const uw = words[i + n.len + (sq ? 1 : 0)];
      const u: UnitWord | undefined = sq ? "sqmm" : uw !== undefined ? unitOf(uw) : undefined;
      // "ಹಾಫ್ ಮೀಲ್ಸ್", "ಎರಡು ಹಾಫ್", "ಅರ್ಧ ಪ್ಲೇಟ್": ends in a "half" word ("ಅರ್ಧ ಇಂಚು" is a size, not a portion)
      const half = isHalfWord(words[i + n.len - 1]) && !(u && SIZE_UNITS.has(u));
      const atom: Atom = half ? { value: n.value, unit: u, portion: "half" } : { value: n.value, unit: u };
      const kind = u && uw !== undefined ? countKind(uw) : undefined;
      if (kind) atom.kind = kind;
      if (u && SIZE_UNITS.has(u) && n.len >= 2) {
        const head = readNumber(words.slice(i, i + n.len - 1), 0);
        const last = readNumber(words, i + n.len - 1);
        if (head && last && head.len === n.len - 1 && last.len === 1 && last.value < 1 && head.value >= 2 && Number.isInteger(head.value)) {
          atom.alt = { count: head.value, size: last.value };
        }
      }
      atoms.push(atom);
      i += n.len + (u ? 1 : 0) + (sq ? 1 : 0);
      end = i;
      continue;
    }
    // "ಎರಡು ಫುಲ್ ಮೀಲ್ಸ್" (2 full), "ಫುಲ್ ಮೀಲ್ಸ್" (1 full)
    if (isFullWord(words[i])) {
      const prev = atoms[atoms.length - 1];
      if (prev && end === i && !prev.portion && (!prev.unit || prev.unit === "piece")) prev.portion = "full";
      else atoms.push({ value: 1, portion: "full" });
      i++;
      end = i;
      continue;
    }
    const u = unitOf(words[i]);
    // "kg sakkare" = 1 kg, "packet haalu" = 1 packet. But "gram" or "rupayi" alone
    // means the number was missed: never guess 1 gram / ₹1 silently.
    // A size or length without its number ("inch pipe", "metre wire") is no amount at all.
    if (u && !SIZE_UNITS.has(u) && u !== "m" && u !== "ft") {
      const atom: Atom = u === "g" || u === "ml" || u === "rs" ? { value: 1, unit: u, guess: true } : { value: 1, unit: u };
      const kind = countKind(words[i]);
      if (kind) atom.kind = kind;
      atoms.push(atom);
      end = i + 1;
    }
    i++;
  }
  return atoms;
}

const HALF_LABEL = /\bhalf\b|ಹಾಫ್|ಅರ್ಧ/i;
const FULL_LABEL = /\bfull\b|ಫುಲ್|ಪೂರ್ತಿ/i;
/** A dish sold as half and full plates (variant labels "half" / "full"). */
export function portionVariants(p: Product): { half?: Variant; full?: Variant } | null {
  const vs = p.variants ?? [];
  const half = vs.find((v) => HALF_LABEL.test(v.label));
  const full = vs.find((v) => FULL_LABEL.test(v.label));
  return half || full ? { half, full } : null;
}

/** The atoms pick a pack or plate (a size, a price, half/full), not just a count. */
export const saysVariant = (atoms: Atom[]) =>
  atoms.some((a) => a.portion || a.unit === "g" || a.unit === "ml" || a.unit === "kg" || a.unit === "l" || a.unit === "rs" || (a.unit && SIZE_UNITS.has(a.unit)) || a.unit === "m" || a.unit === "ft");

const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

export function buildItem(product: Product, heardAtoms: Atom[], heard: string, score: number): ParsedItem {
  // an amount that was not heard makes the line yellow ("check this") instead of wrong
  const atoms = heardAtoms.filter((a) => !a.guess);
  const sure = score >= 0.88 && atoms.length === heardAtoms.length;
  if (product.type === "loose") {
    const price = product.price ?? 0;
    const money = atoms.find((a) => a.unit === "rs");
    // "ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ" is always ₹10 worth, never 10 kg
    if (money && price > 0) {
      return { product, qty: round(money.value / price), byAmount: true, sure, needsVariant: false, heard };
    }
    if (money) {
      // No price yet (a new shop sets its own): the line keeps the rupees in qty
      // (byAmount, rate 0) until the price is typed; then qty = rupees / price. Yellow.
      return { product, qty: money.value, byAmount: true, sure: false, needsVariant: false, heard };
    }
    const measured = atoms.find((a) => a.unit === "kg" || a.unit === "g" || a.unit === "l" || a.unit === "ml" || a.unit === "packet" || a.unit === "piece" || a.unit === "dozen");
    let qty = 1;
    if (measured) qty = measured.unit === "g" || measured.unit === "ml" ? measured.value / 1000 : measured.value;
    else if (atoms[0]) qty = atoms[0].value;
    return { product, qty: round(qty), byAmount: false, sure, needsVariant: false, heard };
  }

  const variants = product.variants ?? [];
  let variant: Variant | undefined;
  let qty = 1;
  let packsFromSize: number | undefined;

  // Hotel dishes with half and full plates: "ಹಾಫ್ ಮೀಲ್ಸ್", "ಎರಡು ಹಾಫ್ ಬಿರಿಯಾನಿ", "ಅರ್ಧ ಪ್ಲೇಟ್ ಫ್ರೈಡ್ ರೈಸ್", "ಫುಲ್ ಮೀಲ್ಸ್"
  const portions = portionVariants(product);
  // "ಅರ್ಧ ಕೆಜಿ ಬಿರಿಯಾನಿ" where biryani is also sold by the kg: half a kilo, not a half plate
  const byWeight = variants.some((v) => /\bper\s+kg\b|^\d+(\.\d+)?\s*(kg|g)\b/i.test(v.label));
  const portion = portions && atoms.find((a) => a.portion && !(byWeight && (a.unit === "kg" || a.unit === "g")));
  const portionVariant = portion && (portion.portion === "half" ? portions.half : portions.full);
  if (portion && portionVariant) {
    // "ಎರಡು ಹಾಫ್" reads as 2½: two half plates. "ಹಾಫ್" / "ಒಂದು ಹಾಫ್" alone: one.
    let n = portion.portion === "half" ? (portion.value <= 0.5 ? 1 : Math.floor(portion.value)) : portion.value;
    // "ಎರಡು ಪ್ಲೇಟ್ ಹಾಫ್ ಬಿರಿಯಾನಿ": the count is said apart from the portion
    const count = atoms.find((a) => a !== portion && !a.portion && (!a.unit || a.unit === "piece" || a.unit === "packet"));
    if (count && n === 1) n = count.value;
    return { product, variant: portionVariant, qty: round(n, 2), byAmount: false, sure, needsVariant: false, heard };
  }

  // Sizes and ways of selling (hardware sizes, per kg / dozen / bunch, plate or piece): measures.ts
  const picked = pickVariant(product, atoms);
  if (picked) return { product, variant: picked.variant, qty: picked.qty, byAmount: false, sure: sure && !picked.needsVariant, needsVariant: picked.needsVariant, heard };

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
    // a dish with half and full plates, said without either: "ಎರಡು ಮೀಲ್ಸ್" is two full meals
    else if (portions?.full && !sizeAtom && !money) variant = portions.full;
    else needsVariant = true;
  }
  // rupees for a pack with no price yet ("ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ" by the bunch): how many isn't known, yellow
  const unpricedMoney = Boolean(money) && !packsFromSize && !(variant && variant.price === money!.value);
  return { product, variant, qty: round(qty, 2), byAmount: false, sure: sure && !needsVariant && !unpricedMoney, needsVariant, heard };
}

/** A number, unit or "full": an amount was said */
const isAmountWord = (w: string) => isNumberWord(w) || Boolean(unitOf(w)) || isFullWord(w);
/** Words that are fine around a billing phrase: give, please, brother, the same, amounts, commands */
const isKnownWord = (w: string) => isAmountWord(w) || FILLER.has(w) || COMMAND_WORDS.has(w) || MORE.has(w) || LESS.has(w);

/** +1 for "more" (ಜಾಸ್ತಿ, ಇನ್ನೊಂದು), −1 for "less" (ಕಮ್ಮಿ, ಕಡಿಮೆ), 0 for neither or both */
export function relativeSign(words: string[]): 0 | 1 | -1 {
  const more = words.some((w) => MORE.has(w));
  const less = words.some((w) => LESS.has(w));
  return more === less ? 0 : more ? 1 : -1;
}

/** A size said next to (or inside) an item name: "ಅರ್ಧ ಇಂಚು", "two inch", "1.5 sq mm", "9 ವ್ಯಾಟ್". */
export interface SizeGap {
  /** where it was, counted in the words left after taking the sizes out */
  at: number;
  atom: Atom;
  /** "ಎರಡು ಅರ್ಧ ಇಂಚು": also readable as 2 of the ½ inch (the item decides) */
  alt?: { count: number; size: number };
}

/**
 * Take the sizes out of a sentence ("ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು" → "ಪೈಪ್ ಎರಡು" + ½ inch), so a size
 * is never read as the amount and a name split by a size ("ಫಿನೋಲೆಕ್ಸ್ ಒಂದೂವರೆ ಎಂಎಂ ವೈರ್")
 * is one name again. Only a number right before a size word makes a size.
 */
export function takeSizes(words: string[]): { rest: string[]; gaps: SizeGap[] } {
  const drop = new Array(words.length).fill(false);
  const found: { start: number; atom: Atom; alt?: SizeGap["alt"] }[] = [];
  for (let j = 0; j < words.length; j++) {
    const u = unitOf(words[j]);
    if (!u || !SIZE_UNITS.has(u)) continue;
    const sq = u === "mm" && j > 0 && isSquareWord(words[j - 1]);
    const numEnd = sq ? j - 1 : j;
    let start = -1;
    let value = 0;
    for (let i = Math.max(0, numEnd - 3); i < numEnd; i++) {
      if (drop[i]) continue;
      const n = readNumber(words, i);
      if (n && i + n.len === numEnd) {
        start = i;
        value = n.value;
        break; // the earliest start = the longest number
      }
    }
    if (start < 0) continue;
    let alt: SizeGap["alt"];
    if (numEnd - start >= 2) {
      const head = readNumber(words.slice(start, numEnd - 1), 0);
      const last = readNumber(words, numEnd - 1);
      if (head && last && start + head.len === numEnd - 1 && last.len === 1 && last.value < 1 && head.value >= 2 && Number.isInteger(head.value)) {
        alt = { count: head.value, size: last.value };
      }
    }
    for (let x = start; x <= j; x++) drop[x] = true;
    found.push({ start, atom: { value, unit: sq ? "sqmm" : u }, alt });
  }
  const rest = words.filter((_, i) => !drop[i]);
  const gaps = found.map((f) => ({ at: drop.slice(0, f.start).filter((d) => !d).length, atom: f.atom, alt: f.alt }));
  return { rest, gaps };
}

export function parseUtterance(text: string, catalog: Product[]): ParseResult {
  const all = keyWords(text);
  // Hotels: "… ಪಾರ್ಸೆಲ್", "ಇಲ್ಲೇ ತಿಂತಾರೆ". The parcel words are taken out before reading
  // the rest, so "parcel beda" doesn't remove an item and "parcel maadi" isn't a change.
  const parcel = parcelCommand(all);
  const sized = takeSizes(all.filter((_, i) => !parcel.taken[i]));
  const words = sized.rest;
  const r = parseWords(words, catalog, sized.gaps);
  if (parcel.on === undefined) return { ...r, words: all };
  // a parcel word in talk ("ಪಾರ್ಸೆಲ್ ರೆಡಿನಾ?") is not an order
  if (r.ignored && words.some((w) => !isKnownWord(w))) return { ...r, words: all };
  const actions: Action[] = [...r.actions];
  const endAt = actions.findIndex((a) => a.type === "end");
  actions.splice(endAt < 0 ? actions.length : endAt, 0, { type: "parcel", on: parcel.on });
  return { actions, ignored: false, words: all };
}

/** Give each size to its item: the one it was inside, else the one after it (Kannada says the size first), else before. */
function sizesFor(matches: Match[], gaps: SizeGap[]): Map<Match, Atom[]> {
  const out = new Map<Match, Atom[]>();
  for (const g of gaps) {
    const inside = matches.find((m) => m.start < g.at && g.at < m.start + m.len);
    const after = matches.find((m) => m.start === g.at);
    const before = matches.find((m) => m.start + m.len === g.at);
    const fits = (m?: Match) => m && (hasSize(m.product, g.atom.unit, g.atom.value) || (g.alt && hasSize(m.product, g.atom.unit, g.alt.size)));
    const m = inside ?? (fits(after) ? after : fits(before) ? before : (after ?? before));
    if (!m) continue;
    let atoms: Atom[] = [g.atom];
    // "ಎರಡು ಅರ್ಧ ಇಂಚು ಎಲ್ಬೋ": two of the ½ inch (2½ inch is said "ಎರಡೂವರೆ")
    if (g.alt && hasSize(m.product, g.atom.unit, g.alt.size)) atoms = [{ value: g.alt.size, unit: g.atom.unit }, { value: g.alt.count }];
    out.set(m, [...(out.get(m) ?? []), ...atoms]);
  }
  return out;
}

function parseWords(words: string[], catalog: Product[], gaps: SizeGap[] = []): ParseResult {
  const has = (s: Set<string>) => words.some((w) => s.has(w));
  const actions: Action[] = [];

  let matches = findProducts(words, catalog);
  const hasQty = words.some(isAmountWord);
  const used = new Array(words.length).fill(false);
  for (const m of matches) for (let j = m.start; j < m.start + m.len; j++) used[j] = true;
  // a half-heard item name next to an amount ("ಮೊಟ್ಟಿ ಆರು"): a yellow guess
  const fuzzy = hasQty ? fuzzyProducts(words, catalog, used) : [];
  if (fuzzy.length) matches = [...matches, ...fuzzy].sort((a, b) => a.start - b.start);
  const free = words.filter((_, i) => !used[i]);
  const sizeOf = sizesFor(matches, gaps);
  const withSize = (m: Match, atoms: Atom[]) => (sizeOf.has(m) ? [...sizeOf.get(m)!, ...atoms] : atoms);
  const freeHas = (s: Set<string>) => free.some((w) => s.has(w));
  // Only billing words besides the items ("ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ"), nothing else
  // ("ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಕಮ್ಮಿ" — less sugar IN the coffee — is not a change).
  const onlyBilling = words.every((w, i) => used[i] || isKnownWord(w));
  // "more" / "less" ("ಜಾಸ್ತಿ", "ಕಮ್ಮಿ"), but not about the price ("ಬೆಲೆ ಕಮ್ಮಿ ಮಾಡಿ")
  const sign = freeHas(PRICE) ? 0 : relativeSign(free);
  const heardOf = (m: Match) => words.slice(m.start, m.start + m.len).join(" ");

  const wantsStart = has(BILL) && has(START);
  const wantsEnd = (has(BILL) && has(END)) || has(TOTAL);
  if (wantsStart) actions.push({ type: "start" });

  if (matches.length === 0) {
    // "ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", "ಅದೇ ಇನ್ನೊಂದು ಕೊಡಿ", "ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ": the last line
    // (never rupees alone: "ಇನ್ನು ಹತ್ತು ರೂಪಾಯಿ ಕೊಡಿ" is about paying)
    const atoms = readAtoms(free);
    const realAmount = atoms.some((a) => !a.guess && a.unit !== "rs");
    if (sign && onlyBilling && !has(REMOVE) && (realAmount || (sign > 0 && !atoms.length && freeHas(ONE_MORE)))) {
      actions.push({ type: "changeQty", atoms, sign, heard: "", sure: true });
      if (wantsEnd) actions.push({ type: "end" });
      return { actions, ignored: false, words };
    }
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

  // More or less of one item: "ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ" (+1 kg), "ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ" (−½ kg),
  // "ಹಾಲು ಇನ್ನೊಂದು ಹಾಕು" (+1 packet), "ಇನ್ನೊಂದು ಕಾಫಿ" (+1 cup)
  if (sign && matches.length === 1) {
    const m = matches[0];
    const atoms = withSize(m, readAtoms(free));
    if (!onlyBilling && !hasQty) return { actions, ignored: actions.length === 0, words }; // talk ("ಬೆಲೆ ಜಾಸ್ತಿ ಆಗಿದೆ")
    if (onlyBilling && (atoms.length || sign > 0)) {
      // "ಅಕ್ಕಿ ಜಾಸ್ತಿ ಹಾಕಿ" with no amount: one more of what is sold (1 kg, 1 plate); yellow for loose items
      const sure = m.score >= 0.88 && !fuzzy.includes(m) && (atoms.length > 0 || m.product.type === "packed");
      actions.push({ type: "changeQty", product: m.product, atoms, sign, heard: heardOf(m), sure });
      if (has(HOLD)) actions.push({ type: "hold" });
      if (wantsEnd) actions.push({ type: "end" });
      return { actions, ignored: false, words };
    }
    if (onlyBilling) return { actions, ignored: actions.length === 0, words }; // "ಸಕ್ಕರೆ ಕಮ್ಮಿ ಮಾಡಿ": how much less? not said
  }

  // Change price or quantity: "sakkare bele nalavattaidu maadi", "haalu mooru maadi"
  if (matches.length === 1 && freeHas(MAADI)) {
    const m = matches[0];
    const atoms = withSize(m, readAtoms(free));
    const heard = heardOf(m);
    if (freeHas(PRICE)) {
      const num = atoms.find((a) => !a.unit || a.unit === "rs");
      const sized = buildItem(m.product, atoms.filter((a) => a !== num), heard, m.score);
      if (num) actions.push({ type: "setPrice", product: m.product, variant: sized.variant, price: num.value });
    } else if (atoms.length) {
      actions.push({ type: "setQty", item: buildItem(m.product, atoms, heard, m.score) });
    }
    if (actions.length) return { actions, ignored: false, words };
  }

  // Talk, not billing: an item is named but there is no amount, and other
  // words that aren't "give / please / brother" ("ಈರುಳ್ಳಿ ಇದೆಯಾ?",
  // "haalu innu bandilla", "sakkare bele jaasti aagide"). "uppu kodi" still adds.
  const talk = words.some(
    (w, i) => !used[i] && !FILLER.has(w) && !COMMAND_WORDS.has(w) && !isAmountWord(w),
  );
  if (!hasQty && talk) return { actions, ignored: actions.length === 0, words };

  // Add items. Kannada usually puts quantity first ("eradu kg sakkare"); when no
  // amount comes before the first item ("anna, akki eradu kg"), it comes after.
  const itemFirst = !words.slice(0, matches[0].start).some(isAmountWord);
  matches.forEach((m, idx) => {
    let from: number, to: number;
    if (itemFirst) {
      from = m.start + m.len;
      to = idx + 1 < matches.length ? matches[idx + 1].start : words.length;
    } else {
      from = idx === 0 ? 0 : matches[idx - 1].start + matches[idx - 1].len;
      to = m.start;
    }
    // "mooru kg alla, eradu kg" — only the amount after "alla" counts
    const seg = words.slice(from, to);
    let cut = -1;
    seg.forEach((w, i) => ALLA.has(w) && (cut = i));
    let atoms = readAtoms(seg.slice(cut + 1));
    if (!itemFirst && idx === matches.length - 1 && atoms.length === 0) {
      atoms = readAtoms(words.slice(m.start + m.len)); // "sakkare eradu kg" at the end
    } else if (!itemFirst && idx === matches.length - 1 && m.product.type === "packed" && (m.product.variants?.length ?? 0) > 1 &&
      atoms.length > 0 && atoms.every((a) => a.unit === "kg" || a.unit === "g" || a.unit === "l" || a.unit === "ml")) {
      // "ನಾಲ್ಕು ಲೀಟರ್ ಪೇಂಟ್ ಎರಡು": the litres pick the tin, the number after is how many
      const count = readAtoms(words.slice(m.start + m.len)).find((a) => !a.unit);
      if (count) atoms = [...atoms, count];
    }
    atoms = withSize(m, atoms);
    const heard = heardOf(m);
    // several items, one of them "more": "ಎರಡು ದೋಸೆ ಇನ್ನೊಂದು ಕಾಫಿ" → coffee +1
    const segSign = freeHas(PRICE) || !onlyBilling ? 0 : relativeSign(seg);
    if (segSign && (atoms.length || segSign > 0) && !fuzzy.includes(m)) {
      actions.push({ type: "changeQty", product: m.product, atoms, sign: segSign, heard, sure: m.score >= 0.88 });
      return;
    }
    const item = buildItem(m.product, atoms, heard, m.score);
    actions.push({ type: "add", item: fuzzy.includes(m) ? { ...item, sure: false, fuzzy: true } : item });
  });
  if (has(HOLD)) actions.push({ type: "hold" });
  if (wantsEnd) actions.push({ type: "end" });
  return { actions, ignored: false, words };
}

/**
 * Turn "more / less" changes into plain bill actions against the lines on the bill
 * (the parcel charge line is never "the last item"):
 *   rice 2 kg on the bill + "ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ"   → setQty rice 3
 *   "ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ" on 1 kg                         → setQty sugar 0.5 (to 0 or less: remove)
 *   "ಇನ್ನೊಂದು ಕಾಫಿ"                                                → add coffee 1 (same cup/plate as the line)
 *   no such line yet: "more" adds it, "less" does nothing
 * Also points "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" (setLastQty) past a parcel line to the last real item.
 */
export function resolveChanges(actions: Action[], lines: BillLine[], catalog: Product[]): Action[] {
  const live = lines.filter((l) => l.productId !== PARCEL_PRODUCT_ID).map((l) => ({ ...l }));
  const parcelLast = lines.length > 0 && lines[lines.length - 1].productId === PARCEL_PRODUCT_ID;
  const out: Action[] = [];
  for (const a of actions) {
    if (a.type === "setLastQty" && parcelLast) {
      const line = live[live.length - 1];
      const p = line && catalog.find((x) => x.id === line.productId);
      if (!p) continue;
      const it = buildItem(p, a.atoms, line.heard, 1);
      const variant = saysVariant(a.atoms) ? it.variant : (p.variants?.find((v) => v.id === line.variantId) ?? it.variant);
      out.push({ type: "setQty", item: { ...it, variant, needsVariant: false } });
      continue;
    }
    if (a.type !== "changeQty") {
      out.push(a);
      continue;
    }
    const line = a.product ? [...live].reverse().find((l) => l.productId === a.product!.id) : live[live.length - 1];
    const product = a.product ?? (line ? catalog.find((p) => p.id === line.productId) : undefined);
    if (!product) continue;
    const built = buildItem(product, a.atoms, a.heard || line?.heard || "", a.sure ? 1 : 0.8);
    // the same pack or plate as on the bill, unless another one was said ("ಇನ್ನೊಂದು ಹಾಫ್")
    const lineVariant = line && !saysVariant(a.atoms) ? product.variants?.find((v) => v.id === line.variantId) : undefined;
    const variant = lineVariant ?? built.variant;
    const needsVariant = product.type === "packed" && !variant;
    const item: ParsedItem = { ...built, variant, needsVariant, sure: a.sure && !needsVariant && (built.sure || (built.needsVariant && Boolean(lineVariant))) };
    if (!line) {
      if (a.sign > 0) out.push({ type: "add", item });
      continue;
    }
    if (product.type === "packed" && a.sign > 0) {
      out.push({ type: "add", item }); // the same plate/pack again adds up on its line
      if (variant?.id === line.variantId) line.qty = round(line.qty + built.qty, 2);
      continue;
    }
    if (line.byAmount && !(line.rate > 0)) {
      // rupees on an item with no price yet (qty holds rupees until it is priced):
      // more rupees go on as their own line, so nothing is mixed up
      if (a.sign > 0 && built.byAmount) out.push({ type: "add", item });
      continue;
    }
    const next = round(line.qty + a.sign * built.qty);
    if (next <= 0.0005) {
      out.push({ type: "remove", product });
      live.splice(live.indexOf(line), 1);
      continue;
    }
    out.push({ type: "setQty", item: { ...item, qty: next, byAmount: false } });
    line.qty = next;
  }
  return out;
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
