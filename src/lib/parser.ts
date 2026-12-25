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
import { countKind, isFullWord, isHalfWord, isNumberWord, isSquareWord, MORE_COUNTS, readNumber, SIZE_UNITS, unitOf, type CountKind, type UnitWord } from "./numbers";
import { hasSize, labelMeasure, pickVariant } from "./measures";
import { splitJoined } from "./joined";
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
  /** "ಎಷ್ಟಾಯ್ತು", "ಟೋಟಲ್ ಅಮೌಂಟ್": say the total; the bill stays open */
  | { type: "total" }
  /** no item named: "ಎರಡು ಕೆಜಿ ತೆಗಿ" (that much off the last line that fits), "ಎರಡೂ ತೆಗಿ" (the last two lines); see resolveChanges */
  | { type: "removeLast"; atoms: Atom[]; lines?: number }
  | { type: "clear" }
  /** "ಹಳೇ ಬಿಲ್ ತೆಗೆಯಿರಿ": open the bill on hold again */
  | { type: "resume" }
  | { type: "add"; item: ParsedItem }
  /** atoms: "ಕಾಫಿ ಒಂದು ಕ್ಯಾನ್ಸಲ್" takes one of three coffees off (resolveChanges); none: the whole line */
  | { type: "remove"; product: Product; heard?: string; atoms?: Atom[] }
  /** "ಅದು ಸಕ್ಕರೆ ಅಲ್ಲ ಬೆಲ್ಲ": the other item instead; keepQty: as much as the wrong line had (resolveChanges) */
  | { type: "swap"; from: Product; item: ParsedItem; keepQty: boolean }
  | { type: "setQty"; item: ParsedItem }
  /** "ಬೇಡ, ಅರ್ಧ kg ಸಾಕು" — a new amount for the last line, no item named */
  | { type: "setLastQty"; atoms: Atom[] }
  | { type: "setPrice"; product: Product; variant?: Variant; price: number }
  /**
   * "ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ" (+1 kg) · "ಸಕ್ಕರೆ ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ" (−½ kg):
   * a change by an amount. No product: the last line ("ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ").
   * resolveChanges() turns it into add / setQty / remove against the open bill.
   * named: a general name that is no item by itself ("ಎಣ್ಣೆ ಇನ್ನೊಂದು ಲೀಟರ್": the oil that is on the bill).
   */
  | { type: "changeQty"; product?: Product; named?: string; atoms: Atom[]; sign: 1 | -1; heard: string; sure: boolean }
  /** Hotels: "ಪಾರ್ಸೆಲ್" / "ಕಟ್ಟಿ ಕೊಡಿ" (on) · "ಇಲ್ಲೇ ತಿಂತಾರೆ" / "parcel beda" (off). See parcel.ts */
  | { type: "parcel"; on: boolean };

export interface ParseResult {
  actions: Action[];
  /** true when nothing in the utterance was about billing */
  ignored: boolean;
  words: string[];
  /** an amount with a name the shop doesn't have ("ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ"), said next to items that were understood */
  missed?: string[];
  /** a way of speaking the trained model doesn't know (it has only seen simpler ones): use these actions, not the model's */
  ruled?: boolean;
}

const k = (w: string) => keyWords(w).join("");
const set = (...ws: string[]) => new Set(ws.map(k));
/** Words known by a list, or by how they are built (root + ending) */
interface Words { has(w: string): boolean }
const orBuilt = (list: Set<string>, ...built: RegExp[]): Words => ({ has: (w) => list.has(w) || built.some((r) => r.test(w)) });

const BILL = set("bill", "ಬಿಲ್", "bil", "billing", "ಬಿಲ್ಲಿಂಗ್", "billu", "ಬಿಲ್ಲು");
const START = set("shuru", "ಶುರು", "start", "ಸ್ಟಾರ್ಟ್", "hosa", "ಹೊಸ", "open", "ಓಪನ್", "suru", "aarambha", "ಆರಂಭ");
const END = orBuilt(set("mugisi", "ಮುಗಿಸಿ", "mugitu", "ಮುಗಿತು", "mugsi", "mugiyitu", "finish", "done", "close", "end"), /^mug(i?s|iy)(i|u|o|apa|ama|ana|iri|ri)$/, /^mug(i?s)[iu]?bid(u|i|o|apa|ama|ri)$/);
/** finished, said by itself */
const DONE = set("done", "ಡನ್", "ಮುಗೀತು", "mugitu", "mugiyitu", "ಮುಗಿಯಿತು");
const TOTAL = set("total", "ಟೋಟಲ್", "totalu", "ಟೋಟ್ಲು");
const AMOUNT = set("amount", "ಅಮೌಂಟ್", "ಅಮೌಂಟು", "ಮೊತ್ತ", "motta");
/** "ಎಷ್ಟಾಯ್ತು", "ಒಟ್ಟು ಹೇಳಿ": the total, when nothing else is said (ASK_TOTAL) */
// (ಎಷ್ಟಾಯ್ತು + ಪ್ಪ / ಮ್ಮ / ರೀ …: "how much is it, brother")
const HOW_MUCH = orBuilt(set("ottu", "ಒಟ್ಟು"), /^est(u ?)?a+(i|y)i?t(u|o|a)?(pa|ma|na|ri|guru)?$/, /^estag(ide|ute|ata)$/);
const QUESTION_OF_TOTAL = set("eshtu", "ಎಷ್ಟು", "much");
const ASK_TOTAL = set(
  "eshtu", "ಎಷ್ಟು", "aaytu", "ಆಯ್ತು", "ಆಯಿತು", "aayitu", "heli", "ಹೇಳಿ", "helu", "ಹೇಳು", "helri", "ಹೇಳ್ರಿ", "nodi", "ನೋಡಿ", "eega", "ಈಗ", "please",
);
/** words for the money itself, in a question about the total: "ಎಷ್ಟು total cash", "ಒಟ್ಟು ಎಷ್ಟು ಕೊಡಬೇಕು", "how much is it" */
const ABOUT_MONEY = orBuilt(
  set("cash", "ಕ್ಯಾಶ್", "duddu", "ದುಡ್ಡು", "hana", "ಹಣ", "rupayi", "ರೂಪಾಯಿ", "price", "how", "much", "what", "is", "it", "the", "my", "whole", "ella", "ಎಲ್ಲಾ", "seri", "ಸೇರಿ", "aagide", "ಆಗಿದೆ", "aagutte", "ಆಗುತ್ತೆ", "aagatte"),
  /^kod(a?beku?|bek)[a-z]{0,3}$/,
);
/** "ಇವತ್ತು ಒಟ್ಟು ಎಷ್ಟು ವ್ಯಾಪಾರ": the day's business, not this bill */
const OTHER_DAY = set("ivattu", "ಇವತ್ತು", "indu", "ಇಂದು", "today", "yesterday", "vyaapaara", "ವ್ಯಾಪಾರ", "tingalu", "ತಿಂಗಳು");
const HOLD = set("hold", "ಹೋಲ್ಡ್");
/** "ಈ ಬಿಲ್ ಸ್ವಲ್ಪ ನಿಲ್ಲಿಸಿ" (stop this bill for a moment) */
const PAUSE = set("nillisi", "ನಿಲ್ಲಿಸಿ", "nilsi", "ನಿಲ್ಸಿ", "nillisu", "ನಿಲ್ಲಿಸು", "nilsu", "ನಿಲ್ಸು", "pakkakke", "ಪಕ್ಕಕ್ಕೆ");
/** "ಹಳೇ ಬಿಲ್ ತೆಗೆಯಿರಿ" (open the earlier bill) */
const OLD = set("hale", "ಹಳೇ", "ಹಳೆ", "haleya", "ಹಳೆಯ", "hindina", "ಹಿಂದಿನ");
/** "ಕೊನೆಯಲ್ಲಿ ಹಾಕಿದ್ದು ತೆಗೆದುಬಿಡಿ" (remove what was put last) */
const LAST_LINE = set(
  "kone", "ಕೊನೆ", "koneya", "ಕೊನೆಯ", "koneyalli", "ಕೊನೆಯಲ್ಲಿ", "koneyadu", "ಕೊನೆಯದು", "ಕೊನೇದು", "last", "ಲಾಸ್ಟ್",
  "haakiddu", "ಹಾಕಿದ್ದು", "haakidda", "ಹಾಕಿದ್ದ", "haakiddannu", "ಹಾಕಿದ್ದನ್ನು", "ಹಾಕಿದ್ದನ್ನ",
);
// English words come back from the recogniser in Kannada letters, spelt in many ways: ಕ್ಯಾನ್ಸಲ್ / ಕ್ಯಾನ್ಸೆಲ್ / ಕೆನ್ಸಲ್
const CANCEL = orBuilt(set("cancel", "ಕ್ಯಾನ್ಸಲ್", "kyansal", "undo"), /^k(ya|a|e)ns[aei]l[iu]?$/);
// "don't want / remove" — standard, North Karnataka (byaada, olle), Hindi/Dakhni (nako, hatao)
/**
 * "take it off" by how the word is built: ತೆಗಿ / ತೆಗೆ / ತೆಗ್ದು + ಬಿಡು / ಹಾಕು + ಪ್ಪ / ಮ್ಮ / ರಿ / ಓ. Not "ತೆಗೆದುಕೊಂಡು" (taking)
 * or "ತೆಗೆದ" (took).
 */
const TAKE_OFF = [/^t[ea]g(i|e)(y?(o|a|iri|ri|apa|ama|ana|beku))?$/, /^t[ea]g(e?d|i)?u?(h?ak|bid)[a-z]{0,6}$/, /^t[ea]ge?du$/];
/** ರಿಮೂವ್, ರೆಮೂವ್, ಡಿಲೀಟ್, ಮೈನಸ್ … */
const LOAN_OFF = [/^r[ie]?mu?o?v[iu]?$/, /^d[ie]l[ie]t[iu]?$/, /^(minus|mainas)$/];
/** ಬೇಡ + ಪ್ಪ / ರಿ / ವಂತೆ … */
const REFUSE = /^b(e|ya)d(a|i|ri|va|v?ante|rapa|ta|o)(pa|ma|na|ka|ri|ante|kano)?$/;
const REMOVE = orBuilt(
  set(
    "tegi", "ತೆಗಿ", "tegiri", "tegeyiri", "ತೆಗೆಯಿರಿ", "tegdu", "tegedu", "ತೆಗೆದು", "beda", "ಬೇಡ", "bedi", "ಬೇಡಿ", "remove", "delete",
    "byaada", "byada", "ಬ್ಯಾಡ", "ಬ್ಯಾಡಾ", "bekagilla", "ಬೇಕಾಗಿಲ್ಲ", "olle", "ಒಲ್ಲೆ", "nako", "nakko", "ನಕೋ", "hatao", "ಹಟಾವೋ",
    // said in one breath: "ತೆಗೆದುಬಿಡು", "ತೆಗಿಬಿಡು", "ತೆಗೆದುಹಾಕಿ"
    "tegedubidu", "ತೆಗೆದುಬಿಡು", "tegdubidu", "ತೆಗ್ದುಬಿಡು", "tegibidu", "ತೆಗಿಬಿಡು", "tegeduhaaki", "ತೆಗೆದುಹಾಕಿ", "tegedbidi", "ತೆಗೆದ್ಬಿಡಿ",
    "tegedubidi", "ತೆಗೆದುಬಿಡಿ", "tegdubidi", "ತೆಗ್ದುಬಿಡಿ", "tegibidi", "ತೆಗಿಬಿಡಿ", "tegeduhaaku", "ತೆಗೆದುಹಾಕು",
  ),
  ...TAKE_OFF, ...LOAN_OFF, REFUSE,
);
/** Says "take it off" (not only "don't want"): enough by itself, "ಅದು ತೆಗಿ". */
const isTakeOff = (w: string) => CANCEL.has(w) || [...TAKE_OFF, ...LOAN_OFF].some((r) => r.test(w));
/** "ಎಲ್ಲಾ", "ಅದೆಲ್ಲ", "ಎಲ್ಲವನ್ನೂ", "ಪೂರ್ತಿ", "everything" */
const ALL_OF_IT: Words = orBuilt(set("all", "everything", "ಪೂರ್ತಿ", "poorti", "ಪೂರಾ", "poora", "ಫುಲ್", "full", "whole"), /^([ai]d|av|iv)?ela?(vanu?|anu?|nu|vu|adanu|adu)?$/);
/** Words around "take it off" that only point at the bill: ಅದು, ಇದನ್ನ, ಅದ್ರಲ್ಲಿ, ಈಗ, ಐಟಂ, ವಾಪಸ್ */
const POINTING: Words = orBuilt(set("ಆ", "ಈ", "ಈಗ", "eega", "item", "ಐಟಂ", "ಐಟಮ್", "items", "ವಾಪಸ್", "vaapas", "ಅಯ್ಯೋ", "that", "this", "it", "the", "ದು", "one", "line"), /^[ai]da?(u|anu?|ana|ane|r?ali|rinda|na|e)?$/);
/** "not that": "mooru kg alla, eradu kg" — the amount after "alla" counts */
const ALLA = set("alla", "ಅಲ್ಲ", "illa", "ಇಲ್ಲ", "nahi", "ನಹೀ");
/** "ಸಕ್ಕರೆ ಅಲ್ಲ ಬೆಲ್ಲ" ("illa" is "there isn't any", not "instead") */
const INSTEAD = set("alla", "ಅಲ್ಲ", "nahi", "ನಹೀ");
/** "enough": "ಐದು ಕೆಜಿ ಜಾಸ್ತಿ ಆಯ್ತು ಮೂರು ಸಾಕು" */
const ENOUGH = set("saaku", "ಸಾಕು", "saku");
const BECAME = set("aaytu", "ಆಯ್ತು", "ಆಯಿತು", "aayitu", "aytu", "aagide", "ಆಗಿದೆ");
/**
 * What a dish or pack can be asked without: "ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಬೇಡ" (no sugar in it), "ದೋಸೆ ಈರುಳ್ಳಿ ಬೇಡ",
 * "ಹತ್ತು ಮೊಟ್ಟೆ ಒಂದು ಟ್ರೇ ಬೇಡ" (loose, no tray). The item itself is wanted.
 */
const WITHOUT = set(
  "sakkare", "ಸಕ್ಕರೆ", "sugar", "ಶುಗರ್", "uppu", "ಉಪ್ಪು", "eerulli", "ಈರುಳ್ಳಿ", "onion", "ಆನಿಯನ್", "bellulli", "ಬೆಳ್ಳುಳ್ಳಿ", "khaara", "ಖಾರ", "menasinakaayi", "ಮೆಣಸಿನಕಾಯಿ",
  "kottambari", "ಕೊತ್ತಂಬರಿ", "chatni", "ಚಟ್ನಿ", "saambaar", "ಸಾಂಬಾರ್", "tuppa", "ತುಪ್ಪ", "enne", "ಎಣ್ಣೆ", "benne", "ಬೆಣ್ಣೆ", "masaale", "ಮಸಾಲೆ", "sauce", "ಸಾಸ್", "ice", "ಐಸ್",
  "tray", "ಟ್ರೇ", "cover", "ಕವರ್", "carry", "ಕ್ಯಾರಿ", "bag", "ಬ್ಯಾಗ್", "box", "ಬಾಕ್ಸ್", "cheela", "ಚೀಲ",
);
/** asks for something: "ನಿನ್ನೆ ಕೊಟ್ಟ ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಕೊಡಿ" */
const GIVE = set("kodi", "ಕೊಡಿ", "kodu", "ಕೊಡು", "kodri", "ಕೊಡ್ರಿ", "haaki", "ಹಾಕಿ", "haaku", "ಹಾಕು", "beku", "ಬೇಕು", "bekri", "ಬೇಕ್ರಿ", "kodappa", "ಕೊಡಪ್ಪ");
const YESTERDAY = set("yesterday");
/** "no" said first: "ಬೇಡ, ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಕೊಡಿ" */
const NO = set("beda", "ಬೇಡ", "bedi", "ಬೇಡಿ", "byaada", "byada", "ಬ್ಯಾಡ", "ಬ್ಯಾಡಾ", "nako", "nakko", "ನಕೋ");
/** "both" as plainWords writes it: "ಕರಿಬೇವು ಕೊತ್ತಂಬರಿ ಎರಡೂ" */
const BOTH = set("both");
/** … and with no items named ("ಎರಡೂ ತೆಗಿ") plainWords writes the same word */
const BOTH_OF_THEM = BOTH;
/**
 * Words that carry no meaning for the bill ("give", "please", "brother"…). A
 * sentence that names an item but has no amount is billing only if every other
 * word is one of these ("uppu kodi"); otherwise it is talk ("haalu innu bandilla").
 */
export const FILLER = set(
  "kodi", "kodu", "kodri", "kodla", "kodappa", "kodamma", "korle", "ಕೊಡಿ", "ಕೊಡು", "ಕೊಡ್ರಿ", "ಕೊಡ್ಲಾ", "ಕೊಡ್ಲಿ",
  "haaki", "haku", "haakri", "haakappa", "ಹಾಕಿ", "ಹಾಕ್ರಿ", "beku", "bekri", "ಬೇಕು", "ಬೇಕ್ರಿ",
  "swalpa", "solpa", "ಸ್ವಲ್ಪ", "please", "pls", "anna", "ಅಣ್ಣ", "amma", "ಅಮ್ಮ", "appa", "ಅಪ್ಪ", "akka", "ಅಕ್ಕ",
  "ರೀ", "ree", "ಕಣೋ", "kano", "ಕಣಮ್ಮ", "ಮಾರಾಯ", "maaraaya",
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
  "ella", "ಎಲ್ಲಾ", "ಎಲ್ಲ", "all", "bega", "ಬೇಗ", "both",
);
/** "more": ಜಾಸ್ತಿ / ಇನ್ನೊಂದು / ಇನ್ನು / more / extra — the amount said is added to what is on the bill */
export const MORE = set(
  "jaasti", "jasti", "ಜಾಸ್ತಿ", "jyaasti", "ಜ್ಯಾಸ್ತಿ", "hechchu", "ಹೆಚ್ಚು", "hecchu", "innondu", "ಇನ್ನೊಂದು", "innond", "ಇನ್ನೊಂದ್",
  "innu", "ಇನ್ನು", "ಇನ್ನೂ", "inn", "mattondu", "ಮತ್ತೊಂದು", "more", "extra", "ಎಕ್ಸ್ಟ್ರಾ", "zyada", "jyada", "ಜ್ಯಾದಾ", "serisi", "ಸೇರಿಸಿ",
  ...MORE_COUNTS.flatMap(([ws]) => ws),
);
/** "one more" said without an amount: ಇನ್ನೊಂದು = +1 */
const ONE_MORE = set("innondu", "ಇನ್ನೊಂದು", "innond", "ಇನ್ನೊಂದ್", "mattondu", "ಮತ್ತೊಂದು");
/** "less": ಕಮ್ಮಿ / ಕಡಿಮೆ / less — the amount said is taken off */
export const LESS = set("kammi", "ಕಮ್ಮಿ", "kadime", "ಕಡಿಮೆ", "kadme", "ಕಡ್ಮೆ", "less", "kam", "ಕಮ್");
/** ಮಾಡಿ + ಪ್ಪ / ಬಿಡು / ಕೊಡು …; not "ಮಾಡಿದೆ" (did), "ಮಾಡ್ತೀನಿ" (will do) */
export const MAADI: Words = orBuilt(set(
  "maadi", "ಮಾಡಿ", "madi", "maadu", "ಮಾಡು", "make", "maado", "ಮಾಡೋ", "maadri", "ಮಾಡ್ರಿ", "maadbidu", "ಮಾಡ್ಬಿಡು", "maadbidi", "ಮಾಡ್ಬಿಡಿ",
), /^mad(u|i|o|ri|e|apa|ama|ana|iri)$/, /^mad[iu]?(bid|kod|hak)(u|i|o|ri|apa|ama|ana)$/);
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

const COMMANDS = [BILL, START, END, TOTAL, HOLD, CANCEL, REMOVE, MAADI, PRICE];
export const COMMAND_WORDS: Words = { has: (w) => COMMANDS.some((s) => s.has(w)) };

/** Words that are never (part of) an item name unless the name itself has them */
const notName = (w: string) =>
  isNumberWord(w) || COMMAND_WORDS.has(w) || Boolean(unitOf(w)) || FILLER.has(w) || MORE.has(w) || LESS.has(w) || isFullWord(w) || PARCEL.has(w) || ALL_OF_IT.has(w) || LAST_LINE.has(w);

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
  const stem = word.replace(/(anu|ana|nu|na|du|dali|yali|ali|li)$/, ""); // … and "ಅಕ್ಕೀಲಿ ಎರಡು ಕೆಜಿ ತೆಗಿ": out of the rice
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
  const candidates: (Match & { rank: number })[] = [];
  // per sentence, once: which words can't be in a name, and every window's joined text
  const bad = words.map(notName);
  // "ಪಾವ್ ಕಿಲೋ ಘೀ": a quarter kilo, never pav bread
  const amountOnly = words.map((w, i) => isNumberWord(w) && /^(kg|g|l|ml|rs)$/.test(unitOf(words[i + 1] ?? "") ?? ""));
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
          for (let j = i; j < i + len; j++) if (bad[j] && (!aliasSet.has(words[j]) || amountOnly[j])) blocked = true;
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
          if (score >= 0.75) {
            // "ಡೈರಿ ಮಿಲ್ಕ್" is Dairy Milk said a little differently, not "milk": the whole name wins over a part of it
            const whole = score >= 0.85 && len >= 2 && len === alias.length &&
              alias.some((a, j) => a === words[i + j]) && alias.every((a, j) => similarity(a, words[i + j]) >= 0.8);
            candidates.push({ product, start: i, len, score, rank: whole ? 1 : score });
          }
        }
      }
    }
  }
  candidates.sort((a, b) => b.rank - a.rank || b.len - a.len || b.score - a.score);
  const taken = new Array(words.length).fill(false);
  const picked: Match[] = [];
  for (const c of candidates) {
    let free = true;
    for (let j = c.start; j < c.start + c.len; j++) if (taken[j]) free = false;
    if (!free) continue;
    for (let j = c.start; j < c.start + c.len; j++) taken[j] = true;
    picked.push({ product: c.product, start: c.start, len: c.len, score: c.score });
  }
  return picked.sort((a, b) => a.start - b.start);
}

/** The one product these words name, all of them ("pineapple cake"). */
function wholeName(words: string[], catalog: Product[]): Product | undefined {
  return findProducts(words, catalog).find((m) => m.start === 0 && m.len === words.length && m.score >= 0.95)?.product;
}

/** English name as words, for "is this a kind of that": "Alphonso Mango" is a mango, "Rice Flour" is no rice. */
const nameWords = (p: Product) => p.name.toLowerCase().replace(/\(.*?\)/g, " ").split(/[^a-z]+/).filter(Boolean).map((w) => w.replace(/s$/, ""));
function isKindOf(special: Product, general: Product): boolean {
  const s = nameWords(special);
  const g = nameWords(general);
  return g.length > 0 && s.length > g.length && s.slice(-g.length).join(" ") === g.join(" ");
}

/** Yellow: the shopkeeper sees that two names were taken as one item. */
const ONE_THING_SCORE = 0.86;

/**
 * One item said with two names. The general name comes first, then which one:
 *   "ಎರಡು ಕೆಜಿ ಉಪ್ಪು ಕಲ್ಲುಪ್ಪು" → rock salt 2 kg      "ಮಾವಿನಹಣ್ಣು ಬಾದಾಮಿ" → Alphonso mango
 *   "ಕೇಕ್ ಪೈನಾಪಲ್" → pineapple cake                "ತುಪ್ಪ … ನಂದಿನಿ" → Nandini ghee
 * Only when the second name has no amount of its own ("ಒಂದು ಟೀ ಒಂದು ಲೆಮನ್ ಟೀ" stays two items).
 */
function joinNames(words: string[], found: Match[], catalog: Product[]): { matches: Match[]; joined: boolean; brandAt?: Match } {
  const out: Match[] = [];
  let joined = false;
  let brandAt: Match | undefined;
  const heard = (m: Match) => words.slice(m.start, m.start + m.len);
  for (const m of found) {
    const prev = out[out.length - 1];
    const between = prev ? words.slice(prev.start + prev.len, m.start) : [];
    if (prev && between.every(isAmountWord)) {
      const [a, b] = [heard(prev), heard(m)];
      // "ತುಪ್ಪ ನಂದಿನಿ": the shop's ghee is also called "nandini ghee" (a brand, not the other item's own name)
      const ownName = [m.product.name, m.product.kn].some((n) => keyWords(n ?? "").join("") === b.join(""));
      const brand = !ownName && aliasInfo(prev.product).some((x) => x.words.length > b.length && b.every((w) => x.set.has(w)));
      // … with only its size between: "ತುಪ್ಪ ಅರ್ಧ ಲೀಟರ್ ನಂದಿನಿ"
      if (!between.every((w) => countKind(w) !== undefined)) {
        const size = readAtoms(between);
        const own = words.slice(0, prev.start).some(isNumberWord);
        if (brand && own && m === found[found.length - 1] && size.length === 1 && /^(kg|g|l|ml)$/.test(size[0].unit ?? "") && !words.slice(m.start + m.len).some(isNumberWord)) brandAt = m;
        out.push(m);
        continue;
      }
      const one =
        prev.product === m.product ? prev.product
          : (wholeName([...b, ...a], catalog) ??
            (isKindOf(m.product, prev.product) ? m.product : isKindOf(prev.product, m.product) || brand ? prev.product : undefined));
      if (one) {
        const score = prev.product === m.product ? Math.max(prev.score, m.score) : ONE_THING_SCORE;
        out[out.length - 1] = { product: one, start: prev.start, len: m.start + m.len - prev.start, score };
        joined = true;
        continue;
      }
    }
    out.push(m);
  }
  // "ಕೇಕ್ ಪೈನಾಪಲ್" where pineapple alone is no item of the shop
  return {
    joined,
    brandAt,
    matches: out.map((m, i) => {
      const at = m.start + m.len;
      const w = words[at];
      if (w === undefined || out[i + 1]?.start === at || isNumberWord(w) || notName(w) || ALLA.has(w)) return m;
      const p = wholeName([w, ...heard(m)], catalog);
      if (!p || p === m.product) return m;
      joined = true;
      return { ...m, product: p, len: m.len + 1 };
    }),
  };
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
  // "ಎರಡು ಸಾವಿರ ಕ್ಯಾಶ್": money, never an item that sounds a little like it
  const blocked = (w: string, i: number) => taken[i] || notName(w) || ALLA.has(w) || CASH.has(w) || UPI.has(w) || CREDIT.has(w) || GAVE.has(w);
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
  let guessedPack = false;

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
      const fits = variants.filter((v) => v.size > 0 && size % v.size === 0).sort((a, b) => b.size - a.size);
      if (fits.length) {
        // several packs add up ("ಎರಡು ಕೆಜಿ" with ½ kg and 1 kg packs): the biggest, yellow
        variant = fits[0];
        packsFromSize = size / fits[0].size;
        guessedPack = fits.length > 1;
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
  // "ಹತ್ತು ಸ್ಯಾಶೆ ಶಾಂಪೂ": the sachet, not the bottle
  if (!variant && count?.kind === "sachet") variant = variants.find((v) => /sachet|pouch/i.test(v.label));
  // a weight that is no pack of this item ("ಒಂದೂವರೆ ಕೆಜಿ ದಾಲ್ ಫ್ರೈ"): how many is a guess
  const oddSize = Boolean(sizeAtom) && !variant;
  if (count) qty = (count.unit === "dozen" ? count.value * 12 : count.value) * (guessedPack ? packsFromSize! : 1);
  else if (packsFromSize) qty = packsFromSize;

  let needsVariant = false;
  if (!variant) {
    if (variants.length === 1) variant = variants[0];
    else if (product.defaultVariantId && !sizeAtom) variant = variants.find((v) => v.id === product.defaultVariantId);
    // a dish with half and full plates, said without either: "ಎರಡು ಮೀಲ್ಸ್" is two full meals
    else if (portions?.full && !sizeAtom && !money) variant = portions.full;
    // "ಹತ್ತು ಮೊಟ್ಟೆ": ten single ones ("1 pc"), when it also comes in packs of 6 or 30
    else if (count && count.kind !== "packet" && !sizeAtom && !money && variants.some((v) => /^1 (pc|piece)$/.test(v.label))) variant = variants.find((v) => /^1 (pc|piece)$/.test(v.label));
    else needsVariant = true;
  }
  // rupees for a pack with no price yet ("ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ" by the bunch): how many isn't known, yellow
  const unpricedMoney = Boolean(money) && !packsFromSize && !(variant && variant.price === money!.value);
  // "₹15 ಪುದೀನ" at ₹10 a bunch is neither one nor two
  const oddMoney = Boolean(money && packsFromSize && variant && Math.abs(packsFromSize * variant.price - money.value) > 0.01);
  // "ಹತ್ತು ಜಿಲೇಬಿ" where the usual way is by the kilo: ten pieces, or a yellow line, never ten kilos
  let loneCount = false;
  if (variant && labelMeasure(variant.label).per === "g" && count && !count.kind && Number.isInteger(count.value)) {
    const piece = variants.find((v) => labelMeasure(v.label).kind === "piece");
    if (piece) variant = piece;
    else loneCount = true;
  }
  return {
    product, variant, qty: round(qty, 2), byAmount: false,
    sure: sure && !needsVariant && !unpricedMoney && !oddMoney && !oddSize && !loneCount && !guessedPack, needsVariant, heard,
  };
}

/** A number, unit or "full": an amount was said */
const isAmountWord = (w: string) => isNumberWord(w) || Boolean(unitOf(w)) || isFullWord(w);
/** Words that are fine around a billing phrase: give, please, brother, the same, amounts, commands */
const isKnownWord = (w: string) => isAmountWord(w) || FILLER.has(w) || COMMAND_WORDS.has(w) || MORE.has(w) || LESS.has(w);

/** A word that has a meaning at the billing counter (anything but an item name); the rest is talk or a name. */
export const isBillingWord = (w: string): boolean =>
  isKnownWord(w) || ALLA.has(w) || ABOUT_MONEY.has(w) || POINTING.has(w) || ALL_OF_IT.has(w) || LAST_LINE.has(w) || HOW_MUCH.has(w) || ASK_TOTAL.has(w) || AMOUNT.has(w) || DONE.has(w) || PAUSE.has(w) || OLD.has(w);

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

/** Has a real number in it: "ಅರ್ಧ ಕೆಜಿ", not only "ಪ್ಯಾಕೆಟ್" */
const saysHowMuch = (words: string[]) => words.some(isNumberWord);
const isNameless = (w: string) => isKnownWord(w) || ALLA.has(w);

/**
 * The words between two items, split where an item the shop doesn't have was said with its
 * own amount: "[ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ] [ಅರ್ಧ ಕೆಜಿ] ತೊಗರಿ ಬೇಳೆ". Its amount must never go to its
 * neighbour. Only when the neighbour has an amount of its own ("ಎರಡು ದೊಡ್ಡ ಪ್ಯಾಕೆಟ್ ಹಾಲು" and
 * "ಮೂರು ಕೆಜಿ ಚೆನ್ನಾಗಿರೋ ಸಕ್ಕರೆ" stay whole). Returns where the unknown part ends (amounts said
 * first) or starts (amounts said after the item).
 */
function unknownCut(seg: string[], amountFirst: boolean): number {
  let cut = amountFirst ? 0 : seg.length;
  for (let i = 0; i < seg.length; i++) {
    if (isNameless(seg[i])) continue;
    let end = i;
    while (end < seg.length && !isNameless(seg[end])) end++;
    const own = saysHowMuch(seg.slice(amountFirst ? cut : 0, i));
    if (own && saysHowMuch(seg.slice(end))) {
      if (!amountFirst) return i;
      cut = end;
    }
    i = end;
  }
  return cut;
}

/**
 * The items in these words that the shop doesn't have: "ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ", "ಎರಡು ಎಗ್ ಬುರ್ಜಿ".
 * Between two items a number and a name are enough; after the last one a unit is needed
 * too, because talk follows there ("ಹತ್ತು ನಿಮಿಷ ಬರ್ತೀನಿ").
 */
function unknownItems(words: string[], { nameFirst = false, needUnit = false } = {}): string[] {
  const parts: string[][] = [];
  for (const w of words) {
    if (FILLER.has(w) || COMMAND_WORDS.has(w)) continue;
    const last = parts.at(-1);
    // the next item starts where an amount follows a name (or a name an amount)
    const next = last && isNameless(w) !== nameFirst && isNameless(last.at(-1)!) === nameFirst;
    if (!last || next) parts.push([w]);
    else last.push(w);
  }
  return parts
    .filter((p) => {
      const name = p.filter((w) => !isNameless(w));
      return name.length > 0 && name.length <= 3 && saysHowMuch(p) && (!needUnit || p.some((w) => unitOf(w)));
    })
    .map((p) => p.join(" "));
}

/** The words as they were said, for showing ("ಎಣ್ಣೆ", not its sound key). */
export function asSaid(keys: string[], text: string): string {
  const spoken = text.trim().split(/\s+/).map((w) => ({ w: w.replace(/^[,.;:!?]+|[,.;:!?]+$/g, ""), key: keyWords(w).join("") }));
  let at = 0;
  return keys
    .map((key) => {
      const i = spoken.findIndex((s, j) => j >= at && s.key === key);
      if (i < 0) return /^\d/.test(key) ? key : ""; // never show the app's own spelling ("erd")
      at = i + 1;
      return spoken[i].w;
    })
    .filter(Boolean)
    .join(" ");
}

const OLLE = set("olle", "ಒಲ್ಲೆ");
/** "ಒಳ್ಳೆ", "ಒಳ್ಳೆಯ", "ಒಳ್ಳೇ", "olleya", "ಒಳ್ಳೆಯದು": good */
const GOOD = /^(ಒಳ್ಳ[ೆೇ](ಯ|ಯದು|ದು)?|ಒಳ್ಳೆಯದನ್ನು|olleya|olledu)$/i;

/**
 * "ಒಳ್ಳೆ ಸಕ್ಕರೆ" (good sugar) sounds like "ಸಕ್ಕರೆ ಒಲ್ಲೆ" (don't want sugar). It is "good" when an
 * item name comes after it; "ಒಲ್ಲೆ" / "olle" right after another name ("ಹಾಲು ಒಲ್ಲೆ, ಸಕ್ಕರೆ ಕೊಡಿ")
 * still refuses that one. "Good" changes nothing on a bill, so it is swapped for a word
 * without meaning ("ಅಣ್ಣ"): the number of words stays the same for the learning records.
 */
export function goodIsNotRefusing(text: string): string {
  const spoken = text.trim().split(/\s+/);
  const keys = spoken.map((w) => keyWords(w).join(""));
  const isName = (w: string | undefined) => Boolean(w) && !isNameless(w!);
  return spoken
    .map((w, i) => {
      const good = GOOD.test(w.replace(/[,.;:!?]+$/, ""));
      if (!good && !OLLE.has(keys[i])) return w;
      const next = keys.slice(i + 1).find((x) => !FILLER.has(x) && !isAmountWord(x));
      const plainRefusal = OLLE.has(keys[i]) && !isName(next);
      return plainRefusal || (!good && isName(keys[i - 1])) ? w : "ಅಣ್ಣ";
    })
    .join(" ");
}

/** "ಒಂದೊಳ್ಳೆ ಸಕ್ಕರೆ" → "ಒಂದು ಒಳ್ಳೆ ಸಕ್ಕರೆ" (joined.ts); words of the shop's own item names stay whole. */
function takeApart(text: string, catalog: Product[]): string {
  let names: Set<string> | undefined;
  const known = (key: string) => (names ??= new Set(catalog.flatMap((p) => aliasKeys(p).flat()))).has(key);
  return text
    .split(/(\s+)/)
    .map((w) => {
      const keys = keyWords(w);
      return (keys.length === 1 && splitJoined(keys[0], known)?.join(" ")) || w;
    })
    .join("");
}

/** "ಸಿಪ್ಪೆ ತೆಗೆದದ್ದು" (peeled), "ತೆಗೆದಿರೋ": what the item is like, not "take it off the bill" */
const TAKEN_OFF = /^(ತೆಗೆದ|ತೆಗೆದದ್ದು|ತೆಗೆದದು|ತೆಗೆದಿರ.*|ತೆಗ್ದಿರ.*|tegeda|tegedad+u|teg[e]?dir(o|uv).*)$/i;
const PEEL = /^(ಸಿಪ್ಪೆ|sippe|ತೊಟ್ಟು|tottu|ಬೀಜ|beeja|bija)$/i;

/**
 * Words that sound like a number or a command but aren't one here, swapped for a plain
 * word (the number of words stays the same for the learning records):
 *   "ನಿನ್ನೆ" (yesterday) sounds like "nine"            "ten" sounds like Hindi "teen" (3)
 *   "ಸಿಪ್ಪೆ ತೆಗೆದದ್ದು" (peeled) sounds like "remove"     "ಕರಿಬೇವು ಕೊತ್ತಂಬರಿ ಎರಡೂ" (both) sounds like "two"
 */
export function plainWords(text: string, catalog: Product[]): string {
  const spoken = takeApart(text, catalog).trim().split(/\s+/);
  const bare = spoken.map((w) => w.replace(/[,.;:!?]+$/, ""));
  const keys = spoken.map((w) => keyWords(w).join(""));
  const out = spoken.map((w, i) => {
    if (/^(ನಿನ್ನೆ|ನಿನ್ನೆಯ|ninne|ninneya)$/i.test(bare[i])) return "yesterday";
    if (/^(ten|ಟೆನ್)$/i.test(bare[i])) return "10";
    if (/^(too|to)$/i.test(bare[i]) && unitOf(keys[i + 1] ?? "")) return "2"; // "too kilo sugar", as phones write it
    if (TAKEN_OFF.test(bare[i]) || (PEEL.test(bare[i - 1] ?? "") && REMOVE.has(keys[i]) && /^t/.test(keys[i]))) return "ಅಣ್ಣ";
    // "ಎರಡೂ ತೆಗಿ": both of them
    if (/^(ಎರಡೂ|ಎರಡನ್ನೂ|eradoo|yeradoo|eradannu|both)$/i.test(bare[i]) && (REMOVE.has(keys[i + 1] ?? "") || CANCEL.has(keys[i + 1] ?? "")) && !findProducts(keys, catalog).length) return "both";
    if (/^(ಎರಡೂ|eradoo|yeradoo)$/i.test(bare[i]) && i > 1 && !unitOf(keys[i + 1] ?? "")) {
      const two = findProducts(keys.slice(0, i), catalog).slice(-2);
      if (two.length === 2 && REMOVE.has(keys[i + 1])) return "both";
      if (two.length === 2 && !keys.slice(two[0].start + two[0].len, i).some(isNumberWord)) return "both";
    }
    return w;
  });
  return goodIsNotRefusing(out.join(" "));
}

export function parseUtterance(said: string, catalog: Product[]): ParseResult {
  const text = plainWords(said, catalog);
  const r = parseSentence(text, catalog);
  return r.missed?.length ? { ...r, missed: r.missed.map((m) => asSaid(m.split(" "), text)).filter(Boolean) } : r;
}

function parseSentence(text: string, catalog: Product[]): ParseResult {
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
  return { actions, ignored: false, words: all, missed: r.missed, ruled: r.ruled };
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
  const has = (s: Words) => words.some((w) => s.has(w));
  const actions: Action[] = [];

  let matches = findProducts(words, catalog);
  const hasQty = words.some(isAmountWord);
  const used = new Array(words.length).fill(false);
  for (const m of matches) for (let j = m.start; j < m.start + m.len; j++) used[j] = true;
  // a half-heard item name next to an amount ("ಮೊಟ್ಟಿ ಆರು"): a yellow guess
  const fuzzy = hasQty ? fuzzyProducts(words, catalog, used) : [];
  if (fuzzy.length) matches = [...matches, ...fuzzy].sort((a, b) => a.start - b.start);
  // one item said with two names ("ಉಪ್ಪು ಕಲ್ಲುಪ್ಪು", "ಕೇಕ್ ಪೈನಾಪಲ್")
  const names = joinNames(words, matches, catalog);
  if (names.brandAt) {
    const { start, len } = names.brandAt; // the brand says nothing more: read it as a plain word
    return { ...parseWords(words.map((w, i) => (i >= start && i < start + len ? k("anna") : w)), catalog, gaps), ruled: true };
  }
  matches = names.matches;
  for (const m of matches) for (let j = m.start; j < m.start + m.len; j++) used[j] = true;
  let ruled = names.joined;
  const free = words.filter((_, i) => !used[i]);
  const sizeOf = sizesFor(matches, gaps);
  const withSize = (m: Match, atoms: Atom[]) => (sizeOf.has(m) ? [...sizeOf.get(m)!, ...atoms] : atoms);
  const freeHas = (s: Words) => free.some((w) => s.has(w));
  // Only billing words besides the items ("ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ"), nothing else
  // ("ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಕಮ್ಮಿ" — less sugar IN the coffee — is not a change).
  const onlyBilling = words.every((w, i) => used[i] || isKnownWord(w));
  // "more" / "less" ("ಜಾಸ್ತಿ", "ಕಮ್ಮಿ"), but not about the price ("ಬೆಲೆ ಕಮ್ಮಿ ಮಾಡಿ")
  const sign = freeHas(PRICE) ? 0 : relativeSign(free);
  const heardOf = (m: Match) => words.slice(m.start, m.start + m.len).join(" ");

  /** Another part of the sentence, read by itself. */
  const part = (from: number, to: number) =>
    parseWords(words.slice(from, to), catalog, gaps.filter((g) => g.at >= from && g.at <= to).map((g) => ({ ...g, at: g.at - from })));

  const reopens = has(BILL) && has(OLD) && !matches.length;
  const wantsStart = has(BILL) && has(START) && !reopens;
  // "ಎಷ್ಟಾಯ್ತು ಒಟ್ಟು ಹೇಳಿ" ends the bill; "ಇವತ್ತು ಒಟ್ಟು ಎಷ್ಟು ವ್ಯಾಪಾರ ಆಯ್ತು" doesn't
  const asks = words.some((w) => QUESTION_OF_TOTAL.has(w));
  const asksTotal = !matches.length && !has(OTHER_DAY) && (has(HOW_MUCH) || has(AMOUNT) || has(TOTAL) || (asks && has(BILL)) || (asks && words.some((w) => ABOUT_MONEY.has(w)))) && words.every((w) => HOW_MUCH.has(w) || AMOUNT.has(w) || TOTAL.has(w) || ABOUT_MONEY.has(w) || ASK_TOTAL.has(w) || BILL.has(w) || FILLER.has(w) || MAADI.has(w));
  // "ಡನ್", "ಮುಗೀತು" by itself, or "ಬಿಲ್ ಮುಗಿಸಿ"
  const finished = !matches.length && has(DONE) && words.every((w) => DONE.has(w) || END.has(w) || FILLER.has(w) || MAADI.has(w));
  const wantsEnd = ((has(BILL) || has(TOTAL)) && has(END)) || finished;
  const wantsTotal = !wantsEnd && ((has(TOTAL) && !(has(OTHER_DAY) && !matches.length)) || asksTotal);
  if (wantsStart) actions.push({ type: "start" });
  /** last of all: close the bill, or say its total */
  const finish = () => {
    if (wantsEnd && !actions.some((a) => a.type === "end")) actions.push({ type: "end" });
    if (wantsTotal && !actions.some((a) => a.type === "total")) actions.push({ type: "total" });
  };

  // "ನಿನ್ನೆ ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ತಗೊಂಡಿದ್ದೆ": about yesterday, nothing for this bill
  if (has(YESTERDAY) && !has(GIVE)) return { actions, ignored: actions.length === 0, words };

  /**
   * Taking off with no item named, when nothing else is said (never "ಬಾಗಿಲು ತೆಗಿ"): everything
   * ("ಅದೆಲ್ಲ ತೆಗಿ"), the last two ("ಎರಡೂ ತೆಗಿ"), so much ("ಎರಡು ಕೆಜಿ ತೆಗಿ") or the last line ("ಅದು ತೆಗಿ").
   */
  const takeOffLast = (): Action | undefined => {
    const at = words.findIndex((w) => REMOVE.has(w) || CANCEL.has(w));
    if (at < 0 || reopens || wantsStart || has(HOLD) || has(PAUSE)) return undefined;
    if (!words.every((w) => isKnownWord(w) || ALL_OF_IT.has(w) || POINTING.has(w) || LAST_LINE.has(w))) return undefined;
    const strong = words.some(isTakeOff);
    if (has(BILL)) return strong ? { type: "clear" } : undefined; // "ಬಿಲ್ ಬೇಡ": no paper bill
    if (words.some((w) => BOTH_OF_THEM.has(w))) return { type: "removeLast", atoms: [], lines: 2 };
    if (words.some((w) => ALL_OF_IT.has(w))) return { type: "clear" };
    const said = readAtoms(words.slice(0, strong ? undefined : at)).filter((a) => !a.guess);
    if (said.some((a) => a.unit === "rs")) return undefined; // "ಹತ್ತು ರೂಪಾಯಿ ತೆಗಿ": a discount, not an item
    // "ಬೇಡ, ಅರ್ಧ ಕೆಜಿ ಸಾಕು": a new amount, not one to take off
    if (!strong && words.slice(at + 1).some((w) => isNumberWord(w) || ENOUGH.has(w))) return undefined;
    if (said.length === 1) return { type: "removeLast", atoms: said };
    return strong && !said.length ? { type: "undo" } : undefined;
  };

  if (matches.length === 0) {
    // "ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ", "ಅದೇ ಇನ್ನೊಂದು ಕೊಡಿ", "ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ": the last line
    // (never rupees alone: "ಇನ್ನು ಹತ್ತು ರೂಪಾಯಿ ಕೊಡಿ" is about paying)
    const atoms = readAtoms(free);
    const realAmount = atoms.some((a) => !a.guess && a.unit !== "rs");
    if (sign && onlyBilling && !has(REMOVE) && (realAmount || (sign > 0 && !atoms.length && freeHas(ONE_MORE)))) {
      actions.push({ type: "changeQty", atoms, sign, heard: "", sure: true });
      finish();
      return { actions, ignored: false, words };
    }
    // "ಎಣ್ಣೆ ಇನ್ನೊಂದು ಲೀಟರ್ ಸೇರಿಸಿ": the oil that is on the bill (resolveChanges finds it)
    const other = words.filter((w) => !isKnownWord(w) && !ALLA.has(w));
    if (sign && other.length === 1 && words.length <= 6 && atoms.some((a) => !a.guess && a.unit && a.unit !== "rs") && !has(REMOVE) && !has(PRICE)) {
      actions.push({ type: "changeQty", named: other[0], atoms, sign, heard: other[0], sure: true });
      return { actions, ignored: false, words, ruled: true };
    }
    // "ಐದು ಕೆಜಿ ಜಾಸ್ತಿ ಆಯ್ತು ಮೂರು ಸಾಕು" about the last line
    const enough = enoughAmount(words, used);
    if (enough) return { actions: [{ type: "setLastQty", atoms: enough }], ignored: false, words, ruled: true };
    const off = takeOffLast();
    if (off) return { actions: [off], ignored: false, words, ruled: true };
    if (reopens && (has(REMOVE) || has(START) || has(MAADI) || freeHas(FILLER))) actions.push({ type: "resume" });
    else if (has(HOLD) || (has(BILL) && has(PAUSE))) actions.push({ type: "hold" });
    else if (has(LAST_LINE) && has(REMOVE) && !hasQty) actions.push({ type: "undo" });
    else if (has(CANCEL) && onlyBilling) actions.push({ type: has(BILL) ? "clear" : "undo" });
    finish();
    return { actions, ignored: actions.length === 0, words };
  }

  // "ಅಕ್ಕಿ ಐದು ಕೆಜಿ ಜಾಸ್ತಿ ಆಯ್ತು ಮೂರು ಸಾಕು", "ಈರುಳ್ಳಿ ಕಮ್ಮಿ ಮಾಡಿ ಅರ್ಧ ಕೆಜಿ ಕೊಡಿ ಸಾಕು": the last amount is the one wanted
  if (matches.length === 1) {
    const m = matches[0];
    const enough = enoughAmount(words, used);
    if (enough) return { actions: [{ type: "setQty", item: buildItem(m.product, withSize(m, enough), heardOf(m), m.score) }], ignored: false, words, ruled: true };
  }

  // "ಅದು ಸಕ್ಕರೆ ಅಲ್ಲ ಬೆಲ್ಲ": jaggery, not sugar
  if (matches.length === 2 && words.every((w, i) => used[i] || isKnownWord(w) || ALLA.has(w)) && !freeHas(REMOVE) && !freeHas(CANCEL)) {
    const [wrong, right] = matches;
    const no = words.findIndex((w, i) => !used[i] && INSTEAD.has(w) && i >= wrong.start + wrong.len && i < right.start);
    if (no >= 0) {
      const unused = (from: number, to: number) => words.slice(from, to).filter((_, i) => !used[from + i]);
      const said = readAtoms(unused(no + 1, words.length));
      const atoms = said.length ? said : readAtoms(unused(0, no));
      const item = buildItem(right.product, withSize(right, atoms), heardOf(right), right.score);
      actions.push({ type: "swap", from: wrong.product, item, keepQty: !atoms.length });
      finish();
      return { actions, ignored: false, words, ruled: true };
    }
  }

  // Remove: "sakkare tegi", "haalu beda"
  const no = words.findIndex((w, i) => !used[i] && (REMOVE.has(w) || CANCEL.has(w)));
  if (no >= 0) {
    const before = matches.filter((m) => m.start < no);
    const last = before[before.length - 1];
    const lastEnd = last ? last.start + last.len : 0;
    const numberIn = (from: number, to: number) => words.slice(from, to).some((w, i) => !used[from + i] && isNumberWord(w));
    const prevEnd = before.length > 1 ? before[before.length - 2].start + before[before.length - 2].len : 0;
    // what is said after the refusal: "ಕೇಕ್ ಬೇಡ ಪೇಸ್ಟ್ರಿ ಎರಡು ಕೊಡಿ", "ಸ್ಕ್ರೂ ಬೇಡ ಮೊಳೆ ಮಾತ್ರ" (only nails: nothing new)
    const rest = last && matches.some((m) => m.start > no) ? part(no + 1, words.length) : undefined;
    const done = (): ParseResult => {
      actions.push(...(rest?.actions ?? []));
      finish();
      return { actions, ignored: false, words, missed: rest?.missed, ruled: ruled || Boolean(rest) };
    };
    // "ಹತ್ತು ಮೊಟ್ಟೆ ಒಂದು ಟ್ರೇ ಬೇಡ": ten eggs, it is the tray that isn't wanted; "ಒಂದು ಕಾಫಿ ಸಕ್ಕರೆ ಬೇಡ": one coffee
    if (last && REMOVE.has(words[no]) && no > lastEnd && WITHOUT.has(words[no - 1])) {
      const wanted = part(0, lastEnd).actions;
      // no amount said: it may be on the bill already ("ಕಾಫಿ ಸಕ್ಕರೆ ಬೇಡ"), so only a yellow line
      actions.push(...wanted.map((a) => (a.type === "add" && !numberIn(0, lastEnd) ? { ...a, item: { ...a.item, sure: false } } : a)));
      ruled = true;
      return done();
    }
    // "ಬೇಡ, ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಕೊಡಿ": no to what was said before; the rice is an order
    if (no === 0 && NO.has(words[0]) && !words.slice(1).some((w) => REMOVE.has(w)) && words.slice(1).some((w, i) => !used[i + 1] && (isNumberWord(w) || GIVE.has(w)))) {
      return { ...part(1, words.length), words, ruled: true };
    }
    // "remove sugar, two kg rice": only the sugar goes
    if (!last && matches.length > 1 && numberIn(matches[0].start + matches[0].len, matches[1].start)) {
      const end = matches[0].start + matches[0].len;
      actions.push({ type: "remove", product: matches[0].product, heard: heardOf(matches[0]) }, ...part(end, words.length).actions);
      ruled = true;
      return done();
    }
    // "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಬೇಡ ಐದು ಕೆಜಿ ಕೊಡಿ": five kilos, not two
    const instead = words.slice(no + 1);
    if (before.length === 1 && !matches.some((m) => m.start > no) && instead.every(isKnownWord) && instead.some(isNumberWord) && !instead.some((w) => REMOVE.has(w))) {
      const amount = readAtoms(instead).filter((a) => !a.guess);
      if (amount.length === 1) {
        actions.push({ type: "setQty", item: buildItem(last.product, withSize(last, amount), heardOf(last), last.score) });
        ruled = true;
        return done();
      }
    }
    // "ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಹಾಲು ಬೇಡ": rice, but no milk
    const onlyLast = before.length > 1 && numberIn(0, before[0].start) && !numberIn(prevEnd, last.start) && !numberIn(lastEnd, no);
    if (onlyLast) {
      actions.push(...part(0, prevEnd).actions);
      ruled = true;
    }
    const gone = onlyLast ? [last] : last ? before : matches;
    for (const m of gone) {
      // "ಕಾಫಿ ಒಂದು ಕ್ಯಾನ್ಸಲ್": one of them
      const from = onlyLast ? prevEnd : 0;
      const atoms = gone.length === 1 && last ? readAtoms(words.slice(from, no).filter((_, i) => !used[from + i])) : [];
      const some = atoms.length === 1 && !atoms[0].guess && atoms[0].unit !== "rs" && numberIn(from, no);
      actions.push({ type: "remove", product: m.product, heard: heardOf(m), ...(some ? { atoms } : {}) });
    }
    return done();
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
      finish();
      return { actions, ignored: false, words };
    }
    if (onlyBilling) return { actions, ignored: actions.length === 0, words }; // "ಸಕ್ಕರೆ ಕಮ್ಮಿ ಮಾಡಿ": how much less? not said
  }

  // Change price or quantity: "sakkare bele nalavattaidu maadi", "haalu mooru maadi"
  if (matches.length === 1 && freeHas(MAADI)) {
    const m = matches[0];
    // "ಬಿರಿಯಾನಿ ಹಾಫ್ ಅಲ್ಲ ಫುಲ್ ಮಾಡಿ": only what comes after "not that"
    const not = Math.max(...free.map((w, i) => (ALLA.has(w) ? i : -1)));
    const after = readAtoms(free.slice(not + 1));
    const atoms = withSize(m, after.length ? after : readAtoms(free));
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
  const missed: string[] = [];
  const weight = (a: Atom | undefined) => a?.unit === "kg" || a?.unit === "g" || a?.unit === "l" || a?.unit === "ml";
  /** a number with nothing after it: "ಒಂದು ಕೇಕ್" */
  const bareCount = (list: Atom[]) => list.length === 1 && !list[0].unit && !list[0].portion && Number.isInteger(list[0].value);
  /** what was said about each item, to share an amount ("ಎರಡೂ") or move a size to its item */
  const added: { m: Match; atoms: Atom[]; at: number }[] = [];
  const itemOf = (m: Match, atoms: Atom[]): ParsedItem => {
    const item = buildItem(m.product, withSize(m, atoms), heardOf(m), m.score);
    return fuzzy.includes(m) ? { ...item, sure: false, fuzzy: true } : item;
  };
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
    let seg = words.slice(from, to);
    const own = unknownCut(seg, !itemFirst);
    missed.push(...(itemFirst ? unknownItems(seg.slice(own), { nameFirst: true, needUnit: idx === matches.length - 1 }) : unknownItems(seg.slice(0, own))));
    seg = itemFirst ? seg.slice(0, own) : seg.slice(own);
    let cut = -1;
    seg.forEach((w, i) => ALLA.has(w) && (cut = i));
    let atoms = readAtoms(seg.slice(cut + 1));
    // after the last item: "… ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ" that the shop doesn't have
    const tail = !itemFirst && idx === matches.length - 1 && atoms.length > 0 ? unknownItems(words.slice(m.start + m.len), { needUnit: true }) : [];
    missed.push(...tail);
    if (!itemFirst && idx === matches.length - 1 && atoms.length === 0) {
      atoms = readAtoms(words.slice(m.start + m.len)); // "sakkare eradu kg" at the end
    } else if (!tail.length && !itemFirst && idx === matches.length - 1 && m.product.type === "packed" && (m.product.variants?.length ?? 0) > 1 &&
      atoms.length > 0 && atoms.every((a) => a.unit === "kg" || a.unit === "g" || a.unit === "l" || a.unit === "ml")) {
      // "ನಾಲ್ಕು ಲೀಟರ್ ಪೇಂಟ್ ಎರಡು": the litres pick the tin, the number after is how many
      const count = readAtoms(words.slice(m.start + m.len)).find((a) => !a.unit);
      if (count) atoms = [...atoms, count];
    } else if (!tail.length && !itemFirst && idx === matches.length - 1 && bareCount(atoms)) {
      // "ಒಂದು ಬರ್ತ್‌ಡೇ ಕೇಕ್ ಎರಡು ಕೆಜಿ": a cake of 2 kg; "ಒಂದು ಶಾಂಪೂ ಹತ್ತು ಸ್ಯಾಶೆ": ten sachets
      const after = readAtoms(words.slice(m.start + m.len)).filter((a) => !a.guess);
      const one = atoms[0].value === 1;
      if (saysHowMuch(words.slice(m.start + m.len)) && after.length === 1) {
        if (weight(after[0]) && (m.product.type === "packed" || one)) atoms = [after[0], ...(m.product.type === "packed" ? atoms : [])];
        else if (one && after[0].kind) atoms = after;
      }
    }
    // "ಒಂದು ಕೋಲ್ಗೇಟ್ ನೂರು ಗ್ರಾಂ ಒಂದು ಬ್ರಷ್": the 100 g is the toothpaste's, the "one" the brush's
    const prev = added[added.length - 1];
    if (!itemFirst && prev && bareCount(prev.atoms) && atoms.length === 2 && weight(atoms[0]) && !weight(atoms[1]) && prev.m.product.type === "packed") {
      const withIt = itemOf(prev.m, [atoms[0], ...prev.atoms]);
      if (withIt.variant?.size && !withIt.needsVariant) {
        actions[prev.at] = { type: "add", item: withIt };
        prev.atoms = [atoms[0], ...prev.atoms];
        atoms = atoms.slice(1);
        ruled = true;
      }
    }
    const said = atoms;
    atoms = withSize(m, atoms);
    const heard = heardOf(m);
    // several items, one of them "more": "ಎರಡು ದೋಸೆ ಇನ್ನೊಂದು ಕಾಫಿ" → coffee +1
    const segSign = freeHas(PRICE) || !onlyBilling ? 0 : relativeSign(seg);
    if (segSign && (atoms.length || segSign > 0) && !fuzzy.includes(m)) {
      actions.push({ type: "changeQty", product: m.product, atoms, sign: segSign, heard, sure: m.score >= 0.88 });
      return;
    }
    added.push({ m, atoms: said, at: actions.length });
    actions.push({ type: "add", item: itemOf(m, said) });
  });
  const shareMoney = !itemFirst && added.some((a) => a.atoms.some((x) => x.unit === "rs"));
  added.forEach((a, i) => {
    if (a.atoms.length) return;
    const from = [...added.slice(0, i)].reverse().find((x) => x.atoms.length) ?? added.find((x) => x.atoms.length);
    if (!from) return;
    if (freeHas(BOTH)) {
      // "ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಕರಿಬೇವು ಕೊತ್ತಂಬರಿ ಎರಡೂ": that much of each; yellow, it could be for both together
      actions[a.at] = { type: "add", item: { ...itemOf(a.m, from.atoms), sure: false } };
      const act = actions[from.at];
      if (act.type === "add" && from.atoms.some((x) => x.unit === "rs")) actions[from.at] = { ...act, item: { ...act.item, sure: false } };
      ruled = true;
    } else if (shareMoney && from.m.start + from.m.len === a.m.start) {
      // "ಹದಿನೈದು ರೂಪಾಯಿ ಪುದೀನ ಕೊತ್ತಂಬರಿ": is the ₹15 for one or both? yellow
      for (const x of [from, a]) {
        const act = actions[x.at];
        if (act.type === "add") actions[x.at] = { ...act, item: { ...act.item, sure: false } };
      }
      ruled = true;
    }
  });
  // "ಒಂದು ಕೆಜಿ ಎರಡು ಇಂಚು ಮೊಳೆ ಅರ್ಧ ಕೆಜಿ ಒಂದು ಇಂಚು": the same item again, in another size
  const lastAdd = added[added.length - 1];
  if (!itemFirst && lastAdd && sizeOf.has(lastAdd.m)) {
    const end = lastAdd.m.start + lastAdd.m.len;
    const more = words.slice(end);
    const gap = gaps.find((g) => g.at > end && hasSize(lastAdd.m.product, g.atom.unit, g.atom.value));
    if (gap && more.length > 0 && more.every(isKnownWord) && saysHowMuch(more)) {
      const again = buildItem(lastAdd.m.product, [gap.atom, ...readAtoms(more)], heardOf(lastAdd.m), lastAdd.m.score);
      actions.push({ type: "add", item: again });
      ruled = true;
    }
  }
  if (has(HOLD)) actions.push({ type: "hold" });
  finish();
  return { actions, ignored: false, words, missed, ruled };
}

/**
 * "… ಜಾಸ್ತಿ ಆಯ್ತು ಮೂರು ಸಾಕು" (too much, three is enough), "ಕಮ್ಮಿ ಮಾಡಿ ಅರ್ಧ ಕೆಜಿ ಸಾಕು": the amount said
 * after "too much" / "make it less". ("ಅರ್ಧ ಕೆಜಿ ಕಮ್ಮಿ ಮಾಡಿ ಸಾಕು" is half a kilo less: no amount after it.)
 */
function enoughAmount(words: string[], used: boolean[]): Atom[] | undefined {
  if (!words.some((w, i) => !used[i] && ENOUGH.has(w))) return undefined;
  const at = words.findIndex((w, i) => !used[i] && (MORE.has(w) || LESS.has(w)) && (BECAME.has(words[i + 1]) || MAADI.has(words[i + 1])));
  if (at < 0) return undefined;
  const after = words.slice(at + 2).filter((_, i) => !used[at + 2 + i]);
  if (!after.some(isNumberWord)) return undefined;
  const atoms = readAtoms(after).filter((a) => !a.guess);
  return atoms.length === 1 ? atoms : undefined;
}

/** Lines on the bill whose item has all these words in one of its names ("ಬಿರಿಯಾನಿ" → chicken biryani). */
function linesNamed(heard: string, lines: BillLine[], catalog: Product[]): BillLine[] {
  const words = heard.split(" ").filter(Boolean);
  if (!words.length) return [];
  return lines.filter((l) => {
    const p = catalog.find((x) => x.id === l.productId);
    return p && aliasInfo(p).some((a) => words.every((w) => a.words.some((x) => x === w || (w.length > 4 && similarity(x, w) >= 0.8))));
  });
}

/** Is this how that line is measured? ("ಎರಡು ಪ್ಯಾಕೆಟ್" is never the rice.) */
function fitsLine(unit: UnitWord | undefined, p: Product): boolean {
  if (!unit) return true;
  const litres = unit === "l" || unit === "ml";
  if (litres || unit === "kg" || unit === "g") return p.type === "loose" ? (p.unit === "litre") === litres : Boolean(p.variants?.some((v) => v.size > 0));
  return p.type === "packed";
}

/**
 * "ಎರಡು ತೆಗಿ" / "ಎರಡು ಕೆಜಿ ಕ್ಯಾನ್ಸಲ್" with no item named: off the newest line it fits. When that line
 * has less than was said and there are that many lines, it means so many items ("ಎರಡು" = the last two).
 */
function takeOff(atoms: Atom[], count: number, live: BillLine[], catalog: Product[]): Action[] {
  const productOf = (l: BillLine) => catalog.find((p) => p.id === l.productId);
  const drop = (lines: BillLine[]): Action[] => {
    const gone = lines.flatMap((l) => productOf(l) ?? []).map((product): Action => ({ type: "remove", product }));
    for (const l of lines) live.splice(live.indexOf(l), 1);
    return gone.reverse();
  };
  if (count || !atoms.length) return drop(live.slice(-(count || 1)));
  const { unit, value } = atoms[0];
  const line = [...live].reverse().find((l) => { const p = productOf(l); return p && fitsLine(unit, p); });
  if (!line) return [];
  const product = productOf(line)!;
  const some = buildItem(product, atoms, "", 1);
  const left = line.byAmount ? 0 : round(line.qty - some.qty);
  if (left > 0.0005) {
    line.qty = left;
    return [{ type: "setQty", item: { ...some, variant: product.variants?.find((v) => v.id === line.variantId), needsVariant: false, sure: true, qty: left } }];
  }
  if (!unit && left < 0 && Number.isInteger(value) && live.length >= value) return drop(live.slice(-value));
  return drop([line]);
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
  /** "ಬಿರಿಯಾನಿ" when the shop's plain biryani isn't on the bill but one other biryani is: that one */
  const meant = (p: Product, heard: string | undefined): Product => {
    if (!heard || live.some((l) => l.productId === p.id)) return p;
    const ids = new Set(linesNamed(heard, live, catalog).map((l) => l.productId));
    return ids.size === 1 ? catalog.find((x) => ids.has(x.id))! : p;
  };
  const lineOf = (p: Product) => [...live].reverse().find((l) => l.productId === p.id);
  for (const action of actions) {
    let a = action;
    if (a.type === "swap") {
      const wrong = lineOf(a.from);
      if (wrong) out.push({ type: "remove", product: a.from });
      if (!a.keepQty) out.push({ type: "add", item: a.item });
      else if (wrong) {
        const same = a.item.product.type === a.from.type && !wrong.byAmount;
        out.push({ type: "add", item: { ...a.item, qty: same ? wrong.qty : a.item.qty, sure: a.item.sure && same } });
      }
      continue; // neither on the bill nor an amount: talk ("ಅದು ಸಕ್ಕರೆ ಅಲ್ಲ ಉಪ್ಪು")
    }
    if (a.type === "remove") {
      const product = meant(a.product, a.heard);
      const line = lineOf(product);
      if (line && a.atoms && !line.byAmount) {
        const some = buildItem(product, a.atoms, "", 1);
        const samePack = !saysVariant(a.atoms) || some.variant?.id === line.variantId;
        const left = round(line.qty - some.qty);
        if (samePack && left > 0.0005) {
          out.push({ type: "setQty", item: { ...some, variant: product.variants?.find((v) => v.id === line.variantId), needsVariant: false, qty: left } });
          line.qty = left;
          continue;
        }
      }
      out.push({ type: "remove", product });
      continue;
    }
    if (a.type === "removeLast") {
      out.push(...takeOff(a.atoms, a.lines ?? 0, live, catalog));
      continue;
    }
    if (a.type === "setQty") {
      const product = meant(a.item.product, a.item.heard);
      if (product !== a.item.product) {
        // the same plate or pack of the item that is on the bill ("full")
        const label = a.item.variant?.label;
        const variant = product.variants?.find((v) => v.label === label) ?? product.variants?.find((v) => v.id === lineOf(product)?.variantId);
        out.push({ type: "setQty", item: { ...a.item, product, variant, needsVariant: product.type === "packed" && !variant } });
      } else out.push(a);
      continue;
    }
    if (a.type === "changeQty" && a.named) {
      const ids = new Set(linesNamed(a.named, live, catalog).map((l) => l.productId));
      if (ids.size !== 1) continue; // no such item on the bill, or two: the shopkeeper is told (voiceController)
      a = { ...a, product: catalog.find((x) => ids.has(x.id))!, named: undefined };
    } else if (a.type === "changeQty" && a.product) a = { ...a, product: meant(a.product, a.heard) };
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
    const line = a.product ? lineOf(a.product) : live[live.length - 1];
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
const UPI = set(
  "upi", "ಯುಪಿಐ", "yupiai", "phonepe", "gpay", "googlepay", "paytm", "ಪೇಟಿಎಂ", "ಪೇಟಿಯಂ", "ಪೇಟೀಎಂ", "scan", "ಸ್ಕ್ಯಾನ್", "online", "ಆನ್‌ಲೈನ್", "ಆನ್ಲೈನ್", "qr",
  "ಫೋನ್‌ಪೇ", "ಫೋನ್ಪೇ", "ಗೂಗಲ್‌ಪೇ", "ಗೂಗಲ್ಪೇ", "ಜಿಪೇ", "bhim", "ಭೀಮ್",
);
/** "ಫೋನ್ ಪೇ", "Google Pay", "ಜಿ ಪೇ": two words */
const PAY_APP = set("phone", "ಫೋನ್", "google", "ಗೂಗಲ್", "g", "ಜಿ", "amazon", "ಅಮೆಜಾನ್");
const PAY = set("pay", "ಪೇ", "pe");
const CREDIT = set("khata", "ಖಾತೆ", "khatege", "ಖಾತೆಗೆ", "saala", "ಸಾಲ", "saaladalli", "udhaar", "udhari", "credit", "lekkakke", "loan");
const GAVE = set("kottru", "kottaru", "kotru", "ಕೊಟ್ರು", "ಕೊಟ್ಟರು", "ಕೊಟ್ಟರೆ", "kottare", "paid", "received", "bantu", "ಬಂತು", "kottiddaare", "ಕೊಟ್ಟಿದ್ದಾರೆ", "kottidaare", "ಕೊಟ್ಟಿದಾರೆ");
const BALANCE = set("baaki", "ಬಾಕಿ", "balance", "ಬ್ಯಾಲೆನ್ಸ್");
/** "guru" is also a name: "ಗುರು ಖಾತೆಗೆ" */
const GURU = set("guru", "ಗುರು");
const NOT_NAME = new Set([
  ...set(
    "ulidaddu", "ಉಳಿದದ್ದು", "ulida", "ಉಳಿದ", "rest", "ella", "full", "haaku", "haaki", "bill", "ಬಿಲ್", "total", "ಟೋಟಲ್", "ivattu", "ಇವತ್ತು",
    "naale", "ನಾಳೆ", "aamele", "ಆಮೇಲೆ", "nantara", "ನಂತರ", "kodtaare", "ಕೊಡ್ತಾರೆ", "kodtini", "ಕೊಡ್ತೀನಿ", "kodtaaranthe", "ಕೊಡ್ತಾರಂತೆ", "maadtaare", "ಮಾಡ್ತಾರೆ",
    "bareyiri", "ಬರೆಯಿರಿ", "bariri", "ಬರೀರಿ", "bari", "ಬರಿ", "avara", "ಅವರ", "avr", "ಅವ್ರ", "hesarige", "ಹೆಸರಿಗೆ",
  ),
  ...[...FILLER].filter((w) => !GURU.has(w)), ...set("maadi", "ಮಾಡಿ", "maadu", "ಮಾಡು", "maado", "maadri"), ...OLD, ...BALANCE, ...CASH, ...UPI, ...GAVE,
]);

/** One word for "ಫೋನ್ ಪೇ" / "Google Pay" ("upi"), with the words as said beside it. */
function payWords(text: string): { words: string[]; plain: string[] } {
  const keys = keyWords(text);
  const said = clean(text).split(" "); // same positions as keys, original spelling
  const words: string[] = [];
  const plain: string[] = [];
  keys.forEach((w, i) => {
    if (PAY.has(w) && PAY_APP.has(keys[i - 1])) {
      words[words.length - 1] = "upi";
      return;
    }
    words.push(w);
    plain.push(said[i]);
  });
  return { words, plain };
}

/** "ರಮೇಶ್ ಹಳೇ ಬಾಕಿ ಐನೂರು ಕೊಟ್ಟರು": money for an earlier balance (the Khata page), not for this bill. */
export function paysOldBalance(text: string): boolean {
  const { words } = payWords(text);
  const old = words.findIndex((w) => OLD.has(w));
  return old >= 0 && (BALANCE.has(words[old + 1]) || CREDIT.has(words[old + 1]));
}

/** Cash, UPI or khata was named (not only an amount: "ಎಂಟು ನೂರಾ ಐವತ್ತು ರೂಪಾಯಿ"). */
export function saysPayMethod(text: string): boolean {
  return payWords(text).words.some((w) => CASH.has(w) || UPI.has(w) || CREDIT.has(w));
}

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
  if (paysOldBalance(text)) return null;
  const { words, plain } = payWords(text);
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
  // only an amount: "ಒಂದು ಸಾವಿರದ ನಾನ್ನೂರಾ ತೊಂಬತ್ತು"
  const onlyAmount = amount !== undefined && amount >= 10 && words.every((w) => isNumberWord(w) || FILLER.has(w));
  const saysMoney = has(CASH) || has(UPI) || has(GAVE) || words.some((w) => unitOf(w) === "rs") || onlyAmount;
  if (amount !== undefined && amount > 0 && saysMoney) {
    return { method: has(UPI) ? "upi" : "cash", amount, name };
  }
  if (ci >= 0) return { method: "credit", name };
  if (has(UPI)) return { method: "upi" };
  if (has(CASH)) return { method: "cash" };
  return null;
}
